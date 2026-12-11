// Drive Kit R6 — how wide each Tree Kit trunk is drawn near the ground vs the post Realm Kit gave it (h × 0.022).
//   node drivekit/tools/trunk-fit.mjs
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { trunkRadiusAt, buildStoryTree } = await import('../../treekit/js/build.js');
const { SPECIES } = await import('../../treekit/js/species.js');
const rows = [];
for (const id of Object.keys(SPECIES)) {
  try {
    const t = buildStoryTree(id, { seed: 1, lod: 2 });
    const unit = t.scaleHeight || t.height || 10;
    const h = 20, s = h / unit, r = y => trunkRadiusAt(t.plan, y / s) * s;
    rows.push({ id, foot: +r(0.05).toFixed(2), knee: +r(0.5).toFixed(2), chest: +r(1.2).toFixed(2), post: +Math.max(0.25, h * 0.022).toFixed(2), perH: +(r(0.6) / h).toFixed(4) });
  } catch (e) { rows.push({ id, err: e.message.slice(0, 60) }); }
}
console.table(rows);
const ok = rows.filter(r => !r.err);
console.log('wider than the post at knee height by > 5 cm:', ok.filter(r => r.knee > r.post + 0.05).length, '/', ok.length,
  ' median radius/height at 0.6 m:', ok.map(r => r.perH).sort((a, b) => a - b)[ok.length >> 1]);
