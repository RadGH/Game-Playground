// Placing, building, upgrading, training, gathering.
import * as R from './rules.js';
import { BOOM } from './powers.js'; import { wallSpots, roadLine, joined } from './lines.js';
const HALL = /town-hall$/, NEEDS_ROAD = new Set(['hut-site', 'foundation']), S = 64, CARRY_ON = 3000, LEND_HAND = 1000, IDLE_LOOK = 800;
export const isHall = t => HALL.test(t);
export const building = {
  has(o, type) { return this.list.some(u => u.own === o && !u.dead && !u.site && (u.type === type || (type === 'wooden-town-hall' && isHall(u.type)))); },
  allowed(p, type) { const d = this.D[type]; if (!d) return 'No such thing'; if (d.age > p.age) return 'Needs the ' + R.AGES[d.age - 1] + ' age'; if (d.tech && R.techStep(p.research[d.tech[0]]) < d.tech[1]) return `Needs ${R.RESEARCH[d.tech[0]].name} research level ${[2, 5, 10][d.tech[1] - 1]}`; for (const n of d.needs ?? []) if (!this.has(p.id, n)) return 'Needs a ' + this.D[n].name; return ''; },
  afford(p, d) { return p.gold < d.gold ? 'Not enough gold' : p.wood < d.wood ? 'Not enough wood' : ''; },
  hallNear(o, x, y, r) { return this.list.some(u => u.own === o && isHall(u.type) && !u.site && !u.dead && Math.abs(u.x - x) <= r + u.r && Math.abs(u.y - y) <= r + u.r); },
  linked(p, type, x, y) { if (type === 'road') return this.grid.roadNear(x, y, 200) || this.hallNear(p.id, x, y, 100) ? '' : 'Roads must join another road or a town hall'; return NEEDS_ROAD.has(type) && !this.grid.roadNear(x, y, 300) ? 'Must stand next to a road' : ''; },
  fits(type, x, y) { const c = this.D[type].cells; if (!(/wall|gate/.test(type) && c === 2 ? this.grid.canWall(x, y) : this.grid.canBuild(x, y, c))) return false; let ok = true; this.near(x, y, c * 16, u => { if (!u.bld && !u.fly && u.d.speed === 0) ok = false; }); return ok; },
  // Orders for workers: a list of plans that any of the given workers take one after another
  plan(p, type, spots, workers, add = false) {
    const why = this.allowed(p, type); if (why) { this.tell(p.id, why, 'no'); return 0; } const list = []; for (const [x0, y0] of spots) { const [x, y] = this.grid.snap(x0, y0); if (this.fits(type, x, y) && !p.plans.some(q => Math.abs(q.x - x) < (this.D[q.type].cells + this.D[type].cells) * 16 && Math.abs(q.y - y) < (this.D[q.type].cells + this.D[type].cells) * 16)) { const q = { id: this.nextId++, type, x, y, by: 0 }; p.plans.push(q); list.push(q); } }
    if (!list.length) { this.tell(p.id, 'Can’t build there', 'no'); return 0; } if (list.every(q => this.linked(p, q.type, q.x, q.y))) add = true;   // it waits for a road that is still to come
    for (const u of workers) this.give(u, { t: 'build', list }, add); return list.length;
  },
  drag(p, type, a, b, workers, add) { const g = this.grid; a = g.snap(...a); b = g.snap(...b); let spots; if (type === 'road') { spots = roadLine(a, b, (x, y) => g.canBuild(x, y, 2), (x, y) => g.road[g.at(x, y)] === 1); if (!spots) { this.tell(p.id, 'No way through for a road', 'no'); return 0; } if (!this.linked(p, 'road', ...spots[0]) === false && !this.linked(p, 'road', ...spots.at(-1))) spots.reverse(); } else spots = wallSpots(g, a, b); return this.plan(p, type, spots.slice(0, 200), workers, add); },
  cancelPlans(p, ids) { p.plans = p.plans.filter(q => { if (ids && !ids.includes(q.id)) return true; q.off = true; return false; }); },
  place(p, type, x, y) { const d = this.D[type]; p.gold -= d.gold; p.wood -= d.wood; const u = this.spawn(type, p.id, x, y, { site: { t: 0, need: d.time ?? 5, gold: d.gold, wood: d.wood }, hpShare: .1, face: 4.71 }); const solid = !d.walkable; this.grid.place(u.id, x, y, d.cells, solid); if (solid) this.stepAside(u); if (this.time < this.grace && !['watch-tower', 'wooden-wall', 'wooden-gate'].includes(type)) u.safe = true; this.emit('placed', { id: u.id }, p.id); return u; },
  stepAside(b) { this.near(b.x, b.y, b.r, u => { if (u.bld || u.fly) return; const c = this.grid.nearest(this.grid.now, u.x, u.y, 20); if (c >= 0) { u.x = this.grid.px(c); u.y = this.grid.py(c); u.route = null; } }); },
  finishSite(u) { // a building stands
    const p = this.players[u.own]; u.site = null; if (u.type === 'road') { this.grid.setRoad(u.x, u.y, true); this.grid.lift(u.id, u.x, u.y, 2); (this.roads ??= new Map()).set(this.grid.at(u.x, u.y), [u.x, u.y, u.own]); u.isRoad = true; this.emit('road', { x: u.x, y: u.y }); this.remove(u); return; }
    if (u.type === 'hut-site') { u.type = 'hut'; u.d = this.D.hut; this.restat(u, true); u.mana = 0; this.emit('become', { id: u.id, utype: 'hut' }); } this.gained(u); this.emit('built', { id: u.id, utype: u.type }, p.id);
  },
  gained(u) { const p = this.players[u.own]; if (isHall(u.type)) p.started = true; if (u.type === 'farm') p.farms++; if (R.POWER[u.type]) p.powerMade += R.POWER[u.type]; if (u.maxMana && !R.HOMES.includes(u.type)) { u.uses = u.maxMana; p.powerNeed += u.uses; } u.counted = true; },
  uncount(u) { const p = this.players[u.own]; if (!u.counted) return; if (u.type === 'farm') p.farms--; if (R.POWER[u.type]) p.powerMade -= R.POWER[u.type]; if (u.uses) { p.powerNeed -= u.uses; u.uses = 0; } u.counted = false; },
  buildingLost(u) {
    this.grid.lift(u.id, u.x, u.y, u.d.cells); const p = this.players[u.own]; if (!p.active) return; this.uncount(u); for (const q of u.queued ?? []) if (this.D[q.type]) p.pop -= this.D[q.type].food; if (u.type === 'science-laboratory' && !this.has(p.id, 'science-laboratory')) p.project = null;
    if (isHall(u.type) && p.started && !p.out && !this.list.some(v => v.own === p.id && !v.dead && isHall(v.type) && !v.site)) { if (this.rule.secondWind && this.list.some(v => v.own === p.id && !v.dead && v.type === 'worker')) this.tell(null, `${p.name} has lost the last town hall, but not the will to build`, 'warn'); else this.fall(p); }
  },
  fall(p) { p.out = true; this.emit('fell', { p: p.id }); this.tell(null, p.name + '’s empire has fallen', 'warn'); for (const u of [...this.list]) if (u.own === p.id && !u.dead) this.kill(u); if (!this.players.some(q => q.active && !q.computer && !q.out)) this.finish({ win: false, reason: 'No empire or hero is left' }); },
  buildingStep(u) {
    const p = this.players[u.own]; if (u.site) { if (u.site.t >= u.site.need) this.finishSite(u); return; } if (u.maxMana && !R.HOMES.includes(u.type) && p.powerOut) return;
    if (u.up) { u.up.t += R.TICK; if (u.up.t >= u.up.need) { const to = u.up.to; u.up = null; this.uncount(u); this.become(u, to); this.gained(u); this.emit('built', { id: u.id, utype: to }, p.id); } return; }
    const q = u.queued?.[0]; if (!q) { if (u.again && (this.tickN + u.id) % 10 === 0 && !p.out) this.train(p, u, u.again); return; } q.t += R.TICK; if (q.t < q.need) return; u.queued.shift();
    if (q.age) { p.age++; p.aging = false; this.restatOwner(p.id); this.tell(null, `${p.name} has reached the ${R.AGES[p.age - 1]} age`, 'age'); this.emit('age', { p: p.id, age: p.age }); return; }
    const a = u.rally ? Math.atan2(u.rally.y - u.y, u.rally.x - u.x) : -1.57, n = this.spawn(q.type, u.own, u.x + Math.cos(a) * (u.r + 40), u.y + Math.sin(a) * (u.r + 40), { face: a }); p.pop -= n.d.food; if (this.time < this.grace && q.type === 'worker') n.safe = true;
    if (u.rally) this.give(n, u.rally.tree >= 0 && q.type === 'worker' ? { t: 'harvest', tree: u.rally.tree } : { t: 'move', x: u.rally.x, y: u.rally.y }); else if (q.type === 'worker' && this.rule.autoWork && !this.carryOn(n)) { const t = this.treeNear(n.x, n.y, 2500); if (t) this.start(n, { t: 'harvest', tree: t.i }); } this.emit('trained', { id: n.id }, p.id);
  },
  train(p, b, type) { const d = this.D[type]; if (b.site || b.up || !b.d.trains?.includes(type)) return 'Can’t train that here'; const why = this.allowed(p, type) || this.afford(p, d) || (p.pop + d.food > this.rule.popCap ? `Population is full (${this.rule.popCap})` : '') || ((b.queued?.length ?? 0) >= 7 ? 'The queue is full' : ''); if (why) return why; p.gold -= d.gold; p.wood -= d.wood; p.pop += d.food; (b.queued ??= []).push({ type, t: 0, need: d.time ?? 10 }); return ''; },
  unqueue(p, b, i) { const q = b.queued?.[i]; if (!q) return; b.queued.splice(i, 1); if (q.age) { const c = this.nextAge(p); p.gold += c[0]; p.wood += c[1]; p.aging = false; return; } const d = this.D[q.type]; p.gold += d.gold; p.wood += d.wood; p.pop -= d.food; },
  ageUp(p, b) { const c = this.nextAge(p); if (!c || p.aging || !isHall(b.type) || b.site || b.up) return 'Not now'; if (p.gold < c[0]) return 'Not enough gold'; if (p.wood < c[1]) return 'Not enough wood'; p.gold -= c[0]; p.wood -= c[1]; p.aging = true; (b.queued ??= []).push({ age: true, t: 0, need: this.rule.quick ? .1 : R.AGE_TIME }); return ''; },
  upgrade(p, b, to) { const d = this.D[to]; if (b.site || b.up || b.queued?.length || !b.d.upgradesTo?.includes(to)) return 'Can’t upgrade now'; const why = this.allowed(p, to) || this.afford(p, d); if (why) return why; p.gold -= d.gold; p.wood -= d.wood; b.up = { to, t: 0, need: d.time ?? 5, gold: d.gold, wood: d.wood }; return ''; },
  cancel(p, b) { if (b.site) { p.gold += b.site.gold; p.wood += b.site.wood; this.remove(b); } else if (b.up) { p.gold += b.up.gold; p.wood += b.up.wood; b.up = null; } else if (b.queued?.length) this.unqueue(p, b, b.queued.length - 1); },
  gate(u) { const open = u.type.endsWith('-open'), to = open ? u.type.slice(0, -5) : u.type + '-open'; if (!this.D[to] || u.site || u.up) return false; if (open) { let busy = false; this.near(u.x, u.y, u.r - 4, o => { if (!o.bld && !o.fly) busy = true; }); if (busy) { this.tell(u.own, 'Something is standing in the gate', 'no'); return false; } } this.grid.setSolid(u.id, u.x, u.y, u.d.cells, open); const hp = u.hp; this.become(u, to); u.hp = Math.min(u.max, hp); return true; },
  tearDown(u) { this.players[u.own].happiness += R.HOMES.includes(u.type) ? 10 : 5; this.kill(u); },
  unpack(u) { const p = this.players[u.own], { x, y } = u; this.remove(u); for (let i = 0; i < this.rule.workers; i++) this.spawn('worker', p.id, x + Math.cos(i * 1.26) * 60, y + Math.sin(i * 1.26) * 60, { safe: true }); let k = 0; for (const [t, n] of Object.entries(R.START.units)) for (let i = 0; i < n; i++, k++) this.spawn(t, p.id, x + Math.cos(k * .63) * 130, y + Math.sin(k * .63) * 130); },

  // ---- what a builder does next ----
  claimed(q) { return !!q.by && this.units.get(q.by)?.order?.plan === q; },
  builders(o) { const sites = new Set(), plans = new Set(); for (const u of this.list) if (u.own === o && u.type === 'worker' && !u.dead) { if (u.job) sites.add(u.job); for (const q of [u.order, ...u.queue ?? []]) if (q?.t === 'repair') sites.add(q.id); else if (q?.t === 'build') { if (q.site) sites.add(q.site); for (const z of q.list) plans.add(z); } } return { sites, plans }; },   // everything somebody is on, or has been told to do
  // The nearest thing to build: a site nobody works on, then a planned piece that can go up now; with `help`, also a site somebody is on
  nextWork(u, r, help) {
    const p = this.players[u.own], far = q => Math.hypot(q.x - u.x, q.y - u.y), open = p.plans.filter(q => !q.off && !this.claimed(q) && far(q) <= r); let site = null, bd = Infinity, on = null;
    for (const b of this.list) { if (b.own !== u.own || !b.site || b.dead || b.site.no > this.time) continue; const d = far(b), busy = (on ??= this.builders(u.own).sites).has(b.id); if (d > (busy ? LEND_HAND : r) || (busy && !help)) continue; const s = d * .5 + (busy ? 1e5 : 0); if (s < bd) { bd = s; site = b; } }
    let pd = Infinity; for (const q of open) if (far(q) < pd && !this.linked(p, q.type, q.x, q.y)) pd = far(q); if (pd < bd) return { t: 'build', list: open }; return site && { t: 'build', list: [], site: site.id };
  },
  carryOn(u) { if (u.queue.length) return false; const w = this.nextWork(u, CARRY_ON, true); if (w) this.start(u, w); return !!w; },
  idleWorker(u) { // left standing for a moment next to unfinished work: takes it up again, unless told to stop or in danger
    if (u.rest || (this.tickN + u.id) % 10 || this.time - (u.idleFrom ?? 0) < 3 || this.look(u, 600)) return; const w = this.nextWork(u, IDLE_LOOK, false) ?? (this.rule.autoRepair ? this.damaged(u) : null); if (w) this.start(u, w);
  },
  damaged(u) { let b = null, bd = IDLE_LOOK; for (const v of this.list) if (v.own === u.own && v.bld && !v.dead && !v.site && !v.burning && v.hp < v.max * .99 && !(v.hurt > this.time - 5)) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; b = v; } } return b && { t: 'repair', id: b.id }; },
  // Keep training one kind of unit in this building; asking again stops it
  repeat(p, b, type) { if (!this.rule.repeat) return 'This match has no repeat training'; if (b.again === type) { b.again = null; return ''; } const why = !b.d.trains?.includes(type) ? 'Can’t train that here' : this.allowed(p, type); if (why) return why; b.again = type; if (!b.queued?.length) this.train(p, b, type); return ''; },
  resume(p, c, work) { // back to a planned piece or a half-built site; with nobody chosen the nearest free worker goes
    const q = p.plans.find(z => z.id === c.plan), b = this.units.get(c.on), at = q ?? (b?.site && b.own === p.id && !b.dead ? b : null); if (!at) return 'Nothing left to build there';
    if (!work.length) { const score = u => Math.hypot(u.x - at.x, u.y - at.y) + (u.order ? u.order.t === 'harvest' ? 1500 : 1e6 : 0), l = this.list.filter(u => u.own === p.id && u.type === 'worker' && !u.dead).sort((a, z) => score(a) - score(z)); if (!l.length) return 'You have no workers'; work = l.slice(0, 1); }
    if (!q) b.site.no = 0; const same = q && p.plans.filter(z => z.type === q.type), list = q && joined(same.map(z => [z.x, z.y]), same.indexOf(q), this.D[q.type].cells * 32 + 8).map(i => same[i]); for (const u of work) this.give(u, q ? { t: 'build', list, first: q } : { t: 'build', list: [], site: b.id }, c.add); return '';
  },

  // ---- workers -----------------------------------------------------------------------------------------------------------
  axe(p) { const l = p.research.woodcutting; return l ? { n: l + 2, every: 1.35, bag: 10 * (l + 1) } : { n: 6, every: 4, bag: 20 }; },
  treeNear(x, y, r, not) { const ox = this.map.origin[0], oy = this.map.origin[1], b = 512; let best = null, bd = r * r; for (let j = Math.floor((y - r - oy) / b); j <= (y + r - oy) / b; j++) for (let i = Math.floor((x - r - ox) / b); i <= (x + r - ox) / b; i++) for (const t of this.treeBox.get(i + ',' + j) ?? []) { const d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d < bd && t !== not) { bd = d; best = t; } } return best; },
  dropFor(u) { let best = null, bd = Infinity; for (const b of this.list) if (b.own === u.own && !b.dead && !b.site && (isHall(b.type) || b.type === 'woodcutters-house')) { const d = Math.hypot(b.x - u.x, b.y - u.y); if (d < bd) { bd = d; best = b; } } return best; },
  workStep(u, o, T) { // returns false when the job is finished
    const p = this.players[u.own];
    if (o.t === 'harvest') {
      const axe = this.axe(p); if ((u.wood ?? 0) >= axe.bag || o.back) { const b = this.dropFor(u); if (!b) { u.vx = u.vy = 0; return false; } if (Math.hypot(b.x - u.x, b.y - u.y) <= b.r * 1.42 + 34) { p.wood += u.wood; p.cut = (p.cut ?? 0) + u.wood; this.emit('wood', { id: u.id, n: u.wood }, p.id); u.wood = 0; u.route = null; o.back = false; u.vx = u.vy = 0; if (o.once) return false; } else this.go(u, b.x, b.y, b.r + 30); return true; }
      const t = this.trees[o.tree]; if (!t) return false; const d = Math.hypot(t.x - u.x, t.y - u.y); if (d > 118) { this.go(u, t.x, t.y, 112); if (!u.route && d < 200 && (u.stuck = (u.stuck ?? 0) + 1) > 12) { u.stuck = 0; const n = this.treeNear(u.x, u.y, 700, t); if (n) o.tree = n.i; } u.chop = 0; return true; }
      u.vx = u.vy = 0; u.face = Math.atan2(t.y - u.y, t.x - u.x); u.chop = (u.chop ?? 0) + R.TICK; if (u.chop >= axe.every) { u.chop = 0; u.wood = Math.min(axe.bag, (u.wood ?? 0) + axe.n); this.emit('chop', { id: u.id, tree: t.i }); } return true;
    }
    if (o.t === 'build') {
      if (o.site) { u.job = o.site; o.site = 0; } if (u.job) { const b = this.units.get(u.job); if (b?.site) { this.hammer(u, b); if (!u.route && !(b.site.on === this.tickN) && (u.stuck = (u.stuck ?? 0) + 1) > 60) { u.stuck = 0; u.job = null; b.site.no = T + 60; this.tell(p.id, 'A worker can’t reach the building site', 'no', [b.x, b.y]); } return true; } u.job = null; }
      if (!o.plan || o.plan.off) { // the nearest piece that can go up now; pieces of a road wait until the road reaches them
        let best = null, bd = Infinity, far = null, busy = null, claimed = false; if (o.first && !o.first.off && !this.claimed(o.first) && !this.linked(p, o.first.type, o.first.x, o.first.y)) best = o.first; else
        for (const q of o.list) {
          if (q.site) { const b = this.units.get(q.site); if (b?.site) busy = b; } if (q.off) continue;
          if (this.claimed(q)) { claimed = true; continue; }
          if (this.linked(p, q.type, q.x, q.y)) { far ??= q; continue; } const d = Math.hypot(q.x - u.x, q.y - u.y); if (d < bd) { bd = d; best = q; }
        }
        if (!best && busy) { u.job = busy.id; return true; } if (!best && far && claimed) { u.vx = u.vy = 0; return true; } if (!best && far) { // cut off from every road: first finish a road piece that stands half built; without one the plan stays and waits
          let s = null, sd = CARRY_ON; for (const b of this.list) if (b.own === u.own && b.site && !b.dead && b.type === 'road' && !(b.site.no > T)) { const d = Math.hypot(b.x - far.x, b.y - far.y); if (d < sd) { sd = d; s = b; } } if (s) { u.job = s.id; return true; } this.tell(p.id, this.linked(p, far.type, far.x, far.y), 'no', [far.x, far.y]);
        }
        if (!best) return this.carryOn(u); o.first = null; o.plan = best; best.by = u.id;
      }
      const q = o.plan, d = this.D[q.type], r = d.cells * 16; if (Math.hypot(q.x - u.x, q.y - u.y) > r * 1.42 + 44) { this.go(u, q.x, q.y, r + 36); if (!u.route && (u.stuck = (u.stuck ?? 0) + 1) > 60) { u.stuck = 0; this.drop(p, q, 'A worker can’t reach the building site'); o.plan = null; } return true; }
      u.vx = u.vy = 0; if (this.linked(p, q.type, q.x, q.y)) { q.by = 0; o.plan = null; return true; } const why = this.allowed(p, q.type) || (this.fits(q.type, q.x, q.y) ? '' : 'Can’t build there'); if (why) { this.drop(p, q, why); o.plan = null; return true; }
      if (this.afford(p, d)) { if (!(p.poor > T)) { p.poor = T + 8; this.tell(p.id, this.afford(p, d) + ' to go on building', 'no'); } return true; } const b = this.place(p, q.type, q.x, q.y); q.site = b.id; q.off = true; p.plans = p.plans.filter(z => z !== q); u.job = b.id; o.plan = null; return true;
    }
    if (o.t === 'repair') { const b = this.units.get(o.id); if (!b || (!b.site && b.hp >= b.max)) return this.carryOn(u); this.hammer(u, b); return true; }
    return false;
  },
  drop(p, q, why) { q.off = true; p.plans = p.plans.filter(z => z !== q); this.tell(p.id, why, 'no', [q.x, q.y]); },
  hammer(u, b) { // builds a site up (more workers go faster) or mends what is damaged
    if (Math.abs(b.x - u.x) > b.r + 52 || Math.abs(b.y - u.y) > b.r + 52) { this.go(u, b.x, b.y, b.r + 36); return; } u.vx = u.vy = 0; u.route = null; u.face = Math.atan2(b.y - u.y, b.x - u.x); if (this.tickN % 10 === u.id % 10) this.emit('hammer', { id: u.id });
    if (b.site) { const s = b.site, n = s.on === this.tickN ? .6 : 1; s.on = this.tickN; const add = R.TICK * n; s.t += add; b.hp = Math.min(b.max, b.hp + b.max * .9 * add / s.need); return; }
    const p = this.players[u.own], d = b.d, k = R.TICK / Math.max(5, (d.time ?? 10) * 1.5); u.owe = (u.owe ?? 0) + (d.gold + d.wood) * .35 * k; if (u.owe >= 1) { const n = Math.floor(u.owe); if (p.wood < n) return; p.wood -= n; u.owe -= n; } b.hp = Math.min(b.max, b.hp + b.max * k);
  },
  // Everything a player can ask for; returns a reason when refused
  command(o, c) {
    const p = this.players[o]; if (!p?.active || p.out || this.over) return 'Not playing'; if (p.h) { const why = this.heroCommand(p, c); if (why !== null) { if (why) this.tell(o, why, 'no'); return why; } } if (c.c === 'pay' && p.role === 'empire') { const why = c.on === null ? this.letGo(p) : this.offerWork(p, c.on, c.share ?? 5); if (why) this.tell(o, why, 'no'); return why; } if (c.c === 'gift') { const why = this.gift(p, c); if (why) this.tell(o, why, 'no'); return why; } if (c.c === 'side') { const why = this.side(p, c); if (why) this.tell(o, why, 'no'); return why; } const mine = (c.ids ?? []).map(i => this.units.get(i)).filter(u => u && this.controls(o, u) && !u.dead), men = mine.filter(u => !u.bld), work = men.filter(u => u.type === 'worker'), b = this.units.get(c.id)?.own === o ? this.units.get(c.id) : null, xy = [c.x, c.y].every(Number.isFinite), say = why => { if (why) this.tell(o, why, 'no'); return why; };
    switch (c.c) {
      case 'move': case 'attack-move': if (!xy) return 'Bad place'; return this.march(men, c); case 'stop': for (const u of men) { this.give(u, null); u.rest = true; } return ''; case 'hold': for (const u of men) this.give(u, { t: 'hold' }, c.add); return ''; case 'patrol': if (!xy) return 'Bad place'; for (const u of men) this.give(u, { t: 'patrol', x: c.x, y: c.y, bx: u.x, by: u.y }, c.add); return '';
      case 'attack': { const t = this.units.get(c.on); if (!t || (this.ally[o][t.own] && !c.force)) return 'Bad target'; for (const u of men) if (BOOM[u.type]) this.give(u, { t: 'blow', id: t.id }, c.add); else if (this.canHit(u, t)) this.give(u, { t: 'attack', id: t.id }, c.add); return ''; }
      case 'blow': for (const u of men) this.blowUp(u); return ''; case 'launch': return b && xy ? say(this.launch(b, c.x, c.y)) : 'Bad place';
      case 'harvest': if (!this.trees[c.tree]) return 'No tree'; { const t = this.trees[c.tree]; work.forEach((u, i) => { const n = i ? this.treeNear(t.x + Math.cos(i * 2.4) * 90, t.y + Math.sin(i * 2.4) * 90, 400) ?? t : t; this.give(u, { t: 'harvest', tree: n.i }, c.add); }); } return ''; case 'bring': for (const u of work) if (u.wood) this.give(u, { t: 'harvest', back: true, tree: this.treeNear(u.x, u.y, 2000)?.i }, c.add); return ''; case 'repair': for (const u of work) this.give(u, { t: 'repair', id: c.on }, c.add); return '';
      case 'build': if (!xy || !work.length || !work[0].d.builds.includes(c.type)) return 'Can’t build that'; return this.plan(p, c.type, [[c.x, c.y]], work, c.add) ? '' : 'no'; case 'drag': if (!work.length || !/road|wall/.test(c.type) || !work[0].d.builds.includes(c.type) || ![c.x, c.y, c.x2, c.y2].every(Number.isFinite)) return 'Can’t build that'; return this.drag(p, c.type, [c.x, c.y], [c.x2, c.y2], work, c.add) ? '' : 'no'; case 'resume': return say(this.resume(p, c, work)); case 'unplan': this.cancelPlans(p, c.plans); return '';
      case 'train': return b ? say(this.train(p, b, c.type)) : 'No building'; case 'repeat': return b ? say(this.repeat(p, b, c.type)) : 'No building'; case 'unqueue': if (b) this.unqueue(p, b, c.i); return ''; case 'cancel': if (b) this.cancel(p, b); return ''; case 'upgrade': { let why = 'No building'; for (const u of b ? [b] : mine.filter(u => u.bld)) why = this.upgrade(p, u, c.type) || ''; return say(why); } case 'age': return b ? say(this.ageUp(p, b)) : 'No building'; case 'rally': for (const u of b ? [b] : mine) if (u.bld && u.d.trains && xy) u.rally = { x: c.x, y: c.y, tree: Number.isInteger(c.tree) ? c.tree : -1 }; return '';
      case 'gate': for (const u of b ? [b] : mine) if (/gate/.test(u.type)) this.gate(u); return ''; case 'raze': for (const u of b ? [b] : mine) { if (u.site) this.cancel(p, u); else if (u.bld) { if (BOOM[u.type]) { this.players[u.own].happiness += 5; this.remove(u); } else this.tearDown(u); } else if (BOOM[u.type]) this.remove(u); else this.kill(u); } return ''; case 'unpack': for (const u of mine) if (u.type === 'settler-wagon') this.unpack(u); return ''; case 'tax': p.tax = Math.max(0, Math.min(10, p.tax + (c.up ? 1 : -1))); return ''; case 'rations': p.rations = Math.max(0, Math.min(10, p.rations + (c.up ? 1 : -1))); return ''; case 'work': return this.setWork(p, c.kind, !!c.up) ? '' : 'No'; case 'study': return this.study(p, c.kind) ? '' : say('Can’t study that now'); case 'drop-study': p.project = null; return '';
      default: return 'Unknown order';
    }
  },
  march(men, c) { // a group keeps its shape: rows of fighters in front, shooters behind
    for (const u of men) if (u.hero && !(u.camp > this.time) && this.farFriend(u, c.x, c.y)) this.jump(u, c.x, c.y); const n = men.length; if (!n) return ''; if (n === 1) { this.give(men[0], { t: c.c, x: c.x, y: c.y }, c.add); return ''; } let cx = 0, cy = 0; for (const u of men) { cx += u.x; cy += u.y; } const a = Math.atan2(c.y - cy / n, c.x - cx / n), w = Math.ceil(Math.sqrt(n * 1.8)), gap = 26 + Math.max(...men.map(u => u.r)) * 1.5, side = u => (u.x - cx / n) * -Math.sin(a) + (u.y - cy / n) * Math.cos(a), order = [...men].sort((p, q) => (p.range > 128) - (q.range > 128) || p.id - q.id);
    for (let r = 0; r * w < n; r++) { const row = order.slice(r * w, r * w + w).sort((p, q) => side(p) - side(q)); row.forEach((u, i) => { const s = (i - (row.length - 1) / 2) * gap, b = -r * gap; let x = c.x + Math.cos(a) * b - Math.sin(a) * s, y = c.y + Math.sin(a) * b + Math.cos(a) * s; if (!u.fly && !this.grid.walkable(x, y)) { x = c.x; y = c.y; } this.give(u, { t: c.c, x, y }, c.add); }); } return '';
  },
};
