// The sim worker (PLAN §1.2). Owns the world; the page only sends commands and draws frames.
//
// In:  { type: 'init', base, seed, size }            build the map (data fetched from `base`)
//      { type: 'view', x0, y0, x1, y1 }              cells on the scope (only these chunks are sent)
//      { type: 'rate', tps }                         0 (pause) / 20 / 40 / 80 ticks a second
//      { type: 'cmd', cmd: { t, ...args } }          world commands (M1: dev.* paint toy commands)
//      { type: 'step', n }                           run n ticks now (tests, paused stepping)
//      { type: 'flush', id }                         send a frame now even when paused (frames echo `ack: id`)
//      { type: 'resend' }                            forget what was sent (render lost its copy)
// Out: { type: 'ready', W, H, meta, materials }
//      { type: 'frame', tick, chunks: [ci, ArrayBuffer]..., gas: [ci, ArrayBuffer]..., debris, events, stats }
//      Every chunk and gas buffer is a fresh copy and is TRANSFERRED (never SharedArrayBuffer).
//
// M3 replaces the bare world with js/sim/index.js (createSim); the frame shape stays.

import { createWorld } from '../world/world.js';
import { awakeCount } from '../world/grid.js';
import { gasAwakeCount } from '../world/gas.js';

let world = null, g = null;
let sentVer = null, sentGas = null;
let view = { x0: 0, y0: 0, x1: 0, y1: 0 };
let tps = 20;
let acc = 0, last = 0;
let tickTimes = [], maxMs = 0, lastStats = 0;
let pendingEvents = [];
let lastFlush = 0; // echoed in every frame so a caller knows its flush has been seen
const MAX_CHUNKS_PER_FRAME = 96;

async function init(msg) {
  const base = msg.base;
  const [materials, mapgen] = await Promise.all([
    fetch(new URL('data/materials.json', base)).then((r) => r.json()),
    fetch(new URL('data/mapgen.json', base)).then((r) => r.json()),
  ]);
  const t0 = performance.now();
  world = createWorld({ materials, mapgen }, { seed: msg.seed, size: msg.size });
  g = world.g;
  sentVer = new Uint32Array(g.nChunks).fill(0xffffffff);
  sentGas = new Uint32Array(g.nChunks).fill(0xffffffff);
  postMessage({ type: 'ready', W: g.W, H: g.H, meta: world.meta, materials, genMs: Math.round(performance.now() - t0) });
  last = performance.now();
  setInterval(loop, 8);
}

function command(cmd) {
  const w = world;
  switch (cmd.t) {
    case 'dev.paint': w.paint(cmd.x | 0, cmd.y | 0, cmd.r | 0, cmd.mat); break;
    case 'dev.ignite': w.igniteArea(cmd.x | 0, cmd.y | 0, cmd.r ?? 2); break;
    case 'dev.blast': w.blast(cmd.x, cmd.y, cmd.r, cmd.power ?? 1); break;
    case 'dev.frost': w.frost(cmd.x, cmd.y, cmd.r); break;
    case 'dev.lightning': w.lightning(cmd.x, cmd.y); break;
    case 'dev.rain': w.rain(cmd.x, cmd.y, cmd.r, cmd.ticks ?? 400); break;
    case 'dev.rainAll': w.setRain(!!cmd.on); break;
    case 'dev.wind': w.setWind(cmd.dir, cmd.strength); break;
    case 'dev.stress': stress(cmd); break;
    default: postMessage({ type: 'frame', tick: w.tick, chunks: [], gas: [], debris: null, events: [{ e: 'refused', cmd: cmd.t, why: 'unknown command' }], stats: null });
  }
}

/** Bench helper: light fires in n chunks, or set off n blasts at once, around the view. */
function stress(cmd) {
  const cx = ((view.x0 + view.x1) / 2) | 0, cy = ((view.y0 + view.y1) / 2) | 0;
  if (cmd.kind === 'fires') {
    let n = 0;
    const R = Math.ceil(Math.sqrt(cmd.n || 80)) + 2;
    for (let ring = 0; ring <= R && n < (cmd.n || 80); ring++) {
      for (let dy = -ring; dy <= ring && n < (cmd.n || 80); dy++) for (let dx = -ring; dx <= ring && n < (cmd.n || 80); dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const x = (((cx >> 6) + dx) << 6) + 32, y = (((cy >> 6) + dy) << 6) + 32;
        if (!g.inside(x, y)) continue;
        if (world.igniteArea(x, y, 4) > 0) n++;
      }
    }
  } else if (cmd.kind === 'blasts') {
    for (let k = 0; k < (cmd.n || 50); k++) {
      const a = (k / (cmd.n || 50)) * Math.PI * 2;
      const d = 20 + (k * 37) % 120;
      world.blast(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 8 + (k % 7), 1);
    }
  }
}

function loop() {
  if (!world) return;
  const now = performance.now();
  const dtMs = Math.min(250, now - last);
  last = now;
  let ran = 0;
  if (tps > 0) {
    acc += (dtMs * tps) / 1000;
    const maxRun = Math.max(2, Math.ceil(tps / 15));
    while (acc >= 1 && ran < maxRun) {
      const a = performance.now();
      world.step();
      const ms = performance.now() - a;
      tickTimes.push(ms);
      if (ms > maxMs) maxMs = ms;
      acc -= 1; ran++;
    }
    if (acc > 3) acc = 3; // fell behind: drop time rather than spiral
  }
  if (ran || forceFrame) sendFrame();
}
let forceFrame = false;

function sendFrame() {
  forceFrame = false;
  const chunks = [], gasOut = [], transfer = [];
  const cx0 = Math.max(0, Math.floor(view.x0 / 64) - 1), cy0 = Math.max(0, Math.floor(view.y0 / 64) - 1);
  const cx1 = Math.min(g.CW - 1, Math.floor(view.x1 / 64) + 1), cy1 = Math.min(g.CH - 1, Math.floor(view.y1 / 64) + 1);
  let budget = MAX_CHUNKS_PER_FRAME;
  // centre-out order so the middle of the scope fills first
  const mx = (cx0 + cx1) / 2, my = (cy0 + cy1) / 2;
  const order = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) order.push([(cx - mx) ** 2 + (cy - my) ** 2, cy * g.CW + cx]);
  order.sort((a, b) => a[0] - b[0]);
  for (const [, ci] of order) {
    if (g.ver[ci] !== sentVer[ci] && budget > 0) {
      const copy = g.cells.slice(ci << 12, (ci << 12) + 4096);
      chunks.push(ci, copy.buffer);
      transfer.push(copy.buffer);
      sentVer[ci] = g.ver[ci];
      budget--;
    }
    if (g.gasVer[ci] !== sentGas[ci]) {
      const qx = (ci % g.CW) << 4, qy = ((ci / g.CW) | 0) << 4;
      const out = new Uint8Array(512);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const q = (qy + y) * g.QW + qx + x;
        out[(y * 16 + x) * 2] = g.gasDensity[q];
        out[(y * 16 + x) * 2 + 1] = g.gasKind[q];
      }
      gasOut.push(ci, out.buffer);
      transfer.push(out.buffer);
      sentGas[ci] = g.gasVer[ci];
    }
  }
  if (budget === 0) forceFrame = true; // more to send next loop
  const debris = world.debris.pack();
  transfer.push(debris.buffer);
  const events = pendingEvents.concat(world.drainEvents());
  pendingEvents = [];
  for (const ev of events) if (ev.flood) transfer.push(ev.flood.buffer);
  let stats = null;
  const now = performance.now();
  if (now - lastStats > 500 && tickTimes.length) {
    const s = [...tickTimes].sort((a, b) => a - b);
    stats = {
      ticks: s.length, median: +s[s.length >> 1].toFixed(3), mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3), max: +maxMs.toFixed(3),
      awake: awakeCount(g), gasAwake: gasAwakeCount(g), debris: world.debris.alive, burning: world.fire.burning,
      landingsPerSecond: world.debris.stats.maxLandingsPerSecond, refused: world.debris.stats.refused,
    };
    tickTimes = []; maxMs = 0; lastStats = now;
  }
  postMessage({ type: 'frame', tick: world.tick, ack: lastFlush, chunks, gas: gasOut, debris: debris.buffer, events, stats }, transfer);
}

onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { init(m); return; }
  if (!world) return;
  if (m.type === 'view') { view = m; forceFrame = true; }
  else if (m.type === 'rate') tps = m.tps;
  else if (m.type === 'cmd') { command(m.cmd); forceFrame = true; }
  else if (m.type === 'step') { for (let i = 0; i < (m.n || 1); i++) world.step(); forceFrame = true; }
  else if (m.type === 'flush') { forceFrame = true; lastFlush = m.id | 0; }
  else if (m.type === 'resend') { sentVer.fill(0xffffffff); sentGas.fill(0xffffffff); forceFrame = true; }
};
