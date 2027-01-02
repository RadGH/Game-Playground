// Computer players with a hero: spend points, pick talents, cast what fits, buy gear, walk where the mode wants them and run home when hurt.
import { TALENTS } from '../growth.js'; import { CLASSES } from '../hero-data.js'; import { POTIONS } from './games.js';
// Which weapon skills suit a class: the first two go to 15 in turn, then the first to the top
const PLAN = { warrior: ['axe', 'sword'], ranger: ['bow', 'axe'], necromancer: ['staff', 'axe'], monk: ['axe', 'hands'], cleric: ['dagger', 'staff'], wizard: ['magic', 'axe'], trader: ['sword', 'axe'] }, BEST = ['vigor', 'blade', 'spark', 'leech', 'stone', 'vision', 'frost', 'thorns', 'giant', 'second'];
export function study(W, p) { // points and talents that wait, spent for a computer player or for somebody who leaves it to the game
  const h = p.h; if (!h) return; const [a, b] = PLAN[h.cls]; let guard = 30; while (h.points > 0 && guard--) { const k = h.skills[a] < 15 ? a : h.skills[b] < 15 ? b : h.skills[a] < 100 ? a : b; if (W.learn(p, k, 1)) break; }
  for (const [L, o] of TALENTS) if (h.level >= L && !Object.keys(o).some(k => h.tal?.includes(k))) W.talent(p, Object.keys(o).find(k => BEST.includes(k)) ?? Object.keys(o)[0]);
}
const SELF = { nova: [3, .6], rage: [3, .8], pact: [5, .8], ray: [3, .8], taunt: [3, .3] };
export function brain(W, p, how) {
  const u = W.heroOf(p), h = p.h; if (!u) return; const T = W.time, hp = u.hp / u.max, mem = p.mind ??= {}, foes = [], mates = []; W.near(u.x, u.y, 950, (o, d) => { if (o === u || o.in) return; if (W.hostile(u.own, o.own) && !o.safe && !(o.traits.unseen && !W.found(u.own, o))) foes.push([o, d]); else if (o.own < 12 && W.ally[u.own][o.own] && !o.bld) mates.push([o, d]); });
  const close = foes.filter(f => f[1] < 420 && !f[0].bld), danger = close.reduce((s, [o]) => s + (o.hero ? 3 : 1), 0), home = Math.hypot(u.x - p.home[0], u.y - p.home[1]), sure = () => W.rnd() < how.skill;
  const bag = k => h.bag.findIndex(s => s?.k.includes(k)); if (hp < .4 && close.length && sure()) { const i = bag('healing-potion'); if (i >= 0) W.use(p, i); } if (u.maxMana > 30 && u.mana < u.maxMana * .2 && close.length && sure()) { const i = bag('mana-potion'); if (i >= 0) W.use(p, i); }
  const S = k => { const s = W.spell(p, k); return s && s.kind !== 'passive' && !((h.cd[k] ?? 0) > T) && u.mana >= s.cost ? s : null; };
  if (mem.flee ? hp < .85 && home > 420 || hp < .75 : hp < how.flee + (danger > 6 ? .12 : 0)) { if (!mem.flee && S('wind')) W.cast(p, 'wind', {}); if (hp < .5 && S('mend')) W.cast(p, 'mend', {}); mem.flee = true; if (home > 300) { if (u.order?.t !== 'move' || u.order.x !== p.home[0]) W.give(u, { t: 'move', x: p.home[0], y: p.home[1], near: 120 }); } return; } mem.flee = false;
  // ---- spells ----
  if (!u.order || u.order.t !== 'cast') for (const key of [...Object.keys(CLASSES[h.cls].spells), 'rain', 'shield', 'arrows']) {
    const s = S(key); if (!s || !sure()) continue; if (s.kind === 'toggle') { const want = u.maxMana > 40 && u.mana > u.maxMana * (h.on[key] ? .15 : .4) && foes.length > 0; if (!!h.on[key] !== want) W.cast(p, key, {}); continue; }
    if (key === 'servants') { if (!W.list.some(o => o.own === p.id && o.servant && !o.dead)) { W.cast(p, key, {}); break; } continue; } if (key === 'heal' || key === 'rush') { const t = [[u, 0], ...mates].filter(([o]) => o.hp < o.max * .6 && (o.hero || u.mana > u.maxMana * .6)).sort((a, b) => a[0].hp / a[0].max - b[0].hp / b[0].max)[0]; if (t) { W.cast(p, key, { id: t[0].id }); break; } continue; }
    if (key === 'orbs') { if (close.length && !h.orbs) W.cast(p, key, {}); continue; } if (key === 'mend') { if (hp < .45) W.cast(p, key, {}); continue; } if (key === 'strength') { const t = mates.find(([o]) => o.servant && o.own === p.id && o.target && !o.buffs?.strength); if (t) { W.cast(p, key, { id: t[0].id }); break; } continue; } if (key === 'wind' || key === 'vision') continue;
    if (SELF[key]) { const [n, f] = SELF[key], r = (s.r ?? 350) * f; if (foes.filter(([o, d]) => d < r && !o.bld).reduce((a, [o]) => a + (o.hero ? 2 : 1), 0) >= n) { W.cast(p, key, {}); break; } continue; }
    if (s.kind === 'unit') { const t = foes.filter(([o, d]) => !o.bld && d < (s.range ?? 600) + 60).sort((a, b) => (b[0].hero ? 1e5 : 0) + b[0].max - (a[0].hero ? 1e5 : 0) - a[0].max)[0]; if (t && (t[0].hero || t[0].max > u.max * .5 || close.length > 3)) { W.cast(p, key, { id: t[0].id }); break; } continue; }
    if (s.kind === 'place') { let best = null, most = 2; for (const [o, d] of foes) { if (o.bld || d > 640) continue; let n = 0; for (const [q] of foes) if (!q.bld && Math.hypot(q.x - o.x, q.y - o.y) < (s.r ?? 250)) n += q.hero ? 2 : 1; if (n > most) { most = n; best = o; } } if (best) { W.cast(p, key, { x: best.x, y: best.y }); break; } }
  }
  if (u.order?.t === 'cast') return;
  // ---- where to be: the mode leaves p.post = [x, y, how far he may stray]; foes on the way are fought ----
  const post = p.post; if (!post) return; const [x, y, stray = 500] = post, far = Math.hypot(u.x - x, u.y - y), t = foes.filter(([o]) => Math.hypot(o.x - x, o.y - y) < stray + 300).sort((a, b) => a[1] - b[1])[0]; if (t && u.range > 128 && hp < .8) { const n = close.filter(([o, d]) => d < 150 && !o.fly)[0]; if (n && !(mem.back > T) && sure()) { mem.back = T + 1.6; const a = Math.atan2(u.y - n[0].y, u.x - n[0].x), X = u.x + Math.cos(a) * 190, Y = u.y + Math.sin(a) * 190; if (W.grid.walkable(X, Y)) { W.give(u, { t: 'move', x: X, y: Y }); return; } } }
  if (u.target && W.units.get(u.target) && far < stray + 500) return; if (far > 130 && (!u.order || u.order.x !== x || u.order.y !== y)) W.give(u, { t: 'attack-move', x, y, near: 100 });
}
// What a computer player buys for the hero. `share`: how much of the purse may go there. True when something was bought
export function outfit(W, p, share = 1) { if (!p.h) return false; const l = ['weapon', 'armor', 'helm'].map(k => [k, W.gearPrice(p, k)]).filter(e => e[1]).sort((a, b) => a[1] - b[1])[0]; if (l && l[1] <= p.gold * share) return !W.buyGear(p, l[0]); if (p.gold > 200 && !p.h.bag.some(s => s?.k.includes('healing-potion'))) return !W.buyPotion(p, 'healing-potion') || !!POTIONS.none; return false; }
