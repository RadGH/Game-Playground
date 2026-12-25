// Girderfall — a replay small enough to put online (R4, owner 12-25: "If possible include replays so you can see how it
// was done"). Pure (the page and the node tests use it): the recorded worker frames -> bytes -> frames again, played by
// the same replay player over a freshly built site for that job.
//
//   What is kept: every event (in order, numbers to 3 decimals), the machines / ropes / charges / cranes (when they
//   change), and the poses of what moved at `rate` keyframes a second (each body's newest pose in that slice; the player
//   glides between keyframes). Before the replay starts (the plan's lead) only one snapshot of the poses is kept; after it
//   ends, one more, so the picture ends exactly on the run's last frame.
//   Poses: positions in centimetres as zig-zag varint differences from that body's last keyframe; rotations as one
//   32-bit "smallest three" (the largest part is dropped, the other three in 10 bits each: about 0.1 degree). Body ids
//   are sorted and stored as differences too. Then gzip (CompressionStream) — the browser's own.
//
//   bytes: 'GFR2' | u32 length of the JSON | JSON head | ids | positions | rotations (three varint streams; frame 0 is
//   the start snapshot). A rotation: its largest part's index (+4 when written whole), then the three 10-bit parts as
//   differences from that body's last keyframe (or whole).
//   head: { v, job, hash, version, rate, plan, streams: [bytes of each], frames: [{ t (ms), n (poses), ev?, ex?, mv? }] }
export const MAGIC = 'GFR2', REPLAY_CAP = 300 * 1024, RATES = [15, 12, 9, 6, 4];

// ---------- the level a replay belongs to: a short hash of the job's data (a changed site = a changed hash)
/** FNV-1a over the job's JSON, twice with different seeds: 16 hex characters. */
export function levelHash(job) {
  const s = JSON.stringify({ site: job.site, goals: job.goals, tools: job.tools, budget: job.budget });
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x0100019d); }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

// ---------- numbers in JSON: 3 decimals is a millimetre
const round = v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v, round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);

// ---------- quaternions: smallest three in 32 bits
const QS = 511 / Math.SQRT1_2;
export function packQuat(x, y, z, w) {
  const q = [x, y, z, w]; let big = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[big])) big = i;
  const s = q[big] < 0 ? -1 : 1, o = []; for (let i = 0; i < 4; i++) if (i !== big) o.push(Math.max(-511, Math.min(511, Math.round(q[i] * s * QS))) + 511);
  return ((big << 30) | (o[0] << 20) | (o[1] << 10) | o[2]) >>> 0;
}
export function unpackQuat(u) {
  const big = u >>> 30, o = [(u >>> 20) & 1023, (u >>> 10) & 1023, u & 1023].map(v => (v - 511) / QS);
  const q = [], m = Math.sqrt(Math.max(0, 1 - o[0] * o[0] - o[1] * o[1] - o[2] * o[2])); let k = 0;
  for (let i = 0; i < 4; i++) q.push(i === big ? m : o[k++]);
  return q;
}

// ---------- a growing byte buffer with varints
function writer() {
  let buf = new Uint8Array(1 << 16), n = 0;
  const room = k => { if (n + k <= buf.length) return; const b = new Uint8Array(Math.max(buf.length * 2, n + k)); b.set(buf.subarray(0, n)); buf = b; };
  return {
    uv(v) { room(10); v = Math.floor(v); while (v >= 128) { buf[n++] = (v & 127) | 128; v = Math.floor(v / 128); } buf[n++] = v; },
    sv(v) { this.uv(v < 0 ? -2 * v - 1 : 2 * v); },
    u32(v) { room(4); buf[n++] = v & 255; buf[n++] = (v >>> 8) & 255; buf[n++] = (v >>> 16) & 255; buf[n++] = (v >>> 24) & 255; },
    bytes(b) { room(b.length); buf.set(b, n); n += b.length; },
    get length() { return n; },
    done: () => buf.slice(0, n),
  };
}
function reader(buf, at = 0) {
  let n = at;
  return {
    uv() { let v = 0, m = 1, b; do { if (n >= buf.length) throw new Error('replay: cut short'); b = buf[n++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; },
    sv() { const v = this.uv(); return v % 2 ? -(v + 1) / 2 : v / 2; },
    u32() { if (n + 4 > buf.length) throw new Error('replay: cut short'); const v = (buf[n] | (buf[n + 1] << 8) | (buf[n + 2] << 16) | (buf[n + 3] << 24)) >>> 0; n += 4; return v; },
    get at() { return n; },
  };
}

/** Recorded frames -> the frames that will be kept: the start snapshot, keyframes at `rate`, the end snapshot. */
export function keyframes(frames, plan, rate) {
  const out = [], step = 1 / rate;
  const merge = () => ({ t: 0, poses: new Map(), events: [], extras: null, moving: 0 });
  const add = (M, f) => { M.t = f.t; for (let i = 0; i < f.poses.length; i += 8) M.poses.set(f.poses[i], f.poses.subarray(i, i + 8)); if (f.events.length) M.events.push(...f.events); if (f.extras) M.extras = f.extras; M.moving = Math.max(M.moving, f.moving || 0); };
  const start = merge(); start.t = (plan.lead ?? plan.from) - 0.001;
  let i = 0; for (; i < frames.length && frames[i].t < (plan.lead ?? plan.from); i++) add(start, frames[i]);
  start.t = (plan.lead ?? plan.from) - 0.001;
  let M = null, slice = -1;
  for (; i < frames.length && frames[i].t <= plan.end; i++) {
    const f = frames[i], k = Math.floor((f.t - (plan.lead ?? plan.from)) / step);
    // (a slice ends at its last frame; slow-motion windows keep every frame's slice at twice the rate)
    const slow = plan.slow.some(([a, b]) => f.t >= a && f.t <= b), key = slow ? k * 2 + Math.floor(((f.t - (plan.lead ?? plan.from)) / step - k) * 2) : k * 2;
    if (key !== slice && M) { out.push(M); M = null; }
    slice = key; M ||= merge(); add(M, f);
  }
  if (M) out.push(M);
  const tail = merge(); for (; i < frames.length; i++) add(tail, frames[i]);
  if (tail.poses.size || tail.events.length) out.push(tail);
  return { start, frames: out };
}

/** Events that only set a state (a joint's bend): within one keyframe only the last of each is kept. */
const KEEP_LAST = { bend: e => `${e.a}:${e.b}:${e.la}:${e.lb}` };
function thin(events) {
  const seen = new Set(), out = [];
  for (let i = events.length - 1; i >= 0; i--) { const e = events[i], k = KEEP_LAST[e.type]?.(e); if (k) { if (seen.has(k)) continue; seen.add(k); } out.push(e); }
  return out.reverse();
}
const unpack3 = u => [(u >>> 20) & 1023, (u >>> 10) & 1023, u & 1023];

/** Encode (no compression yet). rec = { frames } as the page records them; meta = { job, hash, version }.
 *  The poses go in three streams (ids, positions, rotations) so gzip finds the repeats. A body whose pose has not
 *  changed by a centimetre or a step of its rotation since its last keyframe is left out. */
export function encodeReplay(rec, plan, meta, rate = 12) {
  const { start, frames } = keyframes(rec.frames, plan, rate), all = [start, ...frames];
  const wi = writer(), wp = writer(), wq = writer(), last = new Map(), head = [];
  let prevEx = '';
  const joints = new Map(), jointList = [];
  for (const F of all) {
    let prevId = 0, n = 0;
    for (const id of [...F.poses.keys()].sort((a, b) => a - b)) {
      const p = F.poses.get(id), x = Math.round(p[1] * 100), y = Math.round(p[2] * 100), z = Math.round(p[3] * 100), u = packQuat(p[4], p[5], p[6], p[7]), big = u >>> 30, c = unpack3(u);
      const was = last.get(id);
      if (was && was[0] === x && was[1] === y && was[2] === z && was[3] === u) continue;
      const w0 = was || [0, 0, 0, -1];
      wi.uv(id - prevId); prevId = id; n++;
      wp.sv(x - w0[0]); wp.sv(y - w0[1]); wp.sv(z - w0[2]);
      if (was && was[3] >>> 30 === big) { const o = unpack3(was[3]); wq.uv(big); wq.sv(c[0] - o[0]); wq.sv(c[1] - o[1]); wq.sv(c[2] - o[2]); } else { wq.uv(big + 4); wq.uv(c[0]); wq.uv(c[1]); wq.uv(c[2]); }
      last.set(id, [x, y, z, u]);
    }
    const h = { t: Math.round(F.t * 1000), n };
    if (F.events.length) {
      // a bend (a steel joint's angle) is written as [joint, rx, ry, rz]: the joint's two parts and anchors once, in head.joints
      const ev = [], bd = [];
      for (const e of thin(F.events)) {
        if (e.type !== 'bend') { ev.push(e); continue; }
        const key = `${e.a}:${e.b}:${e.la}:${e.lb}`; let j = joints.get(key);
        if (j == null) { j = joints.size; joints.set(key, j); jointList.push(round([e.a, e.b, e.la, e.lb])); }
        bd.push(j, ...round(e.r));
      }
      if (ev.length) h.ev = round(ev);
      if (bd.length) h.bd = bd;
    }
    const ex = F.extras ? JSON.stringify(round(F.extras)) : prevEx; if (ex !== prevEx) { h.ex = JSON.parse(ex); prevEx = ex; }
    if (F.moving) h.mv = F.moving;
    head.push(h);
  }
  const ids = wi.done(), pos = wp.done(), rot = wq.done();
  const json = new TextEncoder().encode(JSON.stringify({ v: 2, ...meta, rate, plan: round(plan), streams: [ids.length, pos.length, rot.length], joints: jointList, frames: head }));
  const out = writer(); for (const c of MAGIC) out.bytes([c.charCodeAt(0)]); out.u32(json.length); out.bytes(json); out.bytes(ids); out.bytes(pos); out.bytes(rot);
  return out.done();
}

/** Bytes -> { meta, plan, frames: [{ t, poses: Float32Array, events, extras, moving }] } (frame 0 = the start). */
export function decodeReplay(bytes) {
  bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== MAGIC) throw new Error('replay: not a Girderfall replay');
  const r0 = reader(bytes, 4), len = r0.u32(), head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)));
  const [ni, np] = head.streams, base = 8 + len, ri = reader(bytes, base), rp = reader(bytes, base + ni), rq = reader(bytes, base + ni + np);
  const last = new Map(), frames = []; let ex = null;
  for (const h of head.frames) {
    const poses = new Float32Array(h.n * 8); let id = 0;
    for (let k = 0; k < h.n; k++) {
      id += ri.uv(); const was = last.get(id) || [0, 0, 0, 0, 0, 0, 0], p = [was[0] + rp.sv(), was[1] + rp.sv(), was[2] + rp.sv()];
      const code = rq.uv(), big = code & 3, c = code < 4 ? [was[4] + rq.sv(), was[5] + rq.sv(), was[6] + rq.sv()] : [rq.uv(), rq.uv(), rq.uv()];
      last.set(id, [...p, big, ...c]);
      const q = unpackQuat(((big << 30) | (c[0] << 20) | (c[1] << 10) | c[2]) >>> 0);
      poses.set([id, p[0] / 100, p[1] / 100, p[2] / 100, q[0], q[1], q[2], q[3]], k * 8);
    }
    if (h.ex) ex = h.ex;
    const events = h.ev ? [...h.ev] : [];
    if (h.bd) for (let i = 0; i < h.bd.length; i += 4) { const [a, b, la, lb] = head.joints[h.bd[i]]; events.push({ type: 'bend', a, b, la, lb, r: h.bd.slice(i + 1, i + 4) }); }
    frames.push({ t: h.t / 1000, poses, events, extras: ex, moving: h.mv || 0 });
  }
  const meta = { ...head }; delete meta.frames; delete meta.streams; delete meta.joints;
  return { meta, plan: head.plan, frames };
}

// ---------- gzip in the browser (and node 18+): CompressionStream
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export const gzip = bytes => (typeof CompressionStream === 'function' ? pipe(bytes, new CompressionStream('gzip')) : Promise.resolve(bytes));
export const gunzip = bytes => (bytes[0] === 0x1f && bytes[1] === 0x8b ? pipe(bytes, new DecompressionStream('gzip')) : Promise.resolve(bytes));

/** The smallest good replay under the cap: tries fewer keyframes a second until it fits.
 *  -> { ok: true, bytes (gzipped), rate, size } or { ok: false, why: 'too_long', size } */
export async function packReplay(rec, plan, meta, { cap = REPLAY_CAP, rates = RATES } = {}) {
  let size = 0;
  for (const rate of rates) {
    const bytes = await gzip(encodeReplay(rec, plan, meta, rate)); size = bytes.length;
    if (size <= cap) return { ok: true, bytes, rate, size };
  }
  return { ok: false, why: 'too_long', size };
}
/** Downloaded bytes -> the decoded replay. */
export const unpackReplay = async bytes => decodeReplay(await gunzip(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
