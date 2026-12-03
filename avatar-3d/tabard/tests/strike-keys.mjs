// Authored strikes (js/anims-strike.js): numbers per key and the worst one-frame bone turn, for tuning keys.
//   node avatar-3d/tabard/tests/strike-keys.mjs slash:sword_arming:shield_heater twohand:wpn_gsword_ridgeback  (+ before a job: every 3rd frame)
// (dev server 8401; takes the browser lock)

import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-sheet.html');
await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
const jobs = process.argv.slice(2);
console.log(await page.evaluate(async jobs => {
  const THREE = await import('three');
  const { STRIKES } = await import('../js/anims-strike.js');
  const out = [];
  for (const j of jobs) {
    const [clip, ...items] = j.replace('+', '').split(':');
    const a = await window.H.make('male', clip, items);
    const c = a.x.clipFor(clip), M = c.userData.metrics, P = STRIKES[clip];
    const tr = Object.fromEntries(c.tracks.map(t => [t.name, t])), S = a.x.skeleton;
    let prevW = null, worst = { j: 0 };
    for (let i = 0; i < M.length; i++) {
      const loc = {}; for (const n of S.order) { const t = tr[n + '.quaternion']; if (t) loc[n] = { q: new THREE.Quaternion().fromArray(t.values, i * 4), p: S.bind[n].p }; }
      const W = S.fk(loc);
      if (prevW) for (const n of ['upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l']) { const d = W[n].q.angleTo(prevW[n].q) * 57.3; if (d > worst.j) worst = { j: Math.round(d), n, t: M[i].t.toFixed(2) }; }
      prevW = W;
    }
    const maxOf = k => Math.max(...M.map(m => m[k] || 0));
    out.push(`${clip}: worst bone step ${worst.j}° ${worst.n} at ${worst.t}s | max bend ${Math.round(maxOf('wristR') * 57.3)}° missR ${(maxOf('missR') * 100).toFixed(1)} missL ${(maxOf('missL') * 100).toFixed(1)} pulled ${(maxOf('pulled') * 100).toFixed(1)} weaponIn ${(maxOf('weaponIn') * 100).toFixed(1)}`);
    if (j.includes('+')) for (let i = 0; i < M.length; i += 3) { const m = M[i]; out.push(`   t ${m.t.toFixed(2)} bend ${Math.round(m.wristR * 57.3)} angF ${Math.round(m.angF)} swing ${m.swing} dirErr ${Math.round((m.dirErr||0)*57.3)}`); }
    for (const k of P.keys) { const m = M[Math.round(k.t / P.seconds * (M.length - 1))]; out.push(`   key ${k.t}: bend ${Math.round(m.wristR * 57.3)} missR ${(m.missR * 100).toFixed(1)} missL ${((m.missL || 0) * 100).toFixed(1)} pulled ${((m.pulled || 0) * 100).toFixed(1)} swing ${m.swing} dirErr ${Math.round((m.dirErr||0)*57.3)} in ${(m.weaponIn * 100).toFixed(1)} angF ${Math.round(m.angF)}`); }
  }
  return out.join('\n');
}, jobs));
await browser.close();
