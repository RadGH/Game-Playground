// The sea of the Enhanced game: harbours, fishing, trade by ship, and pirates. Ships find their way over a layer of water cells (grid.sea).
const PIRATES = 12, WILD = 14, CREW = 4, SCHOOL = 6000, far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const fishLoad = age => Math.round(900 * (1 + .15 * (age - 1)) / 10) * 10, tradePay = (dist, age, own = true) => Math.round(dist / 128 * (1.5 + age * .4) * (own ? 1 : .6));
export const sea = {
  dockOf(h) { return h.dock ??= this.grid.seaBy(h.x, h.y); },
  seaOf(x, y) { const L = this.grid.sea, c = this.grid.nearest(L, x, y, 24); return c < 0 ? -1 : L.mass(L.area[c]); },
  harbours(own, mass = -1) { return this.list.filter(u => u.d.shore && !u.dead && !u.site && u.own < 12 && (own === undefined || u.own === own || this.ally[own][u.own]) && this.dockOf(u) && (mass < 0 || u.dock.mass === mass)); },
  // Where fish are: spread over every water large enough, the same few places all match long
  findFish() {
    this.shoals = []; const g = this.grid, L = g.sea, cells = []; for (let c = 0; c < L.blocked.length; c += 7) if (!L.blocked[c] && g.seaSize(c) >= 400) cells.push(c); const n = Math.min(26, Math.ceil(cells.length * 7 / 1500)); for (let t = 0; t < n * 12 && this.shoals.length < n; t++) { const c = cells[this.int(0, cells.length - 1)], x = Math.round(g.px(c)), y = Math.round(g.py(c)); if (this.shoals.some(s => Math.hypot(s.x - x, s.y - y) < 900)) continue; this.shoals.push({ x, y, n: SCHOOL, mass: L.mass(L.area[c]) }); }
    const starts = this.map.units.filter(u => u[0] === 'hero-start').concat(this.list.filter(u => u.own < 12).map(u => [0, 0, u.x, u.y])), lonely = s => Math.min(99999, ...starts.map(q => Math.hypot(q[2] - s.x, q[3] - s.y))); for (const s of [...this.shoals].sort((a, b) => lonely(b) - lonely(a)).slice(0, Math.floor(this.shoals.length / 4))) { const u = this.spawn('sea-serpent', WILD, s.x, s.y); u.order = { t: 'guard', x: u.x, y: u.y }; }
  },
  seaTick() { // once a second
    if (!this.rule.boats) return; if (!this.shoals) this.findFish(); for (const s of this.shoals) if (s.n < SCHOOL) s.n = Math.min(SCHOOL, s.n + 40);
    for (const h of this.harbours()) this.near(h.x, h.y, 420, u => { if (u.d.sea && this.ally[h.own][u.own] && u.hp < u.max && !(u.hurt > this.time - 5)) u.hp = Math.min(u.max, u.hp + u.max * .015); });
    if (this.pirates?.length) { this.pirates = this.pirates.filter(i => this.units.has(i)); for (const i of this.pirates) { const u = this.units.get(i); if (!u.order && !u.target) { const to = this.harbours().filter(h => h.dock.mass === u.sea).sort((a, b) => far(a, u) - far(b, u))[0]; if (to) this.start(u, { t: 'attack-move', x: to.dock.x, y: to.dock.y }); else this.remove(u); } } }
  },
  homeDock(u) { const m = this.seaOf(u.x, u.y); let b = this.units.get(u.home); if (b && !b.dead && b.dock?.mass === m) return b; b = this.harbours(u.own, m).sort((p, q) => (p.own !== u.own) - (q.own !== u.own) || far(p, u) - far(q, u))[0]; u.home = b?.id ?? 0; return b; },
  fishStep(u, o) { // out to the fish, nets in for ten seconds, home with the catch
    const p = this.players[u.own], h = this.homeDock(u); if (!h) { if (!(u.told > this.time)) { u.told = this.time + 60; this.tell(u.own, 'A fishing boat has no harbour to bring its catch to', 'no', [u.x, u.y]); } u.vx = u.vy = 0; return true; }
    if (u.load) { if (!this.go(u, h.dock.x, h.dock.y, 70) && far(u, h.dock) > 130) return true; p.food += u.load; u.caught = (u.caught ?? 0) + u.load; this.emit('landed', { id: u.id, n: u.load }, u.own); u.load = 0; o.s = null; u.route = null; return true; }
    if (!this.shoals?.[o.s] || this.shoals[o.s].n < 200) { let bd = Infinity; o.s = null; this.shoals?.forEach((s, i) => { if (s.mass !== h.dock.mass || s.n < 1200 || this.list.filter(v => v !== u && v.d.fish && v.order?.s === i).length >= CREW) return; const d = Math.hypot(s.x - u.x, s.y - u.y) * .5 + Math.hypot(s.x - h.x, s.y - h.y); if (d < bd) { bd = d; o.s = i; } }); if (o.s === null) { u.vx = u.vy = 0; return true; } o.a = u.id * 2.4; o.net = 0; }
    const s = this.shoals[o.s]; if (!o.net && !this.go(u, s.x + Math.cos(o.a) * 70, s.y + Math.sin(o.a) * 70, 50) && Math.hypot(s.x - u.x, s.y - u.y) > 190) return true; u.vx = u.vy = 0; o.net = (o.net || 0) + 1; if (o.net < 100) return true; u.load = Math.min(s.n, fishLoad(p.age)); s.n -= u.load; o.net = 0; u.route = null; return true;
  },
  tradeStep(u, o) { // between your harbours and your allies', the farthest pays most; with only one harbour, to a far shore for less
    const p = this.players[u.own], h = this.homeDock(u); if (!h) { u.vx = u.vy = 0; if (!(u.told > this.time)) { u.told = this.time + 60; this.tell(u.own, 'A trade ship needs a harbour', 'no', [u.x, u.y]); } return true; }
    if (!o.to) { const at = this.units.get(o.at), from = at?.dock ?? (o.far ? { x: u.x, y: u.y, mass: h.dock.mass } : h.dock); let b = null, bd = 1200; if (!o.far || !o.at) for (const q of this.harbours(u.own, h.dock.mass)) { const d = far(q.dock, from); if (q.id !== (at?.id ?? 0) && d > bd) { bd = d; b = q; } } if (b) o.to = { id: b.id, x: b.dock.x, y: b.dock.y, pay: tradePay(bd, p.age) }; else if (o.abroad) { o.to = { id: h.id, x: h.dock.x, y: h.dock.y, pay: tradePay(far(h.dock, u), p.age, false) }; o.abroad = false; } else { const f = this.grid.farShore(h.dock); if (!f) return true; o.to = { x: f.x, y: f.y, pay: tradePay(far(f, h.dock), p.age, false) }; } o.pays = o.at !== undefined || o.abroad !== undefined; }
    if (!this.go(u, o.to.x, o.to.y, 80) && far(u, o.to) > 150) return true; if (o.pays) { p.gold += o.to.pay; u.caught = (u.caught ?? 0) + o.to.pay; this.emit('landed', { id: u.id, n: o.to.pay, gold: 1 }, u.own); } if (o.to.id) o.at = o.to.id; else o.abroad = true; o.to = null; u.route = null; return true;
  },
  // ---- pirates: an event with its own level ----
  piratesStart(f) {
    const l = this.harbours(), h = l[this.int(0, l.length - 1)]; if (!h) return; const s = this.grid.farShore(h.dock); if (!s) return; const n = Math.min(9, Math.max(1, Math.round(2 * f) + Math.floor(this.strength / 5))), k = this.strength; for (let i = 0; i < n; i++) { const u = this.spawn('pirate-ship', PIRATES, s.x + (i % 3) * 90, s.y + Math.floor(i / 3) * 90, { stats: { str: Math.round(k * k * .6 + k * 4), agi: k * 3, int: 0 }, prize: 40 + 20 * k, sea: h.dock.mass }); this.restat(u, true); u.hp = u.max; u.order = { t: 'attack-move', x: h.dock.x, y: h.dock.y }; (this.pirates ??= []).push(u.id); }
    this.tell(null, `Pirates have been sighted, sailing for ${this.players[h.own].name}’s harbour`, 'warn', [s.x, s.y]); this.emit('ping', { x: Math.round(s.x), y: Math.round(s.y) });
  },
};
