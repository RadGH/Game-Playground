// Girderfall R7 — what a wrecking ball does to a wall, in numbers (the owner, 2026-12-30: "they don't have the speed or
// momentum to crash through the wall, you have to kind of pull it through"). For each target: the ball's speed as it
// arrives, just after the front wall, its lowest and how far past the front face it got, parts broken, seconds a swing takes.
//   node prototypes/girderfall/tools/bench-ball.mjs
import { newSim, run } from '../tests/helpers.mjs';
const TARGETS = {
  'brick house': [{ id: 'w', modules: [{ kind: 'house', at: [0, -5], size: [9, 10], storeys: 2, wall: 'brick' }] }],
  'thick brick, no windows': [{ id: 'w', modules: [{ kind: 'house', at: [0, -5], size: [9, 10], storeys: 2, wall: 'brick', windows: false, thick: 0.45 }] }],
  'concrete frame, brick skin': [{ id: 'w', modules: [{ kind: 'frame', at: [0.3, -4], bays: [2, 2], bay: [4.5, 4], storeys: 3, height: 3.4, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.4 }] }],
  'steel frame, glass': [{ id: 'w', modules: [{ kind: 'frame', at: [0.3, -4], bays: [2, 2], bay: [4, 4], storeys: 3, height: 3.3, skin: 'glass' }] }],
};
const len = v => Math.hypot(...v), vel = b => { const v = b.GetLinearVelocity(); return [v.GetX(), v.GetY(), v.GetZ()]; };
for (const [name, buildings] of Object.entries(TARGETS)) for (const way of ['tower aimed', 'tower turned', 'ball crane swing', 'ball crane turned']) {
  const sim = await newSim(), tower = way.startsWith('tower');
  sim.load(tower ? { buildings, cranes: [{ id: 'c', at: [-2, way === 'tower turned' ? -14 : -12], height: 21, reach: 14, maxReach: 20, angle: way === 'tower turned' ? 160 : 180, rope: 17, ball: 2.1, mass: 8000 }], watch: [] } : { buildings, vehicles: [{ id: 'v', kind: 'crawler', at: way.endsWith('swing') ? [-10.4, 1] : [-6, -9.5], angle: way.endsWith('swing') ? 0 : 180 }], watch: [] });
  sim.drain(); run(sim, 0.5);
  const c = [...sim.state.cranes.values()][0], ball = c.ball, t0 = sim.time, face = way.endsWith('turned') ? 2 : 0;
  if (way === 'tower aimed') sim.act({ type: 'craneSwing', id: 'c', at: [0, 2.6, 1], normal: [-1, 0, 0], power: 1 });
  else if (way === 'ball crane swing') sim.act({ type: 'vact', id: 'v', action: 'swing', power: 1 });
  else if (way === 'tower turned') sim.act({ type: 'crane', id: 'c', slew: -1 });
  else sim.act({ type: 'drive', id: 'v', steer: -1 });
  let top = 0, arrive = 0, worst = 99, far = -99, contact = -1, after = 0, done = 0; const step = [];
  for (let i = 0; i < 60 * 14; i++) {
    const v0 = len(vel(ball.body)); const q0 = performance.now(); sim.step(); step.push(performance.now() - q0);
    const p = sim.pieceAt(ball.id).at, v = len(vel(ball.body)); top = Math.max(top, v);
    if (contact < 0 && sim.state.counts.fractures) { contact = i; arrive = v0; }
    if (contact >= 0 && i < contact + 40) worst = Math.min(worst, v); if (i === contact + 18) after = v;
    if (contact >= 0 && !(i > contact + 150)) far = Math.max(far, p[0]);
    if (way.includes('swing') || way.includes('aimed')) { if (!c.auto && !done) done = sim.time - t0; if (done) break; } else if (Math.abs(c.angle) > 9 || i === 60 * 5) break;
  }
  step.sort((a, b) => a - b);
  console.log(`${name.padEnd(27)} ${way.padEnd(18)} arrives ${arrive.toFixed(1)}  0.3 s later ${after.toFixed(1)}  lowest ${worst === 99 ? '-' : worst.toFixed(1)} m/s  reached x ${far.toFixed(1)} m  broke ${sim.state.counts.fractures} parts  swing takes ${done.toFixed(1)} s  step p99 ${step[Math.floor(step.length * .99)].toFixed(1)} ms`);
  sim.destroy();
}
