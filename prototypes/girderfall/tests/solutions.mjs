// One way to finish every job, written the way a player would do it (which parts, which tools). The node test plays
// each of them through the real physics (tests/jobs.test.mjs): every job can be finished, none by doing nothing.
const low = (h, y = 2) => h[1] < y;

export const SOLUTIONS = {
  // a charge on the foot of every wall
  cottage(g) { const walls = g.parts('cottage', (pc, h) => pc.tag === 'wall' && h[1] < 1.6); const pick = [walls.find(w => w.home[2] < -1.9), walls.find(w => w.home[2] > 1.9), walls.find(w => w.home[0] > 2.3), walls.find(w => w.home[0] < -2.3)].filter(Boolean); for (const w of pick) g.place('charge', w); g.detonate(); },
  // two charges on one side of the foot: it topples that way
  chimney(g) { const foot = g.parts('stack', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.detonate(); },
  // cut the columns of the left half of the ground floor
  office(g) { for (const c of g.parts('office', (pc, h) => pc.tag === 'column' && low(h) && h[0] < 3).slice(0, 8)) g.place('cutter', c); g.detonate(); },
  // swing the ball into the depot, back and forth
  depot(g) {
    // aim the ball at the nearest column still standing, low down, and swing hard; again until it is down
    const crane = g.sim.state.cranes.get('crane');
    for (let i = 0; i < 14 && !g.verdict().won; i++) {
      const cols = g.parts('depot', (pc, h) => pc.tag === 'column' && h[1] < 6).map(pc => ({ pc, at: g.sim.pieceAt(pc.id).at })).filter(c => Math.hypot(c.at[0] - c.pc.home[0], c.at[1] - c.pc.home[1], c.at[2] - c.pc.home[2]) < 0.5);
      if (!cols.length) break;
      cols.sort((a, b) => Math.hypot(a.at[0] - crane.at[0], a.at[2] - crane.at[1]) - Math.hypot(b.at[0] - crane.at[0], b.at[2] - crane.at[1]));
      const t = cols[0].at, dx = crane.at[0] - t[0], dz = crane.at[1] - t[2];
      if (!g.swing('crane', [t[0], Math.max(2.2, t[1]), t[2]], t[0] < -3 ? [-1, 0, 0] : [0, 0, -1], 1)) break;
    }
  },
  // the first stack falls on the second, the second on the third
  stacks(g) { const foot = g.parts('s1', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.detonate(); },
  // cut the tall tower's columns on the side of the short one: it falls across it
  pair(g) { for (const c of g.parts('tall', (pc, h) => pc.tag === 'column' && low(h) && h[0] > -9)) g.place('cutter', c); g.detonate(); },
  // cut the columns on the side away from the house
  neighbour(g) { for (const c of g.parts('tower', (pc, h) => pc.tag === 'column' && low(h) && h[0] < 0)) g.place('cutter', c); g.detonate(); },
  // cut the tie: the weight swings through the kiln
  swing(g) { g.cut(g.ropeNamed('tie')); },
  // the chimney is felled away from the showroom, on to the mill; charges on the mill's walls and a blast inside do the rest
  mill(g) {
    const foot = g.parts('millstack', (pc, h) => h[1] < 1.3).sort((a, b) => a.home[0] - b.home[0]); g.place('charge', foot[0]);
    const w = g.parts('mill', (pc, h) => pc.tag === 'wall' && h[1] < 1.6);
    for (const p of [w.find(p => p.home[2] < -4 && p.home[0] < -6), w.find(p => p.home[2] > 4 && p.home[0] < -6), w.find(p => p.home[0] < -11.5), w.find(p => p.home[0] > -1.5)].filter(Boolean)) g.place('charge', p);
    const fl = g.parts('mill', (pc, h) => pc.tag === 'floor' && h[1] < 3.5); g.place('blast', fl[Math.floor(fl.length / 2)]);
    g.detonate();
  },
  // cut the columns on one face so it falls between its neighbours
  tower(g) { for (const c of g.parts('meridian', (pc, h) => pc.tag === 'column' && low(h) && h[2] > -1).slice(0, 6)) g.place('cutter', c); for (const c of g.parts('meridian', (pc, h) => pc.tag === 'column' && h[1] > 3.3 && h[1] < 5 && h[2] > 3).slice(0, 3)) g.place('cutter', c); g.detonate(); },
};
