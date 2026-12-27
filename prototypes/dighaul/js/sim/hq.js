// Dig and Haul: HQ. Lumps that reach an intake pay credits and go into stock; pieces cost credits; upgrades cost
// credits and stock; HQ's own stages open the tiers. Every upgrade is one number the game reads through val(key)
// (lessons rule 32: a bought upgrade has a reader).
import { HEADS } from './defs.js';

export function createHq(X) {
  const { S, D, emit } = X;
  const lv = key => S.hq.up[key] || 0;
  const val = key => { const l = D.line[key], n = lv(key); return n ? l.levels[Math.min(n, l.levels.length) - 1].v : l.base; };
  /** The number an upgrade's sentence shows at a level (0 = before buying). */
  const shown = (key, n = lv(key)) => { const l = D.line[key]; if (!n) return l.n0 ?? l.base; const e = l.levels[n - 1]; return e.n ?? e.v; };
  const has = (credits, mats) => { if (S.hq.credits < (credits || 0)) return `Needs ${credits} credits.`; for (const [k, n] of Object.entries(mats || {})) if ((S.hq.stock[k] || 0) < n) return `Needs ${n} ${D.lumps[D.lumpId[k]].name.toLowerCase()} in stock (${S.hq.stock[k] || 0} now).`; return ''; };
  const pay = (credits, mats) => { S.hq.credits -= credits || 0; for (const [k, n] of Object.entries(mats || {})) S.hq.stock[k] -= n; };
  const K = {
    lv, val, shown,
    unlocked: key => { const need = D.piece[key].need; return !need || val(need) > 0; },
    headOwned: i => i === 0 || val(HEADS[i]) > 0,
    price: kind => Math.round(D.lumps[kind].value * val('trade')),
    /** A lump has reached an intake. */
    deliver(kind, at) {
      const L = D.lumps[kind], v = K.price(kind), first = !S.hq.got[L.key];
      S.hq.credits += v; S.hq.stock[L.key] = (S.hq.stock[L.key] || 0) + 1; S.hq.got[L.key] = (S.hq.got[L.key] || 0) + 1;
      S.stats.delivered++; S.stats.value += v; emit('deliver', { k: kind, v, i: at }); if (first) emit('newlump', { k: kind });
    },
    next: key => D.line[key].levels[lv(key)] || null,
    canUpgrade(key) {
      const e = K.next(key); if (!e) return { ok: false, why: 'Fully upgraded.', done: true };
      if (e.tier > S.hq.level) return { ok: false, why: `Opens at HQ stage ${e.tier}: ${D.hq[e.tier - 1].name}.`, locked: true };
      const why = has(e.credits, e.mats); return { ok: !why, why };
    },
    upgrade(key) {
      if (!D.line[key] || !K.canUpgrade(key).ok) return false;
      const e = K.next(key); pay(e.credits, e.mats); S.hq.up[key] = lv(key) + 1; S.stats.spent += e.credits || 0;
      if (key === 'aerial' || key === 'relay') X.refreshSignal(); else if (key === 'liftlen') X.rebuildLifts(); else if (key === 'hoppers') X.refreshHoppers(); else if (key === 'thrust') S.m.fuel = val('thrust');
      else if (key === 'breaker' || key === 'cutter') emit('newhead', { head: HEADS.indexOf(key) });
      emit('upgraded', { key, lv: lv(key) }); return true;
    },
    hqNext: () => D.hq[S.hq.level] || null,
    canHq() { const e = K.hqNext(); if (!e) return { ok: false, why: 'HQ is complete.', done: true }; const why = has(e.credits, e.mats); return { ok: !why, why }; },
    hqUp() { if (!K.canHq().ok) return false; const e = K.hqNext(); pay(e.credits, e.mats); S.hq.level++; S.stats.spent += e.credits; emit('hq', { level: S.hq.level, done: S.hq.level >= D.hq.length }); return true; },
  };
  return K;
}
