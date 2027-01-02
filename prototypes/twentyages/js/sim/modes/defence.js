// Tower Defence: everybody builds against the same waves. Rules; the numbers are in defence-data.js and towers-data.js.
import { TowerWorld, towerView } from './towers.js'; import { CREEPS, waveGold, waveHp, waveKind } from './towers-data.js'; import { FIRST, GAP, LEVEL, LIVES, START } from './defence-data.js'; import { towerBrain } from './towers-bot.js';
export class TowerDefence extends TowerWorld {
  begin() {
    const S = this.site, m = this.m; Object.assign(m, { wave: 0, next: FIRST, lives: LIVES, line: [], ways: [], last: this.game.waves === 'endless' ? 0 : +this.game.waves, lost: 0 }); const pre = S.kind === 'road' ? 'r:' : 'way-'; S.ways.forEach((w, i) => { const key = pre + i; m.goals[key] = [w.at(-1)]; m.ways.push({ key, from: [w[0]] }); });
    for (const p of this.folk) { p.gold = START[S.kind]; p.home = S.keep; } const k = this.raiseBuilding('steel-town-hall', 15, S.keep[0], S.keep[1] - (S.kind === 'road' ? 170 : 130), { safe: true }); m.keep = k.id;
  }
  act(p, k, c) { if (k === 'call') return this.callWave(p); return this.towerAct(p, k, c) ?? ''; }
  mayBuild(p, x, y) { const d = Math.hypot(x - this.site.ways[0][0][0], y - this.site.ways[0][0][1]); return d < 260 ? 'Too close to their gate' : ''; }
  callWave(p) { const m = this.m, left = m.next - this.time; if (!(left > 1) || m.last && m.wave >= m.last) return 'The next wave is on its way'; if (m.line.length) return 'This wave is still coming out'; const n = Math.round(left * (1 + m.wave * .12)); m.next = this.time; for (const q of this.folk) this.pay(q, n, null, false); this.tell(null, `${p.name} called the next wave early: ${n} gold for everyone`, 'good'); return ''; }
  hpOf(n) { return waveHp(n) * (1 + .76 * (this.folk.length - 1)) * (LEVEL[this.game.danger] ?? 1) * (this.site.ways.length > 1 ? .62 : 1) * (this.site.kind === 'field' ? .62 + .035 * Math.min(30, n) : 1) * (n > 30 ? 1.05 ** (n - 30) : 1); }
  nextWave() {
    const m = this.m, n = ++m.wave, kind = waveKind(n, m.last), C = CREEPS[kind], flying = C.fly; m.next = this.time + GAP; const gold = waveGold(n), each = Math.max(1, Math.round(gold / C.n)), gap = C.gap ?? .85; for (let i = 0; i < C.n; i++) m.line.push({ at: this.time + .3 + i * gap, k: kind, way: i % m.ways.length, hp: this.hpOf(n), worth: C.boss ? gold * 2 : each });
    if (C.boss) for (let i = 0; i < 8; i++) m.line.push({ at: this.time + 3 + i, k: flying ? 'dragon-whelp' : 'beetle', way: i % m.ways.length, hp: this.hpOf(n) * .6, worth: Math.round(gold / 16) }); m.line.sort((a, b) => a.at - b.at); this.emit('wave', { n, k: kind, boss: C.boss ? 1 : undefined }); this.tell(null, C.boss ? `Wave ${n}: ${C.name}` : `Wave ${n}: ${C.name}. ${C.what}`, C.boss || flying ? 'warn' : 'info');
  }
  rules() {
    const T = this.time, m = this.m; while (m.line.length && m.line[0].at <= T) { const q = m.line.shift(), w = m.ways[q.way], [x, y] = w.from[0]; this.creep(q.k, { x, y }, w.key, q.hp, { worth: q.worth, wide: 40 }); } if (this.tickN % 5) return;
    const left = m.line.length || this.list.some(u => u.key && !u.dead); if (m.last && m.wave >= m.last) { if (!left) this.win(0, `All ${m.last} waves are stopped`, ''); return; } if (!left && m.wave && m.next - T > 6) { if (!m.paid || m.paid !== m.wave) { m.paid = m.wave; const n = 10 + 4 * m.wave; for (const p of this.folk) this.pay(p, n, null, false); } m.next = T + 6; } if (T >= m.next) this.nextWave();
  }
  enemyDied(t, by) { if (t.worth) for (const p of this.folk) this.pay(p, t.worth, p === this.players[by?.own] ? t : null, p === this.players[by?.own]); this.fellTo(t, by); }
  leak(u) { const m = this.m, n = CREEPS[u.type].boss ?? 1; if (this.over) return; m.lives = Math.max(0, m.lives - n); m.lost += n; this.emit('leak', { x: Math.round(u.x), y: Math.round(u.y), n }); if (!m.lives) this.finish({ win: false, winners: [], team: -1, reason: `The keep fell in wave ${m.wave}` }); }
  think(p) { towerBrain(this, p); }
  view(p) { return { towers: towerView(this, p) }; }
  modeAll() { const m = this.m, n = m.wave + 1; return { wave: m.wave, of: m.last || undefined, next: m.last && m.wave >= m.last ? -1 : Math.max(0, Math.ceil(m.next - this.time)), lives: m.lives, left: m.line.length + this.list.filter(u => u.key && !u.dead).length, coming: m.last && n > m.last ? [] : [0, 1, 2].map(i => n + i).filter(k => !m.last || k <= m.last).map(k => [k, waveKind(k, m.last), Math.round(this.hpOf(k) * CREEPS[waveKind(k, m.last)].hp)]), gates: this.site.ways.map(w => w[0]) }; }
  tallyOf(p) { return { built: p.built ?? 0 }; }
  summary() { return { wave: this.m.wave, of: this.m.last || undefined, lives: this.m.lives }; }
}
