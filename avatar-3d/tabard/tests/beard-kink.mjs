// O15 lead review: the swinging beard strands (forked, braided, long full) hang from the chin and rest on the chest with
// no sharp bend: the largest angle between two neighbouring segments of each beard chain and how far the tip leans
// forward / sideways of straight down, after settling in idle and through talk / attack / run (both bodies).
//   node avatar-3d/tabard/tests/beard-kink.mjs [bodies]
import { chromium } from 'playwright';
const [bodies = 'male,female'] = process.argv.slice(2);
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const beard of ['forked', 'braided', 'long_full']) {
    const r = await page.evaluate(async beard => {
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      await a.setLook({ ...(a.look || {}), facialHair: { id: beard } }); await a.layers.hair.ready;
      const H = a.layers.hair, out = {};
      for (const clip of ['idle', 'talk', 'attack', 'run']) {
        a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0); H.settle();
        let kink = 0, fwd = 0, side = 0;
        for (let f = 0; f < 150; f++) {
          a.update(1 / 60);
          if (f < 40 || f % 5) continue;
          const d = H._dyn(); if (!d) continue;
          const P = d.V.p, inv = a.bones.Head.matrixWorld.clone().invert();
          for (const ch of d.Ph.chains) if (ch.beard && !ch.sheet) {
            const pts = ch.ids.map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
            for (let i = 1; i + 1 < pts.length; i++) {
              const u = pts[i].map((x, k) => x - pts[i - 1][k]), v = pts[i + 1].map((x, k) => x - pts[i][k]);
              const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
              kink = Math.max(kink, Math.acos(Math.max(-1, Math.min(1, c))) * 57.3);
            }
            // the tip from the root in the body's own frame (spine_03): forward and sideways lean from straight down
            const sp = a.bones.spine_03.matrixWorld.elements, fz = [sp[8], sp[9], sp[10]], fx = [sp[0], sp[1], sp[2]], fy = [sp[4], sp[5], sp[6]];
            const L = (q, w) => q[0] * w[0] + q[1] * w[1] + q[2] * w[2], t = pts.at(-1).map((x, k) => x - pts[0][k]);
            const dn = -L(t, fy) / Math.hypot(...fy); void inv;
            fwd = Math.max(fwd, Math.atan2(Math.abs(L(t, fz) / Math.hypot(...fz)), Math.max(1e-6, dn)) * 57.3);
            side = Math.max(side, Math.atan2(Math.abs(L(t, fx) / Math.hypot(...fx)), Math.max(1e-6, dn)) * 57.3);
          }
        }
        out[clip] = { kink: Math.round(kink), lean: Math.round(fwd), side: Math.round(side) };
      }
      return out;
    }, beard);
    console.log(body, beard, JSON.stringify(r));
  }
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
