// R8 probe snippet (run by r7-probe.mjs): the city car parked under trees — with the cut off, then on.
//   node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r8-trees.mjs [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r8'); mkdirSync(OUT, { recursive: true });
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  // road tiles with woods to the camera's side: the camera sits behind the car, so drive AWAY from the trees
  const spots = await h.ev(() => {
    const M = window.gameEye.app.mirror, N = 256, out = [];
    for (let z = 3; z < N - 3; z++) for (let x = 3; x < N - 3; x++) {
      const i = z * N + x; if (M.world.water[i] || M.bld[i] >= 0 || M.trees[i] >= 2 || (!M.road[i] && (x + z) % 3)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let n = 0; for (let k = 1; k <= 2; k++) for (let s = -1; s <= 1; s++) { const j = (z + dz * k + (dx ? s : 0)) * N + x + dx * k + (dz ? s : 0); if (!M.road[j] && M.bld[j] < 0 && M.trees[j] >= 2) n += M.trees[j]; }
        if (n >= (M.road[i] ? 5 : 12)) out.push({ x: x + 0.5, z: z + 0.5, yaw: Math.atan2(-dx, -dz), n, road: M.road[i] ? 1 : 0 });
      }
    }
    out.sort((a, b) => (b.road - a.road) || b.n - a.n); return [out[0], out.find(o => !o.road), out.filter(o => !o.road)[40]].filter(Boolean);
  });
  console.log('spots', JSON.stringify(spots));
  let k = 0;
  for (const s of spots) {
    k++;
    await h.ev(async (s) => { const a = window.gameEye.app; a.settings.daynight = 'day'; a.view.rig.tx = s.x; a.view.rig.tz = s.z; a.view.place(); await a.drive.start({ free: 'car' }); a.drive.vehicle.place(a.drive.world, s.x, s.z, s.yaw); }, s);
    await h.wait(2500);
    const real = await h.ev(() => window.gameEye.app.trees.clearing);
    await h.ev(() => { const t = window.gameEye.app.trees; t._set = t.setClear; t.setClear = () => {}; t._set(); });
    await h.wait(400);
    await page.screenshot({ path: join(OUT, `trees-${tag}-${k}-before.png`) });
    await h.ev(() => { const t = window.gameEye.app.trees; t.setClear = t._set; });
    await h.wait(400);
    await page.screenshot({ path: join(OUT, `trees-${tag}-${k}-after.png`) });
    console.log('spot', k, 'clearing', real);
    await h.ev(() => window.gameEye.app.drive.exit());
    await h.wait(1200);
  }
};
