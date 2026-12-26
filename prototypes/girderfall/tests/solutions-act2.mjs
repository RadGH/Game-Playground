// Act 2's plans (R5), written the way a player would do them, like tests/solutions.mjs (which merges these): every job
// has one; a job with a machine on site has a machine plan (ACT2_MACHINE) and an explosives-only plan (ACT2_BLAST).
import { wallFeet, footCharges, still, low, lanes, towerFoot, fell, shearSpan, ballLanes } from './solutions.mjs';

const by = (axis, dir = 1) => (a, b) => (a.home[axis] - b.home[axis]) * dir;
const pick = (g, bid, test) => g.parts(bid, test);
/** The ball crane along lanes in z (a terrace facing it along x): from well short of the front (z = front) it stops,
 *  faces down the lane and swings. */
function ballLanesZ(g, id, xs, front, stops = 3, done = () => g.verdict().won) {
  for (const x of xs) {
    if (done()) return;
    g.driveTo(id, [x, front - 17], { near: 0.8, reverse: g.vstate(id).at[2] > front - 16, max: 20 }); g.face(id, [x, front + 40]);
    for (let i = 0; i < stops; i++) { if (done()) return; g.driveTo(id, [x, front - 10.4 + i * 4.4], { near: 0.5, max: 10 }); g.face(id, [x, front + 40]); g.vact(id, 'swing', { power: 1 }); }
  }
}
/** The excavator's tool on every part in the list still standing (shears or breaker as asked), `rounds` times over. */
function arm(g, id, list, { head = 'breaker', work = 0.6, rounds = 1, until = () => g.verdict().won, at = null } = {}) {
  const v = g.vstate(id); if (v.headKind !== head) g.vact(id, 'head');
  for (let k = 0; k < rounds; k++) for (const c of list().filter(c => still(g, c))) { if (until()) return; g.armTo(id, at ? at(c) : c.home, { work }); }
}
/** The Goliath's legs: the +z ones low, the -z ones high (it folds over towards +z). z0: the crane's middle. */
const gLegCut = (c, z0 = 0) => { const s = Math.sign(c.home[2] - z0), y = s > 0 ? 5 : 22; return [c.home[0], y, z0 + s * (9 - 7.5 * y / 30)]; };
const goal = (g, bid) => g.verdict().goals.find(x => x.building === bid)?.met;
/** Stack blocks at the foot of a tower inside a building (x range), on one side. */
const stackFoot = (g, bid, [x0, x1], n, axis = 0, dir = 1) => pick(g, bid, (pc, h) => pc.tag === 'block' && h[1] < 1.3 && h[0] > x0 && h[0] < x1).sort(by(axis, -dir)).slice(0, n);

export const ACT2_PLAIN = {
  // ---- Old Town
  'old-church'(g) { for (const b of stackFoot(g, 'church-tower', [-13, -7.5], 2)) g.place('charge', b); wallFeet(g, 'church-nave', 8); const fl = pick(g, 'church-nave', (pc, h) => pc.tag === 'floor' && h[1] < 4.5); g.place('blast', fl[Math.floor(fl.length / 2)]); g.detonate(); },
  'old-gate'(g) { for (const b of stackFoot(g, 'gate', [-6, -2], 2, 2, 1)) g.place('charge', b); for (const b of stackFoot(g, 'gate', [2, 6], 2, 2, 1)) g.place('charge', b); g.detonate(); },
  // ---- Shipyard
  'ship-dock'(g) { g.placeMany('cutter', pick(g, 'tower', (pc, h) => pc.tag === 'column' && low(h) && h[2] < 3)); g.detonate(); },
  // ---- Flyovers
  'fly-stays'(g) { for (const p of pick(g, 'pylon', (pc, h) => pc.tag === 'pylon')) g.place('charge', p, [p.home[0] + 0.9, 1.2, p.home[2]]); g.detonate(); },
  'fly-keep'(g) { for (const p of pick(g, 'piers', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.5, p.home[2] + 1.1]); g.place('charge', p, [p.home[0], 5.5, p.home[2] + 1.1]); } g.detonate(); },
  // ---- Quarry and Mine
  'mine-domino'(g) { const foot = pick(g, 't1', (pc, h) => h[1] < 1.3).sort(by(0, -1)); g.place('charge', foot[0]); g.detonate(); },
  // ---- Downtown
  'down-twins'(g) { fell(g, 'west', 0, 1); g.placeMany('cutter', pick(g, 'east', (pc, h) => pc.tag === 'column' && h[1] < 3.4 && h[0] > 14)); const core = pick(g, 'east', (pc, h) => pc.tag === 'core' && h[1] < 3.4)[0]; if (core) g.place('charge', core); g.detonate(); },
  'down-stilts'(g) { fell(g, 'stilts', 0, 1); g.detonate(); },
  'down-setback'(g) { fell(g, 'cake', 0, 1); g.detonate(); },
  'down-slab'(g) { fell(g, 'slab', 2, 1); g.detonate(); },
  'down-station'(g) { fell(g, 'tower', 0, -1); g.detonate(); },
  'down-supertall'(g) { fell(g, 'super', 2, 1); g.detonate(); },
  // ---- Night Strip
  'night-hotel'(g) { g.placeMany('cutter', pick(g, 'hotel', (pc, h) => pc.tag === 'column' && h[1] < 3.4)); g.placeMany('charge', pick(g, 'hotel', (pc, h) => pc.tag === 'column' && h[1] > 3.4 && h[1] < 6.8)); for (const c of pick(g, 'hotel', (pc, h) => pc.tag === 'core' && h[1] < 7)) g.place('charge', c); g.detonate(); },
  'night-sign'(g) { g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h) && h[2] > 0)); g.detonate(); },
};

export const ACT2_MACHINE = {
  'old-terrace'(g) { ballLanesZ(g, 'ball', [-13, -11, -7, -5], -4, 4, () => goal(g, 'h1') && goal(g, 'h2')); for (const b of ['h1', 'h2', 'h3', 'h4', 'h5']) if (!goal(g, b)) wallFeet(g, b, 6); g.detonate(); },
  'old-hall'(g) { arm(g, 'digger', () => pick(g, 'hall', (pc, h) => pc.tag === 'column').sort(by(0)), { head: 'shears', work: 0.5 }); },
  'old-party'(g) { arm(g, 'robot', () => pick(g, 'mid', (pc, h) => pc.tag === 'wall' && h[1] < 5 && h[2] < -3).sort(by(1)), { work: 0.8, rounds: 2 }); wallFeet(g, 'mid', 8); g.detonate(); },
  'old-square'(g) {
    ballLanesZ(g, 'ball', [-23, -17, -21, -19], -16, 3, () => goal(g, 's1') && goal(g, 's2'));
    for (const b of stackFoot(g, 'church-tower', [-43, -37], 3)) g.place('charge', b); wallFeet(g, 'church-nave', 8); { const fl = pick(g, 'church-nave', (pc, h) => pc.tag === 'floor' && h[1] < 4.5); g.place('blast', fl[Math.floor(fl.length / 2)]); } g.detonate(); g.wait(4);
    arm(g, 'digger', () => pick(g, 'hall', (pc, h) => pc.tag === 'column').sort(by(0, -1)), { head: 'shears', work: 0.5, until: () => goal(g, 'hall') });
    for (const b of ['n1', 'n2', 'n3']) if (!goal(g, b)) wallFeet(g, b, 5); g.detonate();
  },
  'ship-shed'(g) { arm(g, 'digger', () => pick(g, 'shed', (pc, h) => pc.tag === 'column').sort(by(2)), { head: 'shears', work: 0.5, at: c => [c.home[0], 2, c.home[2]] }); },
  'ship-goliath'(g) {
    // the high cuts are cutters (set first); the excavator's shears take the two low ones, and the cutters go off at once
    for (const l of pick(g, 'goliath', (pc, h) => pc.tag === 'leg' && h[2] < 0)) g.place('cutter', l, gLegCut(l));
    const low = pick(g, 'goliath', (pc, h) => pc.tag === 'leg' && h[2] > 0); g.armTo('digger', gLegCut(low[0])); if (g.vstate('digger').headKind !== 'shears') g.vact('digger', 'head'); g.armTo('digger', gLegCut(low[0]), { work: 0.3 }); g.armTo('digger', gLegCut(low[1]), { work: 0.3 }); g.detonate();
  },
  'ship-hull'(g) { arm(g, 'digger', () => pick(g, 'hull', (pc, h) => pc.tag === 'rib' && h[2] < -4.5 && h[1] > 5).sort(by(0)), { head: 'shears', work: 0.5, at: c => [c.home[0], 4.6, c.home[2]] }); arm(g, 'digger', () => pick(g, 'hull', pc => pc.tag === 'block'), { head: 'breaker', work: 1.2, rounds: 2 }); },
  'ship-store'(g) { arm(g, 'digger', () => pick(g, 'store', (pc, h) => pc.tag === 'column').sort(by(0)), { head: 'shears', work: 0.5, at: c => [c.home[0], 1.5, c.home[2]] }); wallFeet(g, 'store', 16); g.detonate(); },
  'ship-launch'(g) {
    for (const l of pick(g, 'goliath', (pc, h) => pc.tag === 'leg' && h[2] < 12)) g.place('cutter', l, gLegCut(l, 12));
    { const low = pick(g, 'goliath', (pc, h) => pc.tag === 'leg' && h[2] > 12); g.armTo('digger', gLegCut(low[0], 12)); if (g.vstate('digger').headKind !== 'shears') g.vact('digger', 'head'); g.armTo('digger', gLegCut(low[0], 12), { work: 0.3 }); g.armTo('digger', gLegCut(low[1], 12), { work: 0.3 }); g.detonate(); g.wait(4); }
    arm(g, 'digger', () => pick(g, 'hull', (pc, h) => pc.tag === 'rib' && h[2] < 12 - 4.5 && h[1] > 5).sort(by(0)), { head: 'shears', work: 0.5, at: c => [c.home[0], 4.6, c.home[2]], until: () => goal(g, 'hull') });
    arm(g, 'digger', () => pick(g, 'hull', pc => pc.tag === 'block'), { head: 'breaker', work: 1.2, rounds: 2, until: () => goal(g, 'hull') });
    arm(g, 'digger', () => pick(g, 'shed', (pc, h) => pc.tag === 'column').sort(by(2, -1)), { head: 'shears', work: 0.5, at: c => [c.home[0], 2, c.home[2]], until: () => goal(g, 'shed') });
  },
  'fly-slip'(g) { arm(g, 'digger', () => pick(g, 'piers', (pc, h) => pc.tag === 'pier').sort(by(0)), { work: 1.2, rounds: 3, at: c => [c.home[0], 2, c.home[2] - 1] }); },
    'fly-toll'(g) { lanes(g, 'dozer', [[-26, 0, 22, 0], [-26, 0.8, 22, 0.8], [-26, -0.6, 22, -0.6]]); arm(g, 'digger', () => pick(g, 'canopy', (pc, h) => pc.tag === 'column').sort(by(0)), { work: 1.5, rounds: 3, until: () => goal(g, 'canopy') }); },
  'fly-junction'(g) {
    arm(g, 'digger', () => pick(g, 'pn', (pc, h) => pc.tag === 'pier').sort(by(2)), { work: 3, rounds: 2, at: c => [c.home[0] - 1, 1.6, c.home[2]], until: () => goal(g, 'dn') });
    for (const p of pick(g, 'pe', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.2, p.home[2]]); g.place('charge', p, [p.home[0], 5, p.home[2]]); } g.detonate(); g.wait(6);
    truckClear(g, 'truck', 'road', [-42, -34, -34, 34]);
  },
  'mine-head'(g) { g.place('cutter', pick(g, 'head', pc => pc.tag === 'leg')[0], [-9.6, 2, 0]); arm(g, 'digger', () => pick(g, 'head', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[0] > 0), { head: 'shears', work: 0.5 }); g.detonate(); },
  'mine-bins'(g) { arm(g, 'digger', () => pick(g, 'bins', (pc, h) => pc.tag === 'column' && low(h, 3) && h[2] < 0).sort(by(0)), { head: 'shears', work: 0.5 }); },
  'mine-conveyor'(g) {
    arm(g, 'digger', () => pick(g, 'belt', (pc, h) => pc.tag === 'column' && pc.storey === 0).sort(by(0)), { head: 'shears', work: 0.5, until: () => goal(g, 'belt') });
    arm(g, 'digger', () => pick(g, 'plant', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 3, until: () => goal(g, 'plant') });
  },
  'mine-crusher'(g) { arm(g, 'digger', () => pick(g, 'crusher', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 3 }); },
  'mine-pit'(g) {
    arm(g, 'digger', () => pick(g, 'head', (pc, h) => (pc.tag === 'column' && pc.storey === 0 && h[0] > -24) || pc.tag === 'leg'), { head: 'shears', work: 0.5, at: c => (c.tag === 'leg' ? [-33.6, 2, 10] : c.home), until: () => goal(g, 'head') });
    arm(g, 'digger', () => pick(g, 'bins', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[2] > 14), { head: 'shears', work: 0.5, until: () => goal(g, 'bins') });
    arm(g, 'digger', () => pick(g, 'belt', (pc, h) => pc.tag === 'column' && pc.storey === 0), { head: 'shears', work: 0.5, until: () => goal(g, 'belt') });
    lanes(g, 'dozer', [[-56, 10, -36, 10], [-56, 12, -36, 12], [-56, 14, -36, 14]]);
    truckClear(g, 'truck', 'road', [-50, -4, 40, 2]);
  },
  'night-motel'(g) { arm(g, 'digger', () => pick(g, 'motel', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 2, until: () => goal(g, 'motel') }); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-casino'(g) { arm(g, 'digger', () => pick(g, 'casino', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { head: 'shears', work: 0.5, until: () => goal(g, 'casino') }); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-garage'(g) { arm(g, 'digger', () => pick(g, 'garage', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 3, until: () => goal(g, 'garage') }); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-strip'(g) {
    fell(g, 'hotel', 2, -1); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h) && h[0] < -34)); g.detonate(); g.wait(6);
    arm(g, 'digger', () => pick(g, 'motel', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 2, until: () => goal(g, 'motel') });
    arm(g, 'digger', () => pick(g, 'garage', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { work: 1, rounds: 3, until: () => goal(g, 'garage') });
    arm(g, 'digger2', () => pick(g, 'casino', (pc, h) => pc.tag === 'column' && low(h, 3)).sort(by(0)), { head: 'shears', work: 0.5, until: () => goal(g, 'casino') });
  },
};

export const ACT2_BLAST = {
  'old-terrace'(g) { for (const b of ['h1', 'h2', 'h3', 'h4', 'h5']) wallFeet(g, b, 6); g.detonate(); },
  'old-hall'(g) { g.placeMany('charge', pick(g, 'hall', (pc, h) => pc.tag === 'column' && h[2] < 1).slice(0, 12)); g.detonate(); },
  'old-party'(g) { const w = pick(g, 'mid', (pc, h) => pc.tag === 'wall' && pc.size[1] > 1.2 && Math.abs(h[2]) > 3.5).sort(by(1)); for (const p of w.slice(0, 12)) g.place('charge', p); g.detonate(); },
  'old-square'(g) { for (const b of stackFoot(g, 'church-tower', [-43, -37], 3)) g.place('charge', b); wallFeet(g, 'church-nave', 8); { const fl = pick(g, 'church-nave', (pc, h) => pc.tag === 'floor' && h[1] < 4.5); g.place('blast', fl[Math.floor(fl.length / 2)]); } g.placeMany('charge', pick(g, 'hall', (pc, h) => pc.tag === 'column' && h[2] < 0)); for (const b of ['n1', 'n2', 'n3', 's1', 's2']) wallFeet(g, b, 6); g.detonate(); },
  'ship-shed'(g) { g.placeMany('cutter', pick(g, 'shed', (pc, h) => pc.tag === 'column' && h[2] < 0)); g.placeMany('cutter', pick(g, 'shed', (pc, h) => pc.tag === 'column' && h[2] > 0).slice(0, 6)); g.detonate(); },
  'ship-goliath'(g) { for (const l of pick(g, 'goliath', (pc, h) => pc.tag === 'leg')) g.place('cutter', l, gLegCut(l)); g.detonate(); },
  'ship-hull'(g) { g.placeMany('cutter', pick(g, 'hull', (pc, h) => pc.tag === 'rib' && h[2] < -4.5 && h[1] > 5).map(c => ({ id: c.id, at: [c.home[0], 4.6, c.home[2]] }))); for (const b of pick(g, 'hull', (pc, h) => pc.tag === 'block').slice(0, 6)) g.place('charge', b); g.detonate(); },
  'ship-store'(g) { g.floor('cutter', pick(g, 'store', (pc, h) => pc.tag === 'column' && low(h))[0]); wallFeet(g, 'store', 22); g.detonate(); },
  'ship-launch'(g) { g.placeMany('cutter', pick(g, 'shed', (pc, h) => pc.tag === 'column')); for (const l of pick(g, 'goliath', (pc, h) => pc.tag === 'leg')) g.place('cutter', l, gLegCut(l, 12)); g.placeMany('cutter', pick(g, 'hull', (pc, h) => pc.tag === 'rib' && h[2] < 12 - 4.5 && h[1] > 5).map(c => ({ id: c.id, at: [c.home[0], 4.6, c.home[2]] }))); for (const b of pick(g, 'hull', (pc, h) => pc.tag === 'block').slice(0, 5)) g.place('charge', b); g.detonate(); },
  'fly-slip'(g) { for (const p of pick(g, 'piers', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.2, p.home[2]]); g.place('charge', p, [p.home[0], 4, p.home[2]]); } g.detonate(); },
  PLAIN_FLY_DOUBLE(g) { for (const p of pick(g, 'piers', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.2, p.home[2]]); if (p.size[1] > 8) g.place('charge', p, [p.home[0], 9, p.home[2]]); } g.detonate(); },
  'fly-toll'(g) { g.floor('charge', pick(g, 'canopy', (pc, h) => pc.tag === 'column')[0]); for (const b of ['b1', 'b2', 'b3', 'b4', 'b5']) wallFeet(g, b, 2); g.detonate(); },
  'fly-junction'(g) { for (const p of pick(g, 'pe', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.2, p.home[2]]); g.place('charge', p, [p.home[0], 5, p.home[2]]); } for (const p of pick(g, 'pn', (pc, h) => pc.tag === 'pier')) { g.place('charge', p, [p.home[0], 1.2, p.home[2]]); g.place('charge', p, [p.home[0], 3.5, p.home[2]]); } g.detonate(); },
  'mine-head'(g) { g.placeMany('cutter', pick(g, 'head', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[0] > 0)); const leg = pick(g, 'head', pc => pc.tag === 'leg')[0]; g.place('cutter', leg, [-9.6, 2, 0]); g.detonate(); },
  'mine-bins'(g) { g.placeMany('cutter', pick(g, 'bins', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[2] < 0)); g.detonate(); },
  'mine-conveyor'(g) { g.placeMany('cutter', pick(g, 'belt', (pc, h) => pc.tag === 'column' && pc.storey === 0)); g.floor('charge', pick(g, 'plant', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.detonate(); },
  'mine-crusher'(g) { g.floor('charge', pick(g, 'crusher', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.detonate(); },
  'mine-pit'(g) { g.placeMany('cutter', pick(g, 'head', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[0] > -24)); g.place('cutter', pick(g, 'head', pc => pc.tag === 'leg')[0], [-33.6, 2, 10]); g.placeMany('cutter', pick(g, 'bins', (pc, h) => pc.tag === 'column' && pc.storey === 0 && h[2] > 14)); g.placeMany('cutter', pick(g, 'belt', (pc, h) => pc.tag === 'column' && pc.storey === 0)); wallFeet(g, 'wind', 6); g.detonate(); },
  'night-motel'(g) { g.floor('charge', pick(g, 'motel', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); wallFeet(g, 'motel', 14); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-casino'(g) { g.floor('cutter', pick(g, 'casino', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-garage'(g) { g.floor('charge', pick(g, 'garage', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'night-strip'(g) { fell(g, 'hotel', 2, -1); g.floor('cutter', pick(g, 'casino', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.floor('charge', pick(g, 'motel', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.floor('charge', pick(g, 'garage', (pc, h) => pc.tag === 'column' && low(h, 3))[0]); g.placeMany('cutter', pick(g, 'sign', (pc, h) => pc.tag === 'column' && low(h) && h[0] < -34)); g.detonate(); },
};

/** The dump truck takes the rubble off a zone [x0, z0, x1, z1], from the near end along it. */
function truckClear(g, id, zone, [x0, z0, x1, z1]) {
  for (let i = 0; i < 14 && !goal(g, zone); i++) {
    const rubble = []; for (const pc of g.sim.state.pieces.values()) { if (pc.kind !== 'chunk') continue; const p = g.sim.pieceAt(pc.id).at; if (p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1 && p[1] < 6) rubble.push(p); }
    if (!rubble.length) break;
    const t = g.vstate(id).at; rubble.sort((a, b) => Math.hypot(a[0] - t[0], a[2] - t[2]) - Math.hypot(b[0] - t[0], b[2] - t[2]));
    const p = rubble[0], d = Math.hypot(p[0] - t[0], p[2] - t[2]) || 1;
    g.driveTo(id, [p[0] - (p[0] - t[0]) / d * 6.5, p[2] - (p[2] - t[2]) / d * 6.5], { near: 1.5, max: 16 }); g.face(id, [p[0], p[2]]); g.vact(id, 'load'); g.wait(0.4);
  }
}
// (Double Deck has no machine on site since R5's tuning: its charges plan is the plain plan)
ACT2_PLAIN['fly-double'] = ACT2_BLAST.PLAIN_FLY_DOUBLE; delete ACT2_BLAST.PLAIN_FLY_DOUBLE;
