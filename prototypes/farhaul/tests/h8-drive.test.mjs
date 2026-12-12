// H8: the game's top speeds on Drive Kit's real physics (Jolt in Node), with the game's governor (js/sim/vehicles.js
// govern) — each vehicle against the design's §6.1 table (bicycle 28, motorbike 85, jeep 100, hauler 80 km/h flat), the
// jeep's tuned engine (the card says 108) and an empty tank (no drive). Lead decision 12-12: Drive Kit's jeep reaches
// ~137 km/h flat; the game caps it at 100.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrive } from '../../../drivekit/js/drive.js';
import { vehicleStats, govern } from '../js/sim/vehicles.js';
import { loadData } from './helpers.mjs';

const data = loadData();
const FAR = [30000, -22000], flat = { heightAt: () => 250 };

async function topSpeed(kind, modules = [], fuel = null, secs = 50) {
  const K = data.vehicles.kinds[kind], st = vehicleStats(data, { kind, modules });
  const d = await createDrive({ ground: flat, surface: () => 'grass' });
  const v = d.addVehicle(K.preset, null, { at: FAR, shell: K.shell });
  if (modules.length) d.setModules(v, modules);
  d.enter(v, 'me', 0);
  let top = 0;
  for (let i = 0; i < secs * 60; i++) {
    const kmh = v.state.forward * 3.6;
    const g = govern({ throttle: 1, steer: 0, handbrake: 0 }, kmh, st, fuel);
    v.drive(g); d.step(1 / 60);
    top = Math.max(top, v.state.forward * 3.6);
  }
  d.dispose();
  return { top, cap: st.topSpeed };
}

test('governed top speeds on the flat match the design (§6.1) within 3 km/h, never over by more than 1', async () => {
  const out = {};
  for (const kind of Object.keys(data.vehicles.kinds)) {
    const { top, cap } = await topSpeed(kind);
    out[kind] = Math.round(top * 10) / 10;
    assert.ok(top <= cap + 1, `${kind}: ${top.toFixed(1)} km/h, cap ${cap}`);
    assert.ok(top >= cap - 3, `${kind}: reaches its top speed (${top.toFixed(1)} of ${cap})`);
  }
  console.log('governed top speeds (km/h):', JSON.stringify(out));
});

test('the jeep\'s tuned engine raises the cap to what its card says (108 km/h); an empty tank gives no drive', async () => {
  const t = await topSpeed('jeep', [{ id: 'tunedEngine', tier: 1 }]);
  assert.equal(t.cap, 108);
  assert.ok(t.top > 105 && t.top <= 109, `tuned jeep ${t.top.toFixed(1)} km/h`);
  const e = await topSpeed('jeep', [], 0, 5);
  assert.ok(e.top < 1, `no fuel: ${e.top.toFixed(2)} km/h`);
  const b = await topSpeed('bicycle', [], null, 20);
  assert.ok(b.top > 20, 'the bicycle needs no fuel');
});
