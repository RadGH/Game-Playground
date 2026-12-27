// Mine Town: the town's side of the sim. The yard's stock, the trader's orders, selling, the works (kiln, smelter,
// workshop...), projects that put buildings on the surface and unlock things, and the outfitter's upgrades.
import { G } from './defs.js';

export function installTown(K) {
  const { S, D, T } = K, ev = K.ev, TD = D.town;
  // which era a project belongs to: one more than the era gates listed before it
  let eraNow = 1; const eraOf = {};
  for (const p of TD.projects) { eraOf[p.key] = eraNow; if (p.era) eraNow = p.era; }
  K.eraOf = eraOf;

  K.newTown = () => {
    const stock = {}; for (const g of D.goods) stock[g.key] = 0;
    S.town = { coins: TD.start.coins, stock, built: {}, orders: [], wait: [], off: {}, job: {}, rot: {}, upg: {}, auto: {}, known: {}, filled: 0, earned: 0, nextOrder: 1, ended: false, waterPart: 0, sold: 0 };
    for (const k of TD.start.built) S.town.built[k] = 1;
    // the first three orders are small and for what lies just under the yard, so the first sale comes quickly
    const first = [['clay', 4], ['coal', 4], ['copper', 4]];
    for (let i = 0; i < TD.orders.slots; i++) { const f = first[i]; S.town.orders[i] = f ? { id: S.town.nextOrder++, good: f[0], n: f[1], reward: Math.round(f[1] * D.good[f[0]].price * TD.orders.bonus * T.priceMult) } : makeOrder(i); S.town.wait[i] = 0; }
  };
  const t = () => S.town;
  K.era = () => { let e = 1; for (const p of TD.projects) if (p.era && t().built[p.key]) e = Math.max(e, p.era); return e; };
  K.townLevel = () => TD.projects.reduce((n, p) => n + (p.town && t().built[p.key] ? 1 : 0), 0);
  K.orderSize = () => { const b = t().built; return 1 + 0.25 * ['cottages', 'terraces', 'streetlamps', 'clocktower'].filter(k => b[k]).length; };
  K.payMult = () => { const b = t().built; return 1 + (b.chapel ? 0.1 : 0) + (b.bank ? 0.25 : 0) + (b.greathall ? 0.25 : 0); };
  K.price = key => Math.max(0, Math.round(D.good[key].price * T.priceMult * (t().built.station ? 1.1 : 1)));
  K.costOf = cost => { const out = {}; for (const [k, v] of Object.entries(cost || {})) out[k] = k === 'coins' ? Math.max(1, Math.round(v * T.costMult)) : v; return out; };
  /** Can the yard pay this? -> { ok, lacks: [{ key, need, have }] } ('coins' is a key too). */
  K.afford = cost => { const lacks = []; for (const [k, v] of Object.entries(K.costOf(cost))) { const have = k === 'coins' ? t().coins : t().stock[k] || 0; if (have < v) lacks.push({ key: k, need: v, have }); } return { ok: !lacks.length, lacks }; };
  K.pay = cost => { for (const [k, v] of Object.entries(K.costOf(cost))) { if (k === 'coins') t().coins -= v; else t().stock[k] -= v; } };
  K.refund = (structKey) => { const cost = K.costOf(D.struct[structKey].cost); for (const [k, v] of Object.entries(cost)) { if (k === 'coins') t().coins += Math.floor(v / 2); else t().stock[k] += v; } };
  K.stockAdd = (key, n, mine = false) => { const s = t(); s.stock[key] = (s.stock[key] || 0) + n; if (!s.known[key]) { s.known[key] = 1; ev('newgood', { key }); } if (mine) { S.stats.delivered += n; S.depotIn = (S.depotIn || 0) + n; } };
  K.unlocked = structKey => { const d = D.struct[structKey]; return !!d && (!d.need || !!t().built[d.need]); };
  K.projectOpen = key => !t().built[key] && K.era() >= eraOf[key];

  // ---- orders
  function makeOrder(slot) {
    const s = t(), era = K.era(), taken = new Set(s.orders.filter((o, i) => o && i !== slot).map(o => o.good));
    let pool = D.goods.filter(g => g.price > 0 && s.known[g.key]).map(g => g.key);
    for (const k of ['stone', 'clay', 'coal', 'copper']) if (!pool.includes(k)) pool.push(k);
    if (K.rand() < 0.25) { const next = D.goods.find(g => g.ore && !s.known[g.key] && g.ore.from <= S.stats.deepest + 12); if (next) pool.push(next.key); }
    const free = pool.filter(k => !taken.has(k)); if (free.length) pool = free;
    const good = pool[Math.floor(K.rand() * pool.length)], price = D.good[good].price;
    const target = TD.orders.value * K.orderSize() * Math.pow(era, 1.25) * (0.7 + 0.8 * K.rand());
    let n = Math.max(2, Math.round(target / price)); if (n > 12) n = Math.round(n / 5) * 5; n = Math.min(60, n);
    return { id: s.nextOrder++, good, n, reward: Math.round(n * price * TD.orders.bonus * K.payMult() * T.priceMult) };
  }

  // ---- what the player does in the town window
  Object.assign(K.actions, {
    order: i => { const s = t(), o = s.orders[i]; if (!o || (s.stock[o.good] || 0) < o.n) return false; s.stock[o.good] -= o.n; s.coins += o.reward; s.earned += o.reward; s.filled++; s.orders[i] = null; s.wait[i] = TD.orders.refill; ev('coins', { n: o.reward, why: 'order' }); return true; },
    skip: i => { const s = t(); if (!s.orders[i]) return false; s.orders[i] = null; s.wait[i] = TD.orders.skip; return true; },
    sell: (key, n) => { const s = t(), have = s.stock[key] || 0, q = Math.min(have, n == null ? have : n), p = K.price(key); if (q <= 0 || p <= 0) return false; s.stock[key] -= q; s.coins += q * p; s.earned += q * p; s.sold += q; ev('coins', { n: q * p, why: 'sale' }); return true; },
    auto: (key, keep) => { if (keep == null || keep < 0) delete t().auto[key]; else t().auto[key] = keep; return true; },
    recipe: key => { if (!D.recipe[key]) return false; if (t().off[key]) delete t().off[key]; else t().off[key] = 1; return true; },
    project: key => {
      const p = D.project[key], s = t(); if (!p || !K.projectOpen(key) || !K.afford(p.cost).ok) return false;
      K.pay(p.cost); s.built[key] = S.tick + 1; ev('built', { key, era: p.era || 0, end: !!p.end });
      if (p.end) s.ended = true;
      return true;
    },
    upgrade: key => {
      const u = D.upgrade[key], s = t(), lv = (s.upg[key] || 0) + 1, L = u && u.levels[lv];
      if (!L || (L.need && !s.built[L.need]) || !K.afford(L.cost).ok) return false;
      K.pay(L.cost); s.upg[key] = lv; ev('upgraded', { key, lv });
      if (key === 'lamp') { const m = S.miner; K.reveal(Math.floor(m.x), Math.floor(m.y - 0.45), L.light); }
      return true;
    },
  });

  K.stepTown = dt => {
    const s = t();
    // orders come back after a while
    for (let i = 0; i < s.orders.length; i++) if (!s.orders[i]) { s.wait[i] -= dt; if (s.wait[i] <= 0) { s.orders[i] = makeOrder(i); ev('neworder', { i }); } }
    // the works: one batch at a time each, the switched-on recipes in turn
    const speed = K.lvl('bellows').mult;
    for (const at of Object.keys(s.built)) {
      const list = recipesAt[at]; if (!list) continue;
      let j = s.job[at];
      if (!j) {
        for (let k = 0; k < list.length; k++) {
          const idx = ((s.rot[at] || 0) + k) % list.length, r = list[idx]; if (s.off[r.key]) continue;
          let ok = true; for (const [g, n] of Object.entries(r.in)) if ((s.stock[g] || 0) < n) { ok = false; break; }
          if (!ok) continue;
          for (const [g, n] of Object.entries(r.in)) s.stock[g] -= n;
          const wet = s.stock.water > 0 && s.built.pumphouse; if (wet) s.stock.water--;
          j = s.job[at] = { r: r.key, t: r.secs / speed / (wet ? 1.25 : 1), of: r.secs / speed / (wet ? 1.25 : 1) }; s.rot[at] = idx + 1; break;
        }
      }
      if (j) { j.t -= dt; if (j.t <= 0) { const r = D.recipe[j.r]; for (const [g, n] of Object.entries(r.out)) K.stockAdd(g, n); delete s.job[at]; ev('made', { at, r: r.key }); } }
    }
    // auto-sell what is over the amount to keep
    if (S.tick % 60 === 0) for (const [key, keep] of Object.entries(s.auto)) { const over = (s.stock[key] || 0) - keep; if (over > 0) K.actions.sell(key, over); }
  };
  const recipesAt = {}; for (const r of TD.recipes) (recipesAt[r.at] ||= []).push(r);
  K.recipesAt = recipesAt;
  void G;
}
