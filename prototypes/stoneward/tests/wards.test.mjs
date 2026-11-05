// Play-test 3: wards, guard posts, flags that keep reinforcing, quiet lairs near towns, the street plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim } from './helpers.mjs';

function setup(seed = 7) {
  const r = townSim({ seed });
  r.sim.settings = { monsters: 'off', raids: 'off', disasters: 'off', rivals: 0 };
  r.sim.state.town.gold = 5000;
  const keep = r.sim.state.town.buildings.find(b => b.kind === 'keep'); keep.store.stone = 400; keep.store.log = 400;
  return r;
}
const T = sim => sim.state.town.towns[0];
const guards = sim => sim.state.military.units.filter(u => u.side === 'guard');
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('street guards are split into wards and a guard post stations its own guards around it', () => {
  const { sim } = setup();
  const t = T(sim);
  for (let k = 0; k < 20 * 60 * 3; k++) sim.step();
  const post = sim.town.addBuilding('guard_post', Math.round(t.x + 60), Math.round(t.y + 10), t.id, { instant: true });
  assert.ok(post, 'the post went up');
  for (let k = 0; k < 20 * 60 * 4; k++) sim.step();
  const wards = t.wards || [];
  const pw = wards.find(w => w.post === post.id);
  assert.ok(pw, 'the post is a ward of its own');
  const at = guards(sim).filter(u => u.ward === pw.id);
  assert.equal(at.length, sim.data.kinds.guard_post.post, `${at.length} guards stationed at the post`);
  const near = at.filter(u => d(u, pw) < pw.r + 12).length;
  assert.ok(near >= at.length - 1, `${near} of ${at.length} stay near the post`);
});

test('an enemy in one ward is met by that ward; other wards send two at most', () => {
  const { sim } = setup();
  const t = T(sim);
  for (let k = 0; k < 20 * 60 * 6; k++) sim.step();
  const street = guards(sim).filter(u => u.mode === 'garrison');
  assert.ok(street.length >= 4, `${street.length} street guards`);
  // a wolf beside one guard: only its neighbours go for it
  const g = street[0];
  sim.order({ t: 'spawn', kind: 'wolf', x: Math.round(g.x + 3), y: Math.round(g.y) });
  const wolf = sim.state.military.units.find(u => u.side === 'enemy');
  const w = t.wards.find(x => Math.hypot(x.x - wolf.x, x.y - wolf.y) < x.r + 20);
  // watch the whole fight: who went for the wolf, and from how far
  const answered = new Set(); let outsiders = 0;
  for (let k = 0; k < 200 && wolf.hp > 0; k++) {
    sim.step();
    const on = guards(sim).filter(u => u.tgt === wolf.id);
    for (const u of on) answered.add(u.id);
    // guards from OTHER wards only come as help, two at most at once
    outsiders = Math.max(outsiders, on.filter(u => u.ward !== w?.id && Math.hypot(u.x - wolf.x, u.y - wolf.y) > 16).length);
  }
  assert.ok(answered.size >= 1, 'somebody answered');
  assert.ok(outsiders <= 2, `${outsiders} guards came from other wards at once`);
});

test('a flag keeps sending help as the band falls', () => {
  const { sim } = setup();
  const t = T(sim);
  for (let k = 0; k < 60; k++) sim.state.town.people.push({ id: 90000 + k, town: t.id, x: t.x + 0.5, y: t.y + 14.5, home: null, job: null, task: { t: 'rest', until: 1e9 }, carry: null, path: null, pi: 0, hunger: 0, wait: 0 });
  for (let k = 0; k < 6000; k++) sim.step();
  const r = sim.order({ t: 'flag.add', x: Math.round(t.x + 90), y: Math.round(t.y) });
  assert.ok(r.troops > 0);
  const f = sim.state.military.flags[0];
  for (let k = 0; k < 2000 && f.state !== 'march' && f.state !== 'fight'; k++) sim.step();
  assert.ok(f.state === 'march' || f.state === 'fight', 'the band marched');
  // the band is wiped out
  for (const u of sim.state.military.units) if (u.mode === 'army') u.hp = 0;
  for (let k = 0; k < 1200; k++) sim.step();
  const now = sim.state.military.units.filter(u => u.mode === 'army' && u.flag === f.id).length;
  assert.ok(now > 0 && f.sent > 0, `${now} troops on the flag again, ${f.sent} sent as help`);
  assert.ok(t.garrisonWant > 3 + Math.floor(68 / 10), `a town at war calls up a levy (wants ${t.garrisonWant})`);
});

test('roads: every run has a class, no street runs on top of or right beside another, and the planner is paced', () => {
  const { sim } = setup();
  const days = 1;
  for (let k = 0; k < sim.dayTicks * days; k++) sim.step();
  const roads = sim.state.town.roads;
  assert.ok(roads.every(r => ['main', 'street', 'country', 'player'].includes(r[5])), 'every road has a class');
  const planned = roads.filter(r => r[5] === 'street' || r[5] === 'main');
  assert.ok(planned.length <= 5 + Math.ceil(sim.dayTicks * days / 600) + 1, `${planned.length} planned roads in ${days} day`);
  // no two streets parallel and close along most of their length
  const streets = roads.filter(r => r[5] === 'street');
  const dir = r => [Math.sign(r[2] - r[0]), Math.sign(r[3] - r[1])];
  let bad = 0;
  for (let a = 0; a < streets.length; a++) for (let b = a + 1; b < streets.length; b++) {
    const A = streets[a], B = streets[b], da = dir(A), db = dir(B);
    const par = (da[0] === db[0] && da[1] === db[1]) || (da[0] === -db[0] && da[1] === -db[1]);
    if (!par || (da[0] && da[1])) continue;
    const horiz = da[1] === 0;
    const gap = horiz ? Math.abs(A[1] - B[1]) : Math.abs(A[0] - B[0]);
    const [a0, a1] = horiz ? [Math.min(A[0], A[2]), Math.max(A[0], A[2])] : [Math.min(A[1], A[3]), Math.max(A[1], A[3])];
    const [b0, b1] = horiz ? [Math.min(B[0], B[2]), Math.max(B[0], B[2])] : [Math.min(B[1], B[3]), Math.max(B[1], B[3])];
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (gap < 9 && overlap > Math.min(a1 - a0, b1 - b0) * 0.5) bad++;
  }
  assert.equal(bad, 0, `${bad} pairs of streets on top of or right beside each other`);
});
