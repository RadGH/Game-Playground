// Realm Kit W5 — the weather model (js/weather.js): same seed + time = same weather, fronts move with the wind, the rain
// shadow is drier, snow only where it is cold, smooth in space and time, rebuilt realms agree. ~25 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { createWeather, KIND_WEATHER, WEATHER_KINDS } from '../js/weather.js';

const realm = generateRealm({ grid: 1024 }, 1);
const S = realm.size, W = realm.weather;
const lands = realm.features.filter(f => f.kind === 'land');
const NUMS = ['cloud', 'precip', 'rain', 'snow', 'fog', 'wind', 'gust', 'wet', 'snowCover', 'lightning', 'tempC'];
// a small seeded walk over the realm (the same points every run)
let s0 = 12345;
const rnd = () => { s0 = (Math.imul(s0, 1664525) + 1013904223) >>> 0; return s0 / 4294967296; };

test('same seed + time = the same weather (and a realm rebuilt from its data agrees)', () => {
  const again = realmFromData(realm.data());
  const W2 = createWeather(realm);                       // a second model on the same realm
  for (let i = 0; i < 200; i++) {
    const x = rnd() * S, z = rnd() * S, t = rnd() * 24 * 20;
    const a = W.at(x, z, t), b = W2.at(x, z, t), c = again.weatherAt(x, z, t);
    for (const k of NUMS) { assert.equal(a[k], b[k], `${k} at ${x},${z},${t}`); assert.equal(a[k], c[k], `${k} rebuilt`); }
    assert.equal(a.kind, c.kind);
  }
  // and time matters: the weather is not the same all day
  let diff = 0;
  for (let i = 0; i < 50; i++) { const x = rnd() * S, z = rnd() * S; if (Math.abs(W.at(x, z, 10).cloud - W.at(x, z, 40).cloud) > 0.05) diff++; }
  assert.ok(diff > 10, `the sky changes over a day (${diff} of 50 places)`);
});

test('fronts move across the realm with the wind', () => {
  const wa = realm.fields.wind;
  let checked = 0;
  for (let t = 0; t < 24 * 10; t += 6) {
    for (const s of W.systems(t)) {
      // its heading is the world's wind ± 25°
      const d = Math.atan2(Math.sin(Math.atan2(s.dir[1], s.dir[0]) - wa), Math.cos(Math.atan2(s.dir[1], s.dir[0]) - wa));
      assert.ok(Math.abs(d) < 0.46, `system ${s.k} heads ${d.toFixed(2)} rad off the wind`);
      // two hours later its line is 2 × speed further along its heading
      const later = W.systems(t + 2).find(q => q.k === s.k);
      if (!later) continue;
      const moved = (later.at[0] - s.at[0]) * s.dir[0] + (later.at[1] - s.at[1]) * s.dir[1];
      assert.ok(Math.abs(moved - 2 * s.speed) < 1, `moved ${moved.toFixed(0)} m, expected ${2 * s.speed}`);
      checked++;
    }
  }
  assert.ok(checked > 5, `systems checked: ${checked}`);
  // a front's rain reaches a place downwind later than a place upwind of it, by about distance / speed
  let ok = 0, tried = 0;
  for (let t = 24; t < 24 * 12 && tried < 12; t += 4) {
    const s = W.systems(t).filter(q => q.strength > 0.45 && q.type !== 'squall').sort((a, b) => b.strength - a.strength)[0];
    if (!s) continue;
    const mid = s.line(20).reduce((b, p) => (p[2] > b[2] ? p : b));
    const A = [mid[0] - s.dir[0] * 6000, mid[1] - s.dir[1] * 6000], B = [mid[0] + s.dir[0] * 6000, mid[1] + s.dir[1] * 6000];
    const tA = W.nextPeak(A[0], A[1], t - 1, 6), tB = W.nextPeak(B[0], B[1], t - 1, 6);
    if (tA.precip < 0.05 || tB.precip < 0.05) continue;
    tried++;
    const expect = 12000 / s.speed;
    if (tB.t > tA.t && Math.abs(tB.t - tA.t - expect) < 1.25) ok++;
  }
  assert.ok(tried >= 3 && ok >= tried * 0.7, `downwind rain later than upwind: ${ok} of ${tried}`);
});

test('the rain shadow is drier: the lee of a range gets less rain than its windward side', () => {
  const wx = Math.cos(realm.fields.wind), wz = Math.sin(realm.fields.wind);
  const pairs = [];
  for (let i = 0; i < 3000 && pairs.length < 14; i++) {
    const x = rnd() * S, z = rnd() * S, qx = x + wx * 9000, qz = z + wz * 9000;
    if (qx < 0 || qz < 0 || qx > S || qz > S) continue;
    const hp = realm.planH(x, z), hq = realm.planH(qx, qz);
    if (hp < 5 || hq < 5) continue;
    let ridge = -1e9; for (let k = 1; k < 18; k++) ridge = Math.max(ridge, realm.planH(x + wx * 500 * k, z + wz * 500 * k));
    if (ridge > Math.max(hp, hq) + 700) pairs.push([x, z, qx, qz]);
  }
  assert.ok(pairs.length >= 5, `pairs across a range: ${pairs.length}`);
  const mean = (x, z) => { let s = 0; for (let t = 0; t < 24 * 24; t += 1) s += W.at(x, z, t).precip; return s / (24 * 24); };
  let wetter = 0, sumW = 0, sumL = 0;
  for (const [x, z, qx, qz] of pairs) { const a = mean(x, z), b = mean(qx, qz); sumW += a; sumL += b; if (a > b) wetter++; }
  assert.ok(wetter >= pairs.length * 0.7, `windward wetter in ${wetter} of ${pairs.length}`);
  assert.ok(sumW > sumL * 1.25, `windward ${sumW.toFixed(3)} vs lee ${sumL.toFixed(3)}`);
  // and over the realm: the humid third gets clearly more rain than the dry third
  const pts = lands.map(f => [f.x, f.z, realm.fields.rainAt(f.x, f.z)]).sort((a, b) => a[2] - b[2]);
  const third = Math.max(1, Math.floor(pts.length / 3));
  const avg = list => list.reduce((s, [x, z]) => s + mean(x, z), 0) / list.length;
  assert.ok(avg(pts.slice(-third)) > avg(pts.slice(0, third)) * 1.4, 'humid lands wetter than dry lands');
});

test('snow falls (and lies) only where it is cold; rain only where it is not frozen', () => {
  const cold = generateRealm({ size: 16384, grid: 512, temp: 0.12 }, 4);
  const Wc = cold.weather, Sc = cold.size;
  let snowy = 0, rainy = 0;
  for (const [R, Ww, SS] of [[realm, W, S], [cold, Wc, Sc]]) {
    for (let i = 0; i < 1500; i++) {
      const x = rnd() * SS, z = rnd() * SS, t = rnd() * 24 * 15, w = Ww.at(x, z, t);
      if (w.snow > 0.02) { snowy++; assert.ok(w.tempC < 2.05, `snow at ${w.tempC.toFixed(1)} °C`); }
      if (w.rain > 0.02) { rainy++; assert.ok(w.tempC > -0.55, `rain at ${w.tempC.toFixed(1)} °C`); }
      if (w.snowCover > 0.02) assert.ok(w.tempC < 7, `snow lying at ${w.tempC.toFixed(1)} °C`);
    }
  }
  assert.ok(snowy > 10, `snow somewhere in the cold realm (${snowy})`);
  assert.ok(rainy > 10, `rain somewhere (${rainy})`);
  // snow falls on the peaks before the plains: over the cold realm, snow is more common high up
  const hi = [], lo = [];
  for (let i = 0; i < 4000; i++) { const x = rnd() * Sc, z = rnd() * Sc, h = cold.planH(x, z); if (h > 900) hi.push([x, z]); else if (h > 0 && h < 250) lo.push([x, z]); }
  const share = list => { let n = 0, s = 0; for (const [x, z] of list.slice(0, 120)) for (let t = 0; t < 24 * 6; t += 2) { const w = Wc.at(x, z, t); if (w.precip > 0.05) { n++; if (w.snow > w.rain) s++; } } return n ? s / n : 0; };
  if (hi.length > 20 && lo.length > 20) assert.ok(share(hi) >= share(lo), 'precipitation high up is snow at least as often as low down');
});

test('the weather is smooth in space and in time (no switches from place to place or minute to minute)', () => {
  // a plausible rate (a front's cloud edge passes in minutes, not seconds), and no jumps: a step ten times smaller changes
  // every number about ten times less (a switch would change it as much in 6 s or 0.7 m as in a minute or 7 m)
  const rate = { cloud: 0.1, precip: 0.1, rain: 0.1, snow: 0.1, fog: 0.05, wind: 0.08, gust: 0.06, wet: 0.08, snowCover: 0.05, lightning: 0.2, tempC: 1 };      // (tempC follows the height: 1 °C over 7 m is a 27 m step up a cliff)
  const worst = { space: {}, time: {}, space10: {}, time10: {} };
  for (let i = 0; i < 600; i++) {
    const x = rnd() * S, z = rnd() * S, t = rnd() * 24 * 20;
    const a = W.at(x, z, t), b = W.at(x + 6, z - 4, t), c = W.at(x, z, t + 1 / 60), b2 = W.at(x + 0.6, z - 0.4, t), c2 = W.at(x, z, t + 1 / 600);
    for (const k of Object.keys(rate)) {
      worst.space[k] = Math.max(worst.space[k] || 0, Math.abs(a[k] - b[k])); worst.time[k] = Math.max(worst.time[k] || 0, Math.abs(a[k] - c[k]));
      worst.space10[k] = Math.max(worst.space10[k] || 0, Math.abs(a[k] - b2[k])); worst.time10[k] = Math.max(worst.time10[k] || 0, Math.abs(a[k] - c2[k]));
    }
  }
  for (const k of Object.keys(rate)) {
    assert.ok(worst.space[k] <= rate[k], `${k} changes ${worst.space[k].toFixed(3)} over 7 m`);
    assert.ok(worst.time[k] <= rate[k], `${k} changes ${worst.time[k].toFixed(3)} in a minute`);
    assert.ok(worst.space10[k] <= rate[k] * 0.2, `${k} jumps ${worst.space10[k].toFixed(4)} over 0.7 m`);
    assert.ok(worst.time10[k] <= rate[k] * 0.2, `${k} jumps ${worst.time10[k].toFixed(4)} in 6 s`);
  }
});

test('every place gets weather of several kinds; picked kinds are complete', () => {
  for (const f of lands.slice(0, 4)) {
    const kinds = new Set(); let rain = 0, n = 0;
    for (let t = 0; t < 24 * 30; t += 0.5) { const w = W.at(f.x, f.z, t); kinds.add(w.kind); assert.ok(WEATHER_KINDS.includes(w.kind)); if (w.precip > 0.1) rain++; n++; }
    assert.ok(kinds.size >= 3, `${f.id}: ${[...kinds]}`);
    assert.ok(rain / n > 0.01 && rain / n < 0.45, `${f.id}: rain ${(rain / n).toFixed(3)} of the time`);
  }
  for (const k of WEATHER_KINDS) for (const n of ['cloud', 'precip', 'rain', 'snow', 'fog', 'wind', 'gust', 'wet', 'snowCover', 'lightning']) assert.equal(typeof KIND_WEATHER[k][n], 'number', `${k}.${n}`);
});
