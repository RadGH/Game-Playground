// What each player can see: one byte per ground tile. 0 never seen, 1 seen before, 2 in sight now.
// People don't see up onto higher ground; anything that flies does.
import { ENEMY } from './world.js'; import { nightAt } from './rules.js';
const CHOOSE = 70;   // seconds in which an empire sees the whole land, to choose where to settle
export class Vision {
  constructor(world) { this.w = world; this.n = world.grid.tw - 1; this.own = new Map(); this.seen = new Map(); this.version = 0; }
  night() { return nightAt(this.w.time); }
  update() {
    const W = this.w, n = this.n, g = W.grid, night = this.night(), fog = W.skyNow?.kind === 'fog' ? Math.max(.35, 1 - .3 * W.skyNow.f) : 1; for (const p of W.players) if (p.active) { let m = this.own.get(p.id); if (!m) { this.own.set(p.id, m = new Uint8Array(n * n)); this.seen.set(p.id, new Uint8Array(n * n)); } else m.fill(0); }
    for (const u of W.list) { const m = !u.dead && !u.in && this.own.get(u.own); if (!m) continue; const r = Math.max(200, ((night ? u.d.nightSight ?? u.d.sight : u.d.sight) || 400) + (u.moreSight ?? 0)) * fog / 128, cx = (u.x - g.ox) / 128, cy = (u.y - g.oy) / 128, lv = u.fly ? 99 : g.level(u.x, u.y) + (u.bld && u.d.weapon ? 1 : 0), a = Math.max(0, Math.floor(cx - r)), b = Math.min(n - 1, Math.floor(cx + r)), c = Math.max(0, Math.floor(cy - r)), d = Math.min(n - 1, Math.floor(cy + r)), rr = r * r, L = g.layersOf, tw = g.tw;
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const dx = i + .5 - cx, dy = j + .5 - cy; if (dx * dx + dy * dy > rr) continue; const k = j * tw + i; if (Math.min(L[k], L[k + 1], L[k + tw], L[k + tw + 1]) <= lv) m[j * n + i] = 1; } }
    for (const e of W.eyes ?? []) { const m = this.own.get(e.own); if (m) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i + .5) * 128 + g.ox - e.x, (j + .5) * 128 + g.oy - e.y) < e.r) m[j * n + i] = 1; }
    for (const [id, s] of this.seen) { if (W.rule.reveal) { s.fill(2); continue; } if (W.time < CHOOSE && W.players[id].role === 'empire') { s.fill(2); (this.lit ??= new Set()).add(id); continue; } if (this.lit?.delete(id)) s.fill(0); const see = [...this.own].filter(([o]) => W.shares(id, o)).map(e => e[1]); for (let k = 0; k < s.length; k++) { let v = 0; for (const m of see) if (m[k]) { v = 1; break; } s[k] = v ? 2 : s[k] ? 1 : 0; } } this.version++;
  }
  at(p, x, y) { const g = this.w.grid, i = Math.floor((x - g.ox) / 128), j = Math.floor((y - g.oy) / 128); return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.seen.get(p)?.[j * this.n + i] ?? 0; }
  sees(p, u) { if (u.in && u.own !== p) return false; if (u.own === p || this.w.shares(p, u.own)) return !u.traits.unseen || this.w.shares(p, u.own); if (u.traits.unseen && !this.w.found(p, u)) return false; return this.at(p, u.x, u.y) === 2; }
}
export { ENEMY };
