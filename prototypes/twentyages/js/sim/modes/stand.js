// Last Stand: the rules. Everybody on one side, the king in the middle, creatures down the roads. Numbers and land are in stand-data.js.
import { ModeWorld } from './base.js'; import { outfit } from './bot.js'; import { ALL, FIRST, GIFTS, GUARDS, HORN, KING, LATEST, LEVEL, REST, RING, START, UPS, gatesOf, goldAt, guardsFor, hitAt, hpAt, isBoss, waveOf, xpAt } from './stand-data.js';
const at = (k, l) => l[k] ?? 0;
export class LastStand extends ModeWorld {
  begin() {
    const m = this.m, [x, y] = this.site.king; Object.assign(m, { wave: 0, next: FIRST, line: [], up: {}, slams: [], last: this.game.waves === 'endless' ? 0 : +this.game.waves, fought: false }); m.goals.king = [[x, y]]; m.from = this.pickGates(1);
    const k = this.spawn('king', this.folk[0].id, x, y, { face: -1.57, big: 1.3, order: { t: 'hold' }, kept: true }); m.king = k.id;
    this.folk.forEach((p, i) => { const a = i / this.folk.length * 6.283 - 1.57; p.home = [x + Math.cos(a) * 190, y + Math.sin(a) * 190]; p.gold = START; p.gifts = {}; p.offers = []; p.horn = 0; this.heroReady(p); });
  }
  get size() { return this.folk.length; } get king() { return this.units.get(this.m.king); }
  pickGates(n) { const l = [0, 1, 2, 3]; for (let i = 3; i; i--) { const j = this.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, gatesOf(n, this.size)).sort(); }
  // ---- strength ----
  boost(u) { if (u.grow) return u.grow; if (u.kept) return { hp: .2 * (this.m.up?.king ?? 0) + .12 * (this.size - 1) }; if (u.guard) { const n = this.m.up.train ?? 0; return { hp: .18 * n, dmg: .18 * n }; } return null; }
  restat(u, fresh) {
    super.restat(u, fresh); const g = u.hero && this.players[u.own].gifts; if (!g) return; const v = 1 + .22 * at('vigor', g); u.max = Math.round(u.max * v); u.hp *= v; u.hit *= 1 + .18 * at('might', g); u.every /= 1 + .16 * at('quick', g); u.speed *= 1 + .1 * at('swift', g); u.armor += 10 * at('skin', g); u.regen += u.max * .008 * at('mending', g); u.maxMana = Math.round(u.maxMana * (1 + .3 * at('well', g))); if (g.drain) u.traits.leech = .05 * g.drain;
  }
  damage(from, t, n, type, trick) {
    if (from?.own === 14) n *= t.hero ? 1.35 : t.kept && from.lord ? .6 : 1; if (t.kept) n *= .93 ** this.folk.reduce((s, p) => s + at('oath', p.gifts), 0); const d = super.damage(from, t, n, type, trick); if (t.kept && d > 0 && this.time > (this.m.cry ?? 0)) { this.m.cry = this.time + 12; this.emit('kinghurt', { x: Math.round(t.x), y: Math.round(t.y) }); } if (!from || d <= 0) return d;
    if (from.hero && t.own === 14 && !t.dead) { const f = at('finish', this.players[from.own].gifts); if (f && !t.lord && t.hp < t.max * .08 * f) this.kill(t, from); } if (t.hero && !t.dead && from.own === 14 && !from.dead) { const k = at('thorns', this.players[t.own].gifts); if (k) super.damage(t, from, d * .3 * k, 'spells', 'sure'); } return d;
  }
  waitOf(p) { return Math.min(30, 5 + p.h.level * .55) * .75 ** at('second', p.gifts); }
  // ---- buying, choosing ----
  guardsOf(p) { return this.list.filter(u => u.guard && u.own === p.id && !u.dead).length; }
  act(p, k, c) {
    const v = String(c.v), m = this.m;
    if (k === 'gift') { const o = p.offers[0]; if (!o?.includes(v)) return ''; p.offers.shift(); p.gifts[v] = at(v, p.gifts) + 1; const u = this.heroOf(p); if (u) this.restat(u); this.emit('good', { text: GIFTS[v].name }, p.id); return ''; }
    if (k === 'hire') { const G = Object.hasOwn(GUARDS, v) ? GUARDS[v] : null; if (!G) return 'No such guard'; const n = this.guardsOf(p), most = guardsFor(this.size); if (n >= most) return `You can have ${most} guards`; const why = this.take(p, G.cost); if (why) return why; const a = this.folk.indexOf(p) / this.size * 6.283 + n * 6.283 / most + n * .5, r = v === 'g-spear' || v === 'g-knight' ? 230 : 140, [x, y] = this.site.king, X = Math.round(x + Math.cos(a) * r), Y = Math.round(y + Math.sin(a) * r), u = this.spawn(v, p.id, X, Y, { guard: true, face: a }); u.order = { t: 'guard', x: X, y: Y }; p.hired = (p.hired ?? 0) + 1; return ''; }
    if (k === 'up') { const U = Object.hasOwn(UPS, v) ? UPS[v] : null, n = m.up[v] ?? 0; if (!U) return 'No such thing'; if (n >= U.max) return 'That is as good as it gets'; const why = this.take(p, U.cost(n + 1)); if (why) return why; m.up[v] = n + 1; for (const u of this.list) if (!u.dead && (v === 'king' ? u.kept : u.guard)) { const was = u.max; this.restat(u); u.hp = Math.min(u.max, u.hp + (v === 'king' ? u.max - was : 0)); } return ''; }
    if (k === 'horn') { const u = this.heroOf(p); if (!u) return ''; if (p.horn > this.time) return `Ready in ${Math.ceil(p.horn - this.time)} s`; p.horn = this.time + HORN; this.give(u, null); this.jump(u, ...p.home); return ''; }
    if (k === 'ready') { if (m.fought || m.next - this.time < 3) return ''; p.ready = true; if (this.folk.every(q => q.bot || q.ready)) m.next = Math.min(m.next, this.time + 2); return ''; } return '';
  }
  drawGifts() { for (const p of this.folk) { const l = Object.keys(GIFTS).filter(k => at(k, p.gifts) < 3), o = []; while (o.length < 3 && l.length) o.push(l.splice(this.int(0, l.length - 1), 1)[0]); if (o.length) p.offers.push(o); } }
  // ---- waves ----
  many() { return this.size === 1 ? .55 : .25 + .68 * this.size; }
  foe(k, gate, n, o = {}) {
    const C = ALL[k], [x, y] = o.at ?? this.site.gates[gate], L = LEVEL[this.game.danger] ?? 1, lord = isBoss(k), hp = hpAt(n) * C.hp * (o.hp ?? 1) * L * (1 + .06 * (this.size - 1)) * (lord ? this.many() : 1), hit = hitAt(n) * C.hit * (o.hit ?? 1) * (.5 + .5 * L);
    const u = this.spawn(k, 14, x + this.int(-170, 170), y + this.int(-170, 170), { grow: { hp: hp / 100 - 1, dmg: hit / 10 - 1 }, worth: o.worth ?? 0, xp: o.xp ?? 0, big: o.big ?? C.big, lord: lord || undefined, foe: true, move: lord ? this.time + 6 : undefined, turn: 0 }); this.restat(u, true); u.hp = u.max; if (C.regen) u.regen = u.max * C.regen; this.march2(u); return u;
  }
  march2(u) { const [x, y] = this.site.king; u.order = { t: 'attack-move', x, y, f: 'king', near: 70 }; }
  nextWave() {
    const m = this.m, n = ++m.wave, W = waveOf(n, m.last), list = []; for (const p of this.folk) p.ready = false; m.fought = true; m.latest = this.time + LATEST * (W.some(e => isBoss(e[0])) ? 1.6 : 1);
    for (const [k, share] of W) { const C = ALL[k], lord = isBoss(k), c = lord ? 1 : Math.max(1, Math.round(C.n * share * this.many() * (1 + Math.min(.5, n * .02)))); for (let i = 0; i < c; i++) list.push({ k, w: lord ? 8 : C.hp }); } const all = list.reduce((s, e) => s + e.w, 0), gold = goldAt(n), xp = xpAt(n);
    if (n > 3 && !list.some(e => isBoss(e.k))) { const e = list.find(q => q.k === W[0][0]); e.best = true; } list.forEach((e, i) => m.line.push({ at: this.time + .3 + (isBoss(e.k) ? 1 : i * Math.min(.5, 14 / list.length)), k: e.k, n, gate: isBoss(e.k) ? m.from[0] : m.from[i % m.from.length], best: e.best, worth: gold * e.w / all * (e.best ? 3 : 1), xp: xp * e.w / all * (e.best ? 3 : 1) })); m.line.sort((a, b) => a.at - b.at);
    const lord = W.find(e => isBoss(e[0])); this.emit('wave', { n, k: W[0][0], boss: lord ? 1 : undefined }); this.tell(null, `Wave ${n}: ${W.map(e => ALL[e[0]].name).join(', ')}`, lord ? 'warn' : 'info');
  }
  cleared() {
    const m = this.m, k = this.king; if (m.last && m.wave >= m.last) { this.win(0, `The king lives. All ${m.last} waves are beaten`, ''); return; } m.fought = false; const boss = waveOf(m.wave, m.last).some(e => isBoss(e[0])); m.next = this.time + REST + (boss ? 6 : 0); m.from = this.pickGates(m.wave + 1); k.hp = Math.min(k.max, k.hp + k.max * .35); for (const u of this.list) if (u.guard) u.hp = u.max; if (m.wave % 2) this.drawGifts(); this.emit('clear', { n: m.wave }); for (const p of this.folk) this.pay(p, 20 + 4 * m.wave, null);
  }
  rules() {
    const T = this.time, m = this.m; while (m.line.length && m.line[0].at <= T) { const q = m.line.shift(); this.foe(q.k, q.gate, q.n, { worth: q.worth, xp: q.xp, ...(q.best && { hp: 5, hit: 1.9, big: (ALL[q.k].big ?? .1) + .55 }) }); } for (const s of m.slams) if (T >= s.t) { s.done = true; this.near(s.x, s.y, s.r, o => { if (o.own < 12 && !o.bld) this.damage(null, o, s.n * (o.kept ? .5 : 1), 'normal'); }); } if (m.slams.some(s => s.done)) m.slams = m.slams.filter(s => !s.done); if (this.over) return;
    const K = this.king; if (K) [K.x, K.y] = this.site.king; if (this.tickN % 5) return; let left = m.line.length; for (const u of this.list) if (u.foe && !u.dead) { left++; if (!u.order && !u.target) this.march2(u); if (u.lord && T >= u.move) this.trick(u); } m.left = left; if (m.fought && !left) { this.cleared(); return; } if (this.tickN % 10 === 0) for (const u of this.heroes()) { const w = at('well', this.players[u.own].gifts); if (w) u.mana = Math.min(u.maxMana, u.mana + u.maxMana * .008 * w); }
    if (m.fought ? T >= m.latest && !(m.last && m.wave >= m.last) : T >= m.next) { if (m.fought) m.from = this.pickGates(m.wave + 1); this.nextWave(); }
  }
  // ---- bosses ----
  trick(u) {
    const C = ALL[u.type], near = []; this.near(u.x, u.y, 900, o => { if (o.own < 12 && !o.safe) near.push(o); }); u.move = this.time + (near.length ? 6.5 : 1); if (!near.length) return; const k = C.moves[u.turn++ % C.moves.length], n = u.hit * 1.5, heroes = near.filter(o => o.hero), pick = () => (heroes.length ? heroes : near)[this.int(0, (heroes.length || near.length) - 1)];
    if (k === 'brood') { for (let i = 0; i < 2 + this.size; i++) this.foe(C.brood, 0, this.m.wave, { at: [u.x, u.y], hp: .6, xp: 5 }); this.emit('brood', { x: Math.round(u.x), y: Math.round(u.y) }); return; }
    if (k === 'slam') { const t = pick(); this.slam(t.x, t.y, 230, 1.5, n); return; } for (let i = 0; i < 3 + this.size; i++) { const t = pick(), a = this.rnd() * 6.283, r = i < heroes.length ? 0 : 120 + this.rnd() * 260, q = i < heroes.length ? heroes[i] : t; this.slam(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, 170, 1.6 + i * .12, n * .8, 'meteor'); }
  }
  slam(x, y, r, s, n, k = 'slam') { x = Math.round(x); y = Math.round(y); this.m.slams.push({ x, y, r, n, t: this.time + s }); this.emit('slam', { x, y, r, s }); this.after(k === 'meteor' ? Math.max(0, s - .9) : s, 'slamFx', { k, x, y, r }); }
  slamFx(e) { this.emit('fx', e); }
  burstAt({ x, y, r, n, own }) { this.emit('fx', { k: 'slam', x: Math.round(x), y: Math.round(y), r }); const by = own < 12 ? this.heroOf(this.players[own]) ?? null : null; this.near(x, y, r, o => { if (own < 12 ? o.own === 14 : o.own < 12 && !o.bld) this.damage(own < 12 ? by : null, o, n, 'spells', 'sure'); }); }
  // ---- what falls ----
  enemyDied(t, by) {
    if (t.kept) { this.finish({ win: false, winners: [], team: -1, reason: `The king fell in wave ${this.m.wave}` }); return; } if (!t.foe) return; const C = ALL[t.type], q = by?.hero ? this.players[by.own] : null; if (t.worth) for (const p of this.folk) { const n = t.worth * (1 + .12 * at('purse', p.gifts)) + (p.cents ?? 0), g = Math.floor(n); p.cents = n - g; this.pay(p, g, p === q ? t : null, p === q); }
    if (C.burst) this.after(.25, 'burstAt', { x: t.x, y: t.y, r: 190, n: hitAt(this.m.wave) * C.burst, own: 14 }); const b = q && at('burst', q.gifts); if (b) this.after(.12, 'burstAt', { x: t.x, y: t.y, r: 190, n: t.max * .1 * b, own: by.own });
  }
  heroEnemyDied(t) { if (t.foe && t.xp) for (const p of this.folk) if (p.h) this.gainXp(p, t.xp, this.heroOf(p) ? t : undefined); }
  // ---- computer players ----
  think(p) {
    const m = this.m, T = this.time, u = this.heroOf(p), [kx, ky] = this.site.king, how = { easy: [.35, 7], normal: [.75, 3], hard: [.97, 1.2] }[p.bot]; if (p.offers.length && T > (p.pick ?? 0)) { const o = p.offers[0], far = u && u.range > 128, like = k => ({ might: 3, quick: 3, vigor: far ? 2 : 3, drain: far ? 1 : 2.5, burst: 2.2, mending: 2, skin: far ? 1 : 2, finish: 2, purse: m.wave < 8 ? 2 : .5, thorns: far ? .5 : 1.5, well: 1.2, second: 1, oath: 1.2, swift: 1 })[k] + this.rnd(); p.pick = T + 2; this.act(p, 'gift', { v: p.bot === 'easy' ? o[0] : [...o].sort((a, b) => like(b) - like(a))[0] }); }
    if (u) { const s = m.slams.find(s => Math.hypot(u.x - s.x, u.y - s.y) < s.r + 30); if (s && !(p.dodge > T) && this.rnd() < how[0]) { const a = Math.atan2(u.y - s.y, u.x - s.x) || this.rnd() * 6, X = s.x + Math.cos(a) * (s.r + 90), Y = s.y + Math.sin(a) * (s.r + 90); p.dodge = T + 1.3; this.give(u, { t: 'move', x: X, y: Y }); return; } }
    const foes = this.list.filter(o => o.foe && !o.dead), mine = m.from[this.folk.indexOf(p) % m.from.length], [gx, gy] = this.site.gates[mine], a = Math.atan2(gy - ky, gx - kx), close = foes.map(o => [Math.hypot(o.x - kx, o.y - ky), o]).sort((a, b) => a[0] - b[0]), side = close.find(([d, o]) => d < 1500 && Math.cos(Math.atan2(o.y - ky, o.x - kx) - a) > .5), t = close[0]?.[0] < 380 ? close[0] : side ?? (close[0]?.[0] < 1500 ? close[0] : null); p.post = t ? [Math.round(t[1].x / 64) * 64, Math.round(t[1].y / 64) * 64, 500] : [Math.round(kx + Math.cos(a) * RING), Math.round(ky + Math.sin(a) * RING), 500];
    if (T < (p.shop ?? 0)) return; p.shop = T + how[1]; const k = this.king, want = [], most = guardsFor(this.size), n = this.guardsOf(p), U = v => UPS[v].cost((m.up[v] ?? 0) + 1); if (n < most) { const g = m.wave > 9 ? 'g-knight' : ['g-spear', 'g-bow', 'g-priest'][(n + p.id) % 3]; want.push([GUARDS[g].cost, 1.1, 'hire', g]); } if ((m.up.king ?? 0) < UPS.king.max) want.push([U('king'), .8 + .8 * (1 - k.hp / k.max), 'up', 'king']); if ((m.up.train ?? 0) < UPS.train.max) want.push([U('train'), .8, 'up', 'train']); const g = Math.min(...['weapon', 'armor', 'helm'].map(l => this.gearPrice(p, l) ?? 1e9)); want.push([g, 1.5, 'gear']); const b = want.sort((a, b) => a[0] / a[1] - b[0] / b[1])[0]; if (p.gold >= b[0]) b[2] === 'gear' ? outfit(this, p) : this.act(p, b[2], { v: b[3] }); else outfit(this, p, .3);
  }
  // ---- what the page is told ----
  view(p) { return { gifts: p.gifts, offer: p.offers[0], more: p.offers.length, guards: this.guardsOf(p), horn: Math.max(0, Math.ceil(p.horn - this.time)), ready: !!p.ready }; }
  modeAll() { const m = this.m, k = this.king, b = this.list.filter(u => u.lord && !u.dead)[0], n = m.wave + 1; return { wave: m.wave, of: m.last || undefined, next: m.fought ? -1 : Math.max(0, Math.ceil(m.next - this.time)), left: m.left ?? 0, king: k ? [Math.ceil(k.hp), k.max] : [0, KING], from: m.from, up: m.up, boss: b ? [b.type, Math.ceil(b.hp / b.max * 100)] : undefined, coming: m.last && n > m.last ? [] : [0, 1, 2].filter(i => !m.last || n + i <= m.last).map(i => [n + i, ...waveOf(n + i, m.last).map(e => e[0])]) }; }
  tallyOf(p) { return { hired: p.hired ?? 0, gifts: Object.values(p.gifts).reduce((a, b) => a + b, 0) }; }
  summary() { const k = this.king; return { wave: this.m.wave, of: this.m.last || undefined, king: k ? Math.ceil(k.hp / k.max * 100) : 0 }; }
}
