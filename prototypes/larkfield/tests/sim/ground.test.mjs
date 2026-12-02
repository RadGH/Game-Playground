// The sim on helper A's baked valley (L6 request → B): the farmer moves through step() over js/world/walk.js — house
// walls stop him and their doors let him in, deep water is a wall and shallow water is waded at half speed, fences stop
// him, a town project's barrier blocks until the save says the project opened it; tiles the Worker has not streamed yet
// are never walked onto; townsfolk routes between their schedule places never pass through a house.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFarmWorld } from '../../js/sim/world.js';
import { createGround, tileStore, joinGraph } from '../../js/sim/ground.js';
import { stepBody, WADE_MUL } from '../../js/sim/body.js';
import { blocksFor, parseWhere } from '../../js/sim/schedule.js';
import { loadData as workerLoad, createSimHost } from '../../js/worker/sim-worker.js';
import { data, fsTiles } from './helpers.mjs';

const DT = 0.05;
function farmer(seed = 5) {
  const w = createFarmWorld({ seed, data }); w.join('p1');
  let seq = 0;
  const go = (mx, mz, secs) => { const out = []; for (let k = 0; k < secs / DT; k++) { w.step(DT, [{ player: 'p1', seq: ++seq, mx, mz, act: false, held: false }]); out.push(w.save.players.p1.pos.slice()); } return out; };
  const at = (x, z) => { w.moveTo('p1', [x, 0, z]); return w.save.players.p1.pos; };
  const pos = () => w.save.players.p1.pos;
  return { w, go, at, pos, walk: () => w.ground.walk() };
}

test('the sim stands on the baked valley: spawn fits, y is the ground, the same step the client predicts with', () => {
  const F = farmer();
  assert.ok(F.w.ground, 'a ground from data.world');
  const p = F.pos();
  assert.equal(F.walk().blockedAt(p[0], p[2], 0.35), null, 'spawn is free');
  assert.ok(Math.abs(p[1] - F.walk().groundY(p[0], p[2])) < 1e-9 && p[1] > 1, `y ${p[1]}`);
  // one step of the sim == stepBody over the same walk (js/sim/body.js is what the client imports)
  const before = p.slice(), speed = data.tuning['move.jog'].value;
  F.go(0.6, -0.8, DT);
  const want = stepBody(F.walk(), before, 0.6, -0.8, speed, DT);
  assert.deepEqual(F.pos(), want.pos);
});

test('house walls stop the farmer; the door lets him in', () => {
  const F = farmer(), h = data.world.towns.lark_hollow.houses.find(q => q.id === 'farmhouse');
  F.at(h.at[0] + h.w / 2 + 1.5, h.at[1]);
  F.go(-1, 0, 2);                                                   // 10 m west into the east wall
  assert.ok(F.pos()[0] > h.at[0] + h.w / 2 - 0.2, `stopped outside at x ${F.pos()[0].toFixed(2)}`);
  F.at(h.door[0], h.door[1] + 1.2);
  F.go(0, -1, 1.2);                                                 // north through the door (the house faces south)
  assert.ok(F.pos()[2] < h.at[1] + h.d / 2 - 0.8, `inside at z ${F.pos()[2].toFixed(2)}`);
  // a chapel (no interior yet) is solid all round
  const ch = data.world.towns.town.houses.find(q => q.id === 'chapel');
  F.at(ch.at[0], ch.at[1] + ch.d / 2 + 4); F.go(0, -1, 3);
  assert.equal(F.walk().blockedAt(F.pos()[0], F.pos()[2], 0.3), null);
  assert.ok(Math.hypot(F.pos()[0] - ch.at[0], F.pos()[2] - ch.at[1]) > Math.min(ch.w, ch.d) / 2 - 0.1, 'never inside the chapel');
});

test('deep water is a wall; shallow water is waded at half speed', () => {
  const F = farmer(), pond = data.world.map.lakes.find(l => l.id === 'farm_pond');
  F.at(pond.at[0] + pond.radius[0] + 6, pond.at[1]);
  const trail = F.go(-1, 0, 8);                                     // 40 m west, straight at the pond
  for (const p of trail) assert.notEqual(F.walk().blockedAt(p[0], p[2], 0.35), 'water', `in deep water at ${p}`);
  assert.ok(F.pos()[0] > pond.at[0] + pond.radius[0] * 0.5, `stopped at the shore, x ${F.pos()[0].toFixed(1)}`);
  // a wadeable spot on the rim: the step there is half as long as on dry ground
  const W = F.walk();
  let wade = null;
  for (let a = 0; a < 64 && !wade; a++) for (let e = 0.7; e < 1.05 && !wade; e += 0.02) {
    const x = pond.at[0] + Math.cos(a / 32 * Math.PI) * pond.radius[0] * e, z = pond.at[1] + Math.sin(a / 32 * Math.PI) * pond.radius[1] * e;
    if (W.wadeAt(x, z) && W.fits(x, z, 0.35)) wade = [x, W.groundY(x, z), z];
  }
  assert.ok(wade, 'the pond has a wadeable rim');
  let best = 0;
  for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = stepBody(W, wade, mx, mz, 4, 0.05); if (!m.blocked) best = Math.max(best, Math.hypot(m.pos[0] - wade[0], m.pos[2] - wade[2])); }
  assert.ok(Math.abs(best - 4 * 0.05 * WADE_MUL) < 1e-6, `waded ${best}`);
});

test('fences stop the farmer', () => {
  const F = farmer(), W = F.walk();
  let tried = 0;
  for (const b of data.world.towns.coldwell.boxes.filter(q => q.kind === 'fence' && q.d > 2.5)) {
    const thinX = b.w < b.d, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), n = thinX ? [cs, -sn] : [sn, cs];
    const a = [b.at[0] + n[0] * 1.2, b.at[1] + n[1] * 1.2], c = [b.at[0] - n[0] * 1.2, b.at[1] - n[1] * 1.2];
    if (!W.fits(a[0], a[1], 0.35) || !W.fits(c[0], c[1], 0.35) || !W.stepOk(a[0], a[1], c[0], c[1], 0.6)) continue;
    F.at(a[0], a[1]); F.go(-n[0], -n[1], 1);
    const side = (F.pos()[0] - b.at[0]) * n[0] + (F.pos()[2] - b.at[1]) * n[1];
    assert.ok(side > 0, `crossed the fence at ${b.at}`);
    if (++tried >= 5) break;
  }
  assert.ok(tried >= 3, `${tried} fences tried`);
});

test('a project barrier blocks until the save opens it (the fallen trees on the Mill Road)', () => {
  const site = data.world.state_layer.sites.mill_road_trees, box = site.boxes[0];
  const road = data.world.map.roads.find(r => r.id === 'mill_road').pts;
  const south = road.filter(p => p[1] > box.at[1] + box.d / 2 + 3).sort((p, q) => p[1] - q[1])[0];
  const north = road.filter(p => p[1] < box.at[1] - box.d / 2 - 6).sort((p, q) => q[1] - p[1])[0];
  const run = open => {
    const F = farmer();
    if (open) F.w.save.stateLayer.open.push('mill_road_trees');
    F.at(south[0], south[1]);
    for (let k = 0; k < 8 / DT; k++) { const p = F.pos(), dx = north[0] - p[0], dz = north[1] - p[2], d = Math.hypot(dx, dz); if (d < 0.3) break; F.go(dx / d, dz / d, DT); }
    return F.pos()[2];
  };
  assert.ok(run(false) > box.at[1] + box.d / 2 - 0.1, 'stopped by the trees');
  assert.ok(run(true) < box.at[1] - box.d / 2, 'walks past once the Mill Road project opened it');
});

test('a tile the Worker has not streamed yet is never walked onto; it opens when it arrives', () => {
  const disk = fsTiles(), store = tileStore();
  for (const kind of ['nav']) for (let tx = -5; tx < 5; tx++) for (let tz = -5; tz < 5; tz++) store.put(kind, tx, tz, disk.nav(tx, tz));
  const put = (tx, tz) => { store.put('scatter', tx, tz, disk.scatter(tx, tz)); store.put('bytes', tx, tz, disk.bytes(tx, tz)); };
  put(-2, 0);
  const G = createGround({ world: { ...data.world, tiles: store } });
  let p = [-262, 0, 140];
  [p[0], p[2]] = G.standAt(p[0], p[2]);
  for (let k = 0; k < 60; k++) p = G.step(p, 1, 0, 5, DT).pos;
  assert.ok(p[0] < -256 && p[0] > -258.5, `stopped at the edge of what is loaded, x ${p[0].toFixed(2)}`);
  assert.deepEqual(G.wants(p[0], p[2], 20), [[-1, 0]]);
  put(-1, 0);
  for (let k = 0; k < 60; k++) p = G.step(p, 1, 0, 5, DT).pos;
  assert.ok(p[0] > -250, `walks on once it arrived, x ${p[0].toFixed(2)}`);
});

test('the Worker loads the valley: road graph, interiors, every nav tile, the farm\'s tiles first; more stream in as you walk', async () => {
  const json = async u => JSON.parse(await readFile(u, 'utf8'));
  const bytes = async u => { const b = await readFile(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const d = await workerLoad(new URL('../../data/', import.meta.url), json, bytes);
  const S = d.world.tiles, T = d.world.map.baked.tile;
  assert.ok(d.world.map && d.world.towns && d.world.roads?.nodes.length && d.world.interiors.farmhouse);
  assert.equal([...Array(10)].flatMap((_, i) => [...Array(10)].map((__, k) => S.has('nav', i - 5, k - 5))).filter(Boolean).length, 100);
  const o = d.world.map.farm.origin;
  assert.ok(S.loaded(Math.floor(o[0] / T), Math.floor(o[1] / T)), 'the farm\'s tile');
  assert.ok(!S.loaded(4, -5), 'a far tile waits');
  const jobs = [];
  const host = createSimHost({ data: d, seed: 2, post: () => {}, want: (tx, tz) => { const j = d.__want(tx, tz); jobs.push(j); return j; } });
  host.receive({ type: 'hello', token: 'solo', name: 'R' });
  host.world.moveTo('p1', [4 * T + 40, 0, -5 * T + 40]);
  for (let k = 0; k < 10; k++) host.tick(DT);
  await Promise.all(jobs);
  assert.ok(S.loaded(4, -5), 'streamed in around the player');
});

test('townsfolk walk between their places along nav routes: out through doors, never through a house', () => {
  const G = createGround({ world: data.world }), W = G.walk();
  assert.ok(G.nav().roadPath([-354, 60], [150, 64.5]), 'the farm lane joins the town (the road graph is one piece)');
  const joined = joinGraph(data.world.roads, graph => G.nav());
  assert.ok(Array.isArray(joined.joins));
  const P = data.world.places, near = (pt, place) => { const b = P[place]?.box; return b && pt[0] > b[0] - 1.2 && pt[0] < b[2] + 1.2 && pt[1] > b[1] - 1.2 && pt[1] < b[3] + 1.2; };
  const bad = [];
  let legs = 0;
  for (const [id, person] of Object.entries(data.people)) {
    if (id.startsWith('_')) continue;
    for (let day = 0; day < 7; day++) {
      let prev = null;
      for (const [, where] of blocksFor(person, data.schedules[person.schedule || id], day, {})) {
        const { place, spot } = parseWhere(person, where);
        if (place === 'away') { prev = null; continue; }
        const r = G.town.resolve(place, spot); assert.ok(r, `${id} ${where}`);
        if (prev && (prev.at[0] !== r.at[0] || prev.at[2] !== r.at[2])) {
          legs++;
          const line = G.town.route(prev.at, r.at);
          for (let k = 1; k < line.length; k++) {
            const [ax, az] = line[k - 1], [bx, bz] = line[k], L = Math.hypot(bx - ax, bz - az);
            for (let s = 0; s <= L; s += 0.5) {
              const pt = [ax + (bx - ax) * s / L, az + (bz - az) * s / L];
              if (near(pt, prev.place) || near(pt, place)) continue;
              const hit = W.thingAt(pt[0], pt[1], 0.05);
              if (hit && /house|wall/.test(hit.kind || '')) { bad.push(`${id} day ${day} ${prev.place}→${place} through a ${hit.kind} at ${pt.map(v => v.toFixed(1))}`); break; }
            }
          }
        }
        prev = { at: r.at, place };
      }
    }
  }
  assert.ok(legs > 100, `${legs} legs`);
  assert.equal(G.routeMisses, 0, 'every leg routed');
  assert.deepEqual(bad.slice(0, 10), []);
});
