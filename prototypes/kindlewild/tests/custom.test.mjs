// Custom Game: world sizes, choosing the base, Realm events, Tower Defense, the smaller modes, saving and loading.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, steps } from './helpers.mjs';
import { newGame, saveGame, loadGame, fillSetup } from '../js/game/modes.js';
import { waveOf } from '../js/game/towers.js';
import { createSession } from '../js/game/session.js';
import { FAR } from '../js/game/flowfield.js';

const d = data();
const player = { mana: { max: 150, regenScale: 1, faithScale: 1 }, unlocked: d.grimoire.pages.map(p => p.id), spellLevels: {}, discovered: [] };
const game = (setup) => newGame(d, { seed: 7, ...setup }, player);
function td(extra = {}) {
  const s = game({ type: 'td', recipe: 'blank', size: 'small', ...extra });
  s.placeBase(...s.suggestBase());
  return s;
}
const roadLength = (T) => T.path[0].length;

test('every type, land and option in gamemodes.json exists', () => {
  const G = d.gamemodes;
  for (const [id, t] of Object.entries(G.types)) {
    for (const r of t.lands || []) assert.ok(d.biomes.recipes[r], `${id} land ${r}`);
    for (const z of t.sizes || []) assert.ok(G.sizes[z], `${id} size ${z}`);
    assert.ok(G.sizes[t.size], id);
    assert.deepEqual(fillSetup(d, { type: id }).type, id);
  }
  for (const k of Object.values(d.structures.key)) assert.ok(d.compiled.id[k] !== undefined, k);
  for (const [id, K] of Object.entries(d.structures.kinds)) {
    // a trap has no cells (it lies flat on the road), only a tile picture
    const rows = K.group === 'trap' ? K.art : K.cells;
    assert.ok(K.group !== 'trap' || !K.cells, `${id}: a trap must not have cells`);
    assert.equal(rows.length, K.size * d.structures.grid, id);
    for (const row of rows) { assert.equal(row.length, K.size * d.structures.grid, id); for (const ch of row) assert.ok(ch === '.' || d.structures.key[ch], `${id} ${ch}`); }
  }
});

test('Extra Large is 512 cells and holds more of everything than Medium', () => {
  assert.equal(d.gamemodes.sizes.xl.W, 512);
  const big = game({ type: 'sandbox', recipe: 'greenvale', size: 'xl', base: 'random' });
  const mid = game({ type: 'sandbox', recipe: 'greenvale', size: 'medium', base: 'random' });
  assert.ok(big.sim.village.list.length > mid.sim.village.list.length);
  assert.ok(big.sim.creatures.list.length > mid.sim.creatures.list.length * 2);
});

test('a free map keeps its sea still; tuned levels keep their own land', () => {
  const s = game({ type: 'sandbox', recipe: 'isles', size: 'large', base: 'none' });
  steps(s, 60);
  const w = s.sim.world;
  assert.ok(w.awake.reduce((a, b) => a + b, 0) < w.awake.length * 0.1, 'the sea should sleep');
});

test('a random base stays well away from the map edge', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = game({ type: 'sandbox', recipe: 'greenvale', size: 'medium', base: 'random', seed });
    for (const v of s.sim.village.list) assert.ok(Math.min(v.x, v.y, 224 - v.x, 224 - v.y) >= 40, `${v.x},${v.y}`);
  }
});

test('choosing the base: nothing runs until it is placed, it goes where asked, bad spots are refused', () => {
  const s = game({ type: 'sandbox', recipe: 'isles', size: 'medium', base: 'choose' });
  assert.ok(s.placing);
  assert.equal(s.sim.village.list.length, 0);
  steps(s, 30);
  assert.equal(s.sim.tick, 0, 'the world waits');
  assert.equal(s.use('spell:fireball', 50, 50).ok, false);
  assert.equal(s.canBase(3, 3).ok, false);
  const w = s.sim.world;
  let sea = -1;
  for (let i = 0; i < w.N; i++) if (w.mat[i] === w.M.id.water && w.life[i] > 30 && s.canBase(i % 224, (i / 224) | 0).reason === 'Too much water here') { sea = i; break; }
  assert.ok(sea >= 0);
  const [x, y] = s.suggestBase();
  assert.ok(s.placeBase(x, y).ok);
  assert.equal(s.placing, null);
  assert.equal(s.sim.village.list[0].x, x); assert.equal(s.sim.village.list[0].y, y);
  steps(s, 5);
  assert.equal(s.sim.tick, 5);
});

test('Realm events: peaceful sends no enemies, Wave Defense counts up, disasters cast', () => {
  const peace = game({ type: 'realm', events: 'peaceful', recipe: 'greenvale', size: 'medium', base: 'random' });
  const hostile0 = peace.sim.creatures.list.filter(c => c.team === 'monster').length;
  const paid0 = peace.realm.essenceOwed;
  peace.realm.nextOmen = 1; steps(peace, 40); peace.realm.nextOmen = peace.sim.tick + 1; steps(peace, 40);
  assert.equal(peace.realm.omen, null);
  assert.equal(peace.sim.creatures.list.filter(c => c.team === 'monster').length, hostile0);
  assert.ok(peace.realm.essenceOwed > paid0);
  assert.ok(peace.realm.log.length >= 2);
  const war = game({ type: 'realm', events: 'waves', recipe: 'greenvale', size: 'medium', base: 'random' });
  war.realm.nextOmen = 1; steps(war, 3);
  assert.equal(war.realm.wave, 1);
  steps(war, 12 * 30 + 3);
  assert.ok(war.realm.omen.creatures.length >= 6);
  const bad = game({ type: 'realm', events: 'disasters', recipe: 'greenvale', size: 'medium', base: 'random' });
  bad.realm.day = 3;
  bad.realm.nextOmen = 1; steps(bad, 3);
  assert.notEqual(bad.realm.omen, null);
  assert.ok(!['raid', 'swarm', 'wolves'].includes(bad.realm.omen.id));
});

test('on an Extra Large map a raid starts within reach of the base', () => {
  const s = game({ type: 'realm', events: 'waves', recipe: 'greenvale', size: 'xl', base: 'random' });
  const v = s.sim.village.list[0];
  s.realm.nextOmen = 1; steps(s, 3 + 12 * 30 + 3);
  const c = s.realm.omen.creatures[0];
  assert.ok(Math.hypot(c.x - v.x, c.y - v.y) < 150);
});

test('waveOf: same wave every time, and they grow', () => {
  assert.deepEqual(waveOf(9, 1), waveOf(9, 1));
  const hp = (n) => waveOf(n, 1).reduce((a, g) => a + g.count * d.species[g.sp].hp * g.hp, 0);
  assert.ok(hp(15) > hp(5));
  assert.ok(waveOf(10, 1).some(g => g.boss));
  assert.ok(waveOf(20, 1).some(g => g.sp === 'dragon'));
});

test('walls: a wall lengthens the road, sealing it is refused, the gold is only spent on success', () => {
  const s = td(), T = s.sim.td;
  const before = roadLength(T), gold0 = T.gold;
  const line = T.path[0], k = Math.floor(line.length / 2), p = line[k];
  // straight across the road, whichever way it runs here
  const ux = line[k + 3].x - line[k - 3].x, uy = line[k + 3].y - line[k - 3].y, u = Math.hypot(ux, uy);
  const r = s.run.build('wall', p.x - uy / u * 24, p.y + ux / u * 24, { x2: p.x + uy / u * 24, y2: p.y - ux / u * 24 });
  assert.ok(r.ok);
  assert.ok(T.gold < gold0);
  steps(s, 8);
  assert.ok(s.sim.td.path[0].some(q => Math.hypot(q.x - p.x, q.y - p.y) > 15) && (s.sim.td.path[0].length !== before || !s.sim.td.path[0].some(q => q.x === p.x && q.y === p.y)), 'the road goes round');
  // a full ring round the keep cannot be finished
  T.gold = 100000;
  const W0 = s.sim.world;
  for (let i = 0; i < W0.N; i++) if (W0.mat[i] && !(W0.flag[i] & 4)) W0.mat[i] = 0;   // no stray boulder to spoil the ring
  const G = d.structures.grid, gx = Math.floor((T.keep.x - 15) / G), gy = Math.floor((T.keep.y - 15) / G), n = 10, refused = [];
  for (let a = 0; a <= n; a++) for (const [qx, qy] of [[gx + a, gy], [gx + a, gy + n], [gx, gy + a], [gx + n, gy + a]]) {
    const q = s.run.build('wall', qx * G + 1, qy * G + 1, {});
    if (!q.ok && /seals/.test(q.reason || '')) refused.push(q);
  }
  assert.ok(refused.length > 0);
  steps(s, 8);
  assert.ok(T.path[0].length > 0, 'there is still a road');
});

test('structures cannot go on water, on the keep or on a gate', () => {
  const s = game({ type: 'td', recipe: 'greenvale', size: 'small' });
  s.placeBase(...s.suggestBase());
  const T = s.sim.td, w = s.sim.world;
  assert.match(s.run.build('archer', T.keep.x, T.keep.y, {}).reason, /keep/);
  assert.match(s.run.build('archer', T.gates[0].x, T.gates[0].y, {}).reason, /gate/);
  let water = -1;
  for (let i = 0; i < w.N; i += 11) if (w.mat[i] === w.M.id.water) { const x = i % w.W, y = (i / w.W) | 0; if (x > 20 && y > 20 && x < w.W - 20 && y < w.H - 20) { water = i; break; } }
  if (water >= 0) assert.equal(s.run.build('wall', water % w.W, (water / w.W) | 0, {}).ok, false);
});

test('enemies walk to the keep and cost lives; a tower kills them and pays', () => {
  const idle = td();
  const T = idle.sim.td;
  T.until = 1;
  steps(idle, 90 * 30);
  assert.ok(T.lives < T.livesMax, 'someone got through');
  const s = td(), U = s.sim.td;
  const p = U.path[0][U.path[0].length - 8];
  let built = 0;
  for (let k = 0; k < 30 && built < 3; k++) if (s.run.build('archer', p.x + Math.cos(k) * 9, p.y + Math.sin(k) * 9, {}).ok) built++;
  assert.equal(built, 3);
  U.until = 1;
  const g0 = U.gold;
  steps(s, 90 * 30);
  assert.ok(U.kills > 0);
  assert.equal(U.lives, U.livesMax);
  assert.ok(U.gold > g0);
});

test('a wave always ends, even if someone gets stuck', () => {
  const s = td(), T = s.sim.td;
  T.until = 1; steps(s, 40);
  const c = s.sim.creatures.list.find(q => q.runner);
  assert.ok(c);
  steps(s, 400 * 30);
  assert.ok(T.wave >= 2, 'the game moved on');
});

test('trolls break a wall on their way; ordinary enemies walk round it', () => {
  const s = td(), T = s.sim.td, w = s.sim.world;
  const p = T.path[0][T.path[0].length - 12];
  T.gold = 1000;
  s.run.build('wall', p.x - 12, p.y, { x2: p.x + 12, y2: p.y });
  steps(s, 8);
  const c = s.sim.creatures.add('troll', p.x, p.y + (p.y > T.keep.y ? 5 : -5), { team: 'monster' });
  c.runner = true; c.breaker = true; c.bounty = 0; c.leak = 1; c.state = 'raid'; c.think = 0;
  const cells = T.structures.reduce((a, st) => a + st.cells.filter(q => w.mat[q.i] === q.m).length, 0);
  steps(s, 40 * 30);
  const after = T.structures.reduce((a, st) => a + st.cells.filter(q => w.mat[q.i] === q.m).length, 0);
  assert.ok(after < cells, 'stone came down');
});

test('upgrade costs gold and hits harder; selling pays most of it back and clears the ground', () => {
  const s = td(), T = s.sim.td, w = s.sim.world;
  T.gold = 500;
  s.run.build('archer', T.keep.x + 30, T.keep.y, {});
  const st = T.structures[0];
  const before = s.run.info(st).stats;
  assert.ok(s.run.upgrade(st).ok);
  assert.notEqual(s.run.info(st).stats, before);
  assert.equal(st.tier, 2);
  const g = T.gold;
  const back = s.run.sell(st).gold;
  assert.equal(T.gold, g + back);
  assert.ok(back >= st.spent * 0.6);
  assert.equal(T.structures.length, 0);
  assert.equal(w.mat[st.cells[0].i], 0);
});

test('later structures appear with their wave, and only Tower Defense has the tab', () => {
  const s = td(), T = s.sim.td;
  const has = (id) => s.run.pages('structure', []).includes('structure:' + id);
  assert.ok(has('archer') && !has('arcane'));
  T.wave = 8;
  assert.ok(has('arcane'));
  assert.deepEqual(s.run.pages('material', []), []);
  assert.equal(game({ type: 'sandbox', recipe: 'blank', size: 'small', base: 'none' }).run, undefined);
});

test('the keep falling ends the game and says so', () => {
  const s = td(), T = s.sim.td;
  T.lives = 1; T.until = 1;
  let res = null;
  s.sim.on('result', (r) => { res = r; });
  steps(s, 120 * 30);
  assert.ok(res?.custom);
  assert.equal(res.won, false);
  assert.ok(s.use('structure:wall', 30, 30).ok === false);
});

for (const [type, setup] of Object.entries({
  realm: { events: 'waves', recipe: 'greenvale' }, td: { recipe: 'greenvale' }, wildfire: { recipe: 'greenvale' }, flood: { recipe: 'greenvale' },
  cataclysm: { recipe: 'greenvale' }, garden: { recipe: 'greenvale' }, sandbox: { recipe: 'greenvale' },
})) {
  test(`${type}: saves, loads and keeps going`, () => {
    const s = game({ type, size: 'small', ...setup });
    if (s.placing) s.placeBase(...s.suggestBase());
    if (type === 'td') { s.sim.td.gold = 300; const k = s.sim.td.keep; s.run.build('archer', k.x + 24, k.y, {}); s.sim.td.until = 1; }
    steps(s, 200);
    const str = saveGame(s);
    const l = loadGame(d, str, player);
    assert.equal(l.setup.type, type);
    assert.equal(l.placing, null);
    assert.equal(l.sim.world.W, 160);
    const cells = (q) => q.sim.world.mat.reduce((a, m) => a + (m ? 1 : 0), 0);
    assert.equal(cells(l), cells(s));
    assert.equal(l.sim.creatures.list.length, s.sim.creatures.list.filter(c => c.alive && (!c.sp.boss || c.towerBoss)).length);
    if (type === 'td') {
      assert.equal(l.sim.td.structures.length, 1);
      assert.equal(l.sim.td.gold, s.sim.td.gold);
      assert.ok(l.sim.creatures.list.some(c => c.runner));
    }
    if (type === 'realm') assert.equal(l.realm.events, 'waves');
    steps(l, 60);
    assert.ok(l.sim.tick >= 60);
  });
}

test('Wildfire Watch: fires start, and a burnt forest ends it', () => {
  const s = game({ type: 'wildfire', recipe: 'greenvale', size: 'small', base: 'random' });
  steps(s, 21 * 30);
  assert.ok(s.run.fires >= 1);
  assert.ok(s.sim.world.stats.burning > 0 || s.run.fires);
  const w = s.sim.world;
  for (let i = 0; i < w.N; i++) if (w.M.tree[w.mat[i]]) w.mat[i] = 0;
  steps(s, 90);
  assert.equal(s.result?.won, false);
});

test('Rising Tide: a surge pours real liquid in; lava option pours lava', () => {
  for (const liquid of ['water', 'lava']) {
    const s = game({ type: 'flood', recipe: 'blank', size: 'small', base: 'random', liquid });
    const w = s.sim.world, id = w.M.id[liquid];
    const had = () => { let n = 0; for (let i = 0; i < w.N; i++) if (w.mat[i] === id) n++; return n; };
    const a = had();
    s.run.next = 1; steps(s, 3);
    assert.equal(s.run.surge, 1);
    assert.ok(had() > a + 40, liquid);
  }
});

test('Cataclysm: several armed villages, and clearing them all wins', () => {
  const s = game({ type: 'cataclysm', recipe: 'greenvale', size: 'medium' });
  assert.ok(s.sim.village.list.length >= 3);
  assert.ok(s.sim.creatures.list.some(c => c.sp.id === 'warden'));
  assert.equal(s.mana.max, d.gamemodes.cataclysm.fair.mana);
  steps(s, 20);
  for (const c of [...s.sim.creatures.list]) if (c.sp.kind === 'person') s.sim.creatures.remove(c);
  steps(s, 30);
  assert.equal(s.result?.won, true);
});

test('Wild Garden: more kinds climb the ladder and raise mana flow', () => {
  const s = game({ type: 'garden', recipe: 'greenvale', size: 'small' });
  const w = s.sim.world, spots = [['sheep', 40], ['deer', 44], ['rabbit', 48], ['goat', 52]];
  assert.equal(s.sim.village.list.length, 0);
  for (const [sp, x] of spots) { s.sim.creatures.add(sp, x, 40); s.sim.creatures.add(sp, x, 44); }
  const r0 = s.mana.regen;
  steps(s, 60);
  assert.ok(s.run.step >= 1);
  assert.ok(s.mana.regen >= r0);
  assert.ok(w);
});

test('tuned challenge maps are not touched by the free-map options', () => {
  const lv = d.levels.acts[0].levels[0];
  const a = createSession(d, { mode: 'challenge', level: lv });
  assert.equal(a.placing, null);
  assert.equal(a.run, undefined);
  assert.ok(FAR > 60000);
});

test('a rock on a gate does not stop building anywhere else, and a new wave clears it', () => {
  const s = td(), T = s.sim.td, w = s.sim.world;
  T.gold = 1000;
  const g = T.gates[0];
  for (let y = g.y - 4; y <= g.y + 4; y++) for (let x = g.x - 4; x <= g.x + 4; x++) if (w.inside(x, y)) w.mat[y * w.W + x] = w.M.id.boulder;
  w.mat[g.y * w.W + g.x] = w.M.id.boulder;
  steps(s, 8);
  const r = s.run.build('wall', T.keep.x + 30, T.keep.y + 30, {});
  assert.ok(r.ok, r.reason);
  T.until = 1; steps(s, 3);
  assert.equal(w.mat[g.y * w.W + g.x], 0);
});

test('a wall cannot cover the ring the road is measured from', () => {
  const s = td(), T = s.sim.td;
  T.gold = 1000;
  assert.match(s.run.build('wall', T.keep.x + 8, T.keep.y, {}).reason, /keep/);
});

test('a reach goal waits for the rest once enough have arrived', () => {
  const lv = d.levels.acts.flatMap(a => a.levels).find(l => l.id === '2-5');
  const s = createSession(d, { mode: 'challenge', level: lv });
  const g = lv.goals?.find?.(q => q.type === 'reach');
  assert.ok(g);
  const goal = s.objectives.status().find(q => /settlers/.test(q.text));
  assert.ok(goal);
  const [zx, zy] = g.zone;
  const all = s.sim.creatures.list.filter(c => c.tag === g.tag);
  assert.ok(all.length > g.count, 'more walk than the goal needs');
  steps(s, 4 * 30);
  for (const c of all.slice(0, g.count)) { c.x = zx; c.y = zy; }
  steps(s, 15);
  assert.equal(s.result, null, 'the others are still walking');
  for (const c of all.slice(g.count)) { c.x = zx; c.y = zy; }
  steps(s, 15);
  assert.equal(s.result?.won, true);
  assert.equal(s.objectives.status().find(q => /settlers/.test(q.text)).label, `${all.length}/${g.count}`);
});
