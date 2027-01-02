// Hero Lanes: the rules. Everybody holds a lane with a hero and a few towers, and pays for creatures that run down the lanes of the other side.
import { TowerWorld, towerView } from './towers.js'; import { outfit } from './bot.js'; import { TOWERS, towerCost } from './towers-data.js'; import { EVERY, FIRST, FULL, PAYDAY, SENDS, START, TOWERS_MAX, UPS, WAGE, WILD, waveOf, wildGold, wildHp } from './lanes-data.js';
const LATE = 11, EDGE = { warrior: .65, monk: .95, cleric: 1.44, wizard: 1.06, trader: 1.4, ranger: 1.26, necromancer: 1.15 }, TOUGH = { warrior: .66, monk: .72, cleric: 1.28, wizard: 1.65, necromancer: 1.12 };   // classes evened out for this game, from matches between computer players
export class HeroLanes extends TowerWorld {
  onRoad() { return false; }
  begin() {
    const m = this.m, L = this.site.lanes, S = +this.game.size; Object.assign(m, { wave: 0, next: FIRST, pay: PAYDAY, lives: [this.full, this.full], line: [], lanes: [] }); L.forEach((l, i) => { m.goals['lane-' + i] = [l.town]; const own = this.team(l.team)[i % S]; m.lanes[i] = own?.id ?? -1; const t = this.raiseBuilding('village-hall', own?.id ?? 15, l.town[0], l.town[1] - 230, { safe: true }); t.town = i; });
    for (const p of this.folk) { p.lane = m.lanes.indexOf(p.id); p.home = L[p.lane].home; p.gold = START; p.income = WAGE; p.aim = 'turn'; p.turn = 0; p.sent = 0; p.sentGold = 0; this.heroReady(p); }
  }
  // ---- buying ----
  mayBuild(p, x, y) { const [x0, y0, x1, y1] = this.site.lanes[p.lane].box; if (x < x0 || x > x1 || y < y0 || y > y1) return 'Only beside your own lane'; return this.towersOf(p).length >= TOWERS_MAX ? `You can have ${TOWERS_MAX} towers. Sell one first` : ''; }
  raiseTower(p, k, x, y) { if (k === 'wall') return 'No such tower'; const why = super.raiseTower(p, k, x, y); if (!why) for (const u of this.towersOf(p)) u.safe = true; return why; }
  raiseBuilding(type, own, x, y, extra = {}) { return super.raiseBuilding(type, own, x, y, extra.tw ? { ...extra, safe: true } : extra); }
  act(p, k, c) {
    const v = String(c.v); if (k === 'send') return this.send(p, v, c.n === 5 ? 5 : 1); if (k === 'up') { const U = Object.hasOwn(UPS, v) ? UPS[v] : null, n = p.up[v] ?? 0; if (!U) return 'No such thing'; if (n >= U.max) return 'That is as good as it gets'; const why = this.take(p, U.cost(n + 1)); if (!why) p.up[v] = n + 1; return why; }
    if (k === 'aim') { if (v === 'turn' || this.folk.some(q => q.team !== p.team && q.id === +v)) p.aim = v === 'turn' ? v : +v; return ''; } return this.towerAct(p, k, c) ?? '';
  }
  crowd(p) { return this.list.filter(u => u.key && !u.dead && u.by === p.id).length + this.m.line.filter(q => q.by === p.id).length; }
  send(p, k, n) {
    const S = Object.hasOwn(SENDS, k) ? SENDS[k] : null; if (!S) return 'No such creature'; if (this.time < S.at * 60) return `Ready in ${Math.ceil(S.at - this.time / 60)} min`; let full = this.crowd(p), done = 0; const foes = this.m.lanes.map((id, i) => i).filter(i => this.site.lanes[i].team !== p.team && this.m.lanes[i] >= 0);
    for (let i = 0; i < n; i++) { if (full >= FULL) { if (!done) return `${FULL} of yours are out there already`; break; } const why = this.take(p, S.cost); if (why) { if (!done) return why; break; } const one = this.m.lanes.indexOf(p.aim), lane = one >= 0 ? one : foes[p.turn++ % foes.length], last = this.m.line.filter(q => q.lane === lane).at(-1); this.m.line.push({ at: Math.max(this.time + .5, (last?.at ?? 0) + .3), k, lane, by: p.id }); p.income = +(p.income + S.inc).toFixed(1); p.sent++; p.sentGold += S.cost; full++; done++; } return '';
  }
  behind(p) { return super.behind(p) ** .35; }   // income is a choice here: only a little help for who has less
  spell(p, k) { const s = super.spell(p, k); return s && k === 'taunt' ? { ...s, cd: 14, r: 550 } : s; }   // or nobody would ever get past a warrior
  get full() { return Math.round(+this.game.lives * (1 + .5 * (+this.game.size - 1))); }
  damage(from, t, n, type, trick) { return super.damage(from, t, from?.hero ? n * (EDGE[from.hero] ?? 1) : n, type, trick); }
  restat(u, fresh) { super.restat(u, fresh); const k = u.hero && TOUGH[u.hero]; if (k) { u.max = Math.round(u.max * k); u.hp *= k; } }
  // ---- creatures ----
  late() { return 1.12 ** Math.max(0, this.time / 60 - (this.game.size === '1' ? LATE - 4 : LATE)); }
  out(k, lane, by) { const L = this.site.lanes[lane], S = SENDS[k], p = this.players[by], f = this.late(), goal = this.m.goals['lane-' + lane][0], u = this.spawn(k, 14, L.gate[0] + this.int(-190, 190), L.gate[1] + this.int(-20, 20), { key: 'lane-' + lane, lane, by, face: -1.57, worth: Math.ceil(S.cost * .24), xp: S.cost * .7, grow: { hp: (1 + .12 * (p.up.hides ?? 0)) * f - 1, dmg: (1 + .12 * (p.up.claws ?? 0)) * f - 1 }, big: S.big, lv: S.lives }); this.walk(u, S, goal); }
  wild(k, lane, n) { const L = this.site.lanes[lane], C = WILD[k], f = Math.min(1, .55 + .12 * n) * wildHp(n) / 100, W = waveOf(n), goal = this.m.goals['lane-' + lane][0], u = this.spawn(k, 14, L.gate[0] + this.int(-190, 190), L.gate[1] + this.int(-20, 20), { key: 'lane-' + lane, lane, by: -1, face: -1.57, worth: Math.ceil(wildGold(n) / W.n), xp: (60 + 26 * n) / W.n * (W.n === 1 ? 1.6 : 1), grow: { hp: f - 1, dmg: f ** .9 - 1 }, big: C.big, lv: C.lives }); this.walk(u, C, goal); }
  walk(u, C, goal) { this.restat(u, true); u.hp = u.max; if (C.regen) u.regen = u.max * C.regen; u.order = { t: 'attack-move', x: goal[0], y: goal[1], f: u.key, near: 60 }; }
  nextWave() { const m = this.m, n = ++m.wave, W = waveOf(n); m.next = this.time + EVERY; m.lanes.forEach((id, i) => { if (id >= 0) for (let j = 0; j < W.n; j++) m.line.push({ at: this.time + .3 + j * .45, k: W.k, lane: i, by: -1, n }); }); this.emit('wave', { n, k: W.k, boss: W.n === 1 ? 1 : undefined }); if (W.n === 1) this.tell(null, `Wave ${n}: a ${WILD[W.k].name} in every lane`, 'warn'); }
  rules() {
    const T = this.time, m = this.m; if (m.line.length) { const now = m.line.filter(q => q.at <= T); if (now.length) { m.line = m.line.filter(q => q.at > T); for (const q of now) q.by < 0 ? this.wild(q.k, q.lane, q.n) : this.out(q.k, q.lane, q.by); } } if (T >= m.next) this.nextWave();
    if (T >= m.pay) { m.pay += PAYDAY; for (const p of this.folk) this.pay(p, p.income, null, false); this.emit('payday', {}); } if (this.tickN % 3) return; for (const u of this.list) if (u.key && !u.dead) { const g = m.goals[u.key][0]; if (Math.hypot(u.x - g[0], u.y - g[1]) < 150) { this.arrived(u); if (this.over) return; } else if (!u.order && !u.target) this.walk2(u, g); }
  }
  walk2(u, g) { u.order = { t: 'attack-move', x: g[0], y: g[1], f: u.key, near: 60 }; }
  leak(u) { const m = this.m, t = this.site.lanes[u.lane].team, n = u.lv ?? 1; m.lives[t] = Math.max(0, m.lives[t] - n); const p = this.players[m.lanes[u.lane]]; if (p) p.leaks = (p.leaks ?? 0) + n; if (u.by >= 0) this.players[u.by].through = (this.players[u.by].through ?? 0) + n; this.emit('leak', { x: Math.round(u.x), y: Math.round(u.y), n, team: t }); if (!m.lives[t]) { for (const q of this.team(t)) q.out = true; this.win(1 - t, 'The other side has no lives left', 'Your side has no lives left'); } }
  // Gold goes to whoever's lane it was; experience to the heroes who stand there
  enemyDied(t, by) { if (t.key) { const p = this.players[this.m.lanes[t.lane]]; if (p) this.pay(p, t.worth * this.behind(p), t); } }
  heroEnemyDied(t) { if (!t.key) return; const n = t.xp, l = this.heroes().filter(h => this.players[h.own].team === this.site.lanes[t.lane].team && Math.hypot(h.x - t.x, h.y - t.y) < 1000); for (const h of l) this.gainXp(this.players[h.own], n * this.behind(this.players[h.own]) / (1 + .55 * (l.length - 1)), t); const own = this.players[this.m.lanes[t.lane]]; if (own?.h && !l.length && this.heroOf(own)) this.gainXp(own, n * .5, t); }
  // ---- computer players ----
  think(p) {
    const T = this.time, m = this.m, L = this.site.lanes[p.lane], mine = this.list.filter(u => u.key && !u.dead && u.lane === p.lane), low = mine.reduce((b, u) => !b || u.y < b.y ? u : b, null); let help = null; if (!mine.length && p.bot !== 'easy') for (const q of this.team(p.team)) { if (q === p) continue; const l = this.list.filter(u => u.key && !u.dead && u.lane === q.lane && u.y < this.site.lanes[q.lane].town[1] + 900); if (l.length > 3) help = l[0]; }
    p.post = help ? [help.x, help.y, 500] : low && low.y < L.town[1] + 2300 ? [L.x, Math.round(Math.max(L.town[1] + 250, low.y + 60) / 64) * 64, 800] : [L.x, L.town[1] + 900, 900];
    if (T < (p.shop ?? 0)) return; p.shop = T + { easy: 6, normal: 2.4, hard: 1 }[p.bot]; const near = mine.filter(u => u.y < L.town[1] + 1300), press = near.reduce((n, u) => n + u.hp, 0) / ((this.heroOf(p)?.max ?? 300) * 3), lost = (p.leaks ?? 0) - (p.leakSeen ?? 0); if (T > (p.leakAt ?? 0)) { p.leakSeen = p.leaks ?? 0; p.leakAt = T + 40; }
    const late = T / 60, share = { easy: .35, normal: .55, hard: .62 }[p.bot] + (late > 14 ? .1 : 0) - (lost > 0 ? .3 : 0) - (press > 1 ? .2 : 0), all = p.sentGold + (p.held ?? 0) + 1; if (p.sentGold / all <= share) { if (this.attackBuy(p)) return; if (p.gold < 900 + T * 3) return; } const was = p.spent; if (this.holdBuy(p)) p.held = (p.held ?? 0) + p.spent - was;
  }
  attackBuy(p) {
    const T = this.time, ups = Object.keys(UPS).filter(k => (p.up[k] ?? 0) < UPS[k].max).map(k => [k, UPS[k].cost((p.up[k] ?? 0) + 1)]).sort((a, b) => a[1] - b[1])[0]; if (ups && p.sentGold > ups[1] * 7 && p.gold >= ups[1]) { p.sentGold += ups[1]; this.act(p, 'up', { v: ups[0] }); return true; }
    const l = Object.entries(SENDS).filter(([, s]) => T >= s.at * 60), best = l.slice(-3).filter(([, s]) => s.cost <= p.gold); if (!best.length) { const c = l.filter(([, s]) => s.cost <= p.gold && s.cost > p.income * .5).at(-1); if (c) return !this.send(p, c[0], 1); return false; } const k = best[this.int(0, best.length - 1)][0]; return !this.send(p, k, p.gold > SENDS[k].cost * 6 ? 5 : 1);
  }
  holdBuy(p) {
    const mine = this.towersOf(p), L = this.site.lanes[p.lane], list = []; const gear = Math.min(...['weapon', 'armor', 'helm'].map(k => this.gearPrice(p, k) ?? 1e9)); list.push(['gear', gear, .8]);
    { if (mine.length < TOWERS_MAX) { const k = ['arrow', 'frost', 'cannon', 'storm'][mine.length]; list.push(['build', TOWERS[k].cost[0], 1.5, k]); } for (const u of mine) if (typeof u.tw.lv === 'number') { const to = u.tw.lv === 3 ? 'ab'[u.id % 2] : u.tw.lv + 1; list.push(['better', towerCost(u.tw.k, to), 1, u.id, to]); } }
    const q = list.filter(e => e[1] < 1e8).sort((a, b) => a[1] / a[2] - b[1] / b[2])[0]; if (!q || p.gold < q[1]) return outfit(this, p, .25); if (q[0] === 'gear') return outfit(this, p); if (q[0] === 'better') return !this.raiseLevel(p, q[3], q[4]); for (const y of [900, 1300, 650, 1700, 1100, 500]) for (const s of [-1, 1]) { const [x, Y] = this.grid.snap(L.x + s * 352, L.town[1] + y); if (!this.raiseTower(p, q[3], x, Y)) return true; } return false;
  }
  // ---- what the page is told ----
  view(p) { return { towers: towerView(this, p), aim: p.aim, lane: p.lane, out: this.crowd(p) }; }
  modeAll() { const m = this.m, W = waveOf(m.wave + 1); return { wave: m.wave, next: Math.max(0, Math.ceil(m.next - this.time)), pay: +(m.pay - this.time).toFixed(1), lives: m.lives, lanes: m.lanes, incomes: m.lanes.map(id => id < 0 ? 0 : Math.round(this.players[id].income)), inLane: m.lanes.map((id, i) => this.list.filter(u => u.key && !u.dead && u.lane === i).length), coming: [W.k, W.n] }; }
  tallyOf(p) { return { sent: p.sent, income: Math.round(p.income), through: p.through ?? 0, leaks: p.leaks ?? 0 }; }
  summary() { return { lives: this.m.lives, wave: this.m.wave }; }
}
