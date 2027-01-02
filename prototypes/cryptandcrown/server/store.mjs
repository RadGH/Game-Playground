// Heroes live here: one file per owner (an account, or this browser's token), all their heroes and the shared stash.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, unlinkSync } from 'node:fs'; import { join } from 'node:path'; import { createHash } from 'node:crypto'; import { STASH } from '../js/sim/hero.js';
export const MAX = 20;
export class Store {
  constructor(dir, log = () => {}) { this.dir = dir; this.log = log; this.open = new Map(); mkdirSync(dir, { recursive: true }); }
  key(o) { return o.user ? 'u-' + String(o.user).replace(/[^A-Za-z0-9_-]/g, '') : 'g-' + createHash('sha256').update('cryptandcrown:' + o.token).digest('hex').slice(0, 40); }
  file(k) { return join(this.dir, k + '.json'); }
  get(k) { let a = this.open.get(k); if (!a) { a = { k, heroes: [], stash: Array(STASH).fill(null) }; const f = this.file(k); if (existsSync(f)) try { Object.assign(a, JSON.parse(readFileSync(f, 'utf8'))); } catch (e) { const bad = f + '.bad-' + Date.now(); renameSync(f, bad); this.log('unreadable hero file kept as', bad, e.message); } a.k = k; a.busy = new Set(); a.users = 0; this.open.set(k, a); } return a; }
  save(a) { const t = this.file(a.k) + '.new'; writeFileSync(t, JSON.stringify({ heroes: a.heroes, stash: a.stash, finds: a.finds, saved: Date.now() })); renameSync(t, this.file(a.k)); a.dirty = false; }
  // Heroes made before signing in move over to the account
  adopt(from, to) { const g = this.get(from), a = this.get(to); if (!g.heroes.length || g.busy.size) return 0; const n = Math.min(g.heroes.length, MAX - a.heroes.length), l = g.heroes.splice(0, n); a.heroes.push(...l); for (const it of g.stash) if (it) { const i = a.stash.indexOf(null); if (i < 0) break; a.stash[i] = it; } a.finds = { ...g.finds, ...a.finds }; this.save(a); if (!g.heroes.length) { g.stash = Array(STASH).fill(null); if (existsSync(this.file(from))) unlinkSync(this.file(from)); } else this.save(g); return n; }
  let(k) { const a = this.open.get(k); if (a && !a.users && !a.busy.size) { if (a.dirty) this.save(a); this.open.delete(k); } }
  all() { for (const a of this.open.values()) if (a.dirty || a.busy.size) this.save(a); }
}
export const brief = h => ({ id: h.id, cls: h.cls, name: h.name, level: h.level, at: h.at, time: Math.round(h.time), kills: h.kills, tier: h.tier, gear: h.gear, hide: h.hide, ways: h.ways, quests: h.quests });
