// What every custom game shares: teams instead of an emperor, one purse of gold, a hero who returns after a wait, upgrades for soldiers,
// fields of flow that lead crowds along the land, and computer players that live by the same rules as people.
// A mode is a class on top of this one: it says what is set up (begin), what happens every tick (rules), what can be bought (act) and when it ends.
// Everything a mode keeps lies in this.m and on the players as plain data, so the saves need no special case.
import { World } from '../world.js'; import * as R from '../rules.js'; import { itemOf } from '../hero.js'; import { xpFor } from '../hero-data.js'; import { ruleFor, unitsFor, gearAt, GEAR, POTIONS } from './games.js'; import { brain, study } from './bot.js';
const MINE = new Set(['move', 'attack-move', 'attack', 'follow', 'stop', 'hold', 'patrol', 'line']), HERO = new Set(['cast', 'learn', 'use', 'talent', 'gohome']), none = () => {}, FIELDS = new WeakMap(), STEP = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
export class ModeWorld extends World {
  ruleFrom(o) { return ruleFor(o); }
  unitsFrom(units) { return unitsFor(units, this.options ?? {}, this.rule); }
  get game() { return this.options.game; }
  get site() { return this.map.mode; }                                   // where things are: written by the mode's own map
  // ---- who plays ----
  join({ slot, name, hero = 'warrior', team = 0, bot = null }) {
    const p = Object.assign(this.players[slot], { active: true, name, role: 'mode', team, bot, heroClass: hero, heroType: 'freelancer', gold: 0, income: 0, got: 0, spent: 0, dealt: 0, kills: 0, lost: 0, falls: 0, pop: 0, age: 1, citizens: 0, happiness: 0, research: null, plans: [], up: {}, auto: true, out: false, started: false, wood: 0, food: 0 }); return p;
  }
  setupEnemy() { // called last by the constructor: teams, then the mode's own start
    this.strength = 1; this.army = { first: [], second: [], great: [], rebels: [] }; this.hunt = {}; this.calm = true; this.nextRaid = Infinity; this.nextStrength = Infinity; this.spawners = []; this.m = { goals: {}, over: 0 };
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) this.ally[a][b] = a === b || this.players[a].active && this.players[b].active && this.players[a].team === this.players[b].team; this.begin();
  }
  get folk() { return this.players.filter(p => p.active && p.id < 12); }
  team(t) { return this.folk.filter(p => p.team === t); }
  teamIds(t) { return this.team(t).map(p => p.id); }
  tellTeam(t, text, kind = 'info', at = null) { for (const p of this.team(t)) if (!p.bot) this.tell(p.id, text, kind, at); }
  // ---- what the normal match does and a custom game doesn't ----
  paceOf() { return null; } breakIn() { return false; } farFriend() { return false; } bandSize() { return 0; } comeAlong() {} goAlong() { return undefined; } goalList() { return []; } incomeOf(p) { return p.income; }
  // ---- gold ----
  pay(p, n, at, show = true) { n = Math.round(n); if (!p || n <= 0) return; p.gold += n; p.got += n; if (show && !p.bot) this.emit('gain', { n, x: at ? Math.round(at.x) : undefined, y: at ? Math.round(at.y) : undefined }, p.id); }
  take(p, n) { if (p.gold < n) return `You need ${Math.ceil(n - p.gold)} more gold`; p.gold -= n; p.spent += n; return ''; }
  worthOf(t) { return t.worth ?? (t.hero ? 40 + 8 * t.level : t.d.worth ?? 0); }
  xpOf(t) { return t.xp ?? (t.hero ? 120 + 40 * t.level : t.d.xp ?? this.worthOf(t) * 6); }
  // Who is behind earns more for a kill, who is ahead a little less: an early lead is worth something, but not the match
  behind(p) { const own = this.team(p.team), foes = this.folk.filter(q => q.team !== p.team && !q.out); if (!foes.length || this.time < 60) return 1; const mean = l => l.reduce((n, q) => n + q.got + 90 * ((q.h?.level ?? 0) - 5), 0) / l.length + 400; return Math.max(.75, Math.min(1.9, (mean(foes) / mean(own)) ** 1.3)); }
  enemyDied(t, by) { if (by && by.own < 12 && this.hostile(by.own, t.own)) this.pay(this.players[by.own], this.worthOf(t) * this.behind(this.players[by.own]), t); this.fellTo?.(t, by); }
  heroEnemyDied(t, by) { const near = this.heroes().filter(h => this.hostile(h.own, t.own) && Math.hypot(h.x - t.x, h.y - t.y) < 1900), n = this.xpOf(t); if (!n || !near.length) return; for (const h of near) this.gainXp(this.players[h.own], n * this.behind(this.players[h.own]) / (1 + .55 * (near.length - 1)), t); }
  damage(from, t, n, type, trick) { if (from?.hero) n *= MIGHT[from.hero] ?? 1; const d = super.damage(from, t, n, type, trick); if (from && from.own < 12 && d > 0) this.players[from.own].dealt += Math.min(d, t.max); return d; }
  buildingLost(u) { this.grid.lift(u.id, u.x, u.y, u.d.cells); }
  // ---- units with the strength their owner bought ----
  spawn(type, own, x, y, extra = {}) { const u = super.spawn(type, own, x, y, extra); if (u.d.gift) Object.assign(u.traits, u.d.gift); return u; }
  boost() { return null; }   // { hp, dmg, arm, rate, speed } shares on top, by mode
  restat(u, fresh) { super.restat(u, fresh); const k = u.hero ? FAIR[u.hero] : this.boost(u); if (!k) return; const m = 1 + (k.hp ?? 0); u.max = Math.round(u.max * m); u.hp *= m; u.armor += k.arm ?? 0; u.speed *= 1 + (k.speed ?? 0); if (u.d.weapon) { u.hit *= 1 + (k.dmg ?? 0); u.dice *= 1; u.every /= 1 + (k.rate ?? 0); u.range += k.range ?? 0; } }
  raiseBuilding(type, own, x, y, extra = {}) { const u = this.spawn(type, own, x, y, extra); this.grid.place(u.id, x, y, u.d.cells, true); return u; }
  // ---- the hero: no lives to lose, only time ----
  heroReady(p, cls = p.heroClass) { this.anyHero = true; p.heroClass = cls; super.heroJoin(p); study(this, p); }
  placeHero(p, safe) { const h = p.h, [x, y] = p.home, a = this.rnd() * 6.283, u = this.spawn(this.unitOf(h.cls), p.id, x + Math.cos(a) * 60, y + Math.sin(a) * 60, { hero: h.cls, level: h.level, safe: true, safeTill: this.time + Math.min(safe, 4) }); h.unit = u.id; h.back = 0; this.restat(u, true); u.hp = u.max; u.mana = u.maxMana; if (!p.bot) this.emit('herostart', { id: u.id, x: Math.round(u.x), y: Math.round(u.y) }, p.id); return u; }
  unitOf(cls) { return cls === 'cleric' ? 'hero-cleric' : cls; }
  waitOf(p) { return Math.min(40, 6 + p.h.level * .7); }
  heroFell(u) { const p = this.players[u.own], s = this.waitOf(p); p.falls++; p.h.unit = 0; p.h.back = this.time + s; for (const o of this.list) if (o.own === p.id && o.servant && !o.dead) this.remove(o); this.emit('herofell', { name: p.name, own: p.id, lives: 99, told: this.fallTold(u) || undefined }); if (!p.bot) this.tell(p.id, `You have fallen. You return in ${Math.round(s)} s`, 'warn'); this.after(s, 'heroBack', p.id); }
  heroBack(id) { const p = this.players[id]; if (!p.out && !this.heroOf(p)) { this.placeHero(p, 4); } }
  heroOut() {} setCamp() { return 'Walk back to your own base to heal'; } questTick() {} dropRoll() {}
  goHome(p) { const u = this.heroOf(p), h = p.h; if (!u || !this.tal(h, 'portal')) return 'You have not learned that'; if ((h.cd.portal ?? 0) > this.time) return `Ready in ${Math.ceil(h.cd.portal - this.time)} s`; h.cd.portal = this.time + 120; this.give(u, null); this.jump(u, ...p.home); return ''; }
  nearLeader() { return null; }
  // gear is three lines bought step by step, potions stack in the bag
  gearOf(p, line) { return p.up['gear-' + line] ?? 0; }
  gearPrice(p, line) { return gearAt(line, this.gearOf(p, line) + 1)?.price; }
  buyGear(p, line) { const n = this.gearOf(p, line) + 1, g = GEAR[line] && gearAt(line, n); if (!g) return 'That is as good as it gets'; const why = this.take(p, g.price); if (why) return why; const b = p.h.bag, i = b.findIndex(s => s && itemOf(s.k).slot === itemOf(g.k).slot); if (i >= 0) b[i] = { k: g.k, n: 0 }; else { const j = b.indexOf(null); if (j < 0) { const q = b.findLastIndex(s => s && !itemOf(s.k).slot); b[q] = null; b[q] = { k: g.k, n: 0 }; } else b[j] = { k: g.k, n: 0 }; } p.up['gear-' + line] = n; this.bagChanged(p); this.emit('bought', { k: g.k }, p.id); return ''; }
  buyPotion(p, k) { const c = POTIONS[k]; if (!c) return 'No such thing'; if (p.gold < c) return `You need ${c - p.gold} more gold`; if ((p.h.bag.find(s => s?.k === k)?.n ?? 0) >= 5) return 'You can carry five of a kind'; const why = this.put(p, k); if (why) return why; return this.take(p, c); }
  rest() { // once a second: near home heroes heal
    for (const u of this.heroes()) { const p = this.players[u.own], [x, y] = p.home; if (Math.hypot(u.x - x, u.y - y) < 520) { u.hp = Math.min(u.max, u.hp + u.max * .07); u.mana = Math.min(u.maxMana, u.mana + u.maxMana * .1); } }
  }
  // ---- orders: the mode's own, the hero's, and walking for what one may lead ----
  command(o, c) {
    const p = this.players[o]; if (!p?.active || this.over) return 'Not playing'; const say = why => { if (why) this.tell(o, why, 'no'); return why; }; if (c.c === 'signal') return this.signal(p, c); if (p.out) return 'You are out'; if (c.c === 'auto') { p.auto = !!c.on; if (p.auto) study(this, p); return ''; }
    if (c.c === 'mode') { const why = c.k === 'gear' && p.h ? this.buyGear(p, c.v) : c.k === 'potion' && p.h ? this.buyPotion(p, c.v) : this.act(p, String(c.k), c); return say(why ?? ''); }
    if (HERO.has(c.c)) return p.h ? say(this.heroCommand(p, c) ?? '') : ''; if (!MINE.has(c.c)) return ''; const ids = (Array.isArray(c.ids) ? c.ids : []).filter(i => { const u = this.units.get(i); return u && u.own === o && !u.bld && (u.hero || u.servant || u.led); }); if (!ids.length) return ''; for (const i of ids) { const u = this.units.get(i); if (u.led) u.free = this.time; } return super.command(o, { ...c, ids, force: false });
  }
  act() { return ''; }
  // ---- ways along the land ----
  // One field for each goal: how far every cell is from it. Made again only when something was built or fell
  field(key) { const g = this.grid; if (g.now.dirty.size) g.refresh(); let F = FIELDS.get(this); if (!F) FIELDS.set(this, F = {}); const f = F[key]; if (f && (f.v === g.now.version || this.calmWays && F.tick === this.tickN)) return f.d; F.tick = this.tickN; const d = flood(g, this.m.goals[key] ?? [], f?.d, this.onRoad?.(key)); F[key] = { v: g.now.version, d }; return d; }
  farFrom(key, x, y) { return this.field(key)[this.grid.at(x, y)] * 3.2; }   // in map units; over 1e6: no way
  flow(u, key, near = 60) { // one step along; true when there
    const g = this.grid, D = this.field(key), road = this.onRoad?.(key), sees = (a, b) => g.clear(g.now, a, b) && (!road || along(g, D, a, b)); let c = g.at(u.x, u.y); if (D[c] * 3.2 <= near) { u.vx = u.vy = 0; return true; }
    if (!(u.aimAt > this.tickN) || u.aimK !== key || Math.hypot(u.aimX - u.x, u.aimY - u.y) < 30) {
      if (D[c] > 1e6) { c = road ? back(g, D, c) : g.nearest(g.now, u.x, u.y, 10); if (c < 0) return false; u.aimX = g.px(c); u.aimY = g.py(c); } else {
        const w = g.w, from = c; let best = c; for (let k = 0; k < 14; k++) { let m = D[c], n = -1; for (const [a, b] of STEP) { const o = c + a + b * w; if (D[o] < m && !(a && b && (g.block[c + a] || g.block[c + b * w]))) { m = D[o]; n = o; } } if (n < 0) break; c = n; if (k < 2 || sees(from, c)) best = c; else break; } let x = g.px(best), y = g.py(best); const s = ((u.id * 37) % 9 - 4) * (u.wide ?? 11), L = Math.hypot(x - u.x, y - u.y) || 1, X = x - (y - u.y) / L * s, Y = y + (x - u.x) / L * s; if (L > 70 && !g.block[g.at(X, Y)] && sees(from, g.at(X, Y))) { x = X; y = Y; } u.aimX = x; u.aimY = y; }
      u.aimK = key; u.aimAt = this.tickN + 5 + u.id % 4; }
    const dx = u.aimX - u.x, dy = u.aimY - u.y, d = Math.hypot(dx, dy) || 1; this.push(u, dx / d, dy / d, d); return false;
  }
  go(u, x, y, near = 24, through = false) { // straight at a foe in the open; along the field for those who march; otherwise as always
    const o = u.order; if (u.fly) return super.go(u, x, y, near, through); if (o?.f && !u.target) return this.flow(u, o.f, near); if (u.target) { const g = this.grid, d = Math.hypot(x - u.x, y - u.y); if (d < 480 && g.clear(g.now, g.at(u.x, u.y), g.at(x - (x - u.x) / d * Math.min(d, near + 20), y - (y - u.y) / d * Math.min(d, near + 20)))) { u.route = null; if (d <= near) { u.vx = u.vy = 0; return true; } this.push(u, (x - u.x) / d, (y - u.y) / d, d); return false; } } return super.go(u, x, y, near, through);
  }
  workStep(u, o) { if (o.t !== 'run') return false; if (!o.f ? this.go(u, o.x, o.y, 90) : this.flow(u, o.f, o.near ?? 70)) this.arrived(u, o); return true; }   // creatures that only want to get through
  arrived() {}
  attackTo(u, key) { const [x, y] = this.m.goals[key][0]; this.give(u, { t: 'attack-move', x, y, f: key, near: 90 }); }
  // ---- time ----
  economyTick() {} eventsTick() {} goalsTick() {} helpTick() {} wagonWatch() {} seaTick() {} placesTick() {} wildlifeTick() {} powersTick() {}
  enemyTick() { if (this.over) return; if (this.tickN % 10 === 0) { if (this.anyHero) this.rest(); for (const p of this.folk) { if (p.h?.tp) { p.gold += p.h.tp; p.h.tp = 0; } if (p.auto && p.h && this.tickN % 20 === 0) study(this, p); } } this.rules(); if (this.over) return; for (const p of this.folk) if (p.bot && !p.out && (this.tickN + p.id * 3) % BOT[p.bot].every === 0) { this.think(p); if (p.h && !(p.dodge > this.time)) brain(this, p, this.howOf(p)); } }
  fallTold() { return false; }   // true: the game itself says who felled whom
  howOf(p) { return BOT[p.bot]; }
  rules() {} think() {}
  storyTick() { if (this.tickN % 150 && this.tickN !== 10) return; this.tale ??= { gap: 15, rows: [] }; const T = this.tale; T.rows.push(this.players.map(p => p.active && p.id < 12 ? [Math.round(p.got), p.h?.level ?? 0, p.kills, Math.round(p.dealt)] : null)); if (T.rows.length >= 240) { T.rows = T.rows.filter((_, i) => i % 2); T.gap *= 2; } }
  ending() { const l = this.folk; return { mode: this.game.id, gap: this.tale?.gap ?? 15, rows: (this.tale?.rows ?? []).map(r => l.map(p => r[p.id])), who: l.map(p => ({ id: p.id, name: p.name, team: p.team, bot: !!p.bot, hero: p.h?.cls, lv: p.h?.level, out: !!p.out, kills: p.kills, falls: p.falls, got: Math.round(p.got), dealt: Math.round(p.dealt), ...this.tallyOf(p) })), lost: this.m.lost, ...this.summary() }; }
  tallyOf() { return {}; } summary() { return {}; }
  win(team, reason, lost) { this.m.lost = lost; this.finish({ win: true, winners: this.teamIds(team), team, reason }); }
  // ---- what this player's page is told on top of the usual ----
  modeState(p) { return { gold: Math.floor(p.gold), income: p.income, team: p.team, up: p.up, auto: p.auto, bot: undefined, back: p.h?.back > this.time ? Math.ceil(p.h.back - this.time) : undefined, ...this.view(p) }; }
  view() { return {}; }
  modeAll() { return {}; }   // the same for everybody, every two seconds
}
// How quick and how clever computer players are. They see what a player sees and pay what a player pays
export const BOT = { easy: { every: 14, save: .45, flee: .15, skill: .45 }, normal: { every: 9, save: .8, flee: .28, skill: .8 }, hard: { every: 5, save: 1, flee: .35, skill: 1 } };
const along = (g, D, a, b) => { const w = g.w, ax = a % w, ay = a / w | 0, dx = b % w - ax, dy = (b / w | 0) - ay, n = Math.max(Math.abs(dx), Math.abs(dy)); for (let i = 1; i < n; i++) if (D[ax + Math.round(dx * i / n) + (ay + Math.round(dy * i / n)) * w] > 1e6) return false; return true; }, back = (g, D, c) => { const w = g.w; for (let r = 1; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) { const o = c + i + j * w; if (D[o] < 1e6) return o; } return -1; };   // for those who keep to the road
function flood(g, goals, old, road) { // distances in tenths of a cell from the goals, dearer beside walls; buckets instead of a heap
  const w = g.w, B = road ? g.block.map((v, i) => v || (g.bits[i] & 2 ? 0 : 1)) : g.block, D = old ?? new Float64Array(w * g.h), Q = Array.from({ length: 24 }, () => []); D.fill(1e7); let left = 0; for (const [x, y] of goals) { let c = g.at(x, y); if (B[c]) c = g.nearest(g.now, x, y, 12); if (c >= 0) { D[c] = 0; Q[0].push(c); left++; } }
  for (let d = 0; left > 0; d++) { const q = Q[d % 24]; for (let i = 0; i < q.length; i++) { const c = q[i]; left--; if (D[c] !== d) continue; for (const [a, b, e] of STEP) { const o = c + a + b * w; if (B[o] || a && b && (B[c + a] || B[c + b * w])) continue; const n = d + e + (B[o + 1] || B[o - 1] || B[o + w] || B[o - w] ? 5 : 0); if (n < D[o]) { D[o] = n; Q[n % 24].push(o); left++; } } } q.length = 0; } return D;
}
// Classes evened out from matches between computer players (tools/mode-bots.mjs heroes=1)
const FAIR = { warrior: { hp: .15 }, ranger: { hp: -.12 }, wizard: { hp: -.2 }, monk: { hp: .5 }, cleric: { hp: .12 }, necromancer: { hp: .3 }, trader: { hp: .25 } }, MIGHT = { warrior: 1.1, ranger: .75, wizard: .6, monk: 1.4, cleric: 1.15, necromancer: 1.25, trader: 1.15 };
export const levelXp = l => xpFor(l);
