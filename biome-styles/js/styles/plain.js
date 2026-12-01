// Plain — the biome as the kits draw it (the yardstick every other style is measured against).
import { drawScene, sceneTarget, GRADE_FRAG } from './common.js';

let mat = null;
export default {
  id: 'plain', label: 'Plain', cost: 'light', quality: 'medium',
  about: 'The biome exactly as the Biome Kit and Tree Kit draw it: painted surfaces, soft shadows, filmic light. The yardstick for the others.',
  suits: 'Any 3D game that wants the kits as they are — the default.',
  knobs: [],
  patch: () => null,
  frame(ctx) {
    const t = sceneTarget(ctx, { samples: 4 });
    drawScene(ctx, t);
    mat ||= ctx.P.pass(GRADE_FRAG, { uSat: { value: 1 } });
    ctx.P.from(t); ctx.P.draw(mat, null);
  },
};
