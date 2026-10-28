// The bridge to M1's real cell world (opt-in: index.html?world=m1). M2 owns this file and touches none of M1's.
//
// createM1Link  — the same link shape as js/console/link.js (send / setRate / pump / tick / size / materials), but the
//                 other end is M1's worker (js/worker/sim-worker.js: init / view / rate / cmd in, ready / frame out).
//                 Frames are handed on as { m1: { chunks, gas, debris, events } } plus the console's own hud/events.
// createM1Renderer — wraps M1's WebGL2 js/render/scope.js (createScope) in the interface the Tactical Scope uses
//                 (ingest / resize / render / fogAt / cellAt / pixelAt).
//
// STAND-IN until the worker sends a fog field (§1.2 `fields.fog`): the bridge works the fog out here with the same
// rule as the stand-in world (js/console/stub/fog.js) from the gas the frames carry and the HQ's sensor circle. When
// M1/M3's worker sends `fields`, the bridge passes those through instead and this block goes away.
import { updateFog } from './stub/fog.js';

export async function createM1Link({ seed, mapSize = 'normal', consoleData }) {
  const worker = new Worker(new URL('../worker/sim-worker.js', import.meta.url), { type: 'module' });
  const base = new URL('../../', import.meta.url).href;
  const ready = await new Promise((resolve, reject) => {
    worker.onmessage = e => { if (e.data?.type === 'ready') resolve(e.data); };
    worker.onerror = e => reject(new Error(e.message || 'the world could not start'));
    worker.postMessage({ type: 'init', base, seed, size: mapSize });
  });
  const W = ready.W, H = ready.H, QW = W >> 2, QH = H >> 2, CW = W >> 6;
  const meta = ready.meta || { hq: { x: W >> 1, y: H >> 1 } };
  const frames = [];
  worker.onmessage = e => { if (e.data?.type === 'frame') frames.push(e.data); };
  const stub = consoleData.stub, sight = consoleData.sight;
  const gas = new Uint8Array(QW * QH), fog = new Uint8Array(QW * QH), light = new Uint8Array(QW * QH);
  const hq = meta.hq;
  // the HQ's lamps (the real lights arrive with M3's HQ building)
  for (let qy = 0; qy < QH; qy++) for (let qx = 0; qx < QW; qx++) {
    const d = Math.hypot(qx * 4 + 2 - hq.x, qy * 4 + 2 - hq.y) / stub.hqLampRadius;
    if (d < 1) light[qy * QW + qx] = Math.round(255 * (1 - d * d));
  }
  const sensors = [{ x: hq.x, y: hq.y, r: sight.hqSensorRadius }];
  let sentHq = false, tick = 0, rate = 20, hourOffset = 0, lastFog = -999, first = true, local = [];
  const hourAt = t => (stub.startHour + hourOffset + (t / stub.dayTicks) * 24) % 24;
  const dayAt = t => 1 + Math.floor((stub.startHour + hourOffset + (t / stub.dayTicks) * 24) / 24);
  const daylightAt = h => { const up = h < 5 ? 0 : h < 7 ? (h - 5) / 2 : h < 18 ? 1 : h < 20 ? 1 - (h - 18) / 2 : 0; return Math.round(20 + up * 235); };
  let lastView = '';
  const link = {
    kind: 'm1', materials: ready.materials, size: [W, H],
    debug: { map: { hq, outcrops: meta.outcrops || [], fire: null, lava: meta.lava, lake: meta.lakes } },
    send(cmd) {
      if (cmd.t === 'debug.hour') { hourOffset = ((cmd.hour - hourAt(tick)) + hourOffset + 48) % 24; lastFog = -999; return; }
      if (cmd.t === 'debug.event') { local.push({ ...cmd.event, tick, base: 'home' }); return; }
      if (cmd.t === 'debug.smoke') { worker.postMessage({ type: 'cmd', cmd: { t: 'dev.ignite', x: cmd.x, y: cmd.y, r: 3 } }); return; }
      worker.postMessage({ type: 'cmd', cmd: { base: 'home', ...cmd } });
    },
    setRate(tps) { rate = tps; worker.postMessage({ type: 'rate', tps }); },
    get rate() { return rate; }, get tick() { return tick; },
    setView(r) { const k = [r[0] | 0, r[1] | 0, r[2] | 0, r[3] | 0].join(','); if (k === lastView) return; lastView = k; worker.postMessage({ type: 'view', x0: r[0], y0: r[1], x1: r[2], y1: r[3] }); },
    pump() {
      const got = frames.splice(0);
      if (!got.length && !first && !local.length) return null;
      first = false;
      const m1 = { chunks: [], gas: [], debris: null, events: [] };
      for (const f of got) {
        tick = f.tick;
        m1.chunks.push(...f.chunks); m1.gas.push(...f.gas);
        if (f.debris) m1.debris = f.debris;
        m1.events.push(...(f.events || []));
        for (let k = 0; k < f.gas.length; k += 2) {
          const ci = f.gas[k], d = new Uint8Array(f.gas[k + 1]), qx = (ci % CW) << 4, qy = ((ci / CW) | 0) << 4;
          for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) gas[(qy + y) * QW + qx + x] = d[(y * 16 + x) * 2];
        }
      }
      const h = hourAt(tick), daylight = daylightAt(h);
      const frame = { tick, base: 'home', size: [W, H], m1, hud: { day: dayAt(tick), hour: h, daylight, sensors }, events: [...local.splice(0)] };
      for (const ev of m1.events) if (ev.e === 'refused' || ev.e === 'fire') frame.events.push(ev);
      if (tick - lastFog >= 20) {
        updateFog(fog, { qw: QW, qh: QH, sensors, gas, light, daylight }, sight);
        lastFog = tick;
        frame.fields = { qw: QW, qh: QH, fog: fog.slice(), gas: gas.slice(), light };
      }
      if (!sentHq) sentHq = true, frame.entMeta = [{ id: 1, kind: 'building', type: 'hq', base: 'home', x: hq.x * 256, y: hq.y * 256, w: 48, h: 48, team: 0 }];
      return frame;
    },
  };
  return link;
}

export async function createM1Renderer({ canvas, materials, size }) {
  const { createScope } = await import('../render/scope.js');
  const s = createScope(canvas, { materials });
  s.setWorld(size[0], size[1]);
  s.opts.fog = true;
  let fog = null, gasF = null, lightF = null, qn = size[0] >> 2;
  return {
    kind: 'm1-webgl', canvas, dirty: true, get size() { return size[0]; },
    ingest(frame) {
      const m = frame.m1;
      if (m) {
        for (let k = 0; k < m.chunks.length; k += 2) s.putChunk(m.chunks[k], new Uint32Array(m.chunks[k + 1]));
        for (let k = 0; k < m.gas.length; k += 2) s.putGas(m.gas[k], new Uint8Array(m.gas[k + 1]));
        if (m.debris) s.setDebris(new Float32Array(m.debris), performance.now());
        const now = performance.now(); for (const ev of m.events) s.event(ev, now);
      }
      if (frame.fields?.fog) { fog = frame.fields.fog; s.putFog(fog); }
      if (frame.fields?.gas) gasF = frame.fields.gas;
      if (frame.fields?.light) lightF = frame.fields.light;
      if (frame.hud) s.opts.time = frame.hud.hour / 24;
    },
    resize() { /* M1's renderer sizes itself from the canvas every frame */ },
    render({ view, t }) { s.view.cx = view.cx; s.view.cy = view.cy; s.view.zoom = view.ppc; s.render(t); return true; },
    fogAt: (x, y) => fog ? fog[(y >> 2) * qn + (x >> 2)] : 0,
    gasAt: (x, y) => gasF ? gasF[(y >> 2) * qn + (x >> 2)] : 0,
    lightAt: (x, y) => lightF ? lightF[(y >> 2) * qn + (x >> 2)] : 0,
    cellAt: (x, y) => s.cellAt(x, y),
    pixelAt: (sx, sy) => s.readAt([[sx, sy]])[0],
    setQuality(q) { s.opts.quality = q; }, setCrt(v) { s.opts.crt = v; },
  };
}
