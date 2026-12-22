// Crownmarch online (R4): the room server dressed as the sim worker. units.js talks to its sim with postMessage and hears
// back on onmessage (js/sim/worker.js); online, the same messages go over the wire (net.js) and the room's answers, events
// and unit stream come back as the worker's own: { t: 'snap', time, n, buf, ev, born } ten times a second, played out on
// a steady beat (a small buffer evens out the network's bumps), so the drawing code is the same for solo and online.
//
//   const link = createNetLink(net, grid, { seat: () => app.seat })    units.useLink(link, { stepMs: 100 })
//   link.full → the world as it stood when you came in (buildings, felled trees, fires, your numbers) — events
//   link.blips → the corner map's dots for units out of your view      link.stats() → bytes, frames, buffer
import { createReader, decodeShots } from '../net/snap.js';
import { patch } from '../net/diff.js';
import { SNAP_EVERY, STEP_HZ } from '../net/protocol.js';

export const STEP_MS = 1000 / STEP_HZ * SNAP_EVERY;      // 100 ms between unit updates

export function createNetLink(net, grid) {
  const R = createReader(grid);
  let pendEv = [], pendBorn = [], emp = null, last = null;
  const brec = new Map();          // R10: the buildings' records as last told (a building's change comes as what changed)
  const queue = [], idOf = new Map();          // a unit's index in the room's sim → its id (from the born records)
  let nextAt = 0, started = false;
  const link = { onmessage: null, blips: [], frames: 0, late: 0, postMessage, terminate() { offs.forEach(f => f()); clearInterval(timer); } };
  const out = m => link.onmessage?.({ data: m });

  // ------------------------------------------------------------- from the room
  const offs = [
    // (R10: the page forgets the units it knew — the full world's units come born again with their slots)
    net.on('full', m => { emp = null; brec.clear(); R.reset(); queue.length = 0; last = null; idOf.clear(); out({ t: 'reset' }); pendEv = expand(m.ev); pendBorn = []; started = false; }),
    net.on('ev', m => { pendEv.push(...expand(m.ev)); pendBorn.push(...(m.born || [])); for (const [id, , , index] of m.born || []) idOf.set(index, id); }),
    net.on('bin', data => {
      const u8 = new Uint8Array(data);
      // missiles in flight (their own small frame): back into the sim's 'shot' events, the target by its index
      if (u8[0] === 3) { for (const s of decodeShots(u8, grid)) { const to = s.toIndex >= 0 ? idOf.get(s.toIndex) : undefined; delete s.toIndex; if (to != null) s.to = to; pendEv.push(s); } return; }
      const f = R.read(u8);
      if (!f) return;
      if (f.kind === 'blips') { link.blips = f.list; return; }
      // a copy for units.js (it keeps the last two to draw between); re-shown units jump instead of sliding from afar
      const frame = { t: 'snap', time: f.time, n: f.n, buf: f.buf.slice(0, f.n * 10), ev: pendEv, born: pendBorn.map(([id, kind, seat, index]) => ({ id, kind, seat, index })), simMs: 0, shown: f.shown };
      pendEv = []; pendBorn = [];
      queue.push(frame);
    }),
  ];
  /** The room's town numbers come as what changed (js/net/diff.js): the worker's whole record again. */
  function expand(list = []) {
    return list.map(ev => {
      if (ev.t === 'b+') { brec.set(ev.b.id, ev.b); return ev; }
      if (ev.t === 'b-') { brec.delete(ev.id); return ev; }
      if (ev.t === 'b') { const b = ev.d ? patch(brec.get(ev.id), ev.d) : ev.b; if (b) brec.set(b.id, b); return { t: 'b', b }; }
      if (ev.t !== 'emp') return ev;
      emp = ev.e ? ev.e : patch(emp, ev.d);
      return { t: 'emp', seat: ev.seat, e: emp };
    });
  }
  // ------------------------------------------------------------- played out on a steady beat
  const timer = setInterval(() => {
    const now = performance.now();
    if (!queue.length) { if (started && now > nextAt + 250) started = false; return; }
    if (!started) { started = true; nextAt = now; }
    if (now < nextAt) return;
    // behind (a burst arrived, the tab slept): catch up rather than lag further
    while (queue.length > 3) deliver(queue.shift(), true);
    deliver(queue.shift());
    nextAt = Math.max(nextAt + STEP_MS, now - STEP_MS);
  }, 10);
  function deliver(f, skip = false) {
    link.frames++;
    if (skip) link.late++;
    // re-shown units: the copy units.js keeps as "previous" gets the new spot too (no slide across the map)
    if (last && f.shown?.length) for (const i of f.shown) { const o = i * 10; if (o + 1 < last.buf.length) { last.buf[o] = f.buf[o]; last.buf[o + 1] = f.buf[o + 1]; } }
    last = f;
    out(f);
  }

  // ------------------------------------------------------------- to the room (the worker's messages)
  async function postMessage(m) {
    switch (m.t) {
      case 'order': { const o = await net.ask({ t: 'order', ids: m.ids, x: m.x, z: m.z, mode: m.mode || 'move' }); return out({ t: 'ordered', ref: m.ref, order: o }); }
      case 'attack': { const r = await net.ask({ t: 'attack', ids: m.ids, target: m.target }); return out({ t: 'cmd', ref: m.ref, res: r }); }
      case 'cmd': { const r = await net.ask({ t: 'cmd', seat: m.seat, msg: m.msg }); return out({ t: 'cmd', ref: m.ref, res: r || { ok: false, reason: 'The connection dropped: try again in a moment.' } }); }
      case 'hero': { const r = await net.ask({ t: 'hero', msg: m.msg }); return out({ t: 'cmd', ref: m.ref, res: r || { ok: false, reason: 'The connection dropped: try again in a moment.' } }); }
      case 'unit': { const r = await net.ask({ t: 'unit', id: m.id }); return out({ t: 'unit', ref: m.ref, res: r }); }
      case 'stop': net.send({ t: 'stop', ids: m.ids }); return;
      case 'hold': net.send({ t: 'hold', ids: m.ids }); return;
      // solo-only (the world is the room's): answered so nothing waits forever
      case 'probe': return out({ t: 'probe', ref: m.ref, units: [] });
      case 'stats': return out({ t: 'stats', ref: m.ref, stats: { units: R.n } });
      case 'timeline': { const r = await net.ask({ t: 'timeline', ...(m.since != null ? { since: m.since } : {}) }); return out({ t: 'timeline', ref: m.ref, res: r }); }
      case 'spawn': return out({ t: 'units', ref: m.ref, list: [] });
      case 'addHero': return out({ t: 'units', ref: m.ref, list: [], hero: null });
      case 'test': return out({ t: 'test', ref: m.ref, res: null });
      case 'empire': return out({ t: 'empire', ref: m.ref, e: emp, buildings: [] });
      default: return;          // pause, tuning, speed, bot, seat, init: the room decides
    }
  }
  link.stats = () => ({ frames: link.frames, late: link.late, queued: queue.length, units: R.n });
  return link;
}
