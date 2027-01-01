// The hero side: levels, weapon skills, spells, the bag, shops, making things, hired soldiers, camps and lives.
// Everything a hero owns lives in player.h (plain data, so it can be saved); the body on the map is an ordinary unit.
import * as R from './rules.js';
import * as H from './hero-data.js'; import { petGain } from './growth.js';
const NEUTRAL = 15, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let ITEMS = {}, CRAFT = [], SKILL = {}, SHOPS = {}, HIRE = [];
export function useHeroData(d) { ITEMS = d.items; CRAFT = d.craft; SKILL = d.skills; SHOPS = d.shops; HIRE = d.hire; }
export const itemOf = k => ITEMS[k];
const rung = (h, per, max) => Math.min(max, Math.floor(h / per));

export const hero = {
  // ---- coming into the world -------------------------------------------------------------------------------------------
  heroJoin(p) {
    const cls = H.CLASSES[p.heroClass] ? p.heroClass : 'warrior', type = H.TYPES[p.heroType] ? p.heroType : 'freelancer'; p.heroClass = cls; p.heroType = type;
    p.h = { cls, type, level: this.rule.level, xp: this.rule.level > 1 ? H.xpFor(this.rule.level) : 0, points: this.rule.level, skills: Object.fromEntries(Object.keys(H.SKILLS).map(k => [k, 0])), stats: { str: 0, agi: 0, int: 0 }, lives: this.rule.lives, bag: Array(this.rule.bagSize).fill(null), cd: {}, on: {}, tp: 0, unit: 0, quest: null, payer: -1, camp: 0 };
    p.started = true; this.comeAlong(p); this.placeHero(p, 30);
  },
  heroOf(p) { const u = p.h && this.units.get(p.h.unit); return u && !u.dead ? u : null; },
  heroes() { const out = []; for (const p of this.players) { const u = p.active && this.heroOf(p); if (u) out.push(u); } return out; },
  placeHero(p, safe) {
    const spots = this.map.units.filter(u => u[0] === 'hero-start'), s = spots[this.int(0, spots.length - 1)], h = p.h, u = this.spawn(H.CLASSES[h.cls].unit, p.id, s[2], s[3], { hero: h.cls, level: h.level, safe: true, safeTill: this.time + safe });
    h.unit = u.id; this.restat(u, true); u.hp = u.max; u.mana = u.maxMana; this.emit('herostart', { id: u.id, x: Math.round(u.x), y: Math.round(u.y) }, p.id); return u;
  },
  bandOf(p) { return this.list.filter(u => u.own === p.id && !u.dead && u.band); },
  bandSize(p) { let n = p.h.type === 'general' ? 0 : H.BAND; for (const u of this.bandOf(p)) n += u.d.food; return n; },

  // ---- numbers -----------------------------------------------------------------------------------------------------------
  raw(k) { return !!this.rule.stacks && !!H.OFFER[k]; },   // a material that lies in a stack and does nothing while carried
  gear(p) { const g = { arm: 0, hp: 0, dmg: 0, mana: 0, stats: 0, regen: 0, sight: 0, sees: false }; for (const s of p.h.bag) { const i = s && ITEMS[s.k]; if (!i || this.raw(s.k)) continue; for (const k of ['arm', 'hp', 'dmg', 'mana', 'stats', 'regen', 'sight']) g[k] += i[k] ?? 0; if (i.sees) g.sees = true; if (i.unique) for (const k of ['might', 'share', 'swift', 'learn', 'coin']) g[k] = (g[k] ?? 0) + (i[k] ?? 0); } return g; },
  heroGain(u) { // called by restat: what the hero (or his soldier) adds to the body's own numbers
    const p = this.players[u.own], h = p?.h; if (!h) return null; if (u.band) { const b = H.bandGain(h.level); return { share: b.hp, dmg: b.dmg, arm: b.arm, rate: b.rate, hp: 0, mana: 0, range: 0, stats: null }; } if (u.pet) return petGain(u.type, h.level); if (!u.hero) return null;
    const g = this.gear(p); u.skin = this.passive(h, 'skin'); u.gearRegen = g.regen; u.sees = g.sees; u.moreSight = g.sight; const crit = H.CLASSES[h.cls].spells.crit, v = this.passive(h, 'crit'); if (crit && v) u.traits.crit = h.cls === 'warrior' ? [crit.chance, v] : [v, crit.times]; const dodge = this.passive(h, 'dodge'); if (dodge) u.traits.dodge = dodge; if (this.passive(h, 'venom')) u.traits.poison = [.5, 5, 5, 0];
    const has = k => h.tal?.includes(k); if (has('vision')) { u.sees = true; u.moreSight = (u.moreSight ?? 0) + 320; } if (h.pet?.k === 'companion-hawk') u.moreSight = (u.moreSight ?? 0) + 256; u.gearMight = (g.might ?? 0) + (has('blade') ? .12 : 0); h.learn = (g.learn ?? 0) + (has('sage') ? .15 : 0); h.coin = g.coin ?? 0;
    return { speed: (g.swift ?? 0) + (has('wind') ? .1 : 0), share: (g.share ?? 0) + (has('vigor') ? .15 : 0), hp: g.hp, dmg: g.dmg, arm: g.arm, mana: g.mana, rate: this.passive(h, 'speed'), range: h.skills.bow ? 30 * (1 + rung(h.skills.bow, 5, 20)) : 0, stats: { str: h.stats.str + g.stats, agi: h.stats.agi + g.stats, int: h.stats.int + g.stats } };
  },
  passive(h, k) { return H.CLASSES[h.cls].spells[k]?.t?.[H.tierOf(h.level) - 1] || 0; },
  // Passing effects on any unit: { might, haste, swift, arm, cut (share of armour lost), heal (a second), burn (a second), leech }
  buff(u, key, secs, what) { (u.buffs ??= {})[key] = { ...what, till: this.time + secs }; },
  sum(u, prop) { let n = 0; if (u.buffs) for (const k in u.buffs) { const b = u.buffs[k]; if (b.till > this.time) n += b[prop] ?? 0; } return n; },
  might(u) { const n = 1 + this.sum(u, 'might') + (u.hero ? this.passive(this.players[u.own].h, 'fury') + (u.gearMight || 0) : 0); return Math.max(.1, n); },

  heroStrike(u, t) { // what the hero's own blows add: burning arrows, and the ranger's volley
    const p = this.players[u.own], h = p.h; let n = 0; if (u.hideTill) this.show(u); if (h.on.arrows) { const S = this.spell(p, 'arrows'); if (S && u.mana >= S.cost) { u.mana -= S.cost; n = S.v; } } if (this.passive(h, 'volley')) { const hit = u.hit + u.dice; this.foes(u, u.x, u.y, 1000, o => { if (o !== t && this.canHit(u, o)) this.shots.push({ from: u, own: u.own, t: o, n: hit, x: o.x, y: o.y, at: this.time + dist(u, o) / 900, aim: true }); }); } return n;
  },

  // ---- experience ----------------------------------------------------------------------------------------------------------
  heroEnemyDied(t, by) {
    if (t.own >= 12 && t.own !== NEUTRAL && !t.quiet) this.dropRoll(t); if (t.quest !== undefined) this.questKill(t); if (by && by.own >= 12) return;
    const near = this.heroes().filter(h => this.hostile(h.own, t.own) && dist(h, t) <= 2500); if (!near.length) return; const L = t.level ?? t.d.level ?? 1, r = this.diff.xp / 100 * this.rule.xp / 100 * (1 + this.now('omen')); let n;
    if (t.own >= 12) n = t.leader || t.boss ? (25 + 10 * L + 20 * L * L) * r : (10 + 10 * L + 5 * L * L) * r * (t.own === 14 ? 1.25 : 1); else n = t.hero ? 50 + 3 * L * L : t.d.points ?? 0;
    for (const h of near) this.gainXp(this.players[h.own], n / near.length, t); if (this.rule.bounties) this.bountyKill(t, near);
  },
  gainXp(p, n, at) {
    const h = p.h; if (h.type === 'freelancer') n *= 1.75; if (h.learn) n *= 1 + h.learn; if (this.places?.length) n *= 1 + .1 * this.held(p, 'old-shrine').length; n = Math.round(n); if (n <= 0) return; h.xp += n; let up = 0; while (h.level < 800 && h.xp >= H.xpFor(h.level + 1)) { h.level++; h.points++; up++; } this.emit('xp', { n, x: at ? Math.round(at.x) : undefined, y: at ? Math.round(at.y) : undefined }, p.id); if (!up) return;
    const u = this.heroOf(p); if (u) { u.level = h.level; this.restat(u); u.hp = u.max; u.mana = u.maxMana; this.emit('level', { id: u.id, level: h.level }); } for (const b of this.bandOf(p)) { const s = b.hp / b.max; this.restat(b); b.hp = b.max * s; } if (h.level % 10 === 0 && h.level <= 90) this.tell(p.id, 'Your spells have grown to tier ' + H.tierOf(h.level), 'good');
  },
  learn(p, k, n = 1) { const h = p.h, s = H.SKILLS[k]; if (!s) return 'No such skill'; let did = 0; while (n-- > 0 && h.points > 0 && h.skills[k] < 100) { h.skills[k]++; h.points--; did++; const g = 1 + Math.floor(h.skills[k] / 5); for (const c of s.gives) h.stats[c === 's' ? 'str' : c === 'a' ? 'agi' : 'int'] += g; } if (!did) return h.points ? 'That skill is at its best' : 'No points to spend'; const u = this.heroOf(p); if (u) this.restat(u); return ''; },

  // ---- the bag and things lying on the ground ----------------------------------------------------------------------------------
  put(p, k, n) { // into the bag; '' when it fits
    const h = p.h, i = ITEMS[k]; if (!i) return 'No such thing'; const raw = this.raw(k); if (raw) n = n || 1; const kit = H.BUILDS.includes(k); if (kit) n = n || 1; if (this.rule.stacks && (raw || i.uses || kit)) { const s = h.bag.find(s => s?.k === k && s.n < 99); if (s) { s.n = Math.min(99, s.n + (n ?? i.uses)); return ''; } } if (i.slot && h.bag.some(s => s && ITEMS[s.k].slot === i.slot)) return `You can carry only one ${i.slot === 'weapon' ? 'weapon' : i.slot === 'helm' ? 'helm' : 'suit of armor'}`; const at = raw ? h.bag.lastIndexOf(null) : h.bag.indexOf(null); if (at < 0) return 'Your bag is full'; h.bag[at] = { k, n: n ?? i.uses ?? 0 }; this.bagChanged(p); return '';
  },
  bagChanged(p) { const u = this.heroOf(p); if (u) this.restat(u); },
  useUp(p, i) { const s = p.h.bag[i]; if (s && --s.n <= 0) p.h.bag[i] = null; this.bagChanged(p); },
  lay(k, x, y, n) { const d = { id: this.nextId++, k, n: n ?? ITEMS[k].uses ?? 0, x, y, till: this.time + 300 }; (this.drops ??= new Map()).set(d.id, d); return d; },
  dropRoll(t) { if (!this.players.some(p => p.h && !p.out)) return; const more = this.rule.talents && this.players.some(p => p.h?.tal?.includes('loot') && !p.out) ? 3 : 1, n = this.int(1, Math.round((t.own === 14 ? 175 : 300) / more)), k = n <= 10 ? 'rock' : n <= 20 ? 'wood' : n <= 25 ? 'herb' : n <= 30 ? 'firestone' : n <= 37 ? 'iron' : n <= 40 ? 'gem' : null; if (k) this.lay(k, t.x, t.y); },

  // ---- shops, making, building ------------------------------------------------------------------------------------------------------
  shopNear(u, r = 350) { let best = null, bd = r; this.near(u.x, u.y, r, (o, d) => { if ((SHOPS[o.type] || o.type === 'camp-leader') && d < bd) { bd = d; best = o; } }); return best; },
  worksNear(u, kind, r = 350) { let best = null; this.near(u.x, u.y, r, o => { if (o.type === kind && !o.site && o.own < 12 && this.ally[u.own][o.own]) best = o; }); return best; },
  buy(p, k, n = 1) { if (n > 1) { let why = '', did = 0; while (did < Math.min(n, 20) && !(why = this.buy(p, k))) did++; return did ? '' : why; } const u = this.heroOf(p), s = u && this.shopNear(u), i = ITEMS[k]; if (!s || !SHOPS[s.type]?.includes(k)) return 'Stand next to the shop'; if (i.slot && this.rule.tradeIn) { const j = p.h.bag.findIndex(s => s && ITEMS[s.k].slot === i.slot); if (j >= 0) { const old = p.h.bag[j]; if (old.k === k) return 'You already carry that'; const v = this.worth(old); if (p.h.tp + v < i.price) return `You need ${i.price - v} trade points`; p.h.bag[j] = { k, n: i.uses ?? 0 }; p.h.tp += v - i.price; this.bagChanged(p); this.emit('sold', { k: old.k, v }, p.id); this.emit('bought', { k }, p.id); return ''; } } if (p.h.tp < i.price) return `You need ${i.price} trade points`; const why = this.put(p, k); if (why) return why; p.h.tp -= i.price; this.emit('bought', { k }, p.id); return ''; },
  worth(s) { const it = ITEMS[s.k]; if (this.raw(s.k)) return (it.sell ?? Math.floor((it.price ?? 0) / 2)) * s.n; return it.sell ?? Math.floor((it.price ?? 0) / 2 * (it.uses ? s.n / it.uses : 1)); },
  sellAll(p) { const u = this.heroOf(p), sh = u && this.shopNear(u); if (!sh || !SHOPS[sh.type]) return 'Stand next to a shop'; let v = 0; for (let i = 0; i < p.h.bag.length; i++) { const s = p.h.bag[i]; if (s && H.OFFER[s.k]) { v += this.worth(s); p.h.bag[i] = null; } } if (!v) return 'You carry no materials'; p.h.tp += v; this.bagChanged(p); this.emit('sold', { k: 'wood', v }, p.id); return ''; },
  sell(p, i) { const u = this.heroOf(p), s = p.h.bag[i]; if (!s) return 'Nothing there'; const sh = u && this.shopNear(u); if (!sh || !SHOPS[sh.type]) return 'Stand next to a shop'; const v = this.worth(s); if (!v) return 'Nobody wants to buy that'; p.h.bag[i] = null; p.h.tp += v; this.bagChanged(p); this.emit('sold', { k: s.k, v }, p.id); return ''; },
  recipes(p) { // what can be made right here, right now
    const u = this.heroOf(p); if (!u) return []; const at = { hand: p.h.type === 'builder', forge: !!this.worksNear(u, 'forge'), library: !!this.worksNear(u, 'library') }, have = this.count(p); return CRAFT.map((c, i) => ({ c, i })).filter(({ c }) => at[c.at] && Object.entries(c.need).every(([k, n]) => (have[k] ?? 0) >= n) && (!c.from || have[c.from]) && !(ITEMS[c.makes].slot && !c.from && p.h.bag.some(s => s && ITEMS[s.k].slot === ITEMS[c.makes].slot))).map(e => e.i);
  },
  crates(p) { const l = [], u = this.rule.crateCraft && this.heroOf(p); if (u) this.near(u.x, u.y, 450, o => { if (o.type === 'storage-crate' && !o.site && o.own < 12 && this.ally[p.id][o.own]) l.push(o); }); return l; },
  count(p) { const n = {}, add = s => { if (s) n[s.k] = (n[s.k] ?? 0) + (this.raw(s.k) ? s.n : 1); }; p.h.bag.forEach(add); for (const c of this.crates(p)) c.store.forEach(add); return n; },
  take6(p, k, n = 1) { const from = l => { for (let i = 0; i < l.length && n > 0; i++) if (l[i]?.k === k) { if (this.raw(k)) { const a = Math.min(n, l[i].n); n -= a; if ((l[i].n -= a) > 0) continue; } else n--; l[i] = null; } }; from(p.h.bag); if (n > 0) for (const c of this.crates(p)) { from(c.store); c.store = c.store.filter(Boolean); } },
  make(p, i, x, y) {
    const c = CRAFT[i]; if (!c || !this.recipes(p).includes(i)) return 'You can’t make that here'; const was = p.h.bag.map(s => s && { ...s }), stores = this.crates(p).map(c => [c, c.store.map(s => ({ ...s }))]);   // what is built by hand goes into the bag first, to be put down where it is wanted
    for (const [k, n] of Object.entries(c.need)) this.take6(p, k, n); if (c.from) this.take6(p, c.from); const why = this.put(p, c.makes); if (why) { p.h.bag.splice(0, was.length, ...was); for (const [b, l] of stores) b.store = l; this.bagChanged(p); return why; } this.bagChanged(p); this.emit('made', { k: c.makes }, p.id); return '';
  },
  siteFor(kind, x, y, u) { const type = kind === 'tower' ? 'tower-level-1' : kind; for (let r = 0; r < 6; r++) for (let a = 0; a < (r ? 8 : 1); a++) { const s = this.grid.snap(x + Math.cos(a * .785) * r * 64, y + Math.sin(a * .785) * r * 64); if (Math.hypot(s[0] - u.x, s[1] - u.y) < 500 && this.fits(type, ...s)) return s; } return null; },
  raise(p, kind, at) { const type = kind === 'tower' ? 'tower-level-1' : kind, d = this.D[type], u = this.spawn(type, p.id, at[0], at[1], { made: true }); if (d.cells) this.grid.place(u.id, at[0], at[1], d.cells, !d.walkable && !/trap|mine/.test(type)); if (kind === 'storage-crate' || kind === 'temple') { u.store = []; u.power = 0; } if (/trap|mine/.test(type)) { u.traits.unseen = true; u.armed = this.time + 5; } return u; },
  raiseTower(p, b) { const lv = +(/tower-level-(\d+)/.exec(b?.type)?.[1] ?? 0), u = this.heroOf(p); if (!lv || !u || dist(u, b) > 450) return 'Stand next to the tower'; if (lv >= 10) return 'The tower is as high as it goes'; const have = this.count(p); if ((have.rock ?? 0) < 4 || (have.wood ?? 0) < 1) return 'That takes 4 rocks and 1 wood'; this.take6(p, 'rock', 4); this.take6(p, 'wood', 1); this.bagChanged(p); this.become(b, 'tower-level-' + (lv + 1)); b.hp = b.max; return ''; },
  offer(p, b, i) { const s = p.h.bag[i], v = s && H.OFFER[s.k], u = this.heroOf(p); if (b?.type !== 'temple' || !u || dist(u, b) > 450) return 'Stand next to the temple'; if (!v) return 'The temple takes only materials'; p.h.bag[i] = null; b.power = (b.power ?? 0) + v * (this.raw(s.k) ? s.n : 1); this.bagChanged(p); return ''; },
  bless(p, b, k) { const c = H.TEMPLE[k], u = this.heroOf(p); if (b?.type !== 'temple' || !c || !u || dist(u, b) > 450) return 'Stand next to the temple'; if (b.power < c) return `The temple needs ${c} power`; const why = this.put(p, k); if (why) return why; b.power -= c; return ''; },
  stash(p, b, i, out) { const u = this.heroOf(p); if (b?.type !== 'storage-crate' || !u || dist(u, b) > 450) return 'Stand next to the crate'; if (out) { const s = b.store[i]; if (!s) return ''; const why = this.put(p, s.k, s.n); if (why) return why; b.store.splice(i, 1); return ''; } const in1 = i => { const s = p.h.bag[i]; if (!s) return ''; const same = this.raw(s.k) && b.store.find(q => q.k === s.k && q.n + s.n <= 999); if (same) same.n += s.n; else if (b.store.length >= this.rule.bagSize) return 'The crate is full'; else b.store.push(s); p.h.bag[i] = null; return ''; }; let why = ''; if (i === -1) { for (let j = 0; j < p.h.bag.length && !why; j++) if (p.h.bag[j] && H.OFFER[p.h.bag[j].k]) why = in1(j); } else why = in1(i); this.bagChanged(p); return why; },
  hire(p, type) { const u = this.heroOf(p), s = u && this.shopNear(u); if (s?.type !== 'camp-leader' || !HIRE.includes(type)) return 'Stand next to the Camp Leader'; if (p.h.type !== 'general') return 'Only a General can lead hired soldiers'; if (this.bandSize(p) + this.D[type].food > H.BAND) return 'Your band is full'; const b = this.spawn(type, p.id, u.x + this.rnd() * 120 - 60, u.y + this.rnd() * 120 - 60, { band: true }); b.r = b.r || 14; this.emit('hired', { id: b.id }, p.id); return ''; },
  callBand(p) { const u = this.heroOf(p); if (p.h.type !== 'general') return 'Only a General can call the band'; for (const b of this.bandOf(p)) { this.start(b, null); const a = this.rnd() * 6.28; this.jump(b, u.x + Math.cos(a) * 90, u.y + Math.sin(a) * 90); } return ''; },
  jump(u, x, y) { this.emit('blink', { id: u.id, x: Math.round(u.x), y: Math.round(u.y), x2: Math.round(x), y2: Math.round(y) }); if (!u.fly && this.grid.block[this.grid.at(x, y)]) { const c = this.grid.nearest(this.grid.now, x, y, 20); if (c < 0) return false; x = this.grid.px(c); y = this.grid.py(c); } u.x = x; u.y = y; u.route = null; u.vx = u.vy = 0; return true; },
  leash(s) { // once a second, as in the original: raised servants go ahead of their hero, 600 in front, fighting what they meet; over 1500 away they are back at once. Orders count until they are done
    const u = this.heroOf(this.players[s.own]); if (!u) { s.ahead = null; return; } if (dist(s, u) > (s.pet ? 950 : 1500)) { this.start(s, null); this.jump(s, u.x, u.y); }
    const c = Math.cos(u.face), n = Math.sin(u.face), side = s.pet ? 260 : ((s.place ?? 1) - 1) * 80; let x = u.x, y = u.y, shut = 0; for (let d = 60; d <= 600; d += 60) { if (s.pet && d > 180) break; const a = u.x + c * d - n * side * d / 600, b = u.y + n * d + c * side * d / 600; if (this.grid.block[this.grid.at(a, b)]) { if (++shut > 2) break; } else { shut = 0; x = a; y = b; } } s.ahead = [x, y, u.face];   // past a tree, not past a cliff
  },
  farFriend(u, x, y) { // heroes sent far away to a friend in sight are there at once
    if (!u.hero || Math.hypot(u.x - x, u.y - y) < 2000) return false; let ok = false; this.near(x, y, 300, o => { if (o !== u && o.own < 12 && this.ally[u.own][o.own]) ok = true; }); return ok;
  },

  // ---- using what is in the bag ------------------------------------------------------------------------------------------------------
  use(p, i, x, y) {
    const s = p.h.bag[i], u = this.heroOf(p); if (!s || !u) return 'Nothing there'; const k = s.k, big = /major/.test(k); if (u.camp > this.time) return 'You are resting'; if (H.BUILDS.includes(k)) { if (![x, y].every(Number.isFinite)) return 'Pick a place'; this.give(u, { t: 'erect', k, x, y }); return ''; }
    if (k.includes('healing-potion')) { if (u.hp >= u.max) return 'You are not hurt'; u.hp = Math.min(u.max, u.hp + u.max / 2); } else if (k.includes('mana-potion')) { if (u.mana >= u.maxMana) return 'Your mana is full'; u.mana = Math.min(u.maxMana, u.mana + u.maxMana / 2); }
    else if (k.includes('invisibility')) this.hide(u, 30); else if (k.includes('speed-potion')) this.buff(u, 'potion', 30, { swift: .5 }); else if (k === 'life-potion') p.h.lives++;
    else if (k === 'gift-of-power') { const h = p.h; this.gainXp(p, (H.xpFor(h.level + 1) - h.xp) / (h.type === 'freelancer' ? 1.75 : 1) + 1); } else if (k === 'gift-of-strength') p.h.stats.str += 10; else if (k === 'gift-of-agility') p.h.stats.agi += 10; else if (k === 'gift-of-intelligence') p.h.stats.int += 10;
    else if (k.includes('healing-wards')) { const w = this.spawn('healing-ward', p.id, x ?? u.x, y ?? u.y, { until: this.time + 30 }); w.ward = true; } else if (k.startsWith('scroll')) this.near(u.x, u.y, 750, o => { if (!o.bld && !o.hero && this.ally[p.id][o.own]) this.mend(o, o.max); });
    else if (k === 'rock' && Number.isFinite(x)) { if (Math.hypot(u.x - x, u.y - y) > 700) return 'Too far to throw'; this.emit('fx', { k: 'rock', x: Math.round(x), y: Math.round(y), from: u.id }); this.after(.6, 'blast', { by: u.id, own: p.id, x, y, r: 90, dmg: 100, stun: 1 }); if (!this.raw(k) || --s.n <= 0) p.h.bag[i] = null; this.bagChanged(p); return ''; } else return 'That is not something to use';
    this.emit('used', { id: u.id, k }); this.useUp(p, i); return '';
  },
  hide(u, s, swift = 0) { u.traits.unseen = true; u.hideTill = this.time + s; if (swift) this.buff(u, 'wind', s, { swift }); },
  show(u) { if (u.hideTill) { u.hideTill = 0; delete u.traits.unseen; if (u.buffs) delete u.buffs.wind; } },

  // ---- spells --------------------------------------------------------------------------------------------------------------------------
  // every spell the hero knows now: { key, name, kind, cd, cost, range, v (its strength), i (its step) }
  spell(p, key) {
    const h = p.h, t = H.tierOf(h.level) - 1, S = H.CLASSES[h.cls].spells[key]; if (S) { const v = S.t ? S.t[t] : S.from && t + 1 < S.from ? 0 : S.dmg ? S.dmg(h.level) : 1; return v ? { ...S, key, v, i: t, cost: S.cost?.[t] ?? 0, cd: S.cds?.[t] ?? S.cd ?? 0 } : null; }
    const K = H.SKILL_SPELLS[key], sk = { arrows: 'staff', rain: 'magic', shield: 'magic', spray: 'dagger' }[key], n = sk && h.skills[sk]; if (!K || !n) return null; const i = rung(n, key === 'shield' ? 10 : 5, key === 'shield' ? 9 : 19), d = SKILL[key]; return { ...K, key, i, v: (d.dmg ?? d.heal ?? d.per)[i], cost: d.cost?.[i] ?? 0, cd: K.cd ?? 0 };
  },
  cast(p, key, c, add) {
    const u = this.heroOf(p), S = this.spell(p, key); if (!u) return 'You are waiting to return'; if (!S) return 'You don’t know that yet'; if (S.kind === 'passive') return 'That always works by itself'; if (u.camp > this.time) return 'You are resting'; if (S.kind === 'toggle') { p.h.on[key] = !p.h.on[key]; return ''; }
    if ((p.h.cd[key] ?? 0) > this.time) return `${S.name} is not ready`; if (u.mana < S.cost) return 'Not enough mana'; const t = this.units.get(c.id); if (S.kind === 'unit' && (!t || !this.hostile(u.own, t.own))) return 'Pick an enemy'; if (S.kind === 'friend' && (!t || t.bld || !this.ally[u.own][t.own] || t.own >= 12)) return 'Pick a friend'; if (key === 'strength' && !t.servant) return 'That works on raised servants only'; if (S.kind === 'place' && ![c.x, c.y].every(Number.isFinite)) return 'Pick a place';
    if (S.kind === 'self') { this.release(p, u, S, u, u.x, u.y); return ''; } this.give(u, { t: 'cast', key, id: t?.id ?? 0, x: c.x, y: c.y }, add); return '';
  },
  heroOrder(u, o) { // walking up to something before doing it; false when finished
    if (o.t === 'erect') { const p = this.players[u.own], i = p.h.bag.findIndex(s => s?.k === o.k); if (i < 0) return false; if (Math.hypot(o.x - u.x, o.y - u.y) > 330) { this.go(u, o.x, o.y, 260); return !!u.route || u.wait > this.time; } u.vx = u.vy = 0; const at = this.siteFor(o.k, o.x, o.y, u); if (!at) { this.tell(p.id, 'No room for it there', 'no', [Math.round(o.x), Math.round(o.y)]); return false; } const s = p.h.bag[i]; if (s.n > 1) s.n--; else p.h.bag[i] = null; this.raise(p, o.k, at); this.bagChanged(p); return false; }
    if (o.t === 'pick') { const d = this.drops?.get(o.drop), p = this.players[u.own]; if (!d || !p.h || !u.hero) return false; if (Math.hypot(d.x - u.x, d.y - u.y) > 90) { this.go(u, d.x, d.y, 60); return u.route || u.wait > this.time; } const why = this.put(p, d.k, d.n); if (why) this.tell(p.id, why, 'no'); else { this.drops.delete(d.id); this.emit('picked', { k: d.k }, p.id); if (this.rule.bounties && H.OFFER[d.k] && d.by === undefined) this.bounty(p, 'pick'); } u.vx = u.vy = 0; return false; }
    const p = this.players[u.own], S = this.spell(p, o.key), t = o.id ? this.units.get(o.id) : null; if (!S || (o.id && !t)) return false; const x = t?.x ?? o.x, y = t?.y ?? o.y, d = Math.hypot(x - u.x, y - u.y) - (t?.r ?? 0); if (d > (S.range ?? 600)) { this.go(u, x, y, (S.range ?? 600) * .9); return !!u.route || u.wait > this.time; } u.vx = u.vy = 0; u.route = null; if (d > 1) u.face = Math.atan2(y - u.y, x - u.x); if ((p.h.cd[o.key] ?? 0) > this.time || u.mana < S.cost) return false; this.release(p, u, S, t, x, y); return false;
  },
  release(p, u, S, t, x, y) { if (this.magic(p, u, S, t, x, y) === false) return; u.mana -= S.cost; p.h.cd[S.key] = this.time + S.cd * (p.h.tal?.includes('spark') ? .88 : 1); if (S.key !== 'wind') this.show(u); this.emit('cast', { id: u.id, k: S.key, cls: p.h.cls, on: t && t !== u ? t.id : undefined, x: Math.round(x), y: Math.round(y), r: S.r, i: S.i }); },
  foes(u, x, y, r, fn) { this.near(x, y, r, (o, d) => { if (this.hostile(u.own, o.own) && !o.safe) fn(o, d); }); },
  friends(u, x, y, r, fn) { this.near(x, y, r, (o, d) => { if (!o.bld && o.own < 12 && this.ally[u.own][o.own]) fn(o, d); }); },
  mend(o, n) { o.hp = Math.min(o.max, o.hp + n); this.emit('heal', { id: o.id, on: o.id }); },
  magic(p, u, S, t, x, y) {
    const v = S.v, by = { by: u.id, own: u.own }; switch (S.key) {
      case 'taunt': this.foes(u, x, y, S.r, o => { if (!o.bld && this.canHit(o, u)) { o.target = u.id; o.chase = true; o.route = null; } }); break;
      case 'rage': this.foes(u, x, y, S.r, o => { if (!o.bld) this.damage(u, o, v, 'spells', 'plain'); }); this.buff(u, 'rage', 30, { might: .25 }); break;
      case 'nova': for (let k = 0; k < 3; k++) this.after(k * .2, 'blast', { ...by, x, y, r: S.r * (k + 1) / 3, ring: k, of: S.r, dmg: v, wide: p.h.cls === 'wizard' }); break;
      case 'mark': this.buff(t, 'mark', 30, { arm: -v }); break; case 'strength': this.buff(t, 'strength', 30, { might: v, arm: S.heal[S.i] }); break;
      case 'servants': { for (const o of this.list) if (o.own === u.own && o.servant && !o.dead) this.remove(o); for (let k = 0; k < 3; k++) { const s = this.spawn('bone-servant-' + v, u.own, u.x + Math.cos(u.face + (k - 1) * .7) * 90, u.y + Math.sin(u.face + (k - 1) * .7) * 90, { servant: true, place: k, face: u.face }); s.quiet = true; } break; }
      case 'drain': { this.damage(u, t, (t.max + t.maxMana) * v, 'spells', 'sure'); u.hp = Math.min(u.max, u.hp + u.max * v); u.mana = Math.min(u.maxMana, u.mana + u.maxMana * v); break; }
      case 'pact': for (let k = 0; k < 8; k++) this.after(k * .5, 'quake', { ...by, x, y, r: S.r }); break;
      case 'wind': this.hide(u, 10, .6); u.target = 0; break; case 'mend': this.mend(u, u.max * .75); break; case 'heal': if (t.hp >= t.max) return false; this.mend(t, v); break;
      case 'orbs': p.h.orbs = { n: 3, till: this.time + 180, life: p.h.cls === 'cleric' }; break; case 'burn': this.buff(t, 'burn', 20, { burn: v, by: u.id, might: -.5 }); break;
      case 'ray': this.after(1.25, 'blast', { ...by, x, y, r: S.r, dmg: v, heal: v * 2, plain: true }); break;
      case 'fireball': case 'strike': this.after(dist(u, t) / 900, 'blast', { ...by, on: t.id, dmg: v, stun: S.stun }); break;
      case 'chain': { let from = u, at = t, n = v; const hit = new Set(); for (let k = 0; k < 10 && at; k++) { hit.add(at.id); this.emit('fx', { k: 'bolt', x: Math.round(from.x), y: Math.round(from.y), x2: Math.round(at.x), y2: Math.round(at.y) }); this.damage(u, at, n, 'spells', 'sure'); n *= .95; from = at; at = null; let bd = 600; this.foes(u, from.x, from.y, 600, (o, d) => { if (!hit.has(o.id) && d < bd) { bd = d; at = o; } }); } break; }
      case 'volcano': for (let k = 0; k < 10; k++) this.after(.3 + k, 'blast', { ...by, x, y, r: S.r, dmg: v, stun: 1, fx: 'lava' }); break;
      case 'vision': (this.eyes ??= []).push({ own: u.own, x, y, r: S.r, till: this.time + 10 }); break;
      case 'rush': { let at = t, n = v; const hit = new Set(), J = S.jumps[S.i]; for (let k = 0; k < J && at; k++) { hit.add(at.id); this.mend(at, n); n *= .85; const from = at; at = null; let low = 1; this.friends(u, from.x, from.y, 1000, o => { if (!hit.has(o.id) && o.hp / o.max < low) { low = o.hp / o.max; at = o; } }); if (at) this.emit('fx', { k: 'gold', x: Math.round(from.x), y: Math.round(from.y), x2: Math.round(at.x), y2: Math.round(at.y) }); } break; }
      case 'factory': { const f = this.spawn('gold-factory', u.own, x, y, { until: this.time + 10 }); f.quiet = true; this.foes(u, x, y, 1000, o => { if (!o.bld && !o.boss && this.canHit(o, f)) { o.target = f.id; o.chase = true; } }); const L = p.h.level; for (let k = 0; k < 20; k++) { const a = k * 2.4, r = 60 + k * 20; this.after(10 + k * .05, 'blast', { ...by, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, r: 160, dmg: L ** 3 / 500 + 25 * L, fx: 'gold' }); } break; }
      case 'rain': for (let k = 0; k < 3; k++) this.after(.4 + k * .5, 'blast', { ...by, x, y, r: S.r, dmg: v, fx: 'fire' }); break; case 'spray': for (let k = 0; k < 5; k++) this.after(.2 + k * .4, 'blast', { ...by, x, y, r: S.r, heal: v }); break; default: return false;
    } return true;
  },
  // things that go off later (kept as plain data so a save can hold them)
  blast(b) { const u = this.units.get(b.by), hit = (o, n) => { this.damage(u ?? null, o, n, 'spells', b.plain || b.ring !== undefined ? 'plain' : 'sure'); if (b.stun && !o.bld && !o.boss) o.stun = Math.max(o.stun, this.time + b.stun); }; if (b.on) { const t = this.units.get(b.on); if (t) { this.emit('fx', { k: 'burst', x: Math.round(t.x), y: Math.round(t.y), r: 60 }); if (this.hostile(b.own, t.own)) hit(t, b.dmg); } return; } if (b.fx) this.emit('fx', { k: b.fx, x: Math.round(b.x), y: Math.round(b.y), r: b.r }); const who = { own: b.own }; if (b.ring !== undefined) this.foes(who, b.x, b.y, b.r, (o, d) => { if (o.bld || Math.min(2, Math.floor(d / b.of * 3)) !== b.ring) return; hit(o, b.dmg * H.waves(d, b.wide)); }); else if (b.dmg) this.foes(who, b.x, b.y, b.r, o => hit(o, b.dmg)); if (b.heal) this.friends(who, b.x, b.y, b.r, o => this.mend(o, b.heal)); },
  quake(b) { const u = this.units.get(b.by) ?? null; this.emit('fx', { k: 'quake', x: Math.round(b.x), y: Math.round(b.y), r: b.r }); this.foes({ own: b.own }, b.x, b.y, b.r, o => { if (!o.boss) this.damage(u, o, o.max * (o.bld ? .125 : .5), 'spells', 'plain'); }); },
  templePower(p, b, k, c) {
    const S = H.POWERS[k]; if (b?.type !== 'temple' || !S || !this.ally[p.id][b.own]) return 'No temple'; if ((b.power ?? 0) < S.cost) return `That takes ${S.cost} power`; if ((b.cdt?.[k] ?? 0) > this.time) return 'Not ready yet'; const at = S.kind === 'place', t = this.units.get(c.on); if (at && (![c.x, c.y].every(Number.isFinite) || this.sight && !this.sight(p.id, c.x, c.y))) return 'You can’t see that place'; if (S.kind === 'friend' && (!t?.hero || !this.ally[p.id][t.own])) return 'Pick a hero';
    b.power -= S.cost; (b.cdt ??= {})[k] = this.time + S.cd; const by = { by: b.id, own: p.id, x: c.x, y: c.y };
    if (k === 'devil') { this.spawn('devil', p.id, c.x, c.y, { until: this.time + 60, quiet: true }); this.after(.3, 'blast', { ...by, r: 250, dmg: 5000, fx: 'fire' }); } else if (k === 'guardians') for (let i = 0; i < 5; i++) this.spawn('guardian-of-hell', p.id, b.x + Math.cos(i * 1.26) * 220, b.y + Math.sin(i * 1.26) * 220, { until: this.time + 60, quiet: true }); else if (k === 'chaos') for (let i = 0; i < 5; i++) this.after(.5 + i, 'blast', { ...by, r: 300, dmg: 2500, fx: 'fire' }); else if (k === 'storm') for (let i = 0; i < 20; i++) this.after(i * .5, 'blast', { ...by, r: 500, dmg: 1500, fx: 'storm' }); else { const big = k === 'renewing'; this.buff(t, 'wish', 5.05, { heal: big ? 5000 : 1000, mp: big ? 1000 : 150 }); this.emit('heal', { id: t.id, on: t.id }); } return '';
  },

  // ---- resting, dying, returning ------------------------------------------------------------------------------------------------------------
  setCamp(p) { const u = this.heroOf(p); if (!u) return 'You are waiting to return'; if (u.camp > this.time) return ''; let foe = false; this.foes(u, u.x, u.y, 750, () => { foe = true; }); if (foe) return 'Not safe to set up a camp!'; const s = 1 + (1 - u.hp / u.max) * 20 + (u.maxMana ? (1 - u.mana / u.maxMana) * 20 : 0); this.start(u, null); u.camp = this.time + s; u.safe = true; u.vx = u.vy = 0; this.emit('camp', { id: u.id, s: +s.toFixed(1) }); return ''; },
  heroFell(u) { // called when a hero's body dies
    const p = this.players[u.own], h = p.h; h.lives--; h.unit = 0; this.emit('herofell', { name: p.name, own: p.id, lives: h.lives }); this.tell(null, `${p.name} has fallen. ${h.lives > 0 ? h.lives + (h.lives === 1 ? ' life' : ' lives') + ' left' : h.lives === 0 ? 'The next death is the last' : 'No lives left'}`, 'warn'); this.after(2, h.lives >= 0 ? 'heroBack' : 'heroOut', p.id);
  },
  heroBack(id) { const p = this.players[id]; for (const b of this.bandOf(p)) this.kill(b); for (const o of this.list) if (o.own === id && o.servant && !o.dead) this.remove(o); this.placeHero(p, 15); this.tell(id, 'You are back. Nothing can hurt you for 15 seconds', 'good'); },
  heroOut(id) { const p = this.players[id]; p.out = true; this.emit('fell', { p: id }); if (!this.players.some(q => q.active && !q.computer && !q.out)) this.finish({ win: false, reason: 'No empire or hero is left' }); },

  // ---- every tenth of a second, and every second -----------------------------------------------------------------------------------------------
  heroTick() {
    const T = this.time, sec = this.tickN % 10 === 0;
    if (sec) for (const u of this.list) { if (u.dead || !u.buffs) continue; for (const k in u.buffs) { const b = u.buffs[k]; if (b.till <= T) delete u.buffs[k]; else { if (b.heal && !u.bld) u.hp = Math.min(u.max, u.hp + b.heal); if (b.mp) u.mana = Math.min(u.maxMana, u.mana + b.mp); if (b.burn) { this.damage(this.units.get(b.by) ?? null, u, b.burn, 'spells', 'sure'); if (u.dead) break; } } } }
    if (!this.anyHero) return;
    for (const u of this.heroes()) {
      const p = this.players[u.own], h = p.h; if (u.camp && u.camp <= T) { u.camp = 0; u.hp = u.max; u.mana = u.maxMana; u.safe = u.safeTill > T; } if (u.safeTill && u.safeTill <= T) { u.safeTill = 0; if (!u.camp) u.safe = false; } if (u.hideTill && u.hideTill <= T) this.show(u);
      if (h.orbs) { if (h.orbs.till <= T || !h.orbs.n) h.orbs = null; else if (u.maxMana && u.mana < u.maxMana / 2 || h.orbs.life && u.hp < u.max / 2) { h.orbs.n--; u.mana = Math.min(u.maxMana, u.mana + u.maxMana / 4); if (h.orbs.life) u.hp = Math.min(u.max, u.hp + u.max / 4); this.emit('heal', { id: u.id, on: u.id }); } }
      if (!sec) continue; u.mana = Math.min(u.maxMana, u.mana + .01 * (u.stats?.int ?? h.stats.int) * (1 + (u.gearRegen || 0)));
      const bond = this.passive(h, 'bond'), light = this.passive(h, 'light'), terror = this.passive(h, 'terror'); if (bond) this.friends(u, u.x, u.y, 1500, o => { if (o.servant) this.buff(o, 'bond', 1.5, { leech: bond }); }); if (light) this.friends(u, u.x, u.y, 750, o => o.hero && this.buff(o, 'light', 1.5, { heal: Math.max(1, o.max * .002 * light), swift: light / 10 })); if (terror) this.foes(u, u.x, u.y, 500, o => this.buff(o, 'terror', 1.5, { cut: terror }));
      if (this.rule.autoPick && this.drops?.size && !(u.camp > this.time)) for (const d of [...this.drops.values()]) if (d.by !== p.id && Math.hypot(d.x - u.x, d.y - u.y) < 230 && !this.put(p, d.k, d.n)) { this.drops.delete(d.id); this.emit('picked', { k: d.k }, p.id); }
      const horn = h.bag.reduce((n, s) => Math.max(n, { 'horn-of-the-commander': .25, 'horn-of-the-general': .5, 'horn-of-legends': .75 }[s?.k] ?? 0), 0); if (horn) this.friends(u, u.x, u.y, 750, o => !o.hero && this.buff(o, 'horn', 1.5, { might: horn })); const flow = this.passive(h, 'flow'); if (flow && this.tickN % 600 === 0) { h.tp += flow; this.emit('trade', { n: flow }, p.id); }
    }
    if (sec) for (const u of this.list) { if (u.dead) continue; if (u.band && u.own < 12) { const H = this.heroOf(this.players[u.own]); if (H && Math.abs(u.speed - H.speed) > 1) u.speed = H.speed; } if (u.ward) this.friends(u, u.x, u.y, 500, o => { o.hp = Math.min(o.max, o.hp + o.max * .02); }); if (u.cargo?.length && u.bld) this.aboard(u).forEach(o => { if (o.hero) { o.hp = Math.min(o.max, o.hp + o.max * .125); o.mana = Math.min(o.maxMana, o.mana + o.maxMana * .125); } }); }
    if (this.tickN % 5 === 0) for (const u of this.list) if (u.armed && u.armed < T && !u.dead) { const mine = u.type === 'land-mine'; let on = false; this.foes(u, u.x, u.y, mine ? 100 : 80, o => { if (!o.bld && !o.fly) on = true; }); if (on) { u.armed = 0; const b = { by: 0, own: u.own, x: u.x, y: u.y }; if (mine) { this.blast({ ...b, r: 250, dmg: 99999, fx: 'burst' }); this.blast({ ...b, r: 750, dmg: 25000 }); } else this.blast({ ...b, r: 200, dmg: 25000, fx: 'spikes' }); if (!u.dead) this.remove(u); } }
    if (sec && this.drops) for (const d of this.drops.values()) if (d.till <= T) this.drops.delete(d.id); if (sec && this.eyes?.length) this.eyes = this.eyes.filter(e => e.till > T); this.questTick();
  },

  // ---- an empire can pay a hero ------------------------------------------------------------------------------------------------------------------
  offerWork(p, to, share) { const q = this.players[to]; if (p.role !== 'empire' || !q?.h || q.out) return 'Pick a hero'; if (q.h.payer >= 0 && q.h.payer !== p.id) return `${q.name} already works for ${this.players[q.h.payer].name}`; if (p.hired !== undefined && p.hired !== to) return 'You can pay one hero at a time'; share = Math.max(5, Math.min(100, Math.round(share / 5) * 5)); if (p.hired !== to) { this.tell(to, `${p.name} pays you ${share}% of their income`, 'good'); p.owed = { days: 0, xp: 0, tp: 0 }; } p.hired = to; p.pay = share; q.h.payer = p.id; return ''; },
  letGo(p) { const q = this.players[p.hired]; if (!q) return ''; q.h.payer = -1; p.hired = undefined; p.pay = 0; this.tell(q.id, `${p.name} no longer pays you`, 'warn'); return ''; },
  payHero(p) { // counted every tax day, handed over every tenth
    const q = this.players[p.hired], o = p.owed; if (!q?.h || q.out) return this.letGo(p); o.days++; o.xp += Math.floor(p.income * p.pay / 75) + p.pay * 3; o.tp += p.pay / 25; if (o.days < 10) return ''; const tp = Math.floor(o.tp); q.h.tp += tp; this.tell(q.id, `${p.name} pays you ${o.xp} experience and ${tp} trade points`, 'good'); this.gainXp(q, o.xp / (q.h.type === 'freelancer' ? 1.75 : 1)); p.owed = { days: 0, xp: 0, tp: 0 }; return '';
  },

  placesNear(u) { const out = []; this.near(u.x, u.y, 350, o => { if (o.bld && o.own < 12 && !o.site && this.ally[u.own][o.own] && /^(forge|library|temple|storage-crate|tower-level-\d+)$/.test(o.type)) out.push({ t: o.type, id: o.id, power: o.type === 'temple' ? o.power ?? 0 : undefined, store: o.store }); }); return out; },

  heroCommand(p, c) {
    switch (c.c) { case 'cast': return this.cast(p, c.s, c, c.add); case 'learn': return this.learn(p, c.k, Math.min(100, c.n || 1)); case 'camp': return this.setCamp(p); case 'use': return this.use(p, c.i, c.x, c.y); case 'buy': return this.buy(p, c.k, this.rule.stacks ? c.n : 1); case 'sell': return this.sell(p, c.i); case 'sell-all': return this.sellAll(p); case 'make': return this.make(p, c.i, c.x, c.y); case 'hire': return this.hire(p, c.k); case 'call': return this.callBand(p); case 'signal': return this.signal(p, c); case 'talent': return this.talent(p, c.k); case 'pet': return this.getPet(p, c.k); case 'mount': return this.getMount(p, c.k); case 'ride': return this.ride(p); case 'gohome': return this.goHome(p); case 'village': return this.village(p, c);
      case 'drop': { const s = p.h.bag[c.i], u = this.heroOf(p); if (!s || !u) return ''; if (Number.isInteger(c.to)) { const q = this.units.get(c.to), o = q?.hero && this.players[q.own]; if (o && this.ally[p.id][o.id] && dist(u, q) < 400) { const why = this.put(o, s.k, s.n); if (why) return why; p.h.bag[c.i] = null; this.bagChanged(p); return ''; } return 'Stand closer'; } p.h.bag[c.i] = null; this.lay(s.k, u.x, u.y, s.n).by = p.id; this.bagChanged(p); return ''; }
      case 'pick': { const u = this.heroOf(p); if (u && this.drops?.has(c.drop)) this.give(u, { t: 'pick', drop: c.drop }, c.add); return ''; } case 'raise': return this.raiseTower(p, this.units.get(c.id)); case 'offer': return this.offer(p, this.units.get(c.id), c.i); case 'bless': return this.bless(p, this.units.get(c.id), c.k); case 'stash': return this.stash(p, this.units.get(c.id), c.i, c.out); case 'power': return this.templePower(p, this.units.get(c.id), c.k, c); default: return null; }
  },
};
