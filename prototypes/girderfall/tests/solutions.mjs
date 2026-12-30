// One way to finish every job, written the way a player would do it (which parts, which tools). The node test plays
// each of them through the real physics (tests/jobs-suite.mjs): every job can be finished, none by doing nothing.
import { VEHICLES_ON } from '../js/rules/vehicles.js';
import { ACT2_PLAIN, ACT2_MACHINE, ACT2_BLAST } from './solutions-act2.mjs';      // R5: Act 2's plans
const low = (h, y = 2) => h[1] < y;

export const SOLUTIONS = {
  // ---- R7: glass
  glasstower(g) { for (const c of g.parts('glass', (pc, h) => pc.tag === 'column' && low(h) && h[0] > 3)) g.place('charge', c); g.detonate(); },
  glassrow(g) { for (const c of g.parts('g1', (pc, h) => pc.tag === 'column' && low(h))) if (c.home[0] > -13) g.place('charge', c); g.detonate(); },
  'glass-hothouse'(g) { for (const b of ['h1', 'h2']) for (const c of g.parts(b, pc => pc.tag === 'column').sort((a, b2) => a.home[0] - b2.home[0])) if (g.kit.can('cannon').ok && still(g, c) && !g.verdict().goals.find(x => x.building === b).met) g.fire([c.home[0], 1.6, c.home[2]], [0, 0, b === 'h1' ? -1 : 1]); },
  'glass-atrium'(g) { g.parts('atrium', (pc, h) => pc.tag === 'column' && low(h) && Math.abs(h[2]) < 5 && Math.abs(h[0]) < 7).forEach((c, i) => { if (i % 2 === 0) g.place('blast', c); }); g.detonate(); },
  'glass-swing'(g) { ballDown(g, 'crane', 'block'); },
  'glass-keep'(g) { for (const c of g.parts('tall', (pc, h) => pc.tag === 'column' && low(h) && h[0] < 0)) g.place('charge', c); g.detonate(); },
  'glass-needle'(g) { for (const c of g.parts('needle', (pc, h) => pc.tag === 'column' && low(h)).sort((a, b) => b.home[0] - a.home[0])) if (g.kit.can('cannon').ok && !g.verdict().won && still(g, c)) g.fire([c.home[0], 1.5, c.home[2]], [0, 0, Math.sign(c.home[2])]); },
  'glass-crown'(g) { fell(g, 'crown', 0, 1); for (const b of ['east', 'west']) for (const c of g.parts(b, (pc, h) => pc.tag === 'column' && low(h) && h[2] > -1)) g.place('charge', c); g.detonate(); },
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

  // ================= chapters 2 to 6 (R1) =================
  // ---- Docklands
  'dock-silos'(g) { for (const b of ['silo1', 'silo2', 'silo3']) footCharges(g, b, 5); g.detonate(); },
  'dock-gantry'(g) { g.placeMany('cutter', g.parts('gantry', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  // ---- Rail Yards
  'yard-box'(g) { const foot = g.parts('stack', (pc, h) => h[1] < 1.3).sort((a, b) => a.home[0] - b.home[0]); g.place('charge', foot[0]); g.detonate(); },
  // ---- Stadium Quarter
  'stad-masts'(g) { for (const b of ['mast1', 'mast2', 'mast3', 'mast4']) for (const c of g.parts(b, (pc, h) => pc.tag === 'column' && low(h) && h[2] > 0)) g.place('cutter', c); g.detonate(); },
  'stad-gap'(g) { for (const c of g.parts('press', (pc, h) => pc.tag === 'column' && low(h) && h[2] > 0)) g.place('cutter', c); g.detonate(); },
  // ---- Power Station
  'power-cooling'(g) { footCharges(g, 'cooling', 6); g.detonate(); },
  'power-pair'(g) { footCharges(g, 'tower1', 5); footCharges(g, 'tower2', 5); g.detonate(); },
  'power-four'(g) { for (const b of ['s1', 's3']) { const foot = g.parts(b, (pc, h) => h[1] < 1.3).sort((a, b2) => b2.home[0] - a.home[0]); g.place('charge', foot[0]); } g.detonate(); },
  // ---- Skyline
  'sky-harbour'(g) { fell(g, 'harbour', 0, 1); g.detonate(); },
  'sky-sisters'(g) { fell(g, 'north', 0, 1); fell(g, 'south', 0, -1); g.detonate(); },
  'sky-needle'(g) { fell(g, 'needle', 2, 1); g.detonate(); },
  'sky-crown'(g) { fell(g, 'crown', 2, 1); g.detonate(); },
  'sky-fall'(g) { for (const b of ['grand', 'second', 'third', 'fourth']) fell(g, b, 0, 1); g.detonate(); },
};

// The machine versions of the jobs above (and the jobs only a machine can do). Played instead of the plain ones once
// the machines are switched on (rules/vehicles.js VEHICLES_ON); kept here for that stage.
export const MACHINE_SOLUTIONS = {
  // the Customs House: shears on the ground columns of the quay side, end to end; the breaker on
  // the foot of the clock tower, on the quay side
  'dock-shed'(g) {
    g.vact('digger', 'head');
    for (const c of g.parts('customs', (pc, h) => pc.tag === 'column' && low(h, 3) && h[2] < -1).sort((a, b) => a.home[0] - b.home[0])) if (still(g, c)) g.armTo('digger', c.home, { work: 0.5 });
    g.vact('digger', 'head'); g.wait(4);
    for (let i = 0; i < 12 && !g.verdict().goals[1].met; i++) { const b = g.parts('clock', (pc, h) => h[1] < 2.5 && h[2] < -0.5).filter(p => still(g, p))[0]; if (!b) break; g.armTo('digger', b.home, { work: 0.8 }); }
  },
  'dock-row'(g) { lanes(g, 'dozer', [[-30, -1.6, 26, -1.6], [-30, 1.6, 26, 1.6], [-30, 0, 26, 0]]); for (const b of ['a', 'b', 'c']) { if (g.verdict().goals.find(x => x.building === b).met) continue; const w = g.parts(b, (pc, h) => pc.tag === 'wall' && h[1] < 2.4).filter(p => still(g, p)), mid = w.reduce((k, p) => k + p.home[0], 0) / (w.length || 1); for (const p of [w.find(p => p.home[2] < -3.5), w.find(p => p.home[2] > 3.5), w.find(p => p.home[0] > mid + 3.5), w.find(p => p.home[0] < mid - 3.5)].filter(Boolean)) if (g.kit.can('charge').ok) g.place('charge', p); } g.detonate(); },
  'dock-quay'(g) {
    const foot = g.parts('stack', (pc, h) => h[1] < 1.3).sort((a, b) => a.home[2] - b.home[2]); g.place('charge', foot[0]); g.detonate(); g.wait(9);
    // the truck works along the road, loading what lies in front of it; the bulldozer pushes the rest off the far kerb
    for (let i = 0; i < 7; i++) { if (g.verdict().goals[2].met) break; const r = rubbleIn(g, [-26, -9, 26, -1]).map(p => p[0]).sort((a, b) => a - b); if (!r.length) break; const x = r[Math.floor(r.length * [0.5, 0.2, 0.8, 0.35, 0.65, 0.1, 0.9][i])]; g.driveTo('dozer', [x, 1], { near: 1, max: 20 }); g.face('dozer', [x, -30]); g.driveTo('dozer', [x, -15], { near: 1.5, max: 14 }); g.driveTo('dozer', [x, -4], { near: 1.5, max: 10, reverse: true }); }
    // the truck takes what is still on the road
    for (let i = 0; i < 6 && !g.verdict().goals[2].met; i++) { const p = rubbleIn(g, [-26, -9, 26, -1])[0]; if (!p) break; const t = g.vstate('truck').at, s = Math.sign(p[0] - t[0]) || 1; g.driveTo('truck', [p[0] - 6.5 * s, p[2]], { near: 1.5, max: 14 }); g.face('truck', [p[0], p[2]]); g.vact('truck', 'load'); g.wait(0.5); }
  },
  'yard-works'(g) { for (const c of g.parts('works', (pc, h) => pc.tag === 'column' && h[1] < 3 && h[0] < 8)) g.armTo('digger', c.home, { work: 1 }); g.wait(3); for (const c of g.parts('works', (pc, h) => pc.tag === 'column' && h[1] < 3).filter(c => still(g, c))) g.armTo('digger', c.home, { work: 1 }); },
  'yard-water'(g) { g.vact('digger', 'head'); for (const c of g.parts('tank', (pc, h) => pc.tag === 'column' && low(h) && h[0] < 0)) g.armTo('digger', c.home, { work: 0.5 }); },
  'yard-shed'(g) {
    g.vact('digger', 'head'); for (const c of g.parts('shed', (pc, h) => pc.tag === 'column' && low(h)).sort((a, b) => a.home[0] - b.home[0])) g.armTo('digger', c.home, { work: 0.5 });
    g.vact('digger', 'head'); g.wait(2);
    for (let i = 0; i < 30 && !g.verdict().won; i++) { const w = g.parts('shed', pc => pc.tag === 'wall').filter(p => still(g, p)).sort((a, b) => a.home[0] - b.home[0])[0]; if (!w) break; g.armTo('digger', w.home, { work: 0.6 }); }
  },
  // R3, the big stand: round the back with the excavator, the shears low on the west pylon's two legs on the stand's side
  // (it falls on to the roof), the tall columns west to east (back row, then the front row between them): the roof folds
  // forward on to the terraces and the upper tier goes with it; last the east pylon
  'stad-stand'(g) {
    const cut = list => { for (const c of list) if (still(g, c)) g.armTo('digger', [c.home[0], 2.2, c.home[2]], { work: 0.5 }); };
    g.vact('digger', 'head'); cut(pylonLegs(g, 'west')); cut(standColumns(g, 8.6)); cut(standColumns(g, 5.6)); cut(pylonLegs(g, 'east'));
  },
  'stad-hall'(g) {
    // three lanes across the front; in each: the boom's end over the front wall, the middle, the back wall
    for (const z of [-2.3, 2.3, 0]) { g.driveTo('ball', [-19, z], { near: 0.8, reverse: g.vstate('ball').at[0] > -18, max: 20 }); g.face('ball', [20, z]); for (const x of [-12.4, -8, -3.6]) { if (g.verdict().won) return; g.driveTo('ball', [x, z], { near: 0.5, max: 10 }); g.face('ball', [30, z]); g.vact('ball', 'swing', { power: 1 }); } }
  },
  // ---- Machine Yard (R1 stage 5): plain destruction, the machines only
  'mach-sheds'(g) { lanes(g, 'dozer', [[-30, -1.6, 26, -1.6], [-30, 1.6, 26, 1.6], [-30, 0, 26, 0], [-30, -3, 26, -3], [-30, 3, 26, 3]]); },
  'mach-depot'(g) { for (let k = 0; k < 3 && !g.verdict().won; k++) for (const c of g.parts('depot', (pc, h) => pc.tag === 'column' && h[1] < 3).filter(c => still(g, c)).sort((a, b) => a.home[0] - b.home[0] || a.home[2] - b.home[2])) { if (g.verdict().won) return; g.armTo('digger', c.home, { work: 1 }); } },
  'mach-deck'(g) {
    for (let k = 0; k < 2 && !g.verdict().won; k++) for (const c of g.parts('deck', (pc, h) => pc.tag === 'column' && low(h)).filter(c => still(g, c)).sort((a, b) => b.home[2] - a.home[2] || a.home[0] - b.home[0])) {
      if (g.verdict().won || !still(g, c)) continue; const side = c.home[2] >= 0 ? 1 : -1; g.driveTo('robot', [c.home[0], c.home[2] + side * 3.4], { near: 0.8, max: 14 }); g.armTo('robot', [c.home[0], 1.1, c.home[2]], { work: 0.7, max: 6 });
    }
  },
  'mach-mill'(g) { ballLanes(g, 'ball', [-3, 3, 0, -1.5, 1.5], -2, 4); },
  // R3: the bulldozer (low brick kiosks are bulldozer work; the dump truck is for rubble) along the road, three lanes
  'mach-gate'(g) { lanes(g, 'dozer', [[-30, 0, 26, 0], [-30, -1.2, 26, -1.2], [-30, 1.2, 26, 1.2]]); },
  'mach-fleet'(g) {
    // the ball crane first (its lanes run past where the bulldozer leaves the store's rubble), then the excavator, then the bulldozer
    ballLanes(g, 'ball', [10, 13, 11.5, 9, 14, 11.5, 10], 10, 4, () => g.verdict().goals[2].met);
    for (let k = 0; k < 2 && !g.verdict().goals[0].met; k++) for (const c of g.parts('works', (pc, h) => pc.tag === 'column' && h[1] < 3).filter(c => still(g, c)).sort((a, b) => a.home[0] - b.home[0])) { if (g.verdict().goals[0].met) break; g.armTo('digger', c.home, { work: 1 }); }
    lanes(g, 'dozer', [[-34, 10, -10, 10], [-34, 14, -10, 14], [-34, 12, -10, 12]]);
  },

  // ---- R2: machine plans for the jobs that were won with explosives before (the crane jobs keep their crane plans)
  'dock-cold'(g) { ballDown(g, 'crane', 'store', { swings: 16, y: 6.5 }); },
  'power-boiler'(g) { const foot = g.parts('flue', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.detonate(); ballDown(g, 'crane', 'boiler', { swings: 22, y: 7 }); },
  // the shears through the middle panel of the span (chords, diagonals, posts): it folds in two between the piers
  'yard-bridge'(g) { g.vact('digger', 'head'); shearSpan(g, 'bridge', [0]); },
  'yard-viaduct'(g) { g.vact('digger', 'head'); shearSpan(g, 'deck', [-7.8, 7.9]); },
  // the excavator's breaker on the ground columns, nearest end first, until the decks come down
  'stad-park'(g) { for (let k = 0; k < 3 && !g.verdict().won; k++) for (const c of g.parts('park', (pc, h) => pc.tag === 'column' && low(h)).filter(c => still(g, c)).sort((a, b) => a.home[0] - b.home[0] || a.home[2] - b.home[2])) { if (g.verdict().won) return; g.armTo('digger', c.home, { work: 1 }); } },
  // the ball crane through the near side of the ring, three lanes; charges on the foot blocks still standing finish it
  'stad-arena'(g) { ballLanes(g, 'ball', [0, -5, 5], -7, 3); g.wait(3); for (const b of g.parts('arena', (pc, h) => h[1] < 1.5).filter(b => still(g, b))) if (g.kit.can('charge').ok) g.place('charge', b); g.detonate(); },
  // charges for the cooling tower and the stack, the excavator's shears for the switch house
  'power-off'(g) { footCharges(g, 'cooling', 5); const foot = g.parts('stack', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.detonate(); g.vact('digger', 'head'); for (let k = 0; k < 2 && !g.verdict().won; k++) for (const c of g.parts('switch', (pc, h) => pc.tag === 'column' && low(h)).filter(c => still(g, c)).sort((a, b) => a.home[2] - b.home[2] || a.home[0] - b.home[0])) { if (g.verdict().won) return; g.armTo('digger', c.home, { work: 0.5 }); } },

  'power-hall'(g) { g.vact('digger', 'head'); for (const c of g.parts('hall', (pc, h) => pc.tag === 'column' && low(h, 3)).sort((a, b) => a.home[0] - b.home[0])) g.armTo('digger', c.home, { work: 0.5 }); },
};
// R2 (owner: "add some equipment so you can still blow them up the regular way"): every job with a machine on its site
// can also be won with charges, cutters and blasts only, no driving. Each of these is the explosives-only plan; the
// tests play both ways (tests/jobs-suite.mjs) and tools/tune-pars.mjs sets the star lines from both.
export const BLAST_SOLUTIONS = {
  'dock-shed'(g) { g.placeMany('cutter', g.parts('customs', (pc, h) => pc.tag === 'column' && low(h, 3) && h[2] < 1)); towerFoot(g, 'clock', 2, -1); g.detonate(); },
  'dock-row'(g) { for (const b of ['a', 'b', 'c']) wallFeet(g, b, 6); g.detonate(); },
  'yard-works'(g) { g.floor('charge', g.parts('works', (pc, h) => pc.tag === 'column' && low(h))[0]); g.detonate(); },
  'yard-water'(g) { for (const c of g.parts('tank', (pc, h) => pc.tag === 'column' && low(h) && h[0] < 0)) g.place('cutter', c); g.detonate(); },
  'yard-shed'(g) { g.floor('cutter', g.parts('shed', (pc, h) => pc.tag === 'column' && low(h))[0]); wallFeet(g, 'shed', 6); g.detonate(); },
  // R3: cutters on the lower lengths of both rows of tall columns, and on each pylon's two legs on the stand's side
  'stad-stand'(g) { for (const z of [8.6, 5.6]) g.placeMany('cutter', standColumns(g, z)); for (const b of ['west', 'east']) g.placeMany('cutter', pylonLegs(g, b)); g.detonate(); },
  'stad-hall'(g) { wallFeet(g, 'hall', 6); g.detonate(); },
  'power-hall'(g) { g.placeMany('cutter', g.parts('hall', (pc, h) => pc.tag === 'column' && low(h, 3) && h[2] < 0)); g.detonate(); },
  // ---- R2: the jobs that had no charges at all, and the ones whose kit was a crane
  'dock-quay'(g) { towerFoot(g, 'stack', 2, 1, 0); g.detonate(); },
  'dock-cold'(g) { g.floor('charge', g.parts('store', (pc, h) => pc.tag === 'column' && low(h))[0]); g.detonate(); },
  'power-boiler'(g) { const foot = g.parts('flue', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.floor('charge', g.parts('boiler', (pc, h) => pc.tag === 'column' && low(h))[0]); g.detonate(); },
  'yard-bridge'(g) { for (const p of g.parts('piers', () => true)) { g.place('charge', p, [p.home[0], 1.5, p.home[2]]); g.place('charge', p, [p.home[0], 5.2, p.home[2]]); } g.detonate(); },
  'yard-viaduct'(g) { for (const p of g.parts('piers', () => true)) { g.place('charge', p, [p.home[0], 1.5, p.home[2]]); g.place('charge', p, [p.home[0], 6.5, p.home[2]]); } g.detonate(); },
  'stad-park'(g) { g.floor('charge', g.parts('park', (pc, h) => pc.tag === 'column' && low(h))[0]); g.detonate(); },
  'stad-arena'(g) { footCharges(g, 'arena', 16); g.detonate(); },
  'power-off'(g) { footCharges(g, 'cooling', 5); const foot = g.parts('stack', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0]); g.place('charge', foot[0]); g.floor('cutter', g.parts('switch', (pc, h) => pc.tag === 'column' && low(h))[0]); for (const c of g.parts('switch', (pc, h) => pc.tag === 'column' && h[1] > 3.3 && h[1] < 5).slice(0, 0)) g.place('cutter', c); g.detonate(); },
  'mach-sheds'(g) { for (const b of ['a', 'b', 'c']) wallFeet(g, b, 8); g.detonate(); },
  'mach-depot'(g) { g.floor('charge', g.parts('depot', (pc, h) => pc.tag === 'column' && low(h))[0]); g.detonate(); },
  'mach-deck'(g) { g.placeMany('charge', g.parts('deck', (pc, h) => pc.tag === 'column' && low(h))); g.detonate(); },
  'mach-mill'(g) { wallFeet(g, 'mill', 10); const fl = g.parts('mill', (pc, h) => pc.tag === 'floor' && h[1] < 3.5); g.place('blast', fl[Math.floor(fl.length / 2)]); g.detonate(); },
  'mach-gate'(g) { for (const b of ['k1', 'k2', 'k3']) wallFeet(g, b, 3); g.detonate(); },
  'mach-fleet'(g) { g.floor('charge', g.parts('works', (pc, h) => pc.tag === 'column' && low(h))[0]); wallFeet(g, 'store', 6); wallFeet(g, 'boiler', 8); g.detonate(); },
};
Object.assign(SOLUTIONS, ACT2_PLAIN); Object.assign(MACHINE_SOLUTIONS, ACT2_MACHINE); Object.assign(BLAST_SOLUTIONS, ACT2_BLAST);
if (VEHICLES_ON) Object.assign(SOLUTIONS, MACHINE_SOLUTIONS); else Object.assign(SOLUTIONS, BLAST_SOLUTIONS);

// ---- what a player does, as small moves
/** Is a part still where it was built? */
function still(g, pc) { const p = g.sim.pieceAt(pc.id); return !!p && Math.hypot(p.at[0] - pc.home[0], p.at[1] - pc.home[1], p.at[2] - pc.home[2]) < 0.5; }
/** The ball crane in lanes along x: from well short of the front wall (at x = front) it stops at points, faces down the lane and swings. */
function ballLanes(g, id, zs, front, stops = 3, done = () => g.verdict().won) {
  for (const z of zs) { if (done()) return; g.driveTo(id, [front - 17, z], { near: 0.8, reverse: g.vstate(id).at[0] > front - 16, max: 20 }); g.face(id, [front + 40, z]); for (let i = 0; i < stops; i++) { if (done()) return; g.driveTo(id, [front - 10.4 + i * 4.4, z], { near: 0.5, max: 10 }); g.face(id, [front + 40, z]); g.vact(id, 'swing', { power: 1 }); } }
}
/** Drive a machine up and down lanes [x0, z0, x1, z1]: forward along each, backed out again. */
function lanes(g, id, list) { for (const [x0, z0, x1, z1] of list) { if (g.verdict().won) return; g.driveTo(id, [x0, z0], { near: 1, reverse: true, max: 25 }); g.face(id, [x1, z1]); g.driveTo(id, [x1, z1], { near: 1.5, max: 25 }); } }
/** Charges on the foot of the walls of a house, spread round its sides (the long sides get more). */
function wallFeet(g, bid, n) {
  const w = g.parts(bid, pc => pc.tag === 'wall'), foot0 = Math.min(...w.map(p => p.home[1] - p.size[1] / 2)), low = w.filter(p => p.home[1] - p.size[1] / 2 < foot0 + 0.3), tall = low.filter(p => p.size[1] > 1.2), foot = tall.length ? tall : low, b = g.sim.state.buildings.get(bid).bounds;
  const side = p => { const d = [p.home[0] - b.min[0], b.max[0] - p.home[0], p.home[2] - b.min[2], b.max[2] - p.home[2]]; return d.indexOf(Math.min(...d)); };
  const by = [0, 1, 2, 3].map(s => foot.filter(p => side(p) === s).sort((p, q) => p.home[0] + p.home[2] - q.home[0] - q.home[2]));
  const k = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { const s = [0, 1, 2, 3].sort((p, q) => k[p] / (by[p].length || 0.01) - k[q] / (by[q].length || 0.01))[0]; k[s]++; }
  for (let s = 0; s < 4; s++) for (let i = 0; i < Math.min(k[s], by[s].length); i++) g.place('charge', by[s][Math.floor((i + 0.5) * by[s].length / k[s])]);
}
/** Charges on the foot of a round or square shell, on its +x side (it goes over that way). */
function footCharges(g, bid, n) { const all = g.parts(bid, pc => pc.tag === 'block'), y = Math.min(...all.map(p => p.home[1])), foot = all.filter(p => p.home[1] < y + 0.1).sort((a, b) => b.home[0] - a.home[0]); for (const p of foot.slice(0, n)) g.place('charge', p); }
/** The crane's ball, aimed at the nearest column still standing at about height y, until the building is down. */
function ballDown(g, craneId, bid, { swings = 14, y = 5 } = {}) {
  const crane = g.sim.state.cranes.get(craneId), goal = () => g.verdict().goals.find(x => x.building === bid);
  for (let i = 0; i < swings && !goal().met; i++) {
    const cols = g.parts(bid, (pc, h) => (pc.tag === 'column') && h[1] < y).filter(c => still(g, c));
    if (!cols.length) break;
    const b = g.sim.state.buildings.get(bid).bounds, d = c => Math.hypot(c.home[0] - crane.at[0], c.home[2] - crane.at[1]);
    cols.sort((a, c) => d(a) - d(c));
    const t = cols[i % Math.min(cols.length, 2)].home, n = t[0] - b.min[0] < 0.6 ? [-1, 0, 0] : t[2] - b.min[2] < 0.6 ? [0, 0, -1] : b.max[2] - t[2] < 0.6 ? [0, 0, 1] : [-1, 0, 0];
    if (!g.swing(craneId, [t[0], Math.max(2.2, t[1]), t[2]], n, 1)) break;
  }
}
/** North Stand (R3): the lower lengths of one row of tall columns, west to east; a pylon's two legs on the stand's side. */
function standColumns(g, z) { return g.parts('stand', (pc, h) => pc.tag === 'column' && h[1] < 7 && Math.abs(h[2] - z) < 0.3).sort((a, b) => a.home[0] - b.home[0]); }
function pylonLegs(g, bid) { return g.parts(bid, (pc, h) => pc.tag === 'column' && low(h) && h[2] < 9); }
/** Where rubble lies inside a box [x0, z0, x1, z1] on the ground. */
function rubbleIn(g, [x0, z0, x1, z1]) { const out = []; for (const pc of g.sim.state.pieces.values()) { if (pc.kind !== 'chunk') continue; const p = g.sim.pieceAt(pc.id).at; if (p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1 && p[1] < 6) out.push(p); } return out; }
/** The shears on every steel part of a truss span within 2.3 m of each x (not the cross beams). */
function shearSpan(g, bid, xs) { for (const x of xs) for (const c of g.parts(bid, (pc, h) => pc.m === 'steel' && Math.abs(h[0] - x) < 2.3 && pc.tag !== 'cross').sort((a, b) => a.home[2] - b.home[2] || a.home[1] - b.home[1])) if (still(g, c) && !g.verdict().won) g.armTo('digger', c.home, { work: 0.5 }); }
/** Charges on the foot of a square stack, on one side (axis 2 = z; dir = which way it goes). */
function towerFoot(g, bid, n, dir, axis = 2) { const foot = g.parts(bid, (pc, h) => h[1] < 1.3).sort((a, b) => (a.home[axis] - b.home[axis]) * dir * -1); for (const p of foot.slice(0, n)) g.place('charge', p); }
/** Fell a high-rise: cutters on the ground columns of one side (axis 0 = x, 2 = z; dir = which way it goes), charges on its core. */
function fell(g, bid, axis, dir) {
  const b = g.sim.state.buildings.get(bid).bounds, mid = (b.min[axis] + b.max[axis]) / 2;
  for (const c of g.parts(bid, (pc, h) => pc.tag === 'column' && h[1] < 3.4 && (h[axis] - mid) * dir > 0)) g.place(c.m === 'steel' ? 'cutter' : 'charge', c);
  const core = g.parts(bid, (pc, h) => pc.tag === 'core' && h[1] < 3.4)[0]; if (core) g.place('charge', core);
}
export { wallFeet, footCharges, still, low, ballLanes, lanes, towerFoot, fell, shearSpan };
