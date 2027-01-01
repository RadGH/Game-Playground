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
    for (const h of heroes) { const p = this.players[h.own]; if (p.h.quest) { this.questStep(p, h); continue; } if (this.tickN % 5) continue; let g = null; this.near(h.x, h.y, 250, u => { if (u.giver) g = u; }); if (g) this.takeQuest(p, h, g); } this.townEvents(T);
  },
  takeQuest(p, h, g) {
    const town = g.giver === 2; g.giver = 0; if (!town) this.remove(g); const n = this.int(1, town ? 4 : 7); if (town && n > 2) { if (this.townEvent) { g.giver = 2; return; } this.startTown(n === 3 ? 'defend' : 'wagon'); return; }
    const L = p.h.level, m = Math.max(1, L - Math.floor(L / 3)), pool = KILLS.find(k => m <= k[0])[1], type = pool[this.int(0, pool.length - 1)], kind = town ? (n === 1 ? 'slay' : 'fetch') : n <= 3 ? 'slay' : n === 4 ? 'fetch' : n === 7 ? 'ambush' : 'bring', spots = this.spawners.filter(s => { const d = Math.hypot(s.x - h.x, s.y - h.y); return d > 1200 && d < 7000; }), s = spots[this.int(0, Math.max(0, spots.length - 1))]; if (!s) return;
    const u = this.spawn(type, 14, s.x, s.y, { quest: p.id, level: Math.max(1, m), named: true }); u.order = { t: 'guard', x: u.x, y: u.y }; if (kind === 'ambush') for (let i = 0; i < 3; i++) this.spawn(this.rebelType(), 14, s.x + i * 40, s.y + 40, { quiet: true });
    p.h.quest = { kind, type, id: u.id, x: Math.round(u.x), y: Math.round(u.y), item: kind === 'fetch' ? FETCH[this.int(0, 2)] : kind === 'bring' ? BRING[this.int(0, 1)] : null, got: false }; this.emit('quest', { ...p.h.quest }, p.id);
  },
  questKill(t) { const p = this.players[t.quest], q = p?.h?.quest; if (!q || q.id !== t.id) return; if (q.kind === 'slay' || q.kind === 'ambush') { p.h.quest = null; this.rewardNear(p, t, 2500, false); } else { const d = this.lay(q.item, t.x, t.y); d.till = Infinity; q.drop = d.id; q.x = Math.round(t.x); q.y = Math.round(t.y); q.id = 0; this.tell(p.id, 'Pick up what it dropped', 'good'); } },
  questStep(p, h) {
    const q = p.h.quest; if (q.id && !this.units.has(q.id) && !q.drop) { p.h.quest = null; return; } const i = q.item ? p.h.bag.findIndex(s => s?.k === q.item) : -1; if (!q.item || i < 0) { if (q.got) { q.got = false; } if (q.drop && !this.drops?.has(q.drop) && !this.list.some(u => u.hero) ) p.h.quest = null; return; }
    if (!q.got) { q.got = true; const to = this.list.filter(u => u.type === 'camp-leader').sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y)), t = q.kind === 'bring' ? to.at(-1) : to[0]; q.x = Math.round(t.x); q.y = Math.round(t.y); q.to = t.id; this.emit('quest', { ...q }, p.id); } if (Math.hypot(h.x - q.x, h.y - q.y) <= 250) { p.h.bag[i] = null; this.bagChanged(p); p.h.quest = null; this.rewardNear(p, h, 2500, q.kind === 'bring'); }
  },
  rewardNear(p, at, r, big) { for (const h of this.heroes()) { const q = this.players[h.own]; if ((p ? this.ally[p.id][q.id] : true) && Math.hypot(h.x - at.x, h.y - at.y) <= r) { const n = reward(q.h.level, big); this.gainXp(q, n / (q.h.type === 'freelancer' ? 1.75 : 1)); this.emit('questdone', { n }, q.id); this.tell(q.id, `Quest done: ${n} experience`, 'good'); } } },
  // ---- the two camps' own troubles: raiders after the children, a wagon that must get through ----------------------------------------------
  startTown(kind) {
    const A = this.map.areas, north = this.rnd() < .5, mid = a => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2], at = mid(north ? A.campNorth : A.campSouth), kids = mid(north ? A.childrenNorth : A.childrenSouth), other = mid(north ? A.campSouth : A.campNorth); this.townEvent = { kind, x: at[0], y: at[1], kids, other, till: this.time + 90, stage: 0, ids: [], foes: [] };
    if (kind === 'defend') { for (let i = 0; i < 3; i++) this.townEvent.ids.push(this.spawn('child', 15, kids[0] + i * 50 - 50, kids[1]).id); this.tell(null, (this.calm ? 'Raiders' : 'The Emperor’s men') + ' are coming for the children of the camp. Protect them!', 'warn', at); } else this.tell(null, 'A supply wagon leaves one camp for the other in 90 seconds. Keep it safe on the road!', 'warn', at); this.emit('town', { kind, x: Math.round(at[0]), y: Math.round(at[1]), s: 90 });
  },
  townEvents(T) {
    const e = this.townEvent; if (!e) return; const alive = e.ids.map(i => this.units.get(i)).filter(u => u && !u.dead);
    if (e.kind === 'defend') {
      if (!e.stage) { if (T >= e.till) { e.stage = 1; e.till = T + 90; e.next = T; for (const u of alive) { u.prey = true; } this.tell(null, 'The camp is under attack!', 'warn', [e.x, e.y]); this.emit('town', { kind: 'defend2', x: Math.round(e.x), y: Math.round(e.y), s: 90 }); } return; }
      if (alive.length && T < e.till) { if (T >= e.next) { e.next = T + 7.5; const m = this.int(1, 5); for (const a of [0, 0, 3, 3, 6]) { const u = this.spawn(this.monster(a, m), 13, e.x + this.rnd() * 300 - 150, e.y + this.rnd() * 300 - 150); e.foes.push(u.id); this.start(u, { t: 'attack-move', x: e.kids[0], y: e.kids[1] }); } } for (const i of e.foes) { const u = this.units.get(i); if (u && !u.target && alive[0]) { const k = alive.reduce((a, b) => Math.hypot(a.x - u.x, a.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? a : b); if (Math.hypot(k.x - u.x, k.y - u.y) < 200) { this.damage(null, k, 2 * this.strength + 5, 'normal'); } else if (u.order?.t !== 'attack-move') this.start(u, { t: 'attack-move', x: k.x, y: k.y }); } } return; }
      if (alive.length) { this.tell(null, 'The children are safe!', 'good'); this.rewardNear(null, e, 2500, true); } else this.tell(null, 'The children are lost...', 'warn'); for (const u of alive) this.remove(u); this.townEvent = null; this.emit('town', { kind: null }); return;
    }
    if (!e.stage) { if (T < e.till) return; e.stage = 1; const u = this.spawn('cargo-wagon', 15, e.x, e.y, { prey: true }); e.ids = [u.id]; u.order = { t: 'move', x: e.other[0], y: e.other[1] }; this.emit('town', { kind: 'wagon2', id: u.id, x: Math.round(e.other[0]), y: Math.round(e.other[1]) }); return; }
    const w = alive[0]; if (w && Math.hypot(w.x - e.other[0], w.y - e.other[1]) > 160) { if (!w.order) this.start(w, { t: 'move', x: e.other[0], y: e.other[1] }); let foe = null; this.near(w.x, w.y, 260, u => { if (u.own === 14 && !u.bld) foe = u; }); if (foe) this.damage(null, w, 4, 'normal'); return; } if (w) { this.tell(null, 'The wagon got through. Thank you!', 'good'); this.rewardNear(null, w, 1500, true); this.remove(w); } else { this.tell(null, 'The wagon is lost, and ' + (this.calm ? 'the wild grows' : 'the Emperor’s armies grow') + ' stronger with its load', 'warn'); this.strength++; } this.townEvent = null; this.emit('town', { kind: null });
  },
};
