// Work for heroes: people who need help in the wild and in the two camps.
const KILLS = [[10, ['stalker', 'spider']], [20, ['troll-chief', 'spider-queen', 'demonic-sludge-minion']], [40, ['rebel-shaman', 'spider-queen', 'dark-sludge-minion']], [60, ['elemental-guardian', 'eternal-sludge-minion', 'rebel-crusher']], [1e9, ['emperors-royal-advisor', 'beetle-overlord', 'rebel-mage']]];
const FETCH = ['a-magical-potion', 'a-statue', 'an-ancient-book'], BRING = ['old-map', 'medicine-potion'];
const reward = (L, big) => big ? 3 * L * L + 250 + 30 * L : Math.floor(1.5 * L * L) + 100 + 15 * L;
export const quests = {
  questTick() {
    if (this.tickN % 10) return; const T = this.time; this.givers = (this.givers ?? []).filter(i => this.units.has(i)); const heroes = this.heroes();
    if (this.tickN % 300 === 0 && this.givers.length < 20 && heroes.length) { // someone in the wild, not far from a hero
      const h = heroes[this.int(0, heroes.length - 1)], spots = this.spawners.filter(s => { const d = Math.hypot(s.x - h.x, s.y - h.y); return d > 900 && d < 5000; }), s = spots[this.int(0, spots.length - 1)]; if (s) { const u = this.spawn('quest-giver', 15, s.x, s.y, { giver: 1, safe: true, until: T + 600 }); this.givers.push(u.id); } }
    if (this.tickN % 1200 === 0 || this.tickN === 10) { const t = this.list.filter(u => u.type === 'townsfolk' && !u.giver && !u.dead); if (t.length) t[this.int(0, t.length - 1)].giver = 2; }
    for (const h of heroes) { const p = this.players[h.own]; p.h.quests ??= p.h.quest ? [p.h.quest] : []; delete p.h.quest; this.questStep(p); if (this.tickN % 5) continue; let g = null; this.near(h.x, h.y, 250, u => { if (u.giver) g = u; }); if (this.rule.offers) this.offerStep(p, h, g); else if (g) this.takeQuest(p, h, g); } this.townEvents(T);
  },
  // ---- Enhanced: somebody asks, you read it and say yes or no. Nothing begins before that ----
  offerStep(p, h, g) {
    const o = p.h.offer; if (o) { const u = this.units.get(o.from); if (!u || u.dead || Math.hypot(u.x - h.x, u.y - h.y) > 420) p.h.offer = null; return; }
    if (!g || (g.no?.[p.id] ?? 0) > this.time || p.h.quests.length >= 4) return; const town = g.giver === 2; let n = this.int(1, town ? 4 : 7), camp = null; this.towns ??= {}; if (town && n > 2) { camp = n === 3 ? 'defend' : 'wagon'; if (this.towns[camp]) { camp = null; n = this.int(1, 2); } }
    const q = camp ? { camp } : this.questSort(p, town, n); if (q.kind === 'bring') q.item = BRING[this.int(0, 1)]; else if (q.kind === 'fetch') q.item = FETCH[this.int(0, 2)]; if (!camp && !['bring', 'ambush'].includes(q.kind)) { const s = this.spawners.filter(s => { const d = Math.hypot(s.x - h.x, s.y - h.y); return d > 1200 && d < 7000; }); q.at = s[this.int(0, Math.max(0, s.length - 1))]; if (!q.at) return; }
    p.h.offer = { ...q, from: g.id, xp: reward(p.h.level, !!camp) }; this.emit('offer', {}, p.id);
  },
  answerQuest(p, yes) {
    const o = p.h.offer, h = this.heroOf(p), g = o && this.units.get(o.from); if (!o) return ''; p.h.offer = null; if (!g || !g.giver) return 'They have gone'; if (!yes) { (g.no ??= {})[p.id] = this.time + 180; return ''; } if (!h) return 'You are waiting to return';
    if (g.giver === 1) this.remove(g); g.giver = 0; if (o.camp) { if (this.towns[o.camp]) return 'Somebody else is already helping them'; this.startTown(o.camp); return ''; } this.beginQuest(p, h, o); return '';
  },
  dropQuest(p, i) { const q = p.h.quests?.[i]; if (!q) return 'No such quest'; const u = q.id && this.units.get(q.id); if (u && u.quest === p.id) this.remove(u); const d = this.drops?.get(q.drop); if (d) d.till = this.time + 60; this.questOver(p, q); return ''; },
  questSort(p, town, n) { const L = p.h.level, m = Math.max(1, L - Math.floor(L / 3)), pool = KILLS.find(k => m <= k[0])[1], type = pool[this.int(0, pool.length - 1)]; return { m, type, kind: town ? (n === 1 ? 'slay' : 'fetch') : n <= 3 ? 'slay' : n === 4 ? 'fetch' : n === 7 ? 'ambush' : 'bring' }; },
  takeQuest(p, h, g) {
    const town = g.giver === 2; g.giver = 0; if (!town) this.remove(g); let n = this.int(1, town ? 4 : 7); this.towns ??= {}; if (town && n > 2) { const kind = n === 3 ? 'defend' : 'wagon'; if (!this.towns[kind]) { this.startTown(kind); return; } n = this.int(1, 2); }   // that trouble is already being dealt with: something else, then
    this.beginQuest(p, h, this.questSort(p, town, n));
  },
  ambushAt(h, a, d) { let x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; while (d > 260 && this.grid.block[this.grid.at(x, y)]) { d -= 60; x = h.x + Math.cos(a) * d; y = h.y + Math.sin(a) * d; } return { x, y }; },
  beginQuest(p, h, spec) {
    const { m, type, kind } = spec, list = p.h.quests ??= [], tell = q => { list.push(q); this.emit('quest', { ...q }, p.id); };
    if (kind === 'bring') { const item = spec.item ?? BRING[this.int(0, 1)], to = this.nearLeader(h), d = this.lay(item, h.x + 60, h.y); d.till = Infinity; if (!to) return; tell({ kind, type, id: 0, item, drop: d.id, got: false, x: Math.round(d.x), y: Math.round(d.y) }); return; }
    const far = s => { const d = Math.hypot(s.x - h.x, s.y - h.y); return d > 1200 && d < 7000; }, spots = this.spawners.filter(far), away = Math.max(1, this.rule.spawnGap * 32 / 220), at = kind === 'ambush' ? this.ambushAt(h, h.face, 220 * away) : spec.at ?? spots[this.int(0, Math.max(0, spots.length - 1))]; if (!at) return;
    const u = this.spawn(type, 14, at.x, at.y, { quest: p.id, level: Math.max(1, m), named: true }); u.order = kind === 'ambush' ? { t: 'attack-move', x: h.x, y: h.y } : { t: 'guard', x: u.x, y: u.y }; if (kind === 'ambush') { for (let i = 0; i < 3; i++) { const v = this.spawn(this.rebelType(3), 14, ...Object.values(this.ambushAt(h, h.face + 1.2 + i * 1.2, 200 * away)), { quiet: true }); this.start(v, { t: 'attack-move', x: h.x, y: h.y }); } this.tell(p.id, 'It was a trap!', 'warn', [Math.round(h.x), Math.round(h.y)]); }
    tell({ kind, type, id: u.id, x: Math.round(u.x), y: Math.round(u.y), item: kind === 'fetch' ? spec.item ?? FETCH[this.int(0, 2)] : null, got: false });
  },
  nearLeader(h) { let b = null, bd = Infinity; for (const u of this.list) if (u.type === 'camp-leader' && !u.dead) { const d = Math.hypot(u.x - h.x, u.y - h.y); if (d < bd) { bd = d; b = u; } } return b; },
  questOver(p, q) { p.h.quests = p.h.quests.filter(z => z !== q); },
  questKill(t) { const p = this.players[t.quest], q = p?.h?.quests?.find(q => q.id === t.id); if (!q) return; if (q.kind === 'slay' || q.kind === 'ambush') { this.questOver(p, q); this.rewardNear(p, t, 1500, false); } else { const d = this.lay(q.item, t.x, t.y); d.till = Infinity; q.drop = d.id; q.x = Math.round(t.x); q.y = Math.round(t.y); q.id = 0; this.tell(p.id, 'Pick up what it dropped', 'good'); } },
  questStep(p) { // the thing may be brought by any hero on your side, to either Camp Leader
    for (const q of [...p.h.quests]) {
      if (q.id && !this.units.has(q.id)) { this.questOver(p, q); continue; } if (!q.item || q.id) continue; const d = this.drops?.get(q.drop); if (d) { q.got = false; q.x = Math.round(d.x); q.y = Math.round(d.y); continue; }
      const has = u => this.players[u.own].h.bag.some(s => s?.k === q.item), by = this.heroes().filter(u => this.ally[p.id][u.own] && has(u)), h = by.find(u => u.own === p.id) ?? by[0]; if (!h) { const lost = [...this.drops?.values() ?? []].find(d => d.k === q.item); if (lost) q.drop = lost.id; else if ((q.gone = (q.gone ?? 0) + 1) > 30) this.questOver(p, q); continue; }
      q.gone = 0; const to = this.nearLeader(h); if (!to) { this.questOver(p, q); continue; } if (!q.got || q.to !== to.id) { const first = !q.got; q.got = true; q.to = to.id; q.x = Math.round(to.x); q.y = Math.round(to.y); if (first) this.emit('quest', { ...q }, p.id); }
      if (Math.hypot(h.x - q.x, h.y - q.y) <= 250) { const c = this.players[h.own], i = c.h.bag.findIndex(s => s?.k === q.item), s = c.h.bag[i]; if (s.n > 1) s.n--; else c.h.bag[i] = null; this.bagChanged(c); this.questOver(p, q); this.rewardNear(p, h, 1500, false); }
    }
  },
  rewardNear(p, at, r, big) { for (const h of this.heroes()) { const q = this.players[h.own]; if ((p ? this.ally[p.id][q.id] : true) && Math.hypot(h.x - at.x, h.y - at.y) <= r) { const n = reward(q.h.level, big); this.gainXp(q, n / (q.h.type === 'freelancer' ? 1.75 : 1)); this.emit('questdone', { n }, q.id); this.tell(q.id, `Quest done: ${n} experience`, 'good'); } } },
  // ---- the two camps' own troubles: raiders after the children, a wagon that must get through ----------------------------------------------
  startTown(kind) {
    const A = this.map.areas, north = this.rnd() < .5, mid = a => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2], at = mid(north ? A.campNorth : A.campSouth), kids = mid(north ? A.childrenNorth : A.childrenSouth), other = mid(north ? A.campSouth : A.campNorth); const ev = (this.towns ??= {})[kind] = { kind, x: at[0], y: at[1], kids, other, till: this.time + 90, stage: 0, ids: [], foes: [] };
    if (kind === 'defend') { for (let i = 0; i < 3; i++) ev.ids.push(this.spawn('child', 15, kids[0] + i * 50 - 50, kids[1]).id); this.tell(null, (this.calm ? 'Raiders' : 'The Emperor’s men') + ' are coming for the children of the camp. Protect them!', 'warn', at); } else this.tell(null, 'A supply wagon leaves one camp for the other in 90 seconds. Keep it safe on the road!', 'warn', at); this.emit('town', { kind, x: Math.round(at[0]), y: Math.round(at[1]), s: 90 });
  },
  townEvents(T) {
    for (const k in this.towns ?? {}) if (this.towns[k]) this.townStep(this.towns[k], T);
  },
  townStep(e, T) {
    const alive = e.ids.map(i => this.units.get(i)).filter(u => u && !u.dead);
    if (e.kind === 'defend') {
      if (!e.stage) { if (T >= e.till) { e.stage = 1; e.till = T + 90; e.next = T; for (const u of alive) { u.prey = true; } this.tell(null, 'The camp is under attack!', 'warn', [e.x, e.y]); this.emit('town', { kind: 'defend2', x: Math.round(e.x), y: Math.round(e.y), s: 90 }); } return; }
      if (alive.length && T < e.till) { if (T >= e.next) { e.next = T + 7.5; const m = this.int(1, 5); for (const a of [0, 0, 3, 3, 6]) { const u = this.spawn(this.monster(a, m), 13, e.x + this.rnd() * 300 - 150, e.y + this.rnd() * 300 - 150); e.foes.push(u.id); this.start(u, { t: 'attack-move', x: e.kids[0], y: e.kids[1] }); } } for (const i of e.foes) { const u = this.units.get(i); if (u && !u.target && alive[0]) { const k = alive.reduce((a, b) => Math.hypot(a.x - u.x, a.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? a : b); if (Math.hypot(k.x - u.x, k.y - u.y) < 200) { this.damage(null, k, 2 * this.strength + 5, 'normal'); } else if (u.order?.t !== 'attack-move') this.start(u, { t: 'attack-move', x: k.x, y: k.y }); } } return; }
      if (alive.length) { this.tell(null, 'The children are safe!', 'good'); this.rewardNear(null, e, 1500, true); } else this.tell(null, 'The children are lost...', 'warn'); for (const u of alive) this.remove(u); this.towns.defend = null; this.emit('town', { kind: null }); return;
    }
    if (!e.stage) { if (T < e.till) return; e.stage = 1; const u = this.spawn('cargo-wagon', 15, e.x, e.y, { prey: true }); e.ids = [u.id]; u.order = { t: 'move', x: e.other[0], y: e.other[1] }; this.emit('town', { kind: 'wagon2', id: u.id, x: Math.round(e.other[0]), y: Math.round(e.other[1]) }); return; }
    const w = alive[0]; if (w && Math.hypot(w.x - e.other[0], w.y - e.other[1]) > 160) { if (!w.order) this.start(w, { t: 'move', x: e.other[0], y: e.other[1] }); let foe = null; this.near(w.x, w.y, 260, u => { if (u.own === 14 && !u.bld) foe = u; }); if (foe) this.damage(null, w, 4, 'normal'); return; } if (w) { this.tell(null, 'The wagon got through. Thank you!', 'good'); this.rewardNear(null, w, 1500, true); this.remove(w); } else { this.tell(null, 'The wagon is lost, and ' + (this.calm ? 'the wild grows' : 'the Emperor’s armies grow') + ' stronger with its load', 'warn'); this.strength++; } this.towns.wagon = null; this.emit('town', { kind: null });
  },
};
