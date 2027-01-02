// The match itself: everything that moves, fights and is built. Same code on the server and in a page's worker; no drawing, no clocks but its own.
import { sea } from './sea.js'; import { places } from './places.js'; import { growth } from './growth.js'; import { story } from './story.js'; import { campaign } from './campaign.js'; import { Grid } from './grid.js';
import * as R from './rules.js'; import { rulesOf, tuneUnits } from './options.js';
import { economy } from './economy.js';
import { building } from './building.js';
import { enemy } from './enemy.js';
import { hero, useHeroData } from './hero.js';
import { quests } from './quests.js';
import { pacts } from './pacts.js';
import { powers, BOOM } from './powers.js'; import { events } from './events.js'; import { people } from './people.js'; import { goals } from './goals.js'; import { casters } from './casters.js'; import { cargo, holdOf } from './cargo.js';
export const REBELS = 12, EMPEROR = 13, WILD = 14, NEUTRAL = 15, ENEMY = new Set([REBELS, EMPEROR, WILD]);
const HB = 256, boxes = map => Math.ceil((map.w - 1) / 2);               // boxes used to look up who is near: 96 x 96 on the original's land
export const emptyBoxes = map => Array.from({ length: boxes(map) ** 2 }, () => []);

const PAIRS = [], FINDS = 50;                                                // ways looked up in one tick; a big crowd given one order sets off over a few ticks
export class World {
  constructor({ map, units, heroes, players, difficulty = 2, seed = 1, options = {} }) {
    if (heroes) useHeroData(heroes);
    this.options = options; this.rule = this.ruleFrom(options); this.D = this.unitsFrom(units); this.map = map; this.grid = new Grid(map); this.time = 0; this.tickN = 0; this.seed = seed >>> 0 || 1; this.nextId = 1; this.units = new Map(); this.list = []; this.hw = boxes(map); this.hash = emptyBoxes(map); this.shots = []; this.events = []; this.later = [];
    this.diff = R.DIFFICULTY[difficulty]; this.difficulty = difficulty; this.options = options; this.over = null; this.grace = options.grace ?? Math.max(.1, this.rule.peace * 60);
    this.trees = map.trees.map((t, i) => ({ i, x: t[0], y: t[1] })); this.treeBox = new Map(); for (const t of this.trees) { const k = (Math.floor((t.x - map.origin[0]) / 512)) + ',' + (Math.floor((t.y - map.origin[1]) / 512)); (this.treeBox.get(k) ?? this.treeBox.set(k, []).get(k)).push(t); }
    this.players = Array.from({ length: 16 }, (_, i) => ({ id: i, active: false, computer: i >= 12 })); this.ally = Array.from({ length: 16 }, (_, a) => Array.from({ length: 16 }, (_, b) => a === b || (ENEMY.has(a) && ENEMY.has(b)) || (!options.pvp && a < 12 && b < 12)));
    for (const p of players) this.join(p);
    this.setupEnemy();
  }
  ruleFrom(options) { return rulesOf(options); } unitsFrom(units) { return tuneUnits(units, this.rule); }   // a custom game has its own (js/sim/modes)
  // same seed, same match
  rnd() { let t = this.seed = (this.seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); }
  emit(type, data = {}, to = null) { this.events.push({ type, to, ...data }); }
  tell(p, text, kind = 'info', at = null) { this.emit('say', { text, kind, at }, p); }
  after(s, fn, data) { this.later.push({ t: this.time + s, fn, data }); }

  join({ slot, name, role = 'empire', profile = 'collector', hero = null, heroType = null }) {
    const p = Object.assign(this.players[slot], { active: true, name, role, profile, heroClass: hero, heroType, gold: this.rule.gold, wood: this.rule.wood, food: this.rule.food, happiness: R.START.happiness, tax: R.START.tax, rations: R.START.rations, age: Math.max(this.rule.age, this.rule.ageStart), citizens: 0, work: { industry: 0, trade: 0, science: 0, relax: 100 }, income: 0, woodIncome: 0, farms: 0, powerNeed: 0, powerMade: 0, powerOut: false, research: Object.fromEntries(Object.keys(R.RESEARCH).map(k => [k, 0])), project: null, offered: null, pop: 0, started: false, out: false, starving: false, kills: 0, lost: 0, plans: [] });
    if (role === 'empire') { let a = this.map.areas.start, n = this.players.filter(q => q.active && q.role === 'empire').length - 1; const spots = this.map.starts?.[this.options.pvp ? 'apart' : 'team']; if (spots) { const [x, y] = spots[n % spots.length]; a = [x, y, x, y]; n = Math.floor(n / spots.length); }   // random lands: a base spot each
      this.spawn('settler-wagon', slot, (a[0] + a[2]) / 2 + (n % 4 - 1.5) * 150, (a[1] + a[3]) / 2 + (Math.floor(n / 4) - 1) * 150); this.comeAlong(p, { x: (a[0] + a[2]) / 2, y: (a[1] + a[3]) / 2 }); }
    else { this.anyHero = true; this.heroJoin(p); }
    return p;
  }
  hostile(a, b) { return a !== NEUTRAL && b !== NEUTRAL && !this.ally[a][b]; }

  // ---- units -------------------------------------------------------------------------------------------------------
  spawn(type, own, x, y, extra = {}) {
    const d = this.D[type]; if (!d) throw new Error('unknown unit ' + type); const u = { id: this.nextId++, type, d, own, x, y, face: extra.face ?? 4.7, bld: !!d.building, fly: d.move === 'fly' || d.move === 'hover' && d.speed > 300, hp: 1, max: 1, mana: 0, maxMana: d.mana ?? 0, order: null, queue: [], cd: 0, swing: 0, target: 0, kills: 0, stun: 0, slow: 0, slowBy: 1, born: this.time, vx: 0, vy: 0, dead: false, next: this.tickN + (this.nextId % 5), traits: {}, ...extra };
    for (const a of d.abilities ?? []) Object.assign(u.traits, R.TRAITS[a]); if (d.plus && !d.sea) u.traits.guard = .25; if (own === EMPEROR && type === 'emperor-morvane') u.boss = true;
    if (d.sea) { const c = this.grid.nearest(this.grid.sea, x, y, 60); if (c >= 0) { u.x = this.grid.px(c); u.y = this.grid.py(c); } } else if (!u.bld && !u.fly) { const c = this.grid.block[this.grid.at(x, y)] ? this.grid.nearest(this.grid.now, x, y, 20) : -1; if (c >= 0) { u.x = this.grid.px(c); u.y = this.grid.py(c); } }
    this.units.set(u.id, u); this.list.push(u); this.restat(u, true); u.hp = u.max * (extra.hpShare ?? 1); if (u.bld) u.r = d.cells * 16; else { u.r = Math.max(14, d.radius || 14); u.room = Math.max(u.r, R.roomOf(type)); }
    if (d.food && own < 12) this.players[own].pop += d.food; this.box(u).push(u); return u;
  }
  box(u) { const g = this.grid, HW = this.hw, i = Math.max(0, Math.min(HW - 1, ((u.x - g.ox) / HB) | 0)), j = Math.max(0, Math.min(HW - 1, ((u.y - g.oy) / HB) | 0)); return this.hash[j * HW + i]; }
  near(x, y, r, fn) { const g = this.grid, HW = this.hw, a = Math.max(0, ((x - r - 128 - g.ox) / HB) | 0), b = Math.min(HW - 1, ((x + r + 128 - g.ox) / HB) | 0), c = Math.max(0, ((y - r - 128 - g.oy) / HB) | 0), d = Math.min(HW - 1, ((y + r + 128 - g.oy) / HB) | 0); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const u of this.hash[j * HW + i]) if (!u.dead) { const dx = u.x - x, dy = u.y - y, q = r + u.r; if (dx * dx + dy * dy <= q * q) fn(u, Math.sqrt(dx * dx + dy * dy)); } }
  // Current numbers from the base stats, the owner's research, profile and the unit's rank
  restat(u, fresh = false) {
    const d = u.d, p = this.players[u.own], w = d.weapon, res = p.research; let hp = d.hp, arm = d.armor, dice = w?.dice ?? 0, dmg = 0, rate = 0, speed = d.speed, range = w?.range ?? 0, regen = d.regen, share = 0, mana = d.mana ?? 0;
    if (res && !u.hero) {
      const home = R.HOMES.includes(u.type), wall = u.bld && (w || /wall|gate/.test(u.type)), prof = p.profile, tech = k => { share += .25 * res[k]; arm += res[k]; dmg += res[k]; rate += .1 * res[k]; };
      if (wall) { share += .25 * res.defense; arm += res.defense; dmg += res.defense; tech('towers'); if (prof === 'defense') { rate += .5; share += .5; } } else if (u.bld) { share += .25 * res.masonry; arm += res.masonry; if (home) mana *= 1 + .1 * res.homes; }
      else { dice += res.weapons; arm += res.armor; share += .25 * res.health; if (!NO_MARCH.has(u.type)) speed += 5 * res.movement; const machine = /tank|catapult|cannon|colossus|artillery|robotic/.test(u.type); if (u.fly) { tech('aircraft'); if (prof === 'airplanes') { rate += 1.5; share += 1; } } else if (machine) { tech('tanks'); if (prof === 'tanks') { rate += 1; share += .75; } } else { tech('infantry'); regen *= 1 + .4 * res.healing; if (prof === 'infantry') { rate += .5; share += .5; regen *= 1.5; } } }
      if (range > 100) range += 50 * res.precision;
    }
    const pace = this.paceOf(u); u.pierce = pace?.pierce ?? 0; if (pace) { share += pace.share; if (w) dmg += (w.dmg + w.dice * (w.sides + 1) / 2) * pace.hit; }
    if (u.plate) { arm += 20; share += .15; } if (u.edge && w) dmg += (w.dmg + w.dice * (w.sides + 1) / 2) * .2; if (u.merc && w) { share += .7 * (u.merc - 1); dmg += w.dmg * .6 * (u.merc - 1); arm += 3 * (u.merc - 1); } if (u.bld && w && own12(u) && this.pol(p, 'watch')) dmg += (w.dmg + w.dice * (w.sides + 1) / 2) * .3;
    if (ENEMY.has(u.own) && this.diff.might && !u.boss) { const m = this.diff.might; dice += 2 * m; rate += .2 + .3 * (m - 1); share += 3 + 2 * (m - 1); }
    hp *= 1 + share; const rank = R.rankOf(u.kills); u.rank = rank ? rank[1] : null; if (rank) dmg += w ? (w.dmg + dice * (w.sides + 1) / 2) * rank[2] : 0;
    const G = u.own < 12 && (u.hero || u.band || u.pet) ? this.heroGain(u) : null; if (G) { if (G.stats) u.stats = G.stats; hp = hp * (1 + G.share) + G.hp; dmg += G.dmg; arm += G.arm; mana += G.mana; rate += G.rate; range += G.range; if (G.speed) speed *= 1 + G.speed; }
    if (u.stats) { hp += u.stats.str * 10; dmg += u.stats.str * 3; arm += u.stats.agi * .5; rate += u.stats.agi * .01; speed += u.stats.agi * .1; if (u.soft && u.soft !== 1) { const k = Math.min(1, u.soft); arm *= k; if (u.lair) { hp *= k; dmg *= k; } } regen += u.stats.str * .05; mana += u.stats.int * 1.5; }
    const old = u.max; u.max = Math.round(hp); if (!fresh && old !== u.max) u.hp = Math.max(1, u.hp * u.max / old); u.armor = arm; u.regen = regen; u.speed = Math.min(R.MAX_SPEED, speed); u.maxMana = Math.floor(mana);
    if (w) { u.hit = w.dmg + dmg; u.dice = dice; u.sides = w.sides; u.every = Math.max(.08, w.cd / (1 + Math.min(4, rate))); u.range = range; }
  }
  restatOwner(o) { for (const u of this.list) if (u.own === o && !u.dead) this.restat(u); }

  // ---- fighting ----------------------------------------------------------------------------------------------------
  canHit(u, t) { if (!u.d.weapon || t.dead || t.safe || t.in || t.d.sea && !u.d.sea && !u.fly && u.d.weapon.range <= 128) return false; if (t.fly && u.d.air) return true; const h = u.d.weapon.hits; return t.fly ? h.includes('air') : h.includes('ground') || (t.bld && h.includes('structure')); }
  damage(from, t, amount, type = 'normal', trick) {
    if (t.dead || t.safe || t.in || amount <= 0) return 0; const spell = type === 'spells' || type === 'magic', pure = type === 'spells' && trick !== 'plain', sure = trick === 'sure' || trick === 'plain'; if (t.traits.dodge && !sure && this.rnd() < t.traits.dodge) { this.emit('miss', { id: t.id }); return 0; }
    let n = amount * (R.DAMAGE[type]?.[t.d.armorType] ?? 1) * (pure ? 1 : R.armorCut((t.buffs ? (t.armor + this.sum(t, 'arm')) * (1 - Math.min(.9, this.sum(t, 'cut'))) : t.armor) * (from?.pierce && t.armor > 0 ? 1 - from.pierce : 1))); if (t.traits.guard && spell && trick !== 'plain') n *= t.traits.guard; else if (t.traits.ward && spell) n *= t.traits.ward; if (t.traits.shell && t.mana > 0) { const stop = Math.min(n, t.mana * t.traits.shell); t.mana -= stop / t.traits.shell; n -= stop; } if (t.traits.hard) n = spell ? n * .01 : Math.min(n, t.traits.hard);
    if (t.hero) { const h = this.players[t.own].h; if (t.skin) n = Math.max(1, n - t.skin); if (h.on.shield && t.mana > 0) { const S = this.spell(this.players[t.own], 'shield'), stop = S ? Math.min(n, t.mana * S.v) : 0; if (S) { t.mana -= stop / S.v; n -= stop; } } if (h.tal) n = this.talentGuard(t, n, from); } if (from?.hero && this.rule.talents) n = this.talentHit(from, t, n);
    if (from) { if (this.rule.battle !== 100) n *= this.rule.battle / 100; if (this.rule.nights && from.own >= 12 && R.nightAt(this.time)) n *= 1.5; if (this.skyNow && from.own >= 12 && this.skyNow.kind === 'darkMoon') n *= 1 + .25 * this.skyNow.f; }
    if (from && from.own >= 12 && t.own < 12) n *= this.rule.tough / 100; else if (from && from.own < 12 && t.own >= 12) n *= this.rule.might / 100;
    t.hp -= n; t.hurt = this.time; if (t.asleep) { t.asleep = false; t.stun = 0; } if (from && !from.dead) { const L = sure ? 0 : (from.traits.leech ?? 0) + (from.buffs && from.range <= 128 ? this.sum(from, 'leech') : 0); if (L) from.hp = Math.min(from.max, from.hp + n * L); this.callHelp(t, from); }
    if (t.hp <= 0) this.kill(t, from); if (from?.hero && this.rule.talents) this.talentAfter(from, t, n); return n;
  }
  callHelp(t, from) {
    if (t.alarm > this.time || !this.hostile(t.own, from.own)) return; t.alarm = this.time + 1.5; if (t.own < 12) this.emit('underattack', { x: Math.round(t.x), y: Math.round(t.y), bld: t.bld }, t.own);
    this.near(t.x, t.y, 750, a => { if (a.own === t.own && !a.bld && a.d.weapon && !a.target && a.type !== 'worker' && (!a.order || a.order.t === 'guard') && this.canHit(a, from)) { a.target = from.id; a.chase = true; } });
  }
  strike(u, t) {
    const air = t.fly && u.d.air, w = air || u.d.weapon; u.shown = this.time; if (u.buffs && this.rnd() < this.sum(u, 'miss')) { this.emit('miss', { id: t.id }); return; } let n = u.hit, crit = false; if (air) n *= air.dmg / (u.d.weapon.dmg || 1); for (let i = 0; i < Math.min(12, u.dice); i++) n += this.int(1, u.sides); if (u.dice > 12) n += (u.dice - 12) * (u.sides + 1) / 2;
    if (u.d.versus && versus(u.d).test(t.type)) n *= u.d.versus[1]; if (u.traits.crit && this.rnd() * 100 < u.traits.crit[0]) { n *= u.traits.crit[1]; crit = true; } if (u.buffs || u.hero) n *= this.might(u); if (u.hero) n += this.heroStrike(u, t); if (u.traits.twice) n *= 2; if (w.kind === 'mbounce') { let k = 2; this.near(t.x, t.y, w.splash?.[0] ?? 400, o => { if (k > 0 && o !== t && this.hostile(u.own, o.own) && this.canHit(u, o)) { k--; this.shots.push({ from: u, own: u.own, t: o, n, x: o.x, y: o.y, at: this.time + .35 + Math.hypot(o.x - t.x, o.y - t.y) / 750, aim: true }); } }); } const melee = !air && u.range <= 128 && !(w.kind === 'missile' && u.range > 100) || w.kind === 'normal';
    if (u.traits.hard) n += t.max / (t.hero ? 30 : 15) + t.maxMana / 10; this.emit('hit', { id: u.id, on: t.id, kind: melee ? 'swing' : w.kind, crit }); if (u.traits.more) { let k = u.traits.more[0]; this.near(t.x, t.y, u.traits.more[1], o => { if (k > 0 && o !== t && this.hostile(u.own, o.own) && this.canHit(u, o) && Math.hypot(o.x - u.x, o.y - u.y) <= Math.max(u.range, u.traits.more[1])) { k--; this.shots.push({ from: u, own: u.own, t: o, n, x: o.x, y: o.y, at: this.time + Math.hypot(o.x - u.x, o.y - u.y) / 1500, aim: true }); } }); } if (melee || w.kind === 'instant') this.land(u, t, n, t.x, t.y); else { const dist = Math.hypot(t.x - u.x, t.y - u.y); this.shots.push({ from: u, own: u.own, t, n, x: t.x, y: t.y, at: this.time + dist / Math.max(300, w.speed || 900), aim: w.kind !== 'artillery', air: !!air }); }
  }
  land(u, t, n, x, y, air) {
    const w = u.d.weapon, type = w.type, sp = air || w.kind === 'mbounce' ? null : w.splash; if (t && !t.dead) { this.damage(u, t, n, type); if (u.traits.bash && this.rnd() * 100 < u.traits.bash[0] && !t.bld && !t.boss) { t.stun = Math.max(t.stun, this.time + u.traits.bash[1]); if (u.traits.bash[2]) this.damage(u, t, n * (u.traits.bash[2] - 1), type, 'sure'); } if (u.traits.snare && t.hero) { t.slow = this.time + u.traits.snare[1]; t.slowBy = u.traits.snare[0]; } if (u.traits.poison && !t.bld) { const [by, s, hs, burn] = u.traits.poison, k = t.hero ? hs : s; t.slow = Math.max(t.slow, this.time + k); t.slowBy = by; this.buff(t, 'poison', k, { haste: -.25, burn, by: u.id }); } if (u.traits.slow && !t.bld) { t.slow = this.time + u.traits.slow[1]; t.slowBy = u.traits.slow[0]; } }
    if (sp) this.near(x, y, Math.max(...sp), (o, d) => { if (o === t || !this.hostile(u.own, o.own) || o.fly && !w.hits.includes('air')) return; const e = Math.max(0, d - o.r), k = e <= sp[0] ? 1 : e <= sp[1] ? .5 : e <= sp[2] ? .25 : 0; if (k) this.damage(u, o, n * k, type); });
  }
  kill(t, by = null) {
    if (t.dead) return; t.dead = true; t.hp = 0; if (t.nom) this.tell(t.own, `${t.nom} has fallen`, 'warn', [Math.round(t.x), Math.round(t.y)]); this.emit('die', { id: t.id, x: Math.round(t.x), y: Math.round(t.y), utype: t.type, own: t.own }); this.units.delete(t.id); this.gone = true; if (BOOM[t.type] && !t.site) this.after(.2, 'boom', { id: t.id, own: t.own, x: t.x, y: t.y, rings: BOOM[t.type] }); const p = this.players[t.own]; if (t.own < 12 && t.d.food) p.pop -= t.d.food; if (t.own < 12) { p.lost++; if (p.role === 'empire') p.happiness -= R.HOMES.includes(t.type) ? 10 : 5; }
    if (t.cargo?.length) this.spill(t, by); if (t.in) { const c = this.units.get(t.in); if (c?.cargo) c.cargo = c.cargo.filter(i => i !== t.id); } if (t.bld) this.buildingLost(t); if (by && by.own < 12 && this.hostile(by.own, t.own)) { const q = this.players[by.own]; q.kills++; const metal = R.MACHINES.has(by.type); if (q.role === 'empire' && !by.bld && !metal) q.happiness += 5; if (!metal) by.kills++; if (!metal && R.rankOf(by.kills)?.[1] !== (by.rank ?? undefined)) { this.restat(by); if (by.rank) this.emit('rank', { id: by.id, rank: by.rank }, by.own); this.knight(by); } }
    if (t.hero) this.heroFell(t); if (this.anyHero) this.heroEnemyDied(t, by); this.enemyDied(t, by); if (t.lair) this.lairFell(t, by); if (t.boss) this.finish({ win: true, reason: 'The Emperor is dead' });
  }
  remove(u) { if (u.dead) return; if (u.cargo?.length) this.spill(u); u.dead = true; this.units.delete(u.id); this.gone = true; if (u.own < 12 && u.d.food) this.players[u.own].pop -= u.d.food; if (u.bld) this.buildingLost(u); this.emit('gone', { id: u.id }); }
  finish(o) { if (this.over) return; this.over = { ...o, time: this.time, march: this.goAlong() }; this.emit('over', { ...this.over, story: this.ending() }); }
  look(u, r) { // whom to attack: whoever can hit back first, then the rest, closest first
    let best = null, bs = Infinity; this.near(u.x, u.y, r, (t, d) => { if (!this.hostile(u.own, t.own) || !this.canHit(u, t) || /wall|gate/.test(t.type) || (t.traits.unseen && !this.found(u.own, t))) return; const s = d - t.r + (t.d.weapon ? 0 : t.bld ? 500 : 120); if (s < bs) { bs = s; best = t; } }); return best;
  }

  // Is somebody unseen found out by this side? By a fire, a scout, a lantern, a gem... or because a blow gave them away
  found(own, t) { if (t.hurt + 3 > this.time || t.shown + 1.5 > this.time) return true; if (this.findersAt !== this.tickN >> 2) { this.findersAt = this.tickN >> 2; this.finders = this.list.filter(u => !u.dead && !u.site && !u.in && (R.DETECT[u.type] || u.sees)); } for (const u of this.finders) if (this.ally[own][u.own] && Math.hypot(u.x - t.x, u.y - t.y) <= (R.DETECT[u.type] ?? R.GEM)) return true; for (const e of this.eyes ?? []) if (this.ally[own][e.own] && Math.hypot(e.x - t.x, e.y - t.y) < e.r) return true; return false; }

  // ---- orders ------------------------------------------------------------------------------------------------------
  // { t: move | attack-move | attack | guard | hold | build | repair | harvest | patrol, x, y, id }
  give(u, o, add = false) { if (u.in) { const c = this.units.get(u.in); if (c && !c.bld) return; this.leave(u); } if (add && u.order && u.order.t !== 'patrol') { if (u.order.t === 'harvest') { const back = u.order; this.start(u, o); u.queue.unshift(back); return; } const k = u.queue.findIndex(q => q?.t === 'harvest'); if (k < 0) u.queue.push(o); else u.queue.splice(k, 0, o); return; } u.queue = []; this.start(u, o); }
  start(u, o) { if (u.order?.t === 'build' && u.order.plan) u.order.plan.by = 0; u.order = o; u.stood = null; u.route = null; u.target = o?.t === 'attack' ? o.id : 0; u.chase = false; u.stuck = 0; u.job = null; if (o) u.rest = false; else u.idleFrom = this.time; }
  done(u) { this.start(u, u.queue.shift() ?? null); }
  go(u, x, y, near = 24, through = false) { // one step towards a place; true when there
    const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy); if (d <= near) { u.vx = u.vy = 0; u.route = null; return true; } if (u.fly) { this.push(u, dx / d, dy / d, d); return false; }
    let r = u.route; if (!r || Math.hypot(r.tx - x, r.ty - y) > 96 || r.through !== through) { if (u.wait > this.time || this.finds >= FINDS) return false; this.finds++; r = u.route = this.grid.find(u.x, u.y, x, y, through, u.own < 12 && !(u.noGate > this.time), !!u.d.sea); u.wait = this.time + .4 + this.rnd() * .3; if (!r) return false; r.through = through; r.k = 0; }
    if (r.k >= r.pts.length || r.L.version !== r.v) { if (r.k && r.last && r.L.version === r.v) { u.route = null; u.vx = u.vy = 0; return true; } if (this.finds >= FINDS) return false; this.finds++; if (!this.grid.stretch(r, u.x, u.y)) { u.route = null; return false; } r.k = 0; }
    const px = r.pts[r.k], py = r.pts[r.k + 1], ax = px - u.x, ay = py - u.y, a = Math.hypot(ax, ay), lastP = r.last && r.k >= r.pts.length - 2; if (a < (lastP ? 10 : 26)) { r.k += 2; if (lastP) { u.route = null; u.vx = u.vy = 0; return true; } return false; }
    this.push(u, ax / a, ay / a, a); return false;
  }
  // May this one stand here? A closed gate lets its own side through
  free(u, c) { const g = this.grid; if (u.d.sea) return !g.sea.blocked[c]; if (!g.block[c]) return true; if (!g.gate[c] || u.own > 11) return false; const b = this.units.get(g.used[c]); if (b && this.ally[u.own][b.own]) return true; u.noGate = this.time + 15; u.route = null; return false; }
  push(u, nx, ny, d) { let s = u.speed * R.TICK; if (u.buffs) s = Math.min(R.MAX_SPEED * R.TICK, s * (1 + this.sum(u, 'swift'))); if (u.slow > this.time) s *= u.slowBy; if (this.skyNow?.kind === 'cold') s *= Math.max(.5, 1 - .15 * this.skyNow.f); if (u.order?.pace && !u.target) s = Math.min(s, u.order.pace * R.TICK); s = Math.min(s, d); u.vx = nx * s; u.vy = ny * s; u.face = Math.atan2(ny, nx); }
  step(u) {
    if (u.in) { const c = this.units.get(u.in); if (c) { u.x = c.x; u.y = c.y; } else this.leave(u); u.vx = u.vy = 0; return; } if (u.stun > this.time || u.camp > this.time) return; u.asleep = false; if ((u.servant || u.pet) && this.tickN % (this.rule.servantsFront ? 4 : 10) === u.id % (this.rule.servantsFront ? 4 : 10)) this.leash(u); const o = u.order, w = u.d.weapon, T = this.time; if (u.cd > 0) u.cd -= R.TICK;
    if (u.bld) { this.buildingStep(u); if (!w || u.site || (u.maxMana && u.own < 12 && this.players[u.own].powerOut)) return; }
    if (u.traits.heal && !o?.id && this.healStep(u)) return;
    const idle = !o || o.t === 'guard' || o.t === 'hold', hunts = w && (idle || o.t === 'attack-move' || o.t === 'patrol' || o.t === 'follow' && this.nearLead(u, o)) && u.type !== 'worker';
    if (w && u.target) { // fighting someone
      const t = this.units.get(u.target); if (!t || !this.canHit(u, t)) { u.target = 0; u.route = null; if (o?.t === 'attack') this.done(u); }
      else {
        const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy), gap = d - t.r - (u.bld ? 0 : u.r), reach = Math.max(t.fly && u.d.air ? u.d.air.range : u.range, u.bld ? 0 : 36);
        if (gap <= reach + 6) { u.vx = u.vy = 0; u.route = null; u.face = Math.atan2(dy, dx); if (u.cd <= 0) { u.cd = (t.fly && u.d.air ? u.every * u.d.air.cd / w.cd : u.every) / (u.buffs ? Math.max(.2, 1 + this.sum(u, 'haste')) : 1); this.strike(u, t); } if (this.tickN >= u.next && hunts) { u.next = this.tickN + 15; if (!t.d.weapon || t.bld) { const b = this.look(u, u.d.weapon.acquire || 500); if (b && b !== t && b.d.weapon && !b.bld) u.target = b.id; } } return; }
        if (u.bld || o?.t === 'hold' || o?.t === 'follow' && !this.nearLead(u, o)) { u.target = 0; u.route = null; return; } if (o?.t !== 'attack' && gap > (w.acquire || 500) * 1.6) { u.target = 0; u.route = null; return; }
        if (this.breakIn(u, t.x, t.y)) return; this.go(u, t.x, t.y, reach + t.r + u.r); if (!u.route && !u.fly && o?.t !== 'attack' && (u.stuck = (u.stuck ?? 0) + 1) > 25) { u.target = 0; u.stuck = 0; u.next = this.tickN + 20; } return;
      }
    }
    if (o?.t === 'blow') { const t = this.units.get(o.id); if (!t || t.dead) this.done(u); else if (this.go(u, t.x, t.y, u.r + t.r + 40)) this.blowUp(u); return; }
    if (hunts && this.tickN >= u.next) { u.next = this.tickN + 5; const r = u.bld ? u.range + 60 : o?.t === 'hold' ? u.range + 40 : w.acquire || 500, t = this.look(u, r); if (t && (!u.bld || Math.hypot(t.x - u.x, t.y - u.y) - t.r <= u.range + 6)) { if (!o && !u.stood && !u.bld && !u.hero && !u.servant && !u.pet && u.own < 12) u.stood = [u.x, u.y, u.face]; u.target = t.id; u.route = null; u.vx = u.vy = 0; return; } }
    if (!o && u.stood) { if (this.go(u, u.stood[0], u.stood[1], 30) || !u.route && u.wait <= T && (u.stuck = (u.stuck ?? 0) + 1) > 20) { u.face = u.stood[2]; u.stood = null; u.stuck = 0; } return; }   // back to where they stood
    if (!o && u.own === WILD && !u.target && this.anyHero && this.stalk(u)) return;
    if (!o && (u.servant || u.pet) && u.ahead) { if (this.go(u, u.ahead[0], u.ahead[1], 40)) u.face = u.ahead[2]; return; }
    if (!o) { u.vx = u.vy = 0; if (u.type === 'worker' && u.own < 12) this.idleWorker(u); else if (u.type === 'repair-vehicle') this.mender(u); else if ((u.d.fish || u.d.trade) && !u.rest && u.own < 12 && T - (u.idleFrom ?? 0) > 2) this.start(u, { t: u.d.fish ? 'fish' : 'trade' }); return; }
    if (o.t === 'move') { if (this.go(u, o.x, o.y, o.near ?? 24) || this.crowded(u, o)) this.done(u); }
    else if (o.t === 'attack-move') { if (this.breakIn(u, o.x, o.y)) return; if (this.go(u, o.x, o.y, o.near ?? 60) || this.crowded(u, o)) this.done(u); }
    else if (o.t === 'patrol') { if (this.go(u, o.x, o.y, 60)) { u.order = { t: 'patrol', x: o.bx, y: o.by, bx: o.x, by: o.y }; u.route = null; } }
    else if (o.t === 'guard') { if (Math.hypot(o.x - u.x, o.y - u.y) > 90) this.go(u, o.x, o.y, 40); else u.vx = u.vy = 0; }
    else if (o.t === 'hold') u.vx = u.vy = 0; else if (o.t === 'follow') this.followStep(u, o); else if (o.t === 'shell') this.shellStep(u, o);
    else if (o.t === 'fish') this.fishStep(u, o); else if (o.t === 'trade') this.tradeStep(u, o);
    else if (o.t === 'board') { if (!this.boardStep(u, o) && u.order === o) this.done(u); } else if (o.t === 'unload') { if (!this.unloadStep(u, o) && u.order === o) this.done(u); } else if (o.t === 'tend') { if (!this.tendStep(u, o)) this.done(u); }
    else if (o.t === 'cast' || o.t === 'pick' || o.t === 'erect') { if (!this.heroOrder(u, o) && u.order === o) this.done(u); }
    else if (!this.workStep(u, o, T)) this.done(u);
  }
  // Walk with a friend and fight what comes near; further away than this, staying together comes first
  nearLead(u, o) { const t = this.units.get(o.id); return !!t && Math.hypot(t.x - u.x, t.y - u.y) < 700; }
  followStep(u, o) { const t = this.units.get(o.id); if (!t || t.dead || t.in || !this.ally[u.own][t.own]) { this.done(u); return; } const near = t.r + u.r + 70 + u.id % 4 * 28, d = Math.hypot(t.x - u.x, t.y - u.y); if (d > near + (u.route ? 0 : 60)) this.go(u, t.x, t.y, near); else { u.vx = u.vy = 0; u.route = null; } }
  // Big guns can be aimed at a place: everything hostile where the shot comes down is hit
  shellStep(u, o) {
    const w = u.d.weapon, dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy); if (!R.canShell(u.d)) { this.done(u); return; } if (d - u.r > u.range) { this.go(u, o.x, o.y, u.range + u.r - 10); return; } u.vx = u.vy = 0; u.route = null; u.face = Math.atan2(dy, dx); if (u.cd > 0) return;
    u.cd = u.every / (u.buffs ? Math.max(.2, 1 + this.sum(u, 'haste')) : 1); u.shown = this.time; let n = u.hit; for (let i = 0; i < Math.min(12, u.dice); i++) n += this.int(1, u.sides); if (u.dice > 12) n += (u.dice - 12) * (u.sides + 1) / 2; if (u.buffs) n *= this.might(u);
    this.emit('hit', { id: u.id, on: 0, kind: w.kind, px: Math.round(o.x), py: Math.round(o.y) }); this.shots.push({ from: u, own: u.own, t: null, n, x: o.x, y: o.y, at: this.time + d / Math.max(300, w.speed || 900), aim: false });
  }
  // A hero under the gods' protection can't be touched yet: the wild gathers round and waits
  stalk(u) { if ((this.tickN + u.id) % 10 === 0) { u.eye = 0; let bd = 700; this.near(u.x, u.y, 700, (t, d) => { if (t.hero && t.safe && !t.in && d < bd) { bd = d; u.eye = t.id; } }); } const t = u.eye && this.units.get(u.eye); if (!t?.safe) return false; const d = Math.hypot(t.x - u.x, t.y - u.y); if (d > 230) this.go(u, t.x, t.y, 200); else { u.vx = u.vy = 0; u.face = Math.atan2(t.y - u.y, t.x - u.x); } return true; }
  crowded(u, o) { if (Math.hypot(o.x - u.x, o.y - u.y) > 220) { u.stuck = 0; return false; } return (u.stuck = Math.hypot(u.x - (u.lx ?? 0), u.y - (u.ly ?? 0)) < u.speed * R.TICK * .35 ? (u.stuck ?? 0) + 1 : 0) > 8; } // the spot is taken by friends: close enough
  breakIn(u, x, y) { // raiders with no way in go straight for the place and tear down what stands in front of them
    if (u.own < 12 || u.fly || u.d.sea) return false; if (u.route && !u.route.through) return false; if (!u.route) { if (u.wait > this.time || this.finds >= FINDS) return true; this.finds++; const r = this.grid.find(u.x, u.y, x, y); if (r && (r.exact || !this.sealed(r, x, y))) return false; }
    const g = this.grid, a = u.face, id = [40, 90].map(k => g.used[g.at(u.x + Math.cos(a) * k, u.y + Math.sin(a) * k)]).find(i => i && this.units.get(i) && g.block[g.at(this.units.get(i).x, this.units.get(i).y)]), t = id && this.units.get(id);
    if (t && this.hostile(u.own, t.own) && this.canHit(u, t)) { u.vx = u.vy = 0; if (u.cd <= 0) { u.cd = u.every; this.strike(u, t); } return true; } this.go(u, x, y, 60, true); return true;
  }
  sealed(r, x, y) { // can nobody get near it from out there? Far off, or there is free ground closer to it that belongs to the inside
    const g = this.grid, d = c => Math.hypot(g.px(c) - x, g.py(c) - y), out = d(r.goal); if (out >= 420) return true; const inn = g.nearest(g.now, x, y, 13); return inn >= 0 && out > d(inn) + 96;
  }
  healStep(u) { const [n, r, , cost] = u.traits.heal, part = n < 1; if (u.cd > 0 || (u.maxMana && u.mana < cost)) return false; let best = null, low = .999; this.near(u.x, u.y, r, t => { if (!t.bld && t !== u && !(part && t.hero) && this.ally[u.own][t.own] && !/tank|cannon|catapult/.test(t.type) && t.hp / t.max < low) { low = t.hp / t.max; best = t; } }); if (!best) return false; u.cd = 1; u.mana -= cost; best.hp = Math.min(best.max, best.hp + (part ? best.max * n : n)); this.emit('heal', { id: u.id, on: best.id }); return true; }

  apart() { // whoever still overlaps is eased apart, a few rounds a tick; someone in a fight gives less ground
    const g = this.grid, HW = this.hw, P = PAIRS; let n = 0; for (const u of this.list) { // who stands close to whom, once a tick; the wider of the two looks after the pair
      if (u.dead || u.bld || u.in) continue; const r = u.room * 2 + 24, x0 = Math.max(0, ((u.x - r - 32 - g.ox) / HB) | 0), x1 = Math.min(HW - 1, ((u.x + r + 32 - g.ox) / HB) | 0), y0 = Math.max(0, ((u.y - r - 32 - g.oy) / HB) | 0), y1 = Math.min(HW - 1, ((u.y + r + 32 - g.oy) / HB) | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const box = this.hash[j * HW + i]; for (let k = 0; k < box.length; k++) { const o = box[k]; if (o === u || o.bld || o.dead || o.room > u.room || (o.room === u.room && o.id < u.id) || !o.fly !== !u.fly) continue; const dx = u.x - o.x, dy = u.y - o.y, q = (u.room + o.room) * .97 + 24; if (dx * dx + dy * dy < q * q) { P[n++] = u; P[n++] = o; } } }
    }
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i += 2) {
      const u = P[i], o = P[i + 1], dx = u.x - o.x, dy = u.y - o.y, near = (u.room + o.room) * .97, d2 = dx * dx + dy * dy; if (d2 >= near * near) continue; const e = Math.sqrt(d2), over = near - e, ax = e > .5 ? dx / e : Math.cos(u.id * 2.4), ay = e > .5 ? dy / e : Math.sin(u.id * 2.4), uw = u.target && !u.vx && !u.vy ? .5 : 1, ow = o.target && !o.vx && !o.vy ? .5 : 1, m = Math.min(over, 14) * .8 / (uw + ow);
      const ux = u.x + ax * m * uw, uy = u.y + ay * m * uw, ox = o.x - ax * m * ow, oy = o.y - ay * m * ow; if (u.fly || (u.d.sea ? !g.sea.blocked[g.at(ux, uy)] : !g.block[g.at(ux, uy)])) { u.x = ux; u.y = uy; } if (o.fly || (o.d.sea ? !g.sea.blocked[g.at(ox, oy)] : !g.block[g.at(ox, oy)])) { o.x = ox; o.y = oy; }
    }
    P.fill(null, 0, n);
  }

  // ---- one tick (a tenth of a second) ------------------------------------------------------------------------------
  tick() {
    if (this.over) return; this.tickN++; this.finds = 0; this.time = this.tickN * R.TICK; const T = this.time, g = this.grid;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].t <= T) { const l = this.later.splice(i, 1)[0]; this[l.fn](l.data); }
    for (const h of this.hash) h.length = 0; for (const u of this.list) if (!u.in) this.box(u).push(u);
    for (const u of this.list) if (!u.dead) this.step(u);
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; if (s.at > T) continue; this.shots.splice(i, 1); if (!s.t) this.land(s.from, null, s.n, s.x, s.y, s.air); else if (s.aim && !s.t.dead) this.land(s.from, s.t, s.n, s.t.x, s.t.y, s.air); else this.land(s.from, Math.hypot(s.t.x - s.x, s.t.y - s.y) < s.t.r + 24 ? s.t : null, s.n, s.x, s.y, s.air); }
    for (const u of this.list) { if (u.dead || u.bld || u.in) continue; u.lx = u.x; u.ly = u.y; let mx = u.vx, my = u.vy;
      if (!u.fly) { const go = u.vx || u.vy; this.near(u.x, u.y, u.r, (o, d) => { // bodies: stop against whoever is in front, slip round them, idle friends make room
        if (o === u || o.bld || o.fly) return; const min = u.r + o.r; if (d >= min) return; const ax = d > .5 ? (u.x - o.x) / d : Math.cos(u.id * 2.4), ay = d > .5 ? (u.y - o.y) / d : Math.sin(u.id * 2.4);
        if (go) { const into = -((mx - o.vx) * ax + (my - o.vy) * ay); if (into > 0) { mx += ax * into * .85; my += ay * into * .85; const side = u.vx * -ay + u.vy * ax >= 0 ? 1 : -1, slip = Math.min(into, u.speed * R.TICK) * .5; mx += -ay * side * slip; my += ax * side * slip; } }
        }); }
      if (!mx && !my) continue; const lim = u.speed * R.TICK * 1.25 + 4, m = Math.hypot(mx, my); if (m > lim) { mx *= lim / m; my *= lim / m; } const nx = u.x + mx, ny = u.y + my;
      if (u.fly) { if (g.flyable(nx, ny)) { u.x = nx; u.y = ny; } } else if (this.free(u, g.at(nx, ny)) || !this.free(u, g.at(u.x, u.y))) { u.x = nx; u.y = ny; } else if (this.free(u, g.at(nx, u.y))) u.x = nx; else if (this.free(u, g.at(u.x, ny))) u.y = ny; }
    this.apart();
    if (this.tickN % 10 === 0) for (const u of this.list) if (!u.dead) { if (u.hp < u.max && u.regen && !u.site) u.hp = Math.min(u.max, u.hp + u.regen); if (!u.bld && u.maxMana && u.mana < u.maxMana) u.mana = Math.min(u.maxMana, u.mana + (u.d.manaRegen ?? 1)); if (u.until && T > u.until) this.remove(u); }
    this.economyTick(); this.enemyTick(); this.eventsTick(); if (this.tickN % 10 === 0) { this.goalsTick(); this.helpTick(); this.wagonWatch(); this.seaTick(); this.placesTick(); if (this.rule.wildlife) this.wildlifeTick(); } this.storyTick(); this.growthTick(); this.heroTick(); this.powersTick(); if (this.gone) { this.list = this.list.filter(u => !u.dead); this.gone = false; }
  }
}
const NO_MARCH = new Set(['worker', 'atomic-bomber-helicopter', 'advanced-atomic-bomber']);
const own12 = u => u.own < 12, VS = new Map(), versus = d => VS.get(d.versus[0]) ?? VS.set(d.versus[0], new RegExp(d.versus[0])).get(d.versus[0]);
Object.assign(World.prototype, economy, building, enemy, hero, quests, pacts, powers, events, people, goals, casters, cargo, sea, places, growth, story, campaign);
