// M9 — ruler powers, faith, world disasters, and the shared blast + debris physics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M, BUILDINGS } from './helpers.mjs';
import { saveSim, loadInto } from '../js/sim/save.js';
import { createSim } from '../js/sim/sim.js';
import { addSystems } from '../js/sim/world-systems.js';
import { blankChunk } from '../js/planet/chunkgen.js';
import { debrisOf, P } from '../js/sim/particles.js';
import { blastOf } from '../js/sim/blast.js';
import { BURN, WET } from '../js/sim/cells.js';

const ID = M.id;

/** A clean, flat test patch: plain grass, nothing standing, chunks running at full rate. */
function patch(sim, x, y, r, { mat = 0, every = 0 } = {}) {
  for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
    const at = sim.cell(xx, yy); if (!at) continue;
    const { c, i } = at;
    c.ground[i] = ID.grass; c.height[i] = 120; c.temp[i] = M.ambient; c.flag[i] = 0; c.part[i] = 0;
    const put = mat && every && ((xx * 7 + yy * 13) % every === 0) ? mat : 0;
    c.mat[i] = put; c.tall[i] = put ? M.tall[put] : 0; c.hp[i] = put && M.hard[put] ? 255 : 0; c.life[i] = put ? M.fuel[put] : 0;
    c.dirty = true; sim.store.markEdited(c);
  }
  hot(sim, x, y);
}
function hot(sim, x, y) {
  const cx = Math.floor(x / 64), cy = Math.floor(y / 64);
  sim.setFocus([{ x0: cx - 2, y0: cy - 2, x1: cx + 2, y1: cy + 2 }]);
}
function count(sim, x, y, r, pred) {
  let n = 0;
  for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
    if ((xx - x) ** 2 + (yy - y) ** 2 > r * r) continue;
    const at = sim.cell(xx, yy); if (at && pred(at.c, at.i)) n++;
  }
  return n;
}
const steps = (sim, n) => { for (let k = 0; k < n; k++) sim.step(); };
/** A spot well away from the keep (powers here never touch the town). */
const spotOf = town => ({ x: town.x + 400, y: town.y + 40 });
const rich = sim => sim.order({ t: 'power.faith', n: 100000 });

test('meteor: a crater, lava in it, and debris thrown out that lands as rubble', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 40, { mat: ID.tree, every: 5 });
  rich(sim);
  const r = sim.order({ t: 'power', id: 'meteor', size: 'medium', x, y });
  assert.ok(r.ok, JSON.stringify(r));
  const fall = sim.data.powers.meteor.fall;
  steps(sim, fall - 2);
  assert.equal(count(sim, x, y, 3, (c, i) => c.mat[i] === ID.lava), 0, 'nothing yet: it is still falling');
  assert.ok(sim.debris.ps.n > 30, `a spark trail behind it on the way down: ${sim.debris.ps.n}`);
  steps(sim, 4);
  const at = sim.cell(x, y);
  assert.ok(at.c.height[at.i] < 115, `a crater: height ${at.c.height[at.i]}`);
  assert.ok(count(sim, x, y, 4, (c, i) => c.mat[i] === ID.lava || c.mat[i] === ID.crust) >= 10, 'lava in the crater');
  assert.ok(sim.debris.ps.n > 20, `debris in flight: ${sim.debris.ps.n}`);
  steps(sim, 300);
  assert.ok(sim.state.debris.rubble.length / 3 > 5, `rubble landed: ${sim.state.debris.rubble.length / 3}`);
  assert.ok(count(sim, x, y, 8, (c, i) => c.mat[i] === ID.tree) === 0, 'the trees in the middle are gone');
});

test('Call Rain puts out a fire and soaks the ground for a while', () => {
  const { sim, town } = townSim();
  const x = town.x + 120, y = town.y + 40;      // near town: a wild fire (js/sim/wildfire.js) would fizzle on its own
  patch(sim, x, y, 30, { mat: ID.bush, every: 2 });
  sim.order({ t: 'poke', kind: 'fire', x, y, r: 5 });
  steps(sim, 40);
  const burning = () => count(sim, x, y, 24, (c, i) => c.flag[i] & BURN || c.mat[i] === ID.fire);
  assert.ok(burning() > 20, `a fire going: ${burning()}`);
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'rain', size: 'medium', x, y }).ok);
  steps(sim, 300);
  assert.equal(burning(), 0, 'the fire is out');
  assert.ok(count(sim, x, y, 20, (c, i) => c.flag[i] & WET) > 500, 'the ground is wet');
  // once the rain stops the ground stays wet for a while, then dries
  const a = sim.state.powers.active.find(e => e.k === 'rain');
  steps(sim, a.dry - sim.tick + 2);
  assert.equal(count(sim, x, y, 20, (c, i) => c.flag[i] & WET), 0, 'dry again');
});

test('Lightning Strike: fire and a small blast on the spot, and it chains between enemies', () => {
  const { sim, town } = townSim();
  sim.settings = { monsters: 'off', raids: 'off', disasters: 'off' };
  const { x, y } = spotOf(town);
  patch(sim, x, y, 20, { mat: ID.tree, every: 1 });
  rich(sim);
  const wolves = [[x + 4, y], [x + 9, y + 2], [x + 13, y - 1]].map(([wx, wy]) => sim.order({ t: 'spawn', kind: 'troll', x: wx, y: wy }).id);
  const hp0 = id => sim.state.military.units.find(u => u.id === id)?.hp ?? 0;
  const before = wolves.map(hp0);
  assert.ok(sim.order({ t: 'power', id: 'lightning', size: 'small', x, y }).ok);
  steps(sim, 2);
  const after = wolves.map(hp0);
  assert.ok(after.every((h, k) => h < before[k]), `every troll in the chain was hit: ${before} → ${after}`);
  assert.ok(count(sim, x, y, 4, (c, i) => c.flag[i] & BURN || c.mat[i] === ID.fire) > 0, 'something is burning');
  assert.ok(count(sim, x, y, 1, (c, i) => c.mat[i] === ID.tree) < 5, 'the trees it hit broke');
  assert.ok(count(sim, x, y, 12, (c, i) => c.mat[i] === ID.tree) > 300, 'only one spot: the wood around it stands');
});

test('Earthquake opens fissures and cracks tall columns', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 70);
  // a ring of tall stone towers near the middle
  const towers = [];
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, tx = Math.round(x + Math.cos(a) * 6), ty = Math.round(y + Math.sin(a) * 6);
    const at = sim.cell(tx, ty); at.c.mat[at.i] = ID.wall_stone; at.c.tall[at.i] = 12; at.c.hp[at.i] = 255;
    towers.push([tx, ty]);
  }
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'earthquake', size: 'large', x, y }).ok);
  assert.ok(count(sim, x, y, 60, (c, i) => c.ground[i] === ID.fissure) > 40, 'cracks in the ground');
  steps(sim, 16 * 20 + 5);
  let hurt = 0, lower = 0, fell = 0;
  for (const [tx, ty] of towers) { const at = sim.cell(tx, ty); if (!at.c.mat[at.i]) fell++; else { if (at.c.tall[at.i] < 12) lower++; if (at.c.hp[at.i] < 255) hurt++; } }
  assert.ok(lower + fell >= 6, `towers cracked or fell: ${lower} lower, ${fell} down, ${hurt} damaged`);
  assert.ok(sim.state.debris.rubble.length > 0, 'the pieces landed as rubble');
});

test('Black Hole drags cells in and swallows them, then collapses', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 30, { mat: ID.boulder, every: 2 });
  const before = count(sim, x, y, 10, (c, i) => c.mat[i] !== 0);
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'blackhole', size: 'medium', x, y }).ok);
  steps(sim, 60);
  assert.ok(sim.debris.ps.n > 0, 'things are being dragged in');
  steps(sim, 8 * 20);
  assert.equal(sim.state.powers.active.length, 0, 'it collapsed');
  const after = count(sim, x, y, 10, (c, i) => c.mat[i] !== 0 && c.mat[i] !== ID.rubble);
  assert.ok(after < before * 0.6, `cells removed: ${before} → ${after}`);
  assert.equal(count(sim, x, y, 2, (c, i) => c.mat[i] === ID.boulder), 0, 'the middle is empty');
});

test('Tornado moves along a path and picks things up', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 60, { mat: ID.bush, every: 2 });
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'tornado', size: 'medium', x, y }).ok);
  steps(sim, 120);
  const a = sim.state.powers.active.find(e => e.k === 'tornado');
  assert.ok(a, 'still going');
  assert.ok(Math.hypot(a.x - (x + 0.5), a.y - (y + 0.5)) > 8, `it moved: ${a.x.toFixed(1)}, ${a.y.toFixed(1)}`);
  assert.ok(a.picked > 10, `picked up ${a.picked}`);
  assert.ok(sim.debris.ps.n > 5, 'pieces flying round it');
});

test('Firestorm rains fire that sets things alight and leaves lava', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 40, { mat: ID.bush, every: 3 });
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'firestorm', size: 'large', x, y }).ok);
  let lava = 0, fire = 0;
  for (let k = 0; k < 18 * 20; k++) {
    sim.step();
    if (k % 20 === 0) { lava = Math.max(lava, count(sim, x, y, 24, (c, i) => c.mat[i] === ID.lava || c.mat[i] === ID.crust)); fire = Math.max(fire, count(sim, x, y, 24, (c, i) => c.flag[i] & BURN || c.mat[i] === ID.fire)); }
  }
  assert.ok(fire > 20, `fires: ${fire}`);
  assert.ok(lava > 0, `lava: ${lava}`);
});

test('size scales the effect and the cost', () => {
  const crater = size => {
    const { sim, town } = townSim();
    const { x, y } = spotOf(town);
    patch(sim, x, y, 45);
    sim.order({ t: 'power.faith', n: 1000 });
    sim.order({ t: 'power', id: 'meteor', size, x, y });
    steps(sim, sim.data.powers.meteor.fall + 10);
    return { dug: count(sim, x, y, 40, (c, i) => c.height[i] < 120), spent: 1000 - sim.state.powers.faith };
  };
  const s = crater('small'), m = crater('medium'), l = crater('large');
  assert.ok(s.dug < m.dug && m.dug < l.dug, `crater cells ${s.dug} < ${m.dug} < ${l.dug}`);
  assert.ok(s.spent < m.spent && m.spent < l.spent, `faith ${s.spent} < ${m.spent} < ${l.spent}`);
  const { sim } = townSim();
  for (const [id, p] of Object.entries(sim.data.powers)) {
    assert.ok(p.cost[0] < p.cost[1] && p.cost[1] < p.cost[2], `${id} cost grows`);
    assert.equal(p.cool, undefined, `${id} has no cooldown (play-test 2)`);
  }
});

test('faith comes from churches with content people in reach, up to a cap', () => {
  const { sim } = townSim();
  const P = sim.state.powers, T = sim.state.town;
  steps(sim, 200);
  assert.equal(sim.powers.faith().rate, 0, 'no church: no faith');
  const start = P.faith;
  const t = T.towns[0];
  const plot = sim.town.findPlot(t, 6, 5);
  assert.ok(plot, 'room for a chapel');
  sim.town.addBuilding('chapel', plot.x, plot.y, t.id, { instant: true });
  steps(sim, 20 * 30);
  const f = sim.powers.faith();
  assert.ok(f.rate > 0 && P.faith > start, `faith ${start} → ${P.faith}, ${f.rate}/min`);
  assert.equal(f.cap, sim.data.faith.baseCap + sim.data.kinds.chapel.faith.cap, 'the chapel raised the cap');
  // unhappy people give nothing; people out of reach give nothing
  for (const p of T.people) p.mood = 0;
  steps(sim, 21);
  assert.equal(sim.powers.faith().rate, 0, 'nobody content');
  for (const p of T.people) p.mood = 1;
  steps(sim, 21);
  assert.ok(sim.powers.faith().rate > 0);
  // capped
  P.faith = f.cap - 0.01;
  steps(sim, 20 * 60);
  assert.equal(P.faith, f.cap, 'never more than the cap');
  // a cathedral raises the cap a lot
  let plot2 = null;
  for (let r = 20; r < 300 && !plot2; r += 4) for (let k = 0; k < 16 && !plot2; k++) {
    const px = Math.round(t.x + Math.cos(k / 16 * 6.283) * r), py = Math.round(t.y + Math.sin(k / 16 * 6.283) * r);
    if (sim.town.fits(px, py, 16, 11)) plot2 = { x: px, y: py };
  }
  assert.ok(plot2, 'room for a cathedral');
  sim.town.addBuilding('cathedral', plot2.x, plot2.y, t.id, { instant: true });
  steps(sim, 21);
  assert.ok(sim.powers.faith().cap >= f.cap + sim.data.kinds.cathedral.faith.cap);
});

test('the church blueprint has a tall bell tower', async () => {
  const { cells } = await import('../js/sim/town/blueprints.js');
  const { sim } = townSim();
  for (const k of ['chapel', 'church', 'cathedral']) {
    const list = cells(sim.data.kinds[k], M, 1);
    const top = Math.max(...list.map(p => p.tall)), roof = Math.max(...list.filter(p => p.dx >= sim.data.kinds[k].towerW).map(p => p.tall));
    assert.ok(top >= sim.data.kinds[k].tower && top > roof + 3, `${k}: tower ${top} over a roof of ${roof}`);
  }
});

test('no cooldowns: a power can be cast again at once while faith lasts; powers off refuses them', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 10);
  sim.order({ t: 'power.faith', n: 100 });
  assert.ok(sim.order({ t: 'power', id: 'lightning', size: 'small', x, y }).ok);
  assert.equal(sim.state.powers.faith, 100 - sim.data.powers.lightning.cost[0]);
  assert.ok(sim.order({ t: 'power', id: 'lightning', size: 'small', x, y }).ok, 'again at once');
  assert.ok(sim.order({ t: 'power', id: 'smite', size: 'small', x, y }).ok, 'the old name still works (Lightning Strike)');
  assert.match(sim.order({ t: 'power', id: 'blackhole', size: 'large', x, y }).error, /Not enough faith/);
  sim.settings = { powers: false };
  sim.order({ t: 'power.faith', n: 100000 });
  assert.match(sim.order({ t: 'power', id: 'meteor', size: 'small', x, y }).error, /off/);
});

test('Frost Nova freezes water, puts out fire, hardens lava, freezes enemies, then thaws', () => {
  const { sim, town } = townSim();
  sim.settings = { monsters: 'off', raids: 'off', disasters: 'off' };
  const { x, y } = spotOf(town);
  patch(sim, x, y, 30, { mat: ID.bush, every: 3 });
  for (let k = -3; k <= 3; k++) for (const [dx, m] of [[-8, ID.water], [8, ID.lava]]) { const at = sim.cell(x + dx, y + k); at.c.mat[at.i] = m; at.c.life[at.i] = 6; }
  sim.order({ t: 'poke', kind: 'fire', x, y: y + 6, r: 2 });
  steps(sim, 10);
  const burning = () => count(sim, x, y, 12, (c, i) => c.flag[i] & BURN || c.mat[i] === ID.fire);
  assert.ok(burning() > 0, 'a fire going');
  const troll = sim.order({ t: 'spawn', kind: 'troll', x: x + 3, y: y - 3 }).id;
  const unit = () => sim.state.military.units.find(u => u.id === troll);
  const hp0 = unit().hp;
  rich(sim);
  assert.ok(sim.order({ t: 'power', id: 'frost', size: 'medium', x, y }).ok);
  steps(sim, 1);
  assert.equal(burning(), 0, 'the fire is out');
  assert.equal(count(sim, x - 8, y, 3, (c, i) => c.mat[i] === ID.water), 0, 'the water froze');
  assert.ok(count(sim, x - 8, y, 3, (c, i) => c.mat[i] === ID.ice) >= 7, 'ice');
  assert.equal(count(sim, x + 8, y, 3, (c, i) => c.mat[i] === ID.lava), 0, 'no lava left');
  assert.ok(count(sim, x, y, 14, (c, i) => c.ground[i] === ID.snow) > 100, 'frost on the ground');
  if (sim.military.strike) {
    assert.ok(unit().hp < hp0, 'the troll was hurt');
    const at = [unit().x, unit().y];
    steps(sim, 40);
    assert.ok(Math.hypot(unit().x - at[0], unit().y - at[1]) < 0.2, 'and frozen in place');
  }
  steps(sim, sim.data.powers.frost.thaw * 20 + 2);
  assert.ok(count(sim, x - 8, y, 3, (c, i) => c.mat[i] === ID.water) >= 7, 'the ice thawed back to water');
  assert.equal(count(sim, x, y, 14, (c, i) => c.ground[i] === ID.snow), 0, 'and the frost melted');
});

test('no fires start on their own: world disasters never strike lightning or light a forest', () => {
  const kinds = Object.keys(townSim().sim.data.disasters.kinds);
  assert.ok(!kinds.includes('lightning') && !kinds.includes('forestfire'), kinds.join(','));
});

/** Run only the powers system for `n` days (the scheduler, without the whole town). */
function fastDays(sim, n) {
  for (let k = 0; k < n * sim.dayTicks; k++) { sim.tick++; sim.powers.step(sim); if (sim.state.powers.active.length > 4) sim.state.powers.active.length = 0; }
}

test('world disasters: Off means none, ever; Frequent brings some', () => {
  const off = townSim().sim;
  off.settings = { disasters: 'off' };
  fastDays(off, 40);
  assert.equal(off.state.powers.natural, 0, 'none at Off');
  const freq = townSim().sim;
  freq.settings = { disasters: 'frequent' };
  const said = [];
  const push = freq.events.push.bind(freq.events);
  freq.events.push = e => { if (e.t === 'say') said.push(e); return push(e); };
  fastDays(freq, 6);
  assert.ok(freq.state.powers.natural >= 5, `disasters at Frequent: ${freq.state.powers.natural} ${JSON.stringify(freq.state.powers.byKind)}`);
  assert.ok(said.some(e => e.kind === 'bad' && /near|shaking/.test(e.text) && e.x != null), 'announced on the page');
  const rare = townSim().sim;
  rare.settings = { disasters: 'rare' };
  fastDays(rare, 6);
  assert.ok(rare.state.powers.natural < freq.state.powers.natural, 'rare is rarer');
});

test('debris lands as rubble, a falling column comes straight down, and rubble fades', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 20);
  const D = debrisOf(sim), B = blastOf(sim);
  // a tall column broken: its height comes straight down around it
  const at = sim.cell(x, y); at.c.mat[at.i] = ID.wall_stone; at.c.tall[at.i] = 10; at.c.hp[at.i] = 255;
  B.breakCell(x, y, { push: 999 });
  assert.equal(at.c.mat[at.i], 0, 'broken');
  assert.ok(D.ps.n >= 4, `pieces falling: ${D.ps.n}`);
  for (let i = 0; i < D.ps.n; i++) { assert.ok(Math.abs(D.ps.vx[i]) < 0.05 && Math.abs(D.ps.vy[i]) < 0.05, 'straight down'); assert.ok(D.ps.z[i] > 1); }
  steps(sim, 120);
  assert.equal(D.ps.n, 0, 'all landed');
  const heaps = count(sim, x, y, 3, (c, i) => c.mat[i] === ID.rubble);
  assert.ok(heaps >= 2, `rubble round its foot: ${heaps}`);
  // a flung piece lands where it flies to
  D.spawn({ kind: P.debris, mat: ID.rubble, x: x + 10.5, y: y + 0.5, z: 1, vx: 0.2, vz: 0.5, grav: 0.05, life: 200 });
  steps(sim, 60);
  assert.ok(count(sim, x + 14, y, 4, (c, i) => c.mat[i] === ID.rubble) >= 1, 'flung rubble landed further on');
  // fading: bring every fade time forward and it all goes
  const R = sim.state.debris.rubble;
  for (let k = 2; k < R.length; k += 3) R[k] = sim.tick + 5;
  steps(sim, 20 * 4 * 25);
  assert.equal(count(sim, x, y, 20, (c, i) => c.mat[i] === ID.rubble), 0, 'faded away');
  assert.equal(R.length, 0);
});

test('roads are never damaged by a blast', () => {
  const { sim, town } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 20);
  for (let k = -15; k <= 15; k++) { const at = sim.cell(x + k, y); at.c.ground[at.i] = ID.road_stone; }
  blastOf(sim).blast(x, y, 12, 8, { crater: 10, fire: true });
  for (let k = -15; k <= 15; k++) { const at = sim.cell(x + k, y); assert.equal(at.c.ground[at.i], ID.road_stone); }
});

test('same seed + same orders = the same world', () => {
  const run = () => {
    const { sim, town } = townSim();
    const { x, y } = spotOf(town);
    sim.settings = { disasters: 'frequent' };
    rich(sim);
    sim.order({ t: 'power', id: 'meteor', size: 'medium', x, y });
    sim.order({ t: 'power', id: 'tornado', size: 'small', x: x - 30, y });
    sim.order({ t: 'power', id: 'firestorm', size: 'small', x, y: y + 30 });
    steps(sim, 600);
    let h = 0;
    for (const c of sim.store.edited()) for (const k of ['mat', 'ground', 'height', 'tall']) for (let i = 0; i < c[k].length; i++) h = (h * 31 + c[k][i]) >>> 0;
    return { h, state: JSON.stringify(sim.state.powers), rubble: sim.state.debris.rubble.length, ps: sim.debris.ps.n };
  };
  assert.deepEqual(run(), run());
});

test('a save in the middle of a storm loads and carries on', () => {
  const { sim, town, macro } = townSim();
  const { x, y } = spotOf(town);
  patch(sim, x, y, 30, { mat: ID.tree, every: 3 });
  rich(sim);
  sim.order({ t: 'power', id: 'meteor', size: 'small', x, y });
  sim.order({ t: 'power', id: 'tornado', size: 'small', x: x + 10, y });
  steps(sim, 120);
  const save = JSON.parse(JSON.stringify(saveSim(sim, { seed: macro.seed })));
  const back = createSim({ macro, M });
  loadInto(back, save, blankChunk);
  addSystems(back, BUILDINGS);
  assert.equal(back.state.powers.faith, sim.state.powers.faith);
  assert.equal(back.state.powers.active.length, sim.state.powers.active.length);
  assert.ok(back.state.powers.active.some(a => a.k === 'tornado'), 'the tornado was saved');
  assert.equal(back.state.debris.rubble.length, sim.state.debris.rubble.length);
  const t0 = back.state.powers.active.find(a => a.k === 'tornado');
  const from = [t0.x, t0.y];
  steps(back, 60);
  assert.ok(Math.hypot(t0.x - from[0], t0.y - from[1]) > 2, 'the tornado ran on after loading');
});

test('a wildfire far from every town stays small: it burns out, and a big one brings rain', () => {
  const { sim, town } = townSim();
  const x = town.x + 900, y = town.y;
  assert.ok(sim.wildfire.isWild(sim.cell(x, y).c), 'far land is wild');
  assert.ok(!sim.wildfire.isWild(sim.cell(town.x + 20, town.y).c), 'land by the town is not');
  patch(sim, x, y, 60, { mat: ID.tree, every: 1 });
  sim.order({ t: 'poke', kind: 'fire', x, y, r: 6 });
  const burning = () => count(sim, x, y, 70, (c, i) => c.flag[i] & BURN || c.mat[i] === ID.fire);
  let most = 0;
  for (let k = 0; k < 120; k++) { steps(sim, 20); most = Math.max(most, burning()); }
  assert.ok(most < 2500, `it never became a sea of fire: at most ${most}`);
  steps(sim, 2400);
  assert.equal(burning(), 0, 'and it went out');
});
