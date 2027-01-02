// Party Games: who plays what when, the two moves everybody has, and the points. The games themselves are in party-games.js.
import { ModeWorld } from './base.js'; import { AFTER, DASH, FIRST, HALF, LIST, PRIZE, PUSH, READY, SEATS, SPEED, lookOf } from './party-data.js'; import { PLAY } from './party-games.js';
const LAST = Object.keys(LIST).filter(k => LIST[k].kind === 'last');
export class PartyGames extends ModeWorld {
  begin() {
    const m = this.m, K = Object.keys(LIST).filter(k => this.folk.length >= (LIST[k].from ?? 2)); for (let i = K.length - 1; i > 0; i--) { const j = this.int(0, i); [K[i], K[j]] = [K[j], K[i]]; } Object.assign(m, { order: K.slice(0, +this.game.games), n: 0, s: null, last: null, extra: 0, stop: false });
    for (const p of this.folk) { Object.assign(p, { look: p.heroClass ?? 'warrior', heroClass: undefined, points: 0, firsts: 0, mark: 0, live: true, cd: {}, unit: 0 }); this.dress(p, lookOf(p.look), 0, 0); if (!p.bot) this.emit('launched', { id: p.unit, x: 0, y: 0 }, p.id); } this.getReady(m.order[0], FIRST);
  }
  // ---- the figures ----
  body(p) { return this.units.get(p.unit); }
  live() { return this.folk.filter(p => p.live); }
  dress(p, type, x, y) { const old = this.units.get(p.unit); if (old?.type === type) return old; const at = old ? [old.x, old.y] : [x, y]; if (old) this.remove(old); const u = this.spawn(type, p.id, ...at, { led: true, big: type === 'party-wolf' ? 3 : 1.45, safe: true, safeTill: 1e9 }); u.face = old?.face ?? 0; p.unit = u.id; return u; }
  putAt(u, x, y) { u.x = x; u.y = y; u.route = null; u.flung = undefined; u.vx = u.vy = 0; this.give(u, null); }
  fleet(u, k) { if (u) u.speed = (u.d.speed ?? SPEED) * k; }   // quicker or as before
  walk(u, x, y) { const o = u.order; if (o?.t === 'move' && Math.hypot(o.x - x, o.y - y) < 24) return; this.give(u, { t: 'move', x: Math.round(x), y: Math.round(y) }); }
  knockOut(p) { if (!p.live) return; p.live = false; p.mark = +(this.time - this.m.from).toFixed(1); const u = this.body(p); this.emit('dropped', { on: p.id, x: Math.round(u.x), y: Math.round(u.y), left: this.live().length }); this.seat(p); }
  seat(p) { const u = this.body(p), a = p.id / 12 * 6.283 - 1.2; this.fleet(u, 1); this.putAt(u, Math.cos(a) * SEATS, Math.sin(a) * SEATS); u.face = a + Math.PI; }
  // ---- the two moves ----
  act(p, k, c) {
    const T = this.time, u = this.body(p), D = k === 'dash' ? DASH : k === 'push' ? PUSH : null; if (!D) return ''; if (this.m.phase !== 'play') return 'Wait for the start'; if (!p.live) return 'You are out of this game'; if ((p.cd[k] ?? 0) > T) return `Ready in ${Math.ceil(p.cd[k] - T)} s`; p.cd[k] = T + D.cd;
    if (k === 'dash') { const at = p.bot && c.at, to = at ? { x: at[0], y: at[1] } : u.order?.t === 'move' ? u.order : null, a = to && Math.hypot(to.x - u.x, to.y - u.y) > 20 ? Math.atan2(to.y - u.y, to.x - u.x) : u.face; u.flung = { vx: Math.cos(a) * D.v, vy: Math.sin(a) * D.v, till: T + D.s, hop: true }; u.face = a; this.emit('hop', { id: u.id, x: Math.round(u.x), y: Math.round(u.y) }); return ''; }
    for (const q of this.live()) { const o = this.body(q), d = Math.hypot(o.x - u.x, o.y - u.y); if (q === p || d > D.r) continue; const a = d > 1 ? Math.atan2(o.y - u.y, o.x - u.x) : this.rnd() * 6.283; o.flung = { vx: Math.cos(a) * D.v, vy: Math.sin(a) * D.v, till: T + D.s }; } this.emit('pushed', { id: u.id, x: Math.round(u.x), y: Math.round(u.y), r: D.r }); return '';
  }
  // ---- one game after another ----
  getReady(k, wait) {
    const m = this.m, L = this.live(), from = PLAY[k].from; Object.assign(m, { g: k, phase: 'ready', next: this.time + wait, s: PLAY[k].start(this), stop: false }); L.forEach((p, i) => { const a = i / L.length * 6.283 + .4, [x, y] = from ? from(this, i, L.length) : [Math.cos(a) * 560, Math.sin(a) * 560], u = this.dress(p, lookOf(p.look)); this.fleet(u, 1); this.putAt(u, Math.round(x), Math.round(y)); u.face = from ? Math.PI / 2 : a + Math.PI; p.post = [Math.round(x), Math.round(y)]; p.mark = p.was = 0; p.at = this.time; p.cd = {}; p.wait = 0; p.first = false; p.pad = undefined; }); this.emit('getready', { g: k, n: m.n + 1 });
  }
  closeGame() {
    const m = this.m, G = LIST[m.g], t = this.time - m.from, l = this.folk.filter(p => m.tied ? m.tied.includes(p.id) : true); if (G.kind === 'last') for (const p of l) if (p.live) p.mark = +(t + 1).toFixed(1); PLAY[m.g].stop?.(this, m.s); const worth = p => G.kind === 'most' ? p.mark * 1e4 - p.at : p.mark;
    m.last = l.map(p => { const at = 1 + l.filter(q => worth(q) > worth(p)).length, v = m.tied || G.kind === 'most' && !p.mark ? 0 : PRIZE[at - 1] ?? 0; p.points += v; p.got += v; if (at === 1 && v) p.firsts++; return [p.id, at, v, G.kind === 'most' ? p.mark : 0]; }).sort((a, b) => a[1] - b[1]); m.phase = 'after'; m.next = this.time + AFTER; this.emit('closed', { g: m.g, l: m.last }); for (const p of l) if (p.live) this.give(this.body(p), null);
  }
  goOn() {
    const m = this.m; m.n++; if (m.n < m.order.length) { for (const p of this.folk) p.live = true; this.getReady(m.order[m.n], READY); return; }
    let top; if (m.tied) top = this.folk.filter(p => m.last.some(r => r[0] === p.id && r[1] === 1)); else { const best = Math.max(...this.folk.map(p => p.points)); top = this.folk.filter(p => p.points === best); } if (top.length > 1 && m.extra < 3) { m.extra++; m.tied = top.map(p => p.id); for (const p of this.folk) { p.live = top.includes(p); if (!p.live) this.seat(p); } const k = LAST[this.int(0, LAST.length - 1)]; m.order.push(k); this.getReady(k, READY); this.tell(null, `${top.map(p => p.name).join(' and ')} have the same points. One more game decides`, 'info'); return; }
    top.sort((a, b) => b.firsts - a.firsts || a.id - b.id); const p = top[0]; this.win(p.team, `${p.bot ? p.name : 'You'} ${p.bot ? 'wins' : 'win'} with ${p.points} points`, `${p.name} wins with ${p.points} points`);
  }
  rules() {
    const m = this.m, T = this.time; if (m.phase === 'ready') { for (const p of this.live()) { const u = this.body(p), [x, y] = p.post; if (Math.hypot(u.x - x, u.y - y) > 8) this.putAt(u, x, y); } if (T >= m.next) { m.phase = 'play'; m.from = T; this.emit('begin', { g: m.g, t: T }); } return; } if (m.phase === 'after') { if (T >= m.next) this.goOn(); return; }
    for (const p of this.folk) { const u = this.body(p); if (!p.live) { if (u.order) this.give(u, null); continue; } const f = u.flung; if (f) { if (T > f.till + .01) u.flung = undefined; else { u.x += f.vx * .1; u.y += f.vy * .1; u.route = null; } } u.x = Math.max(-HALF, Math.min(HALF, u.x)); u.y = Math.max(-HALF, Math.min(HALF, u.y)); }
    for (const p of this.folk) if (p.bot) this.handsOf(p);
    const t = T - m.from, G = LIST[m.g]; PLAY[m.g].play(this, m.s, t); for (const p of this.folk) if (p.mark !== p.was) { p.was = p.mark; p.at = T; } if (t >= G.time || m.stop || G.kind === 'last' && this.live().length <= 1) this.closeGame();
  }
  slamFx(e) { this.emit('fx', e); }
// Short games want quick hands: computer players look around every 0.6, 0.4 or 0.3 seconds; how late they notice things is in party-games.js
  handsOf(p) { const k = { easy: 0, normal: 1, hard: 2 }[p.bot], u = this.body(p); if (p.live && u && !u.flung && (this.tickN + p.id * 3) % [6, 4, 3][k] === 0) PLAY[this.m.g].think(this, this.m.s, p, u, k); }
  // ---- what the page is told ----
  view(p) {
    const m = this.m, T = this.time, s = m.s, left = k => Math.max(0, Math.ceil((p.cd[k] ?? 0) - T)) || undefined, L = { stones: {}, coins: {}, bomb: { bombs: s.bombs }, hill: { at: s.at, then: s.then, r: s.r }, floor: { gone: s.gone }, rocks: { rows: s.rows }, colours: { pads: s.pads, call: s.call, down: !!s.down }, wolves: { wolves: s.wolves } }[m.g];
    return { unit: p.unit, g: m.g, n: m.n + 1, of: m.order.length, extra: m.extra || undefined, phase: m.phase, next: m.phase === 'play' ? Math.max(0, Math.ceil(LIST[m.g].time - (T - m.from))) : Math.max(0, Math.ceil(m.next - T)), from: m.from, live: p.live, points: p.points, dash: left('dash'), push: left('push'), rows: this.folk.map(q => [q.id, q.points, LIST[m.g].kind === 'most' ? q.mark : 0, q.live ? 1 : 0]), last: m.phase === 'after' ? m.last : undefined, s: L };
  }
  modeAll() { return { n: this.m.n + 1 }; }
  tallyOf(p) { return { points: p.points, firsts: p.firsts }; }
  summary() { return { games: this.m.n }; }
}
