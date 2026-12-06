// O12 leftovers close-ups (2026-12-05): head items at the neck / crown / temple, and boots, on both bodies at chosen
// clip moments and camera angles, as one sheet per run.
//   node avatar-3d/tabard/tests/o12-shots.mjs head <out.jpg> <items> [bodies] [clips] [views]
//   node avatar-3d/tabard/tests/o12-shots.mjs feet <out.jpg> <sets>  [bodies] [views]
// items / sets: comma lists; clips: idle@0,run@0.1,attack_1h@0.3 ...; views: back,3/4back,side,front,above,low,toe,...
// Env O12_OFF=neck,skull,crown,toes turns those O12 changes off for "before" sheets (window.__tabardO12Off); O12_HAIR=<style>;
// O12_CLAY=1 draws the body in plain clay (shape only). Dev server 8401.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const [mode, out, list, bodies = 'male,female', a5, a6] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
const clips = (mode === 'head' ? (a5 || 'idle@0,run@0.1,attack_1h@0.3') : 'idle@0').split(',');
// [name, yaw° (0 = face), height over the target (m), distance (m)]
const ALL = { back: [180, 0.03, 0.75], '3/4back': [140, 0.05, 0.75], side: [90, 0.02, 0.75], front: [0, 0.02, 0.6], above: [170, 0.25, 0.6],
  low: [160, -0.15, 0.7], '3/4front': [40, 0.03, 0.6], temple: [35, 0.06, 0.3], templeR: [-41, 0.13, 0.34], top: [180, 0.42, 0.06], top2: [120, 0.36, 0.14], templeRup: [-20, 0.25, 0.3],
  toe: [35, 0.1, 0.3], toeside: [90, 0.04, 0.3], toefront: [0, 0.07, 0.28], toetop: [5, 0.3, 0.06], toein: [-60, 0.08, 0.28] };
const views = ((mode === 'head' ? a6 : a5) || (mode === 'head' ? 'back,3/4back,side' : 'toe,toeside,toefront,toetop')).split(',');
const W = 230, H = 230;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.addInitScript(off => { window.__tabardO12Off = off; }, process.env.O12_OFF || '');
  await page.reload();
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,#stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const id of list.split(',')) for (const clip of clips) {
    const target = await page.evaluate(async ([mode, id, clip, body, HAIR, CLAY, BOOTP]) => {
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      if (mode === 'head') {
        await a.setLook({ ...(a.look || {}), hair: { id: HAIR || (body === 'male' ? 'short' : 'bob'), color: '#5a3a22' } });
        await a.equip('head', id);
      } else {
        const BT = await import('/avatar-3d/tabard/js/boot-toes.js'); BT.BOOT_FOOT.off = String(window.__tabardO12Off || '').includes('toes'); if (BOOTP) BT.BOOT_PARAMS[body] = JSON.parse(BOOTP);
        await a.wearSet(id);
        for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {});
        await a.equip('feet', a.worn.feet || null);   // a repaint: the feet painting and the boot foot are in place
      }
      const [cn, ct] = clip.split('@');
      a._mixer.stopAllAction(); a.play(cn, 0); a._mixer.setTime(+ct); a.layers.hair?.settle?.();
      for (let i = 0; i < 30; i++) a.update(0);
      a._mixer.setTime(+ct); a.update(0); a.group.updateMatrixWorld(true);
      const V = T.view.camera.position.constructor;
      if (mode === 'head') { const h = a.bones.Head.getWorldPosition(new V()); return [h.x, h.y + 0.0, h.z]; }
      if (CLAY) { const THREE = await import('three'); a.group.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') o.material = new THREE.MeshStandardMaterial({ color: 0xb8b0a8, roughness: 0.85, flatShading: false }); }); }
      const f = a.bones.ball_l.getWorldPosition(new V());   // the left foot's toes
      return [f.x, f.y, f.z];
    }, [mode, id, clip, body, process.env.O12_HAIR || '', !!process.env.O12_CLAY, process.env.O12_BOOT || '']);
    const tiles = [];
    for (const vn of views) {
      const [yaw, up, dist] = ALL[vn];
      await page.evaluate(([t, yaw, up, dist]) => {
        const v = window.__tabard.view, r = yaw * Math.PI / 180;
        v.controls.minDistance = 0.05; v.controls.target.set(...t);
        v.camera.position.set(t[0] + Math.sin(r) * dist, t[1] + up, t[2] + Math.cos(r) * dist); v.controls.update();
      }, [target, yaw, up, dist]);
      await page.waitForTimeout(80);
      tiles.push({ label: `${vn}${mode === 'head' ? ' · ' + clip : ''}`, img: (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64') });
    }
    rows.push({ name: `${body} · ${id}`, tiles });
  }
}
const PER = 24;   // rows per sheet: a long run writes <out>_1.jpg, _2.jpg …
for (let k = 0; k * PER < rows.length; k++) {
  const part = rows.slice(k * PER, k * PER + PER), file = rows.length > PER ? out.replace(/.jpg$/, `_${k + 1}.jpg`) : out;
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif">${part.map(r => `<div style="display:flex;gap:1px;margin-bottom:2px;position:relative">${r.tiles.map(t =>
    `<div style="position:relative"><img src="data:image/jpeg;base64,${t.img}" width=${W} height=${H}><span style="position:absolute;left:3px;bottom:3px;background:#000a;padding:0 4px">${t.label}</span></div>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${r.name}</span></div>`).join('')}</body>`;
  const sheet = await browser.newPage({ viewport: { width: (W + 1) * Math.max(...part.map(r => r.tiles.length)), height: 300 } });
  await sheet.setContent(html); await sheet.screenshot({ path: file, type: 'jpeg', quality: 86, fullPage: true }); await sheet.close();
  console.log('o12 sheet', file, part.length, 'rows');
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await browser.close();
