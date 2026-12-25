// Cairnhollow — the town's works (the R1/R2 leftovers): water wheels, lava forges and the market square.
//   Water wheel: built on a floor tile with water beside it (same level or one down). While water runs past, it turns,
//     and each turning wheel (up to three) makes the brewery, kitchen and workshop yield 15% more (the mill).
//   Lava forge: built with lava beside it. It counts as the forge's hearth; while hot it needs no wood, works faster and
//     makes masterworks more often.
//   Market square: a room under the open sky with stalls. Travellers buy crafted goods there each evening, caravans
//     stay two days and come by on their own now and then.
//   beside(S, cell, fluid) · placeRule(S, kind, cell) · worksTick(S) · power(S) · hotForge(S, room) · marketDay(S)
import { W, D, H, F, KIND, xOf, yOf, zOf, idx } from './consts.js';
import { roomItems } from './rooms.js';
import { think } from './mind.js';
import { log } from './ai.js';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** A neighbour (same level, or one down: a river below its bank) holding enough of this fluid. → [cell, dx, dz] | null */
export function beside(S, cell, fluid, min = 2) {
  const x = xOf(cell), y = yOf(cell), z = zOf(cell);
  for (const [dx, dz] of N4) {
    const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
    for (const ny of [y, y - 1]) { if (ny < 0) continue; const c = idx(nx, ny, nz); if (S.g.fkind[c] === fluid && S.g.fluid[c] >= min) return [c, dx, dz]; }
  }
  return null;
}
/** Can this piece stand here? (water wheels by water, lava forges by lava) → why not, or '' */
export function placeRule(S, kind, cell) {
  const f = S.data.furniture.items[kind];
  if (f?.needs === 'water' && !beside(S, cell, F.WATER)) return 'A water wheel needs running water right beside it (a river bank, a lake shore)';
  if (f?.needs === 'lava' && !beside(S, cell, F.LAVA, 1)) return 'A lava forge needs lava right beside it — dig toward the magma';
  return '';
}

/** Now and then: which wheels turn, which forges are hot (the page draws them so). */
export function worksTick(S) {
  const Fu = S.data.furniture.items;
  for (const it of S.items.values()) {
    const f = Fu[it.kind]; if (!f?.needs || !it.built) continue;
    const on = !!beside(S, it.cell, f.needs === 'water' ? F.WATER : F.LAVA, f.needs === 'water' ? 2 : 1);
    const key = f.needs === 'water' ? 'turning' : 'hot';
    if (!!it[key] !== on) { it[key] = on; S.dirty.items = true; if (f.needs === 'water') log(S, on ? 'The water wheel is turning.' : 'The water wheel has stopped: no water runs past it.', on ? 'good' : 'warn', it.cell); }
  }
}
/** Turning wheels (the mill's power, 0-3). */
export function power(S) { let n = 0; for (const it of S.items.values()) if (it.turning && it.built) n++; return Math.min(3, n); }
export const millBonus = S => 1 + 0.15 * power(S);
/** Is there a hot lava forge in this room? */
export function hotForge(S, room) { return roomItems(S, room).some(it => it.built && it.hot); }

/** Each evening at a working market: travellers in town buy crafted goods (one each, at most one a stall). */
export function marketDay(S) {
  const markets = S.rooms.filter(r => r.kind === 'market' && r.works);
  if (!markets.length) return 0;
  const stalls = markets.reduce((n, r) => n + roomItems(S, r).filter(it => it.built && it.kind === 'market_stall').length, 0);
  const buyers = S.people.filter(p => p.kind === KIND.VISITOR && !p.gone && !p.passing && !p.leaving && (p.coins || 0) >= S.T.goodsValue);
  const n = Math.min(S.stock.goods || 0, stalls, buyers.length);
  for (let i = 0; i < n; i++) { const p = buyers[i]; p.coins -= S.T.goodsValue; think(S, p, 'bought_at_market'); }
  if (n) { const c = n * S.T.goodsValue; S.stock.goods -= n; S.stock.coins += c; S.income.trade += c; log(S, `Market day: travellers bought ${n} crafted ${n === 1 ? 'piece' : 'pieces'} (+${c} coins).`, 'coin', markets[0].cells[0]); }
  for (const p of S.people) if (p.kind === KIND.CITIZEN && !p.gone && !p.child) think(S, p, 'market_town');
  return n;
}
export const hasMarket = S => S.rooms.some(r => r.kind === 'market' && r.works);
void H;
