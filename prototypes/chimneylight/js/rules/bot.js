// Chimneylight — a simple pilot. It flies above whatever is ahead, steps round owls, and lets a gift go when the aim
// line ends in a chimney that still wants one. The title screen's sleigh is flown by it, and the tests use it to
// prove every village can be finished with three stars (and cannot be finished by doing nothing).
import { surfaceAt } from './village.js';
import { predict } from './sim.js';

export function createBot({ skill = 1 } = {}) {
  let n = 0;
  return function pilot(run, T) {
    const s = run.sleigh, plan = run.plan;
    // height: clear of every roof and pine in the next stretch
    let top = 0;
    for (let dx = -24; dx <= 72; dx += 4) top = Math.max(top, surfaceAt(plan, s.x + dx));
    for (const o of plan.obstacles) if (o.x + o.w / 2 > s.x - 26 && o.x - o.w / 2 < s.x + 74) top = Math.max(top, o.h);
    let want = Math.min(T.maxH, Math.max(top + 17, 82));
    for (const o of run.owls) {
      if (!o.awake || o.hit || o.x < s.x - 16 || o.x > s.x + 90) continue;
      if (Math.abs(o.h - want) < 24) want = o.h + 26 <= T.maxH ? o.h + 26 : Math.max(top + 14, o.h - 26);
    }
    const gap = want - s.th, move = Math.abs(gap) < 1.5 ? 0 : Math.max(-1, Math.min(1, gap / 6));
    // gifts
    let drop = null;
    if (s.cool <= 0) {
      const p = predict(run, T, 400);
      if (p.hit?.type === 'chimney') {
        const b = plan.buildings[p.hit.i];
        const flying = run.gifts.some(g => Math.abs(g.x - b.chim.x) < 40);            // one already on its way there
        if (b.kind === 'house' && !run.delivered[p.hit.i] && !flying && Math.abs(p.hit.dx) <= 3.2 / skill) drop = b.want || ['red', 'green', 'gold'][n++ % 3];
      }
    }
    return { move, dy: 0, drop };
  };
}
