// The Emperor's side: his fortress, the armies he sends, wild monsters, rebels and strange events.
import * as R from './rules.js';
const REBELS = 12, EMPEROR = 13, WILD = 14, NEUTRAL = 15;
export const enemy = {
  setupEnemy() {
    this.strength = 1; this.army = { first: [], second: [], great: [], rebels: [] }; this.hunt = {}; const own = { rebels: REBELS, emperor: EMPEROR, neutral: NEUTRAL };
    for (const [type, side, x, y, a] of this.map.units) { if (!this.D[type] || type === 'hero-start' || type.startsWith('helper-')) continue; const u = this.spawn(type, own[side], x, y, { face: a * Math.PI / 180, post: side !== 'neutral' && { type, own: own[side], x, y, a }, safe: side === 'neutral' || undefined }); if (!u.bld && side !== 'neutral') u.order = { t: 'guard', x, y }; if (u.bld && u.d.cells) this.grid.place(u.id, x, y, u.d.cells, !u.d.walkable); }
    this.spawners = this.map.spawners.map(s => ({ x: s[0], y: s[1], ahead: Math.max(0, s[2] - 1), rest: 0 })); this.nextRaid = Infinity; this.nextStrength = Math.max(200, 500 - 3 * this.diff.faster);
  },
  monster(ahead, mix) { return R.MONSTERS[mix - 1][R.strength(this.strength, ahead)]; },
  rebelType(ahead = 0) { return R.REBELS[R.strength(this.strength, ahead)]; },
  victims() { return this.players.filter(p => p.active && !p.out && p.id < 12); },
  enemyTick() {
    const n = this.tickN, T = this.time; if (T >= this.nextStrength) { this.nextStrength += Math.max(200, 500 - 3 * this.diff.faster); this.strength++; }
    if (n === Math.round(this.grace * 10)) this.graceOver(); if (n % 60 === 0) this.wildSpawns(); if (n % 900 === 0 || n === 1) this.pickVictims(); if (n % 120 === 0) this.sendArmies(); if (n % 560 === 0) this.strange(); if (n % 10 === 0) this.threats(); if (n % 3000 === 0) this.greatArmy(); if (T >= this.nextRaid) this.raid();
  },
  graceOver() { for (const u of this.list) if (u.own < 12 && u.type !== 'hut-ruin') u.safe = false; this.nextRaid = this.time + Math.max(30, 120 - 10 * this.victims().length); this.tell(null, 'The time of peace is over. The Emperor’s armies are coming!', 'warn'); this.emit('grace', {}); },
  pickVictims() { const v = this.victims(); for (const k of ['great', 'second', 'first', 'rebels']) { const p = v[this.int(0, Math.max(0, v.length - 1))], mine = p && this.list.filter(u => u.own === p.id && !u.dead && u.type !== 'road'); this.hunt[k] = mine?.length ? mine[this.int(0, mine.length - 1)].id : 0; } },
  sendArmies() { for (const k in this.army) { const a = this.army[k] = this.army[k].filter(u => !u.dead); if (!a.length) continue; let t = this.units.get(this.hunt[k]); if (!t || t.dead) { this.pickVictims(); t = this.units.get(this.hunt[k]); } if (t) for (const u of a) if (!u.target && !(u.order?.t === 'attack-move' && Math.hypot(u.order.x - t.x, u.order.y - t.y) < 200)) this.start(u, { t: 'attack-move', x: t.x, y: t.y }); } },
  soldier(type, k, extra) { const a = this.map.areas.enemySpawn, u = this.spawn(type, EMPEROR, a[0] + this.rnd() * (a[2] - a[0]), a[1] + this.rnd() * (a[3] - a[1]), extra); this.army[k].push(u); return u; },
  leader(type, k, div) { const l = Math.max(1, this.strength), i = Math.floor; const u = this.soldier(type, k, { level: l, leader: true, big: (div === 2 ? .75 : .5) + .025 * l, stats: { str: l * (i(l / div) + 1) * l * 2, int: i(l / 2) * (i(l / 4) + 1) * i(l / 2), agi: l * l * 2 } }); this.restat(u, true); u.hp = u.max; return u; },
  raid() { // two armies; each returns only once the last one is dead
    this.nextRaid = this.time + Math.max(20, 100 - 9 * this.victims().length); const d = this.diff.army; if (!d) return; const mix = this.int(1, 5); let sent = false; for (const [k, boss] of [['first', 'dread-captain'], ['second', 'night-lord']]) { if (this.army[k].some(u => !u.dead)) continue; for (const [ahead, div] of [[0, 10], [3, 20], [6, 30]]) for (let i = 0; i < Math.floor(d / div); i++) this.soldier(this.monster(ahead, mix), k); this.leader(boss, k, 3); sent = true; } if (sent) { this.emit('raid', { size: this.army.first.length }); this.sendArmies(); }
  },
  greatArmy() { if (!this.diff.army || this.time < this.grace || this.army.great.some(u => !u.dead)) return; const m = this.int(1, 5); for (const a of [3, 3, 6, 6]) this.soldier(this.monster(a, m), 'great'); this.soldier(this.rebelType(), 'great'); this.soldier(this.rebelType(), 'great'); this.leader('dark-sorcerer', 'great', 2); this.leader('rift-mage', 'great', 2); this.tell(null, 'The Great Army has left the fortress', 'warn'); },
  wildSpawns() { // monsters appear where heroes and cargo wagons travel, never beside a settlement
    const mix = this.int(1, 5), lures = this.list.filter(u => !u.dead && (u.hero || u.type === 'cargo-wagon')); for (const s of this.spawners) { if (s.rest > 0) { s.rest--; continue; } if (!lures.some(u => Math.hypot(u.x - s.x, u.y - s.y) < 2000)) continue; if (this.list.some(u => u.bld && u.own < 12 && !u.dead && Math.hypot(u.x - s.x, u.y - s.y) < (/town-hall/.test(u.type) ? 2000 : 500) + u.r && !/wall|gate|laboratory|plant|theatre|church|tavern|market|hut|house/.test(u.type))) continue; const n = mix > 3 ? 3 : mix > 1 ? 2 : 1; for (let i = 0; i < n; i++) this.spawn(this.monster(s.ahead, mix), WILD, s.x + i * 30, s.y, { until: this.time + 120 }); s.rest = 14; }
  },
  strange() { // a roll every 56 seconds: 1-5 obelisk, 6-10 rats, 11-15 plague, 16-30 rebel camp, 31-35 baby boom
    if (this.time < this.grace) return; const r = this.int(1, 100), empires = this.players.filter(p => p.active && p.role === 'empire' && !p.out), lot = (kind, s, text, tone) => { if (this.lot) return; this.lot = kind; for (const p of empires) this.tell(p.id, text, tone); this.after(s, 'lotOver'); };
    if (r <= 5) { if (this.diff.army && !this.obelisk) this.raiseObelisk(); } else if (r <= 10) for (const p of empires) { p.food = Math.max(0, p.food - Math.floor(p.food * r / 14)); this.tell(p.id, 'Rats have eaten some of your food!', 'warn'); }
    else if (r <= 15) lot('plague', r * 5, 'A plague has come over the land', 'warn'); else if (r <= 30) { if (this.diff.army) this.rebelCamp(); } else if (r <= 35) lot('babies', r * 3, 'Baby boom! Many children are born', 'good');
  },
  wildSpot() { const s = this.spawners.filter(s => !this.list.some(u => u.bld && u.own < 13 && !u.dead && Math.hypot(u.x - s.x, u.y - s.y) < 2000)); return s[this.int(0, Math.max(0, s.length - 1))]; },
  raiseObelisk() { // finished after ten minutes: the enemy grows two steps stronger
    const s = this.wildSpot(); if (!s) return; const o = this.spawn('obelisk-of-power', EMPEROR, s.x, s.y); o.r = o.d.cells * 16; this.grid.place(o.id, s.x, s.y, o.d.cells, true); this.obelisk = { id: o.id, x: Math.round(s.x), y: Math.round(s.y), till: this.time + 600 }; const m = this.int(1, 5); for (let i = 0; i < 9; i++) { const u = this.spawn(this.monster(3, m), EMPEROR, s.x + Math.cos(i * .7) * 300, s.y + Math.sin(i * .7) * 300); u.order = { t: 'guard', x: u.x, y: u.y }; }
    this.tell(null, 'The Emperor is raising an Obelisk of Power. Destroy it within ten minutes!', 'warn', [s.x, s.y]); this.emit('ping', { x: Math.round(s.x), y: Math.round(s.y) });
  },
  rebelCamp() { if (this.list.filter(u => u.type === 'equipment-camp' && !u.dead).length > 2) return; const s = this.wildSpot(); if (!s) return; const c = this.spawn('equipment-camp', REBELS, s.x, s.y); c.r = c.d.cells * 16; this.grid.place(c.id, s.x, s.y, c.d.cells, true); c.grown = 0; c.nextGrow = this.time + 10; this.tell(null, 'Rebels have set up a new equipment camp', 'warn', [s.x, s.y]); this.emit('ping', { x: Math.round(s.x), y: Math.round(s.y) }); },
  threats() { // once a second
    const o = this.obelisk; if (o) { if (!this.units.has(o.id)) { this.obelisk = null; this.tell(null, 'The Obelisk of Power is destroyed!', 'good'); } else if (this.time >= o.till) { this.remove(this.units.get(o.id)); this.obelisk = null; this.strength += 2; this.tell(null, 'The Obelisk of Power is complete. The Emperor’s armies grow stronger!', 'warn'); } }
    for (const c of this.list) if (c.type === 'equipment-camp' && !c.dead && c.nextGrow <= this.time) { // every 89 s: a building, guards, and a party that goes raiding
      c.nextGrow = this.time + 89; let men = 0; this.near(c.x, c.y, 1250, u => { if (u.own === REBELS && !u.bld) men++; }); const type = ['rebel-guard-tower', 'rebel-barracks', 'rebel-improved-guard-tower', 'rebel-long-range-tower'][c.grown % 4], a = (c.grown * 2 + 1) * .785, [x, y] = this.grid.snap(c.x + Math.cos(a) * 480, c.y + Math.sin(a) * 480); if (c.grown < 8 && this.fits(type, x, y)) { const b = this.spawn(type, REBELS, x, y); b.r = b.d.cells * 16; this.grid.place(b.id, x, y, b.d.cells, true); } c.grown++;
      if (men < 5) for (let i = 0; i < 2; i++) { const u = this.spawn(this.rebelType(), REBELS, c.x + 160 + i * 40, c.y - 160); u.order = { t: 'guard', x: u.x, y: u.y }; }
      if (this.army.rebels.filter(u => !u.dead).length < 25) { let huts = 0; this.near(c.x, c.y, 1250, u => { if (u.type === 'rebel-barracks' && u.own === REBELS) huts++; }); for (let i = 0; i < 4 + huts; i++) this.army.rebels.push(this.spawn(this.rebelType(), REBELS, c.x - 180, c.y - 120 + i * 34)); const l = Math.max(1, this.strength), f = Math.floor, w = this.spawn('rebel-warlord', REBELS, c.x - 220, c.y, { level: l, leader: true, big: .5 + .025 * l, stats: { str: l * (f(l / 3) + 1) * l * 2, int: f(l / 2) * (f(l / 4) + 1) * f(l / 2), agi: l * l * 2 } }); this.restat(w, true); w.hp = w.max; this.army.rebels.push(w); }
    }
  },
  lotOver() { this.lot = null; },
  rebel(u) { this.players[u.own].pop -= u.d.food; u.own = REBELS; this.army.rebels.push(u); this.start(u, null); this.restat(u); this.emit('rebelled', { id: u.id }); },
  enemyDied(u) { if (u.post) this.after(600, 'returnPost', u.post); },
  returnPost(q) { const u = this.spawn(q.type, q.own, q.x, q.y, { face: q.a * Math.PI / 180, post: q }); if (u.bld) this.grid.place(u.id, q.x, q.y, u.d.cells, !u.d.walkable); else u.order = { t: 'guard', x: q.x, y: q.y }; },
};
