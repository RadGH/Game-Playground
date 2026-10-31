// Cars on rails (PLAN §2 "Traffic"), pure and seeded: each car is { lane, s, v } and a list of the lanes it will take
// next. No Rapier, no three, no clock; the caller passes dt. The sim can adopt this as is, or own the same numbers.
//
//   const t = createTraffic(net, { count, seed, types: [{ id, len, weight }] });
//   t.setObstacles([{ x, z, r }]);    // the player's car, a parked truck: cars brake for what stands in their lane
//   t.step(dt);
//   t.cars[i]                         // { id, type, tint, lane, s, v, ghost, fade, blocked }
//   t.pose(car, out)                  // { x, y, z, yaw, pitch } read off the rail under the car's two axles
//
// Following is the usual "intelligent driver" formula: a target speed, and a brake that grows as the gap to whatever is
// ahead falls below a safe distance. Junctions are one rule: you may enter a link when no link it crosses is in use,
// nobody who got there first wants one that crosses it, and the road beyond has room for you.
//
// Blocked for 20 s: the car "fades through" (ghost): it keeps going, drawn see-through, ignoring whatever stopped it,
// and comes back solid once it is clear. A car never waits for ever, and no junction stays locked by one.

const ACCEL = 1.8, COMFORT = 2.6, GAP = 2.2, HEADWAY = 1.15, LOOK = 70;
export const BLOCKED_SECS = 20;
export const GHOST_SECS = 6;

export function createTraffic(net, { count = 40, seed = 1, types = [{ id: 'sedan', len: 4.4, weight: 1 }], countyShare = 0.3 } = {}) {
  let rnd = (seed >>> 0) || 1;
  const rng = () => { rnd = (rnd + 0x6D2B79F5) | 0; let t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const lanes = net.lanes, totalW = types.reduce((a, t) => a + t.weight, 0);
  const pickType = () => { let r = rng() * totalW; for (const t of types) { r -= t.weight; if (r <= 0) return t; } return types[0]; };
  const roads = lanes.filter(l => l.kind === 'road');
  const county = roads.filter(l => l.county), street = roads.filter(l => !l.county);
  const cars = [], obstacles = [];
  const pt = {}, pa = {}, pb = {};
  const holders = new Map();          // node id -> Map(link index -> how many cars are on it)
  const queues = new Map();           // node id -> [car...] waiting, first come first served

  const place = (list, want) => {
    // even spacing along the joined length of a list of lanes, nudged so cars do not start in step
    const total = list.reduce((a, l) => a + l.len, 0), gap = total / want;
    let at = gap * 0.5 * rng(), li = 0, skip = 0;
    for (let k = 0; k < want; k++) {
      while (li < list.length && at - skip > list[li].len) { skip += list[li].len; li++; }
      if (li >= list.length) break;
      const type = pickType();
      cars.push({ id: cars.length, type: type.id, len: type.len, tint: Math.floor(rng() * 1e6), lane: list[li].index, s: Math.max(type.len, at - skip), v: 0, plan: [], back: -1, blocked: 0, ghost: 0, fade: 1, want: null, granted: -1, moved: 0, inLink: -1 });
      at += gap;
    }
  };
  place(street, count - Math.round(count * countyShare));
  place(county, Math.round(count * countyShare));
  const sameLaneCars = new Map();

  function nextLane(index) {
    const L = lanes[index], opts = L.next;
    if (opts.length === 1) return opts[0];
    // the county road is the only way between towns: lean towards it, or it would stay nearly empty
    let total = 0; const w = opts.map(j => { const b = lanes[lanes[j].next[0]]; const g = b.county ? 2.2 : 1; total += g; return g; });
    let r = rng() * total;
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; }
    return opts[opts.length - 1];
  }
  function fillPlan(c) {
    let last = c.plan.length ? c.plan[c.plan.length - 1] : c.lane, need = 6;
    while (c.plan.length < need) { last = nextLane(last); c.plan.push(last); }
  }
  for (const c of cars) fillPlan(c);

  const hold = (node, link, d) => {
    if (!holders.has(node)) holders.set(node, new Map());
    const h = holders.get(node), n = (h.get(link) || 0) + d;
    if (n > 0) h.set(link, n); else h.delete(link);
  };
  const clashes = (a, b) => a === b ? false : lanes[a].conflicts.includes(b);
  const roomBeyond = (link, c) => {
    const out = lanes[link].next[0], list = sameLaneCars.get(out);
    if (!list || !list.length) return true;
    const tail = list[list.length - 1];
    return tail.s - tail.len > c.len + GAP || tail.v > 2.5;
  };
  function askJunction(c, link) {
    const node = lanes[link].node;
    if (!queues.has(node)) queues.set(node, []);
    const q = queues.get(node);
    if (!q.includes(c)) q.push(c);
    c.want = link;
  }
  function serveQueues() {
    for (const [node, q] of queues) {
      const h = holders.get(node), taken = h ? [...h.keys()] : [];
      for (let i = 0; i < q.length; i++) {
        const c = q[i], link = c.want;
        if (taken.some(t => clashes(link, t)) || !roomBeyond(link, c)) { taken.push(link); continue; }   // later cars may not cut across it
        c.granted = link; c.want = null; hold(node, link, 1); taken.push(link);
        q.splice(i, 1); i--;
      }
    }
  }
  const leave = c => { if (c.inLink >= 0) { hold(lanes[c.inLink].node, c.inLink, -1); c.inLink = -1; } };
  const dropQueue = c => { if (c.want != null) { const q = queues.get(lanes[c.want].node); const i = q.indexOf(c); if (i >= 0) q.splice(i, 1); c.want = null; } if (c.granted >= 0) { hold(lanes[c.granted].node, c.granted, -1); c.granted = -1; } };

  /** The nearest thing ahead: { gap, v } */
  function ahead(c) {
    let gap = LOOK, v = 0, cur = c.lane, offset = -c.s;      // offset + other.s = metres from this car to `other`
    const list = sameLaneCars.get(cur);
    if (list) { const i = list.indexOf(c); if (i > 0) { const o = list[i - 1]; return { gap: o.s - o.len - c.s, v: o.ghost > 0 ? 99 : o.v }; } }
    for (let k = -1; k < c.plan.length; k++) {
      if (k >= 0) {
        cur = c.plan[k];
        const l2 = sameLaneCars.get(cur);
        if (l2 && l2.length) { const o = l2[l2.length - 1]; const g = offset + o.s - o.len; if (g < gap) return { gap: g, v: o.v }; }
      }
      offset += lanes[cur].len;
      if (offset > LOOK) break;
      // the end of this lane is a stop line unless the link beyond has been granted
      const nx = c.plan[k + 1];
      if (nx != null && lanes[nx].kind === 'link' && c.granted !== nx && c.inLink !== nx) { if (offset < gap) return { gap: Math.max(0.1, offset - 0.5), v: 0 }; }
    }
    return { gap, v };
  }
  /** A thing on the road, seen from the car's nose: the closest one inside the lane's width. */
  function obstacleGap(c) {
    if (!obstacles.length) return 1e9;
    self.pose(c, pt);
    const ux = Math.sin(pt.yaw), uz = Math.cos(pt.yaw); let best = 1e9;
    for (const o of obstacles) {
      const dx = o.x - pt.x, dz = o.z - pt.z, f = dx * ux + dz * uz;
      if (f < 0 || f > 34) continue;
      const lat = Math.abs(dx * uz - dz * ux);
      if (lat < 1.4 + (o.r || 1.2)) best = Math.min(best, f - (o.r || 1.2) - c.len / 2);
    }
    return best;
  }
  function limitAhead(c) {
    // slow in time for the tightest link inside braking distance
    let lim = lanes[c.lane].limit, dist = lanes[c.lane].len - c.s;
    for (const j of c.plan) {
      if (dist > 60) break;
      const L = lanes[j];
      if (L.limit < lim) lim = Math.min(lim, Math.sqrt(L.limit * L.limit + 2 * COMFORT * 0.8 * Math.max(0, dist)));
      dist += L.len;
    }
    return lim;
  }

  function byLane() {
    for (const l of sameLaneCars.values()) l.length = 0;
    for (const c of cars) { if (c.ghost > 0) continue; if (!sameLaneCars.has(c.lane)) sameLaneCars.set(c.lane, []); sameLaneCars.get(c.lane).push(c); }
    for (const l of sameLaneCars.values()) l.sort((a, b) => b.s - a.s);
  }

  const self = {
    cars, lanes,
    setObstacles(list) { obstacles.length = 0; obstacles.push(...list); },
    step(dt) {
      byLane();
      for (const c of cars) {
        const L = lanes[c.lane];
        // ask for the junction ahead in good time
        const nx = c.plan[0];
        if (c.ghost <= 0 && lanes[nx].kind === 'link' && c.granted < 0 && c.want == null) {
          const left = L.len - c.s;
          if (left < Math.max(10, c.v * c.v / (2 * COMFORT) + 6)) askJunction(c, nx);
        }
      }
      serveQueues();
      for (const c of cars) {
        const L = lanes[c.lane];
        const top = limitAhead(c);
        let acc;
        if (c.ghost > 0) { acc = ACCEL * (1 - (c.v / top) ** 4); }
        else {
          const o = ahead(c), og = obstacleGap(c);
          let gap = o.gap, lead = o.v;
          if (og < gap) { gap = og; lead = 0; }
          const dv = c.v - lead;
          const wish = GAP + Math.max(0, c.v * HEADWAY + c.v * dv / (2 * Math.sqrt(ACCEL * COMFORT)));
          const g = Math.max(0.1, gap);
          acc = ACCEL * (1 - (c.v / top) ** 4 - (wish / g) ** 2);
          acc = Math.max(-7, acc);
        }
        c.v = Math.max(0, c.v + acc * dt);
        c.s += c.v * dt; c.moved += c.v * dt;
        // being held
        if (c.ghost > 0) {
          c.ghost -= dt;
          if (c.ghost <= 0) {
            if (crowded(c)) c.ghost = 0.5; else c.ghost = 0;
          }
        } else if (c.v < 0.25) {
          c.blocked += dt;
          if (c.blocked > BLOCKED_SECS) { c.blocked = 0; c.ghost = GHOST_SECS; c.fades = (c.fades || 0) + 1; dropQueue(c); }
        } else c.blocked = Math.max(0, c.blocked - dt * 2);
        c.fade += ((c.ghost > 0 ? 0.3 : 1) - c.fade) * Math.min(1, dt * 3);
        // over the end of the lane
        while (c.s >= lanes[c.lane].len) {
          const prev = c.lane;
          if (c.ghost <= 0 && lanes[c.plan[0]].kind === 'link' && c.granted !== c.plan[0]) { c.s = lanes[c.lane].len - 0.01; c.v = 0; break; }
          c.s -= lanes[prev].len;
          c.back = prev;
          c.lane = c.plan.shift();
          if (lanes[prev].kind === 'link') leave(c);
          if (lanes[c.lane].kind === 'link') { if (c.granted === c.lane) { c.inLink = c.lane; c.granted = -1; } }
          fillPlan(c);
        }
      }
    },
    /** Position and heading from the rail under the two axles, so a car follows a curve the way a car does. */
    pose(c, out = {}) {
      const half = c.len * 0.3;
      railPoint(c, c.s + half, pa); railPoint(c, c.s - half, pb);
      out.x = (pa.x + pb.x) / 2; out.y = (pa.y + pb.y) / 2; out.z = (pa.z + pb.z) / 2;
      const dx = pa.x - pb.x, dz = pa.z - pb.z, flat = Math.sqrt(dx * dx + dz * dz) || 1;
      out.yaw = Math.atan2(dx, dz); out.pitch = Math.atan2(pb.y - pa.y, flat);
      return out;
    },
    /** Facts for tests and gameEye. */
    stats() { let moving = 0, ghosts = 0, fades = 0; for (const c of cars) { if (c.v > 0.5) moving++; if (c.ghost > 0) ghosts++; fades += c.fades || 0; } return { cars: cars.length, moving, ghosts, fades }; },
  };
  function crowded(c) {
    const list = sameLaneCars.get(c.lane);
    return !!list?.some(o => o !== c && o.ghost <= 0 && Math.abs(o.s - c.s) < (o.len + c.len) / 2 + 1);
  }
  function railPoint(c, s, out) {
    let L = lanes[c.lane];
    if (s < 0 && c.back >= 0) { const B = lanes[c.back]; return at(B, B.len + s, out); }
    if (s > L.len) { const N = lanes[c.plan[0]]; return at(N, s - L.len, out); }
    return at(L, s, out);
  }
  function at(L, s, out) {
    const cum = L.cum, n = L.n;
    if (s <= 0) { out.x = L.x[0]; out.y = L.y[0]; out.z = L.z[0]; return out; }
    if (s >= L.len) { out.x = L.x[n - 1]; out.y = L.y[n - 1]; out.z = L.z[n - 1]; return out; }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    out.x = L.x[lo] + (L.x[hi] - L.x[lo]) * t; out.y = L.y[lo] + (L.y[hi] - L.y[lo]) * t; out.z = L.z[lo] + (L.z[hi] - L.z[lo]) * t;
    return out;
  }
  return self;
}
