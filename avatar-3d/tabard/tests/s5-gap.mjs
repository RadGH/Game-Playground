// S5 (2026-12-11, lead review: "back gear now visibly floats off the cape"): how far each piece of back gear stands off the
// cape under it, and how far it sinks into it, along its length, in motion.
// For each case of tests/s5-cases.json (or the file given) × clips, at two moments: the gear as a strip seen along the
// body's forward (js/worn-fit.js fitSlab, ten slices), the cape's cloth points (and a hood's rigid cowl) under each slice's
// footprint; per slice the distance from the gear's cape-facing side to the nearest cape point under it (+ = a gap the gear
// floats over, - = the cape is through the gear; a slice with no cape under it — past the cape's edge — is left out), over the gear's middle 70 % (its ends reach past the cape) and cape points
// from 15 cm behind its cape-facing side to 20 cm toward the body. Per case: the largest gap over slices that have cape under them (`gap`),
// the deepest sink (`sink`), both in mm, worst over the clips / moments; `median` = the middle slice's gap (how far the piece
// as a whole stands off: a straight piece over a curved back always has some gap at an end).
//   node avatar-3d/tabard/tests/s5-gap.mjs [cases.json] [clips] [port]     env: MODES=before,after (before = __tabardS5Off),
//                                                                             KNOBS=<json window switches>, OUT=<json file>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const [casesPath = join(T, 'tests', 's5-cases.json'), clipArg = 'idle,walk,run,sit', port = '8401'] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(casesPath, 'utf8')), clips = clipArg.split(',');
const MODES = (process.env.MODES || 'before,after').split(',');
const browser = await chromium.launch(); const errs = [], res = {};
for (const mode of MODES) {
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  page.on('pageerror', e => errs.push(e.message));
  if (mode === 'before') await page.addInitScript(() => { window.__tabardS5Off = 1; });
  if (process.env.KNOBS) await page.addInitScript(k => Object.assign(window, JSON.parse(k)), process.env.KNOBS);
  let body0 = null;
  for (const c of cases) {
    if (c.body !== body0) {
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${c.body}&set=bare&clip=idle`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
      await page.evaluate(() => { window.__tabard.__freeze = true; }); body0 = c.body;
    }
    const r = await page.evaluate(async ([c, clips]) => {
      const THREE = await import('three'), W = await import('/avatar-3d/tabard/js/worn-fit.js');
      const Tb = window.__tabard, a = Tb.actors[0], I = Tb.data.items.items, combo = c.combo || {};
      a.sheathe(false); await a.wearSet(combo.set || 'bare');
      const gear = combo.gear || '', sh = gear.startsWith('sheathe:') ? gear.slice(8) : null;
      await a.equip('offhand', !sh && gear ? gear : null); await a.equip('mainhand', sh);
      for (const s of ['head', 'shoulders', 'back']) if (s in combo) await a.equip(s, combo[s] || null);
      if (sh) a.sheathe(true);
      const gearIds = new Set(['mainhand', 'offhand'].flatMap(sl => { const it = I[a.worn[sl]]; return it ? [].concat(it.attach || []).concat(it.fal ? ['fal:' + it.fal] : []) : []; }));
      const out = {}, v0 = new THREE.Vector3();
      for (const clip of clips) {
        a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0); for (const cl of a.debugCloths()) cl.reset();
        for (const n of [90, 60])   // 1.5 s and 2.5 s in: the cloth has settled (at 40 frames a long cape is still falling)
        {
          for (let i = 0; i < n; i++) a.update(1 / 60);
          a.group.updateMatrixWorld(true);
          const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(a.group.getWorldQuaternion(new THREE.Quaternion()));
          const pts = []; for (const cl of a.debugCloths()) pts.push(...cl.points.p);
          a.group.traverse(o => { if (o.name?.includes('@') && o.parent?.isBone && I[a.worn.back] && [].concat(I[a.worn.back].attach || []).includes(o.name.split('@')[0])) pts.push(...W.rigidPointsWorld(o)); });
          a.group.traverse(h => {
            if (!h.name?.includes('@') || !h.parent?.isBone || !gearIds.has(h.name.split('@')[0]) || !/^(spine|pelvis)/.test(h.parent.name)) return;
            const M = h.matrixWorld, inv = M.clone().invert(), sc = M.getMaxScaleOnAxis();
            const sl = W.fitSlab(h, fw.clone().transformDirection(inv)); if (!sl) return;
            const A = sl.a.clone().applyMatrix4(M), d = sl.d.clone().transformDirection(M), u = sl.u.clone().transformDirection(M), sd = sl.side.clone().transformDirection(M), L = sl.L * sc;
            const near = new Array(sl.bins.length).fill(Infinity), v = new THREE.Vector3();
            for (let i = 0; i < pts.length; i += 3) {
              v.set(pts[i], pts[i + 1], pts[i + 2]).sub(A);
              const t = v.dot(d), dn = v.dot(u), s = v.dot(sd); if (t < 0.15 * L || t > 0.85 * L) continue;   // the gear's ends reach past the cape (a quiver's top over the shoulder, a sword's blade over the head)
              const k = Math.min(sl.bins.length - 1, Math.floor(t / L * sl.bins.length)), b = sl.bins[k];
              if (dn - b.T * sc < -0.15 || dn - b.T * sc > 0.2) continue;   // a cape point 15 cm behind it is flying, 20 cm toward the body is not under it
              if (s < b.lo * sc - 0.01 || s > b.hi * sc + 0.01) continue;
              near[k] = Math.min(near[k], dn - b.T * sc);   // the cape-facing side (T) to this cape point, toward the body
            }
            const has = near.filter(x => x < Infinity); if (!has.length) return;
            const key = h.name, e = out[key] ||= { gap: -Infinity, sink: Infinity, at: null, byClip: {} };
            e.byClip[clip] = Math.max(e.byClip[clip] ?? -Infinity, Math.round(Math.max(...has) * 1000));
            const med = [...has].sort((x, y) => x - y)[has.length >> 1]; e.med = Math.max(e.med ?? -Infinity, med); (e.medByClip ||= {})[clip] = Math.max(e.medByClip[clip] ?? -Infinity, Math.round(med * 1000));
            const g = Math.max(...has), sk = Math.min(...has);
            if (g > e.gap) { e.gap = g; e.at = `${clip}@${n}`; e.profile = near.map(x => x < Infinity ? Math.round(x * 1000) : null); }
            e.sink = Math.min(e.sink, sk);
          });
        }
      }
      return Object.fromEntries(Object.entries(out).map(([k, e]) => [k, { gapMm: Math.round(e.gap * 1000), sinkMm: Math.round(e.sink * 1000), at: e.at, profile: e.profile, byClip: e.byClip, medianMm: Math.round(e.med * 1000), medByClip: e.medByClip }]));
    }, [c, clips]);
    (res[c.name + '|' + c.body] ||= {})[mode] = r;
    console.log(mode.padEnd(6), (c.name + ' ' + c.body).padEnd(42), Object.values(r).map(x => `gap ${x.gapMm} mm (median slice ${x.medianMm}) sink ${x.sinkMm} mm (${x.at}) ${JSON.stringify(x.byClip)} median ${JSON.stringify(x.medByClip)}`).join(' | '));
  }
  await page.close();
}
writeFileSync(process.env.OUT || join(T, 'build', 's5_gap.json'), JSON.stringify({ _doc: 'tests/s5-gap.mjs: per case, per piece of back gear: gapMm = the largest distance from the gear\'s cape-facing side to the cape under it (worst slice, worst moment), sinkMm = the deepest the cape goes into it (negative)', clips, res }, null, 1));
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
