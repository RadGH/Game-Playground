// Expansion 1 M11, the pure space rules (js/game/space.js): the launch phases and countdown, staging, the orbit screen's
// choices, the pod's start, the reentry glow (builds then fades), the parachute's safe opening height, zero-g floating
// (thrust, push off, grab a rail, drift, bounce off the hull) and the station lap. Also the shop: the rocket brings
// its landing pod (js/game/profile.js `includes`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPACE, launchPhase, countdownStep, assistLever, stageDue, orbitChoices, travelChoices, podStart, heatTarget, heatStep, chuteHeight,
  FLOAT, floatStep, hullBoxes, nearestRail, wallDistance, lapDone, arrival, moonParking } from '../js/game/space.js';
import { generateWorld } from '../js/world/worldgen.js';
import { insideStation } from '../js/world/station/stationgen.js';
import { newProfile, shopTable, applyBuy } from '../js/game/profile.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));

test('launch phases: pad -> countdown -> liftoff -> ascent -> staged -> orbit', () => {
  assert.equal(launchPhase({ alt: 0 }), 'pad');
  assert.equal(launchPhase({ alt: 0, count: 3.2 }), 'countdown');
  assert.equal(launchPhase({ alt: 5, lever: 0.6 }), 'liftoff');
  assert.equal(launchPhase({ alt: 400, lever: 1 }), 'ascent');
  assert.equal(launchPhase({ alt: 1600, lever: 1, staged: true }), 'staged');
  assert.equal(launchPhase({ alt: SPACE.orbitAlt, staged: true }), 'orbit');
  assert.ok(SPACE.orbitAlt >= 2500, 'orbit is well above anything on the 3 km map');
});

test('the countdown runs out once, then the assist opens the throttle unless you hold it back', () => {
  let c = SPACE.countdown, go = 0, frames = 0;
  while (c != null && frames < 1000) { const r = countdownStep(c, 1 / 30); c = r.left; if (r.go) go++; frames++; }
  assert.equal(go, 1); assert.ok(Math.abs(frames / 30 - SPACE.countdown) < 0.1);
  assert.deepEqual(countdownStep(null, 0.1), { left: null, go: false });
  let L = 0; for (let i = 0; i < 60; i++) L = assistLever(L, 1 / 30);
  assert.ok(L > 0.95, 'full throttle in about two seconds');
  assert.ok(assistLever(1, 0.5, 1) < 1, 'S pulls it back');
});

test('staging: asked for high up, done for you higher', () => {
  assert.equal(stageDue(100, false), null);
  assert.equal(stageDue(SPACE.stageAsk + 1, false), 'ask');
  assert.equal(stageDue(SPACE.stageAuto + 1, false), 'auto');
  assert.equal(stageDue(SPACE.stageAuto + 1, true), null);
});

test('orbit choices and the travel menus name real places', () => {
  assert.deepEqual(orbitChoices().map(c => c.place), ['station', 'moon', 'county']);
  assert.deepEqual(travelChoices('station').map(c => c.place), ['county', 'moon']);
  assert.deepEqual(travelChoices('moon').map(c => c.place), ['county', 'station']);
  assert.deepEqual(travelChoices('county'), []);
  for (const c of [...orbitChoices(), ...travelChoices('station'), ...travelChoices('moon')]) assert.doesNotMatch(c.label + c.note, /ember|veil|muster/i);
});

test('the pod starts high and fast; the glow builds while fast and fades as it slows; the chute opens in time', () => {
  const s = podStart({ x: 100, z: 200 }, 40);
  assert.equal(s.p[1], 40 + SPACE.podAlt); assert.ok(s.v[1] <= -150);
  const t = podStart({ x: 100, z: 200 }, 40, 1); assert.notDeepEqual(t.p, s.p, 'a friend starts a few metres away');
  assert.ok(heatTarget(190, 2000) > 0.9); assert.ok(heatTarget(110, 2000) < 0.25); assert.equal(heatTarget(60, 2000), 0); assert.equal(heatTarget(190, 0), 0);
  // a pod slowing from 190 to 110 m/s over 8 s: the glow rises from nothing, peaks, and falls again
  let h = 0, peak = 0, peakAt = 0;
  for (let i = 0; i <= 240; i++) { const v = 190 - 80 * Math.min(1, i / 240); h = heatStep(h, heatTarget(v, 2000), 1 / 30); if (h > peak) { peak = h; peakAt = i; } }
  assert.ok(peak > 0.6 && peakAt > 20 && peakAt < 200 && h < peak * 0.6, `peak ${peak} at ${peakAt}, end ${h}`);
  // the opening height: higher for faster, inside the limits, enough to stop at 3 g after the canopy fills
  const at110 = chuteHeight(110), at40 = chuteHeight(40);
  assert.ok(at110 > at40 && at110 >= 110 * 110 / (2 * 3 * 9.81) + 110 * 1.5, String(at110));
  assert.ok(at40 >= SPACE.chuteMin && chuteHeight(400) <= SPACE.chuteMax);
});

test('zero-g: the keys push gently, Space pushes off a wall, E grabs a rail and holds you still, the hull bounces you', () => {
  const W = generateWorld({ seed: 7, map: 'station' });
  const hull = { boxes: hullBoxes(W.objects), rails: W.station.handholds };
  assert.ok(hull.boxes.length > 30 && hull.rails.length > 10);
  // the hub is 8 m across: float from the middle toward +x with the keys
  const st = { p: [0, 0, 0], v: [0, 0, 0], held: null };
  for (let i = 0; i < 60; i++) floatStep(st, { move: [1, 0, 0] }, 1 / 30, hull);
  assert.ok(st.v[0] > 0.8 && st.v[0] < FLOAT.max, `gentle: ${st.v[0]}`);
  for (let i = 0; i < 600; i++) floatStep(st, { move: [1, 0, 0] }, 1 / 30, hull);
  assert.ok(Math.hypot(...st.v) <= FLOAT.max + 0.05, 'the keys alone never go past the cap');
  // drift: no keys, only a tiny slowing
  const d = { p: [0, 0, 0], v: [0, 0, 1], held: null };
  floatStep(d, {}, 1, hull);
  assert.ok(d.v[2] > 0.9 && d.v[2] < 1, 'drifts on');
  // push off: away from a wall it does nothing, next to one it kicks you along the look direction
  const far = { p: [0, 0, 0], v: [0, 0, 0], held: null };
  assert.equal(floatStep(far, { kick: true, look: [1, 0, 0] }, 1 / 30, hull).kicked, false);
  const near = { p: [0, -3.4, 0.8], v: [0, 0, 0], held: null };      // near the hub floor
  assert.ok(wallDistance(near.p, hull.boxes) < FLOAT.reach);
  const r = floatStep(near, { kick: true, look: [0, 0.6, 0.8] }, 1 / 30, hull);
  assert.ok(r.kicked && near.v[1] > 1.5 && near.v[2] > 2, JSON.stringify(near.v));
  // the hull: fly at a wall and come back off it, never through it
  const b = { p: [2.5, 2.5, 2.5], v: [4, 0, 0], held: null };      // beside the lab tunnel, at the hub wall
  let bumped = false;
  for (let i = 0; i < 90; i++) bumped = floatStep(b, {}, 1 / 30, hull).bumped || bumped;
  assert.ok(bumped && b.v[0] < 0 && b.p[0] < 4, JSON.stringify(b));
  assert.ok(insideStation(W, ...b.p), 'still inside the station');
  // grab: next to a rail E holds you still; E again lets go
  const rail = W.station.handholds[0], g = { p: [rail.x + 0.5, rail.y + 0.3, rail.z], v: [1, 0, 0], held: null };
  const n = nearestRail(g.p, hull.rails); assert.ok(n.d < FLOAT.grab);
  assert.ok(floatStep(g, { grab: true }, 1 / 30, hull).grabbed);
  const at = g.p.slice(); for (let i = 0; i < 30; i++) floatStep(g, { move: [1, 0, 0] }, 1 / 30, hull);
  assert.deepEqual(g.p, at, 'held still');
  assert.ok(floatStep(g, { grab: true }, 1 / 30, hull).released);
  // a lap: every room
  assert.ok(!lapDone(['hub', 'dock'], W.station.rooms));
  assert.ok(lapDone(W.station.rooms.map(x => x.id), W.station.rooms));
});

test('arrivals: the docking hatch is inside the station; the Moon arrival stands beside a rover on Greywatch Landing', () => {
  const W = generateWorld({ seed: 7, map: 'station' });
  for (let k = 0; k < 4; k++) assert.ok(insideStation(W, ...arrival('station', k)), 'arrival ' + k);
  const M = generateWorld({ seed: 7, map: 'moon' });
  const a = arrival('moon', 0), rover = moonParking()[0], L = M.sites.landing;
  assert.equal(rover.vehicle, 'moon_rover');
  assert.ok(Math.hypot(a[0] - L.x, a[2] - L.z) < L.r, 'on the landing pad');
  assert.ok(Math.hypot(a[0] - rover.x, a[2] - rover.z) < 10, 'a rover right there');
  // the garage rovers stand on the Moon map's own garage pads
  for (const m of moonParking().slice(1)) assert.ok(M.sites.pads.some(p => Math.hypot(p.x - m.x, p.z - m.z) < 0.5));
  assert.ok(Math.abs(M.gravity - 1.62) < 1e-9);
});

test('the shop: the rocket is the dearest thing for sale, lives in vehicles.json, and brings the landing pod', () => {
  const shop = json('shop.json'), T = shopTable(shop), V = json('vehicles.json').vehicles.map(v => v.id);
  const rocket = T.get('rocket');
  assert.ok(rocket && !rocket.soon);
  for (const r of T.values()) if (r.id !== 'rocket') assert.ok(r.price < rocket.price, r.id);
  for (const id of ['rocket', 'landing_pod', 'moon_rover']) assert.ok(V.includes(id), id);
  const P = newProfile(); P.gold = rocket.price + 5;
  const r = applyBuy(P, T, 'rocket');
  assert.ok(r.ok); assert.equal(P.gold, 5);
  assert.ok(P.owned.vehicles.includes('rocket') && P.owned.vehicles.includes('landing_pod'));
  const ach = json('achievements.json').achievements;
  for (const id of ['launch_rocket', 'orbit', 'docked', 'station_lap', 'moon_landing', 'pod_home', 'pod_bail']) assert.ok(ach.some(a => a.id === id), id);
});
