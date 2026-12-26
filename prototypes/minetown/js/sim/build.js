// Mine Town: placing and removing structures. Rules say where a thing may go and, when it may not, why (the reason is
// shown on the build ghost: lessons rule 10). Paid from the yard: coins and goods; removing gives the goods and half the
// coins back.
import { W, H, N, G, F, ST, YARD, lampOf } from './defs.js';

export function installBuild(K) {
  const { S, D } = K, ev = K.ev;
  const { tile, struct, sdir, back, seen, fluid } = S;
  const newObj = (def, c) => {
    if (def.hoist) return { y: (c / W) | 0, phase: 'down', load: [], w: 0, idle: 0, rider: false, call: 0, bottom: null, status: '' };
    if (def.gen) return { fuel: 0, status: '' };
    switch (def.id) {
      case ST.HOPPER: return { items: [], w: 0, status: '' };
      case ST.SORTER: return { filter: D.good.coal.id };
      case ST.PUMP: return { t: 0, out: null, status: '' };
      case ST.FAN: case ST.COOLER: return { status: '' };
      case ST.RIG: return { p: 0, out: [], force: false, done: 0, status: '' };
      case ST.BORER: return { p: 0, force: false, carry: [], status: '' };
      case ST.TUBE: return { q: [], fly: [], t: 0, status: '' };
      case ST.CHARGE: return { fuse: def.fuse };
      default: return null;
    }
  };

  /** May structure `key` go in tile c? -> { ok, why } */
  K.canPlace = (key, c) => {
    const def = D.struct[key]; if (!def) return { ok: false, why: '' };
    if (c < 0 || c >= N) return { ok: false, why: '' };
    const x = c % W, y = (c / W) | 0;
    if (!K.unlocked(key)) return { ok: false, why: `Needs the ${D.project[def.need].name}` };
    if (def.layer !== 'cart' && tile[c] !== 0) return { ok: false, why: 'Dig it out first' };
    if (!seen[c]) return { ok: false, why: 'Not seen yet' };
    if (def.layer === 'cart') {
      if (struct[c] !== ST.RAIL && struct[c] !== ST.TIP) return { ok: false, why: 'A cart goes on a rail' };
      if (K.cartAt(c)) return { ok: false, why: 'A cart is already here' };
    } else {
      if (y < G) { if (x < YARD.x0 || x > YARD.x1 || y < G - 3) return { ok: false, why: 'Above ground, only in the mine yard' }; }
      if (struct[c] === ST.DEPOT) return { ok: false, why: 'The depot is here' };
      if (def.layer === 'wall') {
        if (back[c] & def.flag) return { ok: false, why: `${def.name} already here` };
        if (key === 'prop' && (c < W || tile[c - W] === 0)) return { ok: false, why: 'A prop needs a roof to hold up' };
      } else if (def.layer === 'lamp') {
        if (lampOf(back[c]) === def.lamp) return { ok: false, why: `${def.name} already here` };
      } else {
        if (struct[c] !== 0) return { ok: false, why: `${D.byId[struct[c]]?.name || 'Something'} is in the way` };
        if ((key === 'rail' || key === 'tip') && !(c + W < N && (tile[c + W] !== 0 || struct[c + W] === ST.PLANK))) return { ok: false, why: 'Rails need a floor under them' };
        if (def.hoist && !(c + W < N && tile[c + W] === 0 && struct[c + W] === 0)) return { ok: false, why: 'Needs an open shaft under it' };
        if ((key === 'rig' || key === 'borer') && !(c + W < N && tile[c + W] !== 0)) return { ok: false, why: 'Needs solid ground under it' };
        if (key !== 'pump' && key !== 'pipe' && fluid[c] >= 4 && def.power) return { ok: false, why: 'Under water' };
      }
    }
    const a = K.afford(def.cost);
    if (!a.ok) { const l = a.lacks[0]; return { ok: false, why: l.key === 'coins' ? `Needs ${l.need} coins` : `Needs ${l.need} ${D.good[l.key].name.toLowerCase()} in the yard (${l.have} there)`, poor: true }; }
    return { ok: true, why: '' };
  };
  K.actions.place = (key, c, dir = 1) => {
    const def = D.struct[key]; if (!K.canPlace(key, c).ok) return false;
    K.pay(def.cost);
    if (def.layer === 'cart') S.carts.push({ x: (c % W) + 0.5, y: (c / W) | 0, load: [], w: 0, phase: 'load', idle: 0, status: '' });
    else if (def.layer === 'wall') { back[c] |= def.flag; if (def.flag === F.WIRE) S.powerDirty = true; if (def.flag === F.PROP) { for (const r of [c - W]) if (S.creaks.has(r)) { S.creaks.delete(r); ev('settle', { c: r }); } } }
    else if (def.layer === 'lamp') { const old = lampOf(back[c]); if (old) K.refund(D.byLamp[old].key); back[c] = (back[c] & ~F.LAMP) | (def.lamp << 4); S.powerDirty = true; K.reveal(c % W, (c / W) | 0, def.light); S.gact.add(c); }
    else { struct[c] = def.id; sdir[c] = dir > 0 ? 1 : 0; const o = newObj(def, c); if (o) S.objs.set(c, o); S.powerDirty = true; S.shaftDirty = true; if (def.flame) S.gact.add(c); }
    ev('placed', { key, c });
    return true;
  };
  /** Take a main structure out of tile c without the refund (wrecked), or with it (removed by hand). What it held drops out. */
  K.clearStruct = (c, refund) => {
    const st = struct[c], def = D.byId[st]; if (!st || st === ST.DEPOT) return false;
    const o = S.objs.get(c);
    struct[c] = 0; sdir[c] = 0; S.powerDirty = true; S.shaftDirty = true;
    if (o) {
      if (o.rider) { o.rider = false; S.miner.ride = null; }
      for (const g of [...(o.load || []), ...(o.items || []), ...(o.out || []), ...(o.q || []), ...(o.carry || []), ...(o.fly || []).map(f => f[0])]) K.spawn(g, c);
      for (let i = 0; i < Math.floor(o.fuel || 0); i++) K.spawn(D.good.coal.id, c);
      S.objs.delete(c);
    }
    if (refund && def && def.key && D.struct[def.key]) K.refund(def.key);
    return true;
  };
  /** Remove the top thing in tile c: a cart, the main structure, then lamp, line, pipe, prop, ladder. -> its name, or null. */
  K.actions.remove = c => {
    if (c < 0 || c >= N) return null;
    const k = K.cartAt(c);
    if (k) { for (const g of k.load) K.spawn(g, c); S.carts.splice(S.carts.indexOf(k), 1); K.refund('cart'); ev('removed', { c, key: 'cart' }); return 'Cart'; }
    if (struct[c] && struct[c] !== ST.DEPOT) { const def = D.byId[struct[c]]; K.clearStruct(c, true); ev('removed', { c, key: def.key }); return def.name; }
    const lamp = lampOf(back[c]);
    if (lamp) { back[c] &= ~F.LAMP; K.refund(D.byLamp[lamp].key); S.powerDirty = true; ev('removed', { c, key: D.byLamp[lamp].key }); return D.byLamp[lamp].name; }
    for (const flag of [F.WIRE, F.PIPE, F.PROP, F.LADDER]) if (back[c] & flag) {
      back[c] &= ~flag; const def = D.byFlag[flag]; K.refund(def.key); if (flag === F.WIRE) S.powerDirty = true; if (flag === F.PROP) K.checkSpan(c);
      ev('removed', { c, key: def.key }); return def.name;
    }
    return null;
  };
  K.actions.flip = c => { const def = D.byId[struct[c]]; if (!def || !def.dir) return false; sdir[c] = sdir[c] ? 0 : 1; S.powerDirty = true; ev('flipped', { c }); return true; };
  K.actions.filter = (c, good) => { const o = S.objs.get(c); if (struct[c] !== ST.SORTER || !o || !D.good[good]) return false; o.filter = D.good[good].id; return true; };
  K.actions.force = c => { const o = S.objs.get(c); if (!o || (struct[c] !== ST.RIG && struct[c] !== ST.BORER)) return false; o.force = !o.force; return true; };
  void H;
}
