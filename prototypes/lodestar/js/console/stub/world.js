// STAND-IN world + sim for the console while M1 builds the real cell world, renderer and worker (PLAN M2: "until M1
// lands, render a placeholder world behind the same interface"). Pure: no DOM, no clock, no Math.random — it could run
// in a worker unchanged. It speaks the §1.2 frame shape and the §3.3 / §3.4 command and event shapes, so the console
// never knows which world is on the other end of the link (js/console/link.js).
//
//   const sim = createStubSim({ seed, cells: 1536, consoleData });
//   sim.send({ t: 'drawWall', base: 'home', pts, closed: false });
//   const frame = sim.step();          // one tick → { tick, base, size, chunks?, fields?, entMeta?, hud, events }

import { MAT, CELL, STUB_MATERIALS } from './materials.js';
import { updateFog } from './fog.js';

export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Value noise on a lattice of `step` cells, smooth-interpolated. */
function vnoise(x, y, step, s) {
  const gx = x / step, gy = y / step, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x, y, s) => vnoise(x, y, 96, s) * 0.55 + vnoise(x, y, 40, s + 7) * 0.3 + vnoise(x, y, 14, s + 13) * 0.15;

export function generateStubMap(seed, N) {
  const rnd = mulberry(seed ^ 0x51ed);
  const cw = N / 64;
  const cells = new Uint32Array(N * N);
  const hq = { x: Math.round(N * (0.52 + rnd() * 0.06)), y: Math.round(N * (0.52 + rnd() * 0.06)) };
  // moisture / vegetation on a coarse grid, sampled per cell with a little jitter
  const C = 4, cwq = N / C;
  const moist = new Float32Array(cwq * cwq);
  for (let y = 0; y < cwq; y++) for (let x = 0; x < cwq; x++) moist[y * cwq + x] = fbm(x * C, y * C, seed);
  const riverPhase = rnd() * Math.PI * 2, riverX = N * (0.26 + rnd() * 0.06);
  const fords = [0.22, 0.5, 0.78].map(f => Math.round(N * (f + (rnd() - 0.5) * 0.06)));
  const lake = { x: N * (0.72 + rnd() * 0.06), y: N * (0.2 + rnd() * 0.05), r: N * 0.06 };
  const lava = { x: N * (0.8 + rnd() * 0.05), y: N * (0.8 + rnd() * 0.05), r: N * 0.055 };
  const plateau = { x: N * (0.6 + rnd() * 0.06), y: N * (0.34 + rnd() * 0.04), rx: N * 0.075, ry: N * 0.045 };
  for (let y = 0; y < N; y++) {
    const rx = riverX + Math.sin(y / N * Math.PI * 2.3 + riverPhase) * N * 0.05 + (vnoise(0, y, 60, seed + 3) - 0.5) * N * 0.04;
    const ford = fords.some(f => Math.abs(y - f) < 10);
    const deepW = ford ? 0 : 7 + vnoise(5, y, 30, seed + 4) * 5, shallowW = deepW + 6 + vnoise(9, y, 22, seed + 5) * 4;
    for (let x = 0; x < N; x++) {
      const m = moist[((y / C) | 0) * cwq + ((x / C) | 0)] + (hash2(x, y, seed) - 0.5) * 0.05;
      let mat = m > 0.6 ? MAT.forest : m > 0.33 ? MAT.grass : m > 0.24 ? MAT.dry_grass : MAT.sand;
      let flags = 0, amt = 0;
      const dr = Math.abs(x - rx);
      if (dr < deepW) mat = MAT.deep; else if (dr < shallowW) mat = MAT.shallow; else if (dr < shallowW + 3) mat = MAT.sand;
      const dl = Math.hypot(x - lake.x, y - lake.y) + (vnoise(x, y, 20, seed + 8) - 0.5) * 18;
      if (dl < lake.r * 0.7) mat = MAT.deep; else if (dl < lake.r) mat = MAT.shallow; else if (dl < lake.r + 4) mat = MAT.sand;
      const dv = Math.hypot(x - lava.x, y - lava.y) + (vnoise(x, y, 16, seed + 9) - 0.5) * 30;
      if (dv < lava.r) { mat = MAT.lava; amt = 255; } else if (dv < lava.r + 14) mat = MAT.basalt;
      const pe = Math.hypot((x - plateau.x) / plateau.rx, (y - plateau.y) / plateau.ry) + (vnoise(x, y, 24, seed + 10) - 0.5) * 0.08;
      const gap = Math.abs(Math.atan2(y - plateau.y, x - plateau.x) - 2.2) < 0.18;   // one way up
      if (pe < 1 && pe > 0.965 && !gap && mat !== MAT.deep) { mat = MAT.cliff; flags |= CELL.EDGE; }
      else if (pe <= 0.965 && mat !== MAT.deep && mat !== MAT.shallow) mat = m > 0.5 ? MAT.grass : MAT.dry_grass;
      const dh = Math.hypot(x - hq.x, y - hq.y);
      if (dh < 30) mat = MAT.soil;
      cells[y * N + x] = CELL.make(mat, 60, amt, flags);
    }
  }
  // outcrops: surface ore you can see from the start (limited amounts: the amt byte)
  const kinds = ['copper_ore', 'iron_ore', 'coal', 'stone', 'crystal', 'copper_ore'];
  const outcrops = [];
  kinds.forEach((k, i) => {
    const a = i / kinds.length * Math.PI * 2 + rnd(), d = 70 + rnd() * 150 + i * 10;
    const ox = Math.round(hq.x + Math.cos(a) * d), oy = Math.round(hq.y + Math.sin(a) * d), r = 6 + rnd() * 5;
    outcrops.push({ res: k, x: ox, y: oy });
    for (let y = oy - 14; y <= oy + 14; y++) for (let x = ox - 14; x <= ox + 14; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const i2 = y * N + x, here = cells[i2] & 0xff;
      if (here === MAT.deep || here === MAT.shallow || here === MAT.lava || here === MAT.cliff) continue;
      if (Math.hypot(x - ox, y - oy) + (hash2(x, y, seed + i) - 0.5) * 5 < r) cells[i2] = CELL.make(MAT[k], 60, 120 + ((hash2(x, y, i) * 100) | 0));
    }
  });
  // a forest fire inside sensor range, so smoke and its blindfold can be seen from the first minute
  const fire = { x: Math.round(hq.x + 74), y: Math.round(hq.y - 46) };
  for (let y = fire.y - 16; y <= fire.y + 16; y++) for (let x = fire.x - 16; x <= fire.x + 16; x++) {
    const d = Math.hypot(x - fire.x, y - fire.y) + (hash2(x, y, seed + 99) - 0.5) * 6;
    const i2 = y * N + x;
    if (d < 7) cells[i2] = CELL.make(MAT.forest, 220, 90, CELL.BURNING);
    else if (d < 13) cells[i2] = CELL.make(MAT.scorched, 90, 0, CELL.SCORCHED);
  }
  // chunk the grid (64×64, §3.1)
  const chunks = [];
  for (let cy = 0; cy < cw; cy++) for (let cx = 0; cx < cw; cx++) {
    const a = new Uint32Array(4096);
    for (let y = 0; y < 64; y++) a.set(cells.subarray((cy * 64 + y) * N + cx * 64, (cy * 64 + y) * N + cx * 64 + 64), y * 64);
    chunks.push({ cx, cy, cells: a });
  }
  return { N, cells, chunks, hq, fire, outcrops, lava, lake };
}

const STUB_LINES = {
  refused: {
    build: 'Nothing to build with yet — the Build Ledger arrives when the HQ is raised.',
    drawWall: 'No wall crews on the roster yet. The line was not laid.',
    drawRoad: 'No road crews on the roster yet. The line was not laid.',
    drawRail: 'Rails are not available yet.',
    setOrder: 'No squads to give orders to yet.',
    demolish: 'Nothing of ours there to clear.',
  },
};

export function createStubSim({ seed = 1, cells = 1536, consoleData }) {
  const stub = consoleData.stub, sight = consoleData.sight;
  const map = generateStubMap(seed, cells);
  const N = map.N, qw = N / 4, qh = N / 4;
  const fog = new Uint8Array(qw * qh), gas = new Uint8Array(qw * qh), light = new Uint8Array(qw * qh), wet = new Uint8Array(qw * qh);
  const rnd = mulberry(seed ^ 0xa11);
  // static light: HQ lamps, fire glow, lava glow (quarter-res, 0..255)
  const addLight = (x, y, r, k = 255) => {
    const q0x = Math.max(0, ((x - r) >> 2)), q1x = Math.min(qw - 1, ((x + r) >> 2)), q0y = Math.max(0, ((y - r) >> 2)), q1y = Math.min(qh - 1, ((y + r) >> 2));
    for (let qy = q0y; qy <= q1y; qy++) for (let qx = q0x; qx <= q1x; qx++) {
      const d = Math.hypot(qx * 4 + 2 - x, qy * 4 + 2 - y) / r;
      if (d < 1) light[qy * qw + qx] = Math.max(light[qy * qw + qx], Math.round(k * (1 - d * d)));
    }
  };
  addLight(map.hq.x, map.hq.y, stub.hqLampRadius);
  addLight(map.fire.x, map.fire.y, stub.fireLightRadius, 230);
  for (let qy = 0; qy < qh; qy += 2) for (let qx = 0; qx < qw; qx += 2) if ((map.cells[(qy * 4) * N + qx * 4] & 0xff) === MAT.lava) addLight(qx * 4, qy * 4, stub.lavaLightRadius, 200);
  const fires = [], pots = [];
  for (let qy = 0; qy < qh; qy++) for (let qx = 0; qx < qw; qx++) if (map.cells[(qy * 4 + 2) * N + qx * 4 + 2] & CELL.BURNING) fires.push(qy * qw + qx);
  const box = { x0: qw, y0: qh, x1: 0, y1: 0 };
  for (const q of fires) { const x = q % qw, y = (q / qw) | 0; box.x0 = Math.min(box.x0, x - 70); box.x1 = Math.max(box.x1, x + 70); box.y0 = Math.min(box.y0, y - 70); box.y1 = Math.max(box.y1, y + 70); }
  box.x0 = Math.max(1, box.x0); box.y0 = Math.max(1, box.y0); box.x1 = Math.min(qw - 2, box.x1); box.y1 = Math.min(qh - 2, box.y1);

  let tick = 0, forceFog = false, hourOffset = 0, sentChunks = false, wind = { x: 1, y: 0 }, windAcc = 0;
  const queue = [], events = [];
  const sensors = [{ x: map.hq.x, y: map.hq.y, r: sight.hqSensorRadius }];
  const hq = { id: 1, kind: 'building', type: 'hq', base: 'home', x: map.hq.x * 256, y: map.hq.y * 256, hp: 1, hpMax: 1, team: 0, w: 48, h: 48, rot: 0, built: 1, stub: true };

  const hourAt = t => (stub.startHour + hourOffset + (t / stub.dayTicks) * 24) % 24;
  const dayAt = t => 1 + Math.floor((stub.startHour + hourOffset + (t / stub.dayTicks) * 24) / 24);
  function daylightAt(h) {
    // dawn 5–7, dusk 18–20; full day 255, night 20 (never pitch black: starlight)
    const up = h < 5 ? 0 : h < 7 ? (h - 5) / 2 : h < 18 ? 1 : h < 20 ? 1 - (h - 18) / 2 : 0;
    return Math.round(20 + up * 235);
  }
  function stepGas() {
    for (const q of fires) gas[q] = Math.min(255, gas[q] + stub.smokePerFire);
    windAcc += 1;
    const shift = windAcc % 3 === 0;                     // smoke drifts one quarter cell downwind every 3rd gas step
    const src = gas.slice();
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
      const i = y * qw + x;
      const fromX = shift ? x - wind.x : x, fromY = shift ? y - wind.y : y;
      const j = fromY * qw + fromX;
      const mixed = (src[j] * 4 + src[j - 1] + src[j + 1] + src[j - qw] + src[j + qw]) >> 3;
      gas[i] = Math.max(0, mixed - (mixed > 0 ? stub.smokeDecay : 0));
    }
    for (const q of fires) gas[q] = Math.min(255, gas[q] + stub.smokePerFire);
    for (const q of pots) gas[q] = 255;
  }
  function fogStep() {
    return updateFog(fog, { qw, qh, sensors, gas, light, daylight: daylightAt(hourAt(tick)) }, sight);
  }
  function handle(cmd) {
    if (!cmd || typeof cmd.t !== 'string') return;
    if (cmd.t === 'debug.hour') { hourOffset = ((cmd.hour - hourAt(tick)) + hourOffset + 48) % 24; fogStep(); forceFog = true; return; }
    if (cmd.t === 'debug.event') { events.push({ ...cmd.event, tick, base: 'home' }); return; }
    if (cmd.t === 'debug.smoke') {                     // a test smoke pot: a permanent smoke source at (x, y)
      const qx = cmd.x >> 2, qy = cmd.y >> 2, q = qy * qw + qx; pots.push(q); gas[q] = 255;
      box.x0 = Math.max(1, Math.min(box.x0, qx - 70)); box.x1 = Math.min(qw - 2, Math.max(box.x1, qx + 70));
      box.y0 = Math.max(1, Math.min(box.y0, qy - 70)); box.y1 = Math.min(qh - 2, Math.max(box.y1, qy + 70));
      fogStep(); forceFog = true; return;
    }
    const why = STUB_LINES.refused[cmd.t] || (/^(drawWall|drawRoad|drawRail|build|demolish|setOrder)$/.test(cmd.t) ? 'Not available yet.' : null);
    if (why) events.push({ e: 'refused', tick, base: 'home', cmd: cmd.t, why });
  }

  return {
    size: [N, N], map,
    send(cmd) { queue.push(cmd); },
    /** Run one tick; returns the frame the console should ingest (chunks only the first time — cells never change here). */
    step() {
      tick++;
      while (queue.length) handle(queue.shift());
      let gasChanged = false, fogChanged = forceFog; forceFog = false;
      if (tick % 2 === 0) { stepGas(); gasChanged = true; }
      if (tick % 20 === 0 || tick === 1) { fogStep(); fogChanged = true; }
      if (tick % 1200 === 0) { const a = rnd() * Math.PI * 2; wind = { x: Math.round(Math.cos(a)), y: Math.round(Math.sin(a)) }; if (!wind.x && !wind.y) wind.x = 1; }
      if (tick === 2) {
        events.push({ e: 'radio', tick, base: 'home', who: 'Signals', text: 'Scope is warm, Commander. Smoke to the east of the HQ — a forest fire. Sensors cannot see through it.' });
        events.push({ e: 'fire', tick, base: 'home', x: map.fire.x, y: map.fire.y, size: 8 });
        events.push({ e: 'teletype', tick, base: 'home', who: 'High Command', text: 'COMMANDER. THE BUNKER IS YOURS. HQ SENSORS REACH 160 CELLS. MORE MACHINES WILL BE DELIVERED AS THEY ARE EARNED.', red: true });
      }
      const h = hourAt(tick);
      const frame = {
        tick, base: 'home', size: [N, N],
        hud: { day: dayAt(tick), hour: h, daylight: daylightAt(h), wind: { ...wind }, sensors },
        events: events.splice(0),
      };
      if (!sentChunks) { frame.chunks = map.chunks.map(c => ({ cx: c.cx, cy: c.cy, cells: c.cells.slice() })); frame.entMeta = [hq]; sentChunks = true; }
      if (gasChanged || fogChanged) {
        frame.fields = { qw, qh };
        if (gasChanged) frame.fields.gas = gas.slice();
        if (fogChanged) { frame.fields.fog = fog.slice(); frame.fields.light = light.slice(); frame.fields.wet = wet; if (tick === 1) frame.fields.gas = gas.slice(); }
      }
      return frame;
    },
    /** Paused: answer queued commands without moving time. */
    flush() {
      if (!queue.length) return null;
      while (queue.length) handle(queue.shift());
      const frame = { tick, base: 'home', size: [N, N], events: events.splice(0), hud: { day: dayAt(tick), hour: hourAt(tick), daylight: daylightAt(hourAt(tick)), wind: { ...wind }, sensors } };
      if (forceFog) { forceFog = false; frame.fields = { qw, qh, fog: fog.slice(), light: light.slice(), gas: gas.slice(), wet }; }
      return frame;
    },
    get tick() { return tick; },
    peek: () => ({ fog, gas, light, qw, qh, daylight: daylightAt(hourAt(tick)), hour: hourAt(tick) }),
    materials: STUB_MATERIALS,
  };
}
