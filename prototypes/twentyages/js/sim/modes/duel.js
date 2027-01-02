// Tower Duel: the rules. Everybody builds on a field of their own and sends creatures into the next one; the last with lives left wins.
import { TowerWorld, towerView } from './towers.js'; import { CREEPS } from './towers-data.js'; import { BITE, BOUNTY, FIRST, FULL, LATE, PAYDAY, SENDS, START, UPS, WAGE, sendHp } from './duel-data.js'; import { towerBrain } from './towers-bot.js';
export class TowerDuel extends TowerWorld {
  onRoad() { return false; }
  begin() {
    const m = this.m, F = this.site.fields; Object.assign(m, { wave: 0, pay: PAYDAY, line: [], ways: [], ring: [] }); for (const p of [...this.folk].sort((a, b) => a.team - b.team)) { const i = m.ring.push(p.id) - 1, f = F[i]; p.field = i; p.home = f.end; p.gold = START; p.income = WAGE; p.lives = +this.game.lives; p.sent = 0; p.sentGold = 0; m.goals['f-' + i] = [f.end]; m.ways.push({ key: 'f-' + i, from: [f.gate] }); const t = this.raiseBuilding('village-hall', p.id, f.end[0], f.end[1] - 190, { safe: true }); t.town = i; }
  }
  next(i) { const r = this.m.ring, n = r.length; for (let k = 1; k < n; k++) { const j = (i + k) % n; if (!this.players[r[j]].out) return j; } return -1; }
  // ---- buying ----
  act(p, k, c) { if (k === 'send') return this.send(p, String(c.v), c.n === 5 ? 5 : 1); if (k === 'up') { const v = String(c.v), U = Object.hasOwn(UPS, v) ? UPS[v] : null, n = p.up[v] ?? 0; if (!U) return 'No such thing'; if (n >= U.max) return 'That is as good as it gets'; const why = this.take(p, U.cost(n + 1)); if (!why) { p.up[v] = n + 1; p.sentGold += U.cost(n + 1); p.upGold = (p.upGold ?? 0) + U.cost(n + 1); } return why; } return this.towerAct(p, k, c) ?? ''; }
  mayBuild(p, x, y) { const [x0, y0, x1, y1] = this.site.fields[p.field].box; return x < x0 || x > x1 || y < y0 || y > y1 ? 'Only on your own field' : ''; }
  crowd(p) { return this.list.filter(u => u.key && !u.dead && u.by === p.id).length + this.m.line.filter(q => q.by === p.id).length; }
  send(p, k, n) {
    const S = Object.hasOwn(SENDS, k) ? SENDS[k] : null; if (!S) return 'No such creature'; if (this.time < S.at * 60) return `Ready in ${Math.ceil(S.at - this.time / 60)} min`; const to = this.next(p.field); if (to < 0) return ''; let full = this.crowd(p), done = 0; for (let i = 0; i < n; i++) { if (full + S.n > FULL) return done ? '' : `${FULL} of yours are out there already`; const why = this.take(p, S.cost); if (why) return done ? '' : why; for (let j = 0; j < S.n; j++) this.queue(k, to, p.id, this.hpOf(p, k)); full += S.n; p.income = +(p.income + S.inc).toFixed(1); p.sent += S.n; p.sentGold += S.cost; done++; } return '';
  }
  hpOf(p, k) { return sendHp(k) * (1 + .12 * (p.up.hides ?? 0)) * this.haste ** Math.max(0, this.time / 60 - LATE); }
  get haste() { return { 2: 1.2, 3: 1.18 }[this.m.ring.length] ?? 1.16; }   // creatures get tougher every minute, quicker with few players, or a match would never end
  get bite() { return 1 + Math.floor(Math.max(0, this.time / 60 - BITE) / 3); }   // from then on every creature takes more lives
  queue(k, to, by, hp, at = .5, left = 1) { const last = this.m.line.filter(q => q.to === to).at(-1); this.m.line.push({ at: Math.max(this.time + at, FIRST, (last?.at ?? 0) + .28), k, to, by, hp, left }); }
  // ---- creatures ----
  come(q) { let to = q.to; if (this.players[this.m.ring[to]].out) to = this.next(to); const p = this.players[q.by]; if (to < 0 || this.m.ring[to] === q.by) return; const S = SENDS[q.k], f = this.site.fields[to], u = this.creep(q.k, { x: f.gate[0], y: f.gate[1] }, 'f-' + to, q.hp / CREEPS[q.k].hp, { worth: Math.max(1, Math.round(S.cost / S.n * BOUNTY)), wide: 130, lane: to, by: q.by, speed: .05 * (p.up.boots ?? 0) }); u.lv = S.lives; u.full = q.hp; u.hp = Math.max(1, u.max * q.left); }
  leak(u) {
    const r = this.m.ring, p = this.players[r[u.lane]], by = this.players[u.by], n = Math.min(p.lives, (u.lv ?? 1) * this.bite); if (this.over || p.out) return; p.lives -= n; p.leaks = (p.leaks ?? 0) + n; if (by && !by.out && by !== p) { by.lives += n; by.took = (by.took ?? 0) + n; } this.emit('leak', { x: Math.round(u.x), y: Math.round(u.y), n, own: p.id, by: u.by }); if (u.full && u.hp > 1) { const to = this.next(u.lane); if (to >= 0 && r[to] !== u.by) this.queue(u.type, to, u.by, u.full, 1.2, u.hp / u.max); } if (!p.lives) this.dropOut(p);
  }
  dropOut(p) {
    p.out = true; this.emit('fell', { p: p.id }); this.tell(null, `${p.name} has no lives left`, 'warn'); for (const u of [...this.list]) if (!u.dead && (u.tw && u.own === p.id || u.key === 'f-' + p.field)) this.remove(u); const live = this.folk.filter(q => !q.out); if (live.length === 1) this.win(live[0].team, 'Nobody else has lives left', 'You have no lives left'); else if (!live.some(q => !q.bot)) this.win([...live].sort((a, b) => b.lives - a.lives)[0].team, 'Most lives when the last person was out', 'You have no lives left');
  }
  enemyDied(t, by) { if (t.key) { const p = this.players[this.m.ring[t.lane]]; if (p && !p.out) this.pay(p, t.worth ?? 0, t); } this.fellTo(t, by); }
  creepFell() {}
  rules() {
    const T = this.time, m = this.m; if (m.line.length) { const now = m.line.filter(q => q.at <= T); if (now.length) { m.line = m.line.filter(q => q.at > T); for (const q of now) this.come(q); } } m.wave = Math.floor(T / 34);
    if (T >= m.pay) { m.pay += PAYDAY; for (const p of this.folk) if (!p.out) this.pay(p, p.income, null, false); this.emit('payday', {}); } if (this.bite > (m.bite ?? 1)) { m.bite = this.bite; this.tell(null, `From now on every creature takes ${m.bite} times as many lives`, 'warn'); }
  }
  // ---- computer players ----
  think(p) {
    const T = this.time, f = this.site.fields[p.field], here = this.list.filter(u => u.lane === p.field && u.key && !u.dead), lost = (p.leaks ?? 0) - (p.leakSeen ?? 0), all = p.sentGold + (p.held ?? 0) + 1; if (T > (p.leakAt ?? 0)) { p.leakSeen = p.leaks ?? 0; p.leakAt = T + 30; } const deep = here.some(u => u.y < f.mid[1]) ? .12 : 0, fear = Math.min(.4, lost * .1) + deep, share = Math.max(.12, { easy: .3, normal: .46, hard: .54 }[p.bot] + Math.min(.12, T / 9000) - fear), prev = this.players[this.m.ring[(p.field + this.m.ring.length - 1) % this.m.ring.length]], air = T > 210 || here.some(u => u.fly) && !!prev;
    if (T > 25 && (p.sentGold / all <= share || p.gold > 300 + p.income * 2.5)) { if (this.sendBuy(p)) return; if (p.gold < 500 + T * 2) return; } const was = p.spent; towerBrain(this, p, { box: f.box, soon: air }); p.held = (p.held ?? 0) + Math.max(0, p.spent - was);
  }
  sendBuy(p) {
    const T = this.time; if (T < (p.sendAt ?? 0)) return false; p.sendAt = T + { easy: 6, normal: 2.5, hard: 1.2 }[p.bot]; const up = Object.keys(UPS).filter(k => (p.up[k] ?? 0) < UPS[k].max).map(k => [k, UPS[k].cost((p.up[k] ?? 0) + 1)]).sort((a, b) => a[1] - b[1])[0]; if (up && (p.upGold ?? 0) + up[1] < p.sentGold * .22 && p.gold >= up[1]) { this.act(p, 'up', { v: up[0] }); return true; }
    const l = Object.entries(SENDS).filter(([, s]) => T >= s.at * 60), best = l.slice(-4).filter(([, s]) => s.cost <= p.gold); if (!best.length) { const c = l.filter(([, s]) => s.cost <= p.gold && s.cost > p.income * .4).at(-1); return c ? !this.send(p, c[0], 1) : false; } const k = best[this.int(0, best.length - 1)][0]; return !this.send(p, k, p.gold > SENDS[k].cost * 6 ? 5 : 1);
  }
  // ---- what the page is told ----
  view(p) { return { towers: towerView(this, p), field: p.field, out: this.crowd(p), to: p.out ? -1 : this.m.ring[this.next(p.field)] ?? -1 }; }
  modeAll() { const m = this.m; return { ring: m.ring, lives: m.ring.map(id => this.players[id].lives), incomes: m.ring.map(id => Math.round(this.players[id].income)), here: m.ring.map((_, i) => this.list.filter(u => u.key && !u.dead && u.lane === i).length), pay: +(m.pay - this.time).toFixed(1), bite: this.bite, biteIn: Math.round((BITE + 3 * this.bite) * 60 - this.time) }; }
  tallyOf(p) { return { lives: p.lives, sent: p.sent, income: Math.round(p.income), took: p.took ?? 0, built: p.built ?? 0 }; }
  summary() { return {}; }
}
