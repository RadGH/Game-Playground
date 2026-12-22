// Crownmarch online (R4): the units on the wire. The room server keeps, for each page, what it last told that page of every
// unit, and ten times a second sends only what changed for the units that page should see (its interest: near where its
// camera looks, plus every unit it may command) — positions as 2.5 cm steps on a 16-bit grid (a small move as two bytes),
// the facing as a byte, the animation, flags, life and rank. A unit that leaves the view is hidden with one byte; a unit
// the page has never seen comes with its kind (born). The corner map gets coarse dots for the rest every 2 s.
// The page turns the stream back into the same Float32Array the sim worker posts (sim.js SNAP floats a unit), so the
// drawing code is the same for solo and online. Pure (server, page, tests).
//
//   const V = createViewer(grid)                      one per page, on the server
//   V.frame(S, { tick, seat, view, mine }) → { bin: Uint8Array, born: [[id, kind, seat, index]] }
//   V.blips(S, { seat, mine }) → Uint8Array            the corner map's dots (kind 2 frame)
//   const R = createReader(grid)                       on the page
//   R.read(bin) → { kind: 'units', time, n, buf, shown: [indexes re-shown] } | { kind: 'blips', list: [[x, z, cls]] }
import { SNAP, FLAG } from '../sim/sim.js';
import { FAR_EVERY, VIEW } from './protocol.js';

export const Q = 40;                     // 1 / 40 m = 2.5 cm a step (1.6 km = 64,000 steps: fits 16 bits)
export const POS_EPS = 2;                // a move smaller than 5 cm is not sent (the crowd's tiny nudges)
export const YAW_EPS = 2;                // nor a turn under ~3°
/** R10: the stream capped by distance. Units in the outer part of a page's view circle (past FAR_SHARE of its radius: small
 *  on screen) send their small changes every other update — half of them on even updates, half on odd — and a turn only
 *  past ~8°; a frame that has grown past FRAME_BUDGET bytes leaves the rest of the far units' small changes to the next
 *  one. A death, a unit coming into view or leaving it always goes at once. */
export const FAR_SHARE = 0.55, YAW_EPS_FAR = 6, FRAME_BUDGET = 520;
/** R10: and over all of the view — once an update has SOFT_BUDGET bytes in it, a unit sent less than FRESH s ago waits
 *  with its small changes (a crowd shuffling into its formation sent most of its 150 bodies ten times a second); past
 *  FRAME_BUDGET every small change waits. Who waited longest goes first next time. */
export const SOFT_BUDGET = 240, FRESH = 0.6;
/** R10: a fight's small changes, near or far: a soldier swinging again with the same blow (its clip loops on the page) is
 *  sent once a second at most; its life bar moves in steps of 3 / 255 (or 0.5 s after any change); pushed about in the
 *  press, its place is corrected only past 0.4 m; a turn past ~6°. */
/** R10: a unit on the move faces the way it goes: the page turns it to its speed's heading whenever a speed comes, so a
 *  facing is sent only when it is more than YAW_VEL off that heading (a walker turning along a road sent one ten times a
 *  second; in a crowded fight 9 records in 10 were facings). */
export const YAW_VEL = 20;
export const ACT_AGAIN = 1, HP_STEP = 3, HP_SECS = 0.5, POS_ERR_FIGHT = 0.4, YAW_EPS_FIGHT = 4;
const M_ABS = 1, M_DEL = 2, M_YAW = 4, M_ACT = 8, M_FLAGS = 16, M_HP = 32, M_BADGE = 64, M_VEL = 128, M_HIDE = 0;   // (a record with no bits = hidden)
/** Motion: a moving unit's position comes with its speed (0.1 m/s steps) and the page carries it on by itself; a new
 *  position is sent only once the page's guess is more than POS_ERR off (a column marching straight: about once a second
 *  instead of ten times). */
export const VQ = 10, POS_ERR = 0.15;
const TAU = Math.PI * 2;
export const BLIP = { ally: 0, foe: 1, creep: 2, mine: 3, hero: 4 };
export const BLIP_CELL = 8;              // the corner map's dots on an 8 m grid

const MAJOR = FLAG.dead | FLAG.gone | FLAG.down | FLAG.camp | FLAG.aboard;
const flagsOf = (u, combat) => (u.dead ? FLAG.dead : 0) | (u.gone ? FLAG.gone : 0) | (u.job?.load > 0 ? FLAG.carry : 0) | (u.working ? FLAG.working : 0) | (u.hd?.reviving ? FLAG.down : 0) | (u.hd?.camp ? FLAG.camp : 0) | (u.state === 'fight' ? FLAG.fight : 0);
const badgeOf = (u, S) => (u.hd ? u.hd.level : (u.kills >= 5 && S.combat ? S.combat.rules.ranks.list.filter(r => u.kills >= r.kills).length : 0));
const yaw8 = y => { let a = y % TAU; if (a < 0) a += TAU; return Math.round(a / TAU * 256) & 255; };

/** A growing byte writer. */
function writer(cap = 4096) {
  let b = new Uint8Array(cap), dv = new DataView(b.buffer), n = 0;
  const need = k => { if (n + k <= b.length) return; const nb = new Uint8Array(Math.max(b.length * 2, n + k)); nb.set(b); b = nb; dv = new DataView(b.buffer); };
  return {
    u8(v) { need(1); b[n++] = v; }, i8(v) { need(1); dv.setInt8(n, v); n++; },
    u16(v) { need(2); dv.setUint16(n, v, true); n += 2; }, i16(v) { need(2); dv.setInt16(n, v, true); n += 2; },
    u32(v) { need(4); dv.setUint32(n, v, true); n += 4; }, f64(v) { need(8); dv.setFloat64(n, v, true); n += 8; },
    vu(v) { while (v >= 0x80) { need(1); b[n++] = (v & 0x7f) | 0x80; v >>>= 7; } need(1); b[n++] = v; },
    get length() { return n; }, reset() { n = 0; }, bytes: () => b.slice(0, n),
  };
}

/** The server's memory of one page: what it last sent of each unit (by the sim's index). */
export function createViewer(grid) {
  const minX = grid.minX, minZ = grid.minZ;
  let cap = 0, last = new Int32Array(0), known = new Uint8Array(0), ids = new Int32Array(0), actAt = new Float64Array(0), hpAt = new Float64Array(0), sentAt = new Float64Array(0), shown = new Uint8Array(0), lastT = new Float64Array(0), vel = new Int8Array(0), velT = new Float64Array(0);
  const F = 8;                // per unit: qx qz yaw act flags hp badge seat
  function grow(n) {
    if (n <= cap) return;
    const c = Math.max(n, cap * 2, 256);
    const l2 = new Int32Array(c * F); l2.set(last); last = l2;
    const k2 = new Uint8Array(c); k2.set(known); known = k2;
    const i2 = new Int32Array(c); i2.set(ids); ids = i2;
    const a2 = new Float64Array(c); a2.set(actAt); actAt = a2;
    const h2 = new Float64Array(c); h2.set(hpAt); hpAt = h2;
    const sa = new Float64Array(c); sa.set(sentAt); sentAt = sa;
    const s2 = new Uint8Array(c); s2.set(shown); shown = s2;
    const t2 = new Float64Array(c); t2.set(lastT); lastT = t2;
    const v2 = new Int8Array(c * 2); v2.set(vel); vel = v2;
    const w2 = new Float64Array(c); w2.set(velT); velT = w2;
    cap = c;
  }
  const W = writer();
  const stats = { frames: 0, bytes: 0, records: 0, deferred: 0, bits: { abs: 0, del: 0, vel: 0, yaw: 0, act: 0, flags: 0, hp: 0, badge: 0, hide: 0, born: 0 } };
  /**
   * One update for this page. view: { x, z, r } (where its camera looks); mine(seat) → may it command that seat's units
   * (always sent, at FAR_EVERY's slower beat while out of view); tick: the update's number.
   */
  function frame(S, { tick = 0, view = null, mine = s => false, full = false } = {}) {
    const units = S.units, n = units.length;
    grow(n);
    W.reset();
    W.u8(1); W.f64(S.time); W.u32(n);
    const born = [];
    const vx = view ? view.x : 0, vz = view ? view.z : 0, vr = view ? Math.max(VIEW.min, Math.min(VIEW.max, view.r)) + VIEW.margin : 0, vr2 = vr * vr;
    const slow = tick % FAR_EVERY !== 0;
    const inner2 = (vr * FAR_SHARE) ** 2;
    let prev = -1, recs = 0;
    for (let i = 0; i < n; i++) {
      const u = units[i];
      // R10: the slot's unit changed (the dead give up their slots): what the page knew of this slot is of another unit
      if (ids[i] !== u.id) { ids[i] = u.id; known[i] = 0; shown[i] = 0; }
      if (u.id === 0) continue;
      const own = u.seat >= 0 && mine(u.seat);
      const d2 = (u.x - vx) ** 2 + (u.z - vz) ** 2, inView = !!view && d2 <= vr2;
      // a long-dead or gone unit nobody sees any more is not followed (it stays where the page last drew it, or hidden)
      const want = (own || inView) && !(u.gone && !shown[i]) && !(u.dead && !shown[i] && !own);
      const o = i * F;
      if (!want) {
        if (shown[i] && !u.dead) { W.vu(i - prev); prev = i; W.u8(M_HIDE); shown[i] = 0; recs++; stats.bits.hide++; }
        continue;
      }
      if (!known[i]) { known[i] = 1; born.push([u.id, u.kind, u.seat, i]); stats.bits.born++; }
      if (own && !inView && slow && shown[i] && !full) continue;
      const qx = Math.max(0, Math.min(65535, Math.round((u.x - minX) * Q))), qz = Math.max(0, Math.min(65535, Math.round((u.z - minZ) * Q)));
      const yw = yaw8(u.yaw), moving = u.state === 'move' || (u.state === 'job' && !u.working) ? 1 : 0;
      const act = (u.act & 7) | (moving << 3);
      const fl = flagsOf(u, S.combat), hp = u.maxHp ? Math.max(0, Math.min(255, Math.round(255 * u.hp / u.maxHp))) : 255;
      const badge = badgeOf(u, S), seat = u.seat;
      // its speed over the last sim step (px / pz: where it stood when the step began)
      const svx = u.dead ? 0 : Math.max(-127, Math.min(127, Math.round((u.x - u.px) / 0.05 * VQ))), svz = u.dead ? 0 : Math.max(-127, Math.min(127, Math.round((u.z - u.pz) / 0.05 * VQ)));
      let m = 0;
      // (R10) far in the view: every other update, and none once the frame is over its budget — unless something big changed
      // (a big change — dying, gone, down, resting, aboard — always goes; fighting, carrying or working may wait its turn)
      const far = !own && d2 > inner2, minor = shown[i] && !full && ((fl ^ last[o + 4]) & MAJOR) === 0, keep = far && minor;
      if (keep && (((i + tick) & 1) === 1 || W.length > FRAME_BUDGET)) { stats.deferred++; continue; }
      if (minor && (W.length > FRAME_BUDGET || (W.length > SOFT_BUDGET && S.time - sentAt[i] < FRESH))) { stats.deferred++; continue; }
      if (!shown[i] || full) m = M_ABS | M_YAW | M_ACT | M_FLAGS | M_HP | M_BADGE | M_VEL;
      else {
        // where the page thinks it is now (the last position sent, carried on at the last speed sent)
        const dt = Math.min(2, S.time - velT[i]);
        const gx = minX + last[o] / Q + vel[i * 2] / VQ * dt, gz = minZ + last[o + 1] / Q + vel[i * 2 + 1] / VQ * dt;
        const err = Math.hypot(gx - u.x, gz - u.z), stopped = (vel[i * 2] || vel[i * 2 + 1]) && !svx && !svz, fighting = u.state === 'fight';
        if (err > (fighting ? POS_ERR_FIGHT : POS_ERR) || (stopped && err > (fighting ? POS_ERR_FIGHT : 0.03)) || dt >= 2 && (vel[i * 2] || vel[i * 2 + 1])) {
          const dx = qx - last[o], dz = qz - last[o + 1];
          m |= (Math.abs(dx) <= 127 && Math.abs(dz) <= 127 ? M_DEL : M_ABS) | M_VEL;
        }
        let dy = Math.abs(yw - last[o + 2]); if (dy > 128) dy = 256 - dy;
        // (R10: on the move the page faces it along its speed: only a turn well off that counts)
        if (dy >= ((vel[i * 2] || vel[i * 2 + 1]) && (svx || svz) ? Math.round(YAW_VEL * 256 / 360) : far ? YAW_EPS_FAR : fighting ? YAW_EPS_FIGHT : YAW_EPS)) m |= M_YAW;
        const again = act === last[o + 3] && ((act & 7) === 3 || (act & 7) === 6);          // (attack / shoot again)
        if (act !== last[o + 3] || (u.actT !== lastT[i] && (!again || S.time - actAt[i] >= ACT_AGAIN))) m |= M_ACT;
        if (fl !== last[o + 4]) m |= M_FLAGS;
        if (hp !== last[o + 5] && (hp === 0 || hp === 255 || Math.abs(hp - last[o + 5]) >= HP_STEP || S.time - hpAt[i] >= HP_SECS)) m |= M_HP;
        if (badge !== last[o + 6] || seat !== last[o + 7]) m |= M_BADGE;
      }
      // (R10) a speed sent turns the page's unit to its heading: the facing goes too only when it is well off that heading
      if ((m & M_VEL) && (svx || svz) && !(m & M_ABS && !shown[i])) {
        const vy = yaw8(Math.atan2(svx, -svz)); let dv = Math.abs(yw - vy); if (dv > 128) dv = 256 - dv;
        if (dv * 360 / 256 <= YAW_VEL) { m &= ~M_YAW; last[o + 2] = vy; } else m |= M_YAW;
      } else if (m & M_VEL && (svx || svz)) m |= M_YAW;
      if (!m) continue;
      W.vu(i - prev); prev = i; W.u8(m); recs++;
      { const B = stats.bits; if (m & M_ABS) B.abs++; if (m & M_DEL) B.del++; if (m & M_VEL) B.vel++; if (m & M_YAW) B.yaw++; if (m & M_ACT) B.act++; if (m & M_FLAGS) B.flags++; if (m & M_HP) B.hp++; if (m & M_BADGE) B.badge++; }
      if (m & M_ABS) { W.u16(qx); W.u16(qz); last[o] = qx; last[o + 1] = qz; }
      else if (m & M_DEL) { W.i8(qx - last[o]); W.i8(qz - last[o + 1]); last[o] = qx; last[o + 1] = qz; }
      if (m & M_VEL) { W.i8(svx); W.i8(svz); vel[i * 2] = svx; vel[i * 2 + 1] = svz; velT[i] = S.time; }
      if (m & M_YAW) { W.u8(yw); last[o + 2] = yw; }
      if (m & M_ACT) { W.u8(act); W.u8(Math.max(0, Math.min(255, Math.round((S.time - u.actT) * 20)))); last[o + 3] = act; lastT[i] = u.actT; actAt[i] = S.time; }
      if (m & M_FLAGS) { W.u8(fl); last[o + 4] = fl; }
      if (m & M_HP) { W.u8(hp); last[o + 5] = hp; hpAt[i] = S.time; }
      if (m & M_BADGE) { W.u16(Math.min(65535, badge)); W.i16(seat); last[o + 6] = badge; last[o + 7] = seat; }
      shown[i] = 1; sentAt[i] = S.time;
    }
    stats.frames++; stats.bytes += W.length; stats.records += recs;
    return { bin: W.bytes(), born, records: recs };
  }
  /** The corner map's dots: every unit this page is not being sent, by 8 m cell and kind (one dot a cell and kind). */
  function blips(S, { mine = s => false, heroes = true } = {}) {
    const seen = new Set();
    for (let i = 0; i < S.units.length; i++) {
      const u = S.units[i];
      if (u.dead || u.gone || u.id === 0 || (i < cap && shown[i])) continue;
      const cls = u.seat === -3 ? BLIP.creep : u.seat < 0 ? BLIP.foe : u.hd && heroes ? BLIP.hero : mine(u.seat) ? BLIP.mine : BLIP.ally;
      const ci = Math.floor((u.x - minX) / BLIP_CELL), cj = Math.floor((u.z - minZ) / BLIP_CELL);
      if (ci < 0 || cj < 0 || ci > 255 || cj > 255) continue;
      seen.add((cls << 16) | (ci << 8) | cj);
    }
    const w = writer(4 + seen.size * 3);
    w.u8(2); w.u16(seen.size);
    for (const k of seen) { w.u8(k >> 16); w.u8((k >> 8) & 255); w.u8(k & 255); }
    return w.bytes();
  }
  /** Forget everything (the page reloaded its world: the next frame is sent in full). */
  function reset() { known.fill(0); shown.fill(0); ids.fill(0); }
  return { frame, blips, reset, stats, get known() { return known; } };
}

/** The page's side: the stream back into the sim worker's snapshot (SNAP floats a unit). */
export function createReader(grid) {
  const minX = grid.minX, minZ = grid.minZ;
  let buf = new Float32Array(0), qp = new Int32Array(0), rv = new Int8Array(0), rt = new Float64Array(0), n = 0;
  function read(bin) {
    const u8 = bin instanceof Uint8Array ? bin : new Uint8Array(bin);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let p = 0;
    const kind = u8[p++];
    if (kind === 2) {
      const cnt = dv.getUint16(p, true); p += 2;
      const list = [];
      for (let k = 0; k < cnt; k++) { const cls = u8[p], ci = u8[p + 1], cj = u8[p + 2]; p += 3; list.push([minX + (ci + 0.5) * BLIP_CELL, minZ + (cj + 0.5) * BLIP_CELL, cls]); }
      return { kind: 'blips', list };
    }
    if (kind !== 1) return null;
    const time = dv.getFloat64(p, true); p += 8;
    const nn = dv.getUint32(p, true); p += 4;
    if (nn * SNAP > buf.length) { const b2 = new Float32Array(Math.max(nn * SNAP, buf.length * 2)); b2.set(buf); buf = b2; const q2 = new Int32Array(b2.length / SNAP * 2); q2.set(qp); qp = q2; const v2 = new Int8Array(q2.length); v2.set(rv); rv = v2; const t2 = new Float64Array(q2.length / 2); t2.set(rt); rt = t2; }
    n = Math.max(n, nn);
    const shownAgain = [];
    let i = -1;
    while (p < u8.length) {
      let d = 0, s = 0, b;
      do { b = u8[p++]; d |= (b & 0x7f) << s; s += 7; } while (b & 0x80);
      i += d;
      const m = u8[p++], o = i * SNAP;
      if (m === M_HIDE) { buf[o + 7] = (buf[o + 7] | FLAG.gone); rv[i * 2] = rv[i * 2 + 1] = 0; continue; }
      // (positions kept as the server's whole steps: a run of small moves adds up exactly)
      if (m & M_ABS) { const wasHidden = (buf[o + 7] & FLAG.gone) !== 0; qp[i * 2] = dv.getUint16(p, true); qp[i * 2 + 1] = dv.getUint16(p + 2, true); p += 4; if (wasHidden || (m & M_BADGE)) shownAgain.push(i); }
      else if (m & M_DEL) { qp[i * 2] += dv.getInt8(p); qp[i * 2 + 1] += dv.getInt8(p + 1); p += 2; }
      if (m & M_VEL) { rv[i * 2] = dv.getInt8(p); rv[i * 2 + 1] = dv.getInt8(p + 1); rt[i] = time; p += 2; if (!(m & M_YAW) && (rv[i * 2] || rv[i * 2 + 1])) buf[o + 2] = (Math.round(((Math.atan2(rv[i * 2], -rv[i * 2 + 1]) % TAU + TAU) % TAU) / TAU * 256) & 255) / 256 * TAU; }
      if (m & (M_ABS | M_DEL)) { buf[o] = minX + qp[i * 2] / Q; buf[o + 1] = minZ + qp[i * 2 + 1] / Q; }
      if (m & M_YAW) { buf[o + 2] = u8[p++] / 256 * TAU; }
      if (m & M_ACT) { const a = u8[p++], age = u8[p++]; buf[o + 3] = a & 7; buf[o + 5] = (a >> 3) & 1; buf[o + 4] = time - age / 20; }
      if (m & M_FLAGS) { buf[o + 7] = u8[p++]; }
      if (m & M_HP) { buf[o + 8] = u8[p++] / 255; }
      if (m & M_BADGE) { buf[o + 9] = dv.getUint16(p, true); buf[o + 6] = dv.getInt16(p + 2, true); p += 4; }
    }
    // every moving unit carried on from its last sent spot at its last sent speed (at most 2 s on)
    for (let k = 0; k < n; k++) { const a = rv[k * 2], b = rv[k * 2 + 1]; if (!a && !b) continue; const dt = Math.min(2, time - rt[k]), o = k * SNAP; buf[o] = minX + qp[k * 2] / Q + a / VQ * dt; buf[o + 1] = minZ + qp[k * 2 + 1] / Q + b / VQ * dt; }
    return { kind: 'units', time, n, buf, shown: shownAgain };
  }
  return { read, get buf() { return buf; }, get n() { return n; }, reset() { buf = new Float32Array(0); qp = new Int32Array(0); rv = new Int8Array(0); rt = new Float64Array(0); n = 0; } };
}

// ------------------------------------------------------------------------------------------------ missiles in flight (kind 3)
// Arrows, spears, stones and boulders were most of a battle's bytes as JSON events (~110 bytes each, 5.5 KB/s with 300
// fighting): as a binary frame each is 12–14 bytes. The page turns them back into the sim's own 'shot' events.
export const MISSILES = ['arrow', 'spear', 'stone', 'boulder'];
const SQ = 10;                            // shot ends in 10 cm steps
/** shots: the sim's shot events; indexOf(unitId) → its index in the sim (−1 none). */
export function encodeShots(shots, grid, indexOf) {
  const w = writer(3 + shots.length * 14);
  w.u8(3); w.u16(Math.min(65535, shots.length));
  const qx = v => Math.max(0, Math.min(65535, Math.round((v - grid.minX) * SQ))), qz = v => Math.max(0, Math.min(65535, Math.round((v - grid.minZ) * SQ)));
  for (const s of shots.slice(0, 65535)) {
    w.u8(Math.max(0, MISSILES.indexOf(s.k)));
    w.u16(qx(s.a[0])); w.u16(qz(s.a[1])); w.u16(qx(s.b[0])); w.u16(qz(s.b[1]));
    w.u8(Math.max(0, Math.min(255, Math.round((s.fly || 0) * 50)))); w.u8(Math.max(0, Math.min(255, Math.round((s.y || 1.4) * 10))));
    const i = typeof s.to === 'number' ? indexOf(s.to) : -1;
    w.vu(i + 1);
  }
  return w.bytes();
}
export function decodeShots(u8, grid) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 1; const n = dv.getUint16(p, true); p += 2;
  const out = [];
  for (let k = 0; k < n; k++) {
    const kind = MISSILES[u8[p]] || 'arrow'; p++;
    const ax = grid.minX + dv.getUint16(p, true) / SQ, az = grid.minZ + dv.getUint16(p + 2, true) / SQ, bx = grid.minX + dv.getUint16(p + 4, true) / SQ, bz = grid.minZ + dv.getUint16(p + 6, true) / SQ; p += 8;
    const fly = u8[p++] / 50, y = u8[p++] / 10;
    let d = 0, s = 0, b; do { b = u8[p++]; d |= (b & 0x7f) << s; s += 7; } while (b & 0x80);
    out.push({ t: 'shot', k: kind, a: [ax, az], b: [bx, bz], fly, y, toIndex: d - 1 });
  }
  return out;
}
