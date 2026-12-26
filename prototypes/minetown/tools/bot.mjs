// Mine Town: a plain bot that plays the Camp era through the real controls of the simulation (hold a direction, drop,
// place a ladder or a prop, press the town's buttons). It is not clever: one laddered shaft beside the depot, level
// galleries off it, props under soft roof, carry up when the bag is full. It exists to check that the first hour can
// be played and how long things take (lessons: balance is a report, not a guess).
//   node prototypes/minetown/tools/bot.mjs [--seed 1] [--mins 40] [--until steamworks]
import { W, G, F, YARD } from '../js/sim/defs.js';

const SX = YARD.depot0 - 2;                                  // the shaft: two tiles left of the depot
const at = (x, y) => y * W + x;
/** Play until project `until` is built or `maxSecs` of game time pass. -> { built: { key: seconds }, secs, stuck, coins, ... } */
export function runBot(sim, { until = 'steamworks', maxSecs = 3600, log = null } = {}) {
  const S = sim.S, K = sim.K, D = sim.D, m = S.miner, t = S.town, built = {}, start = S.time;
  let mode = 'descend', level = 0, dir = -1, reach = {}, lastProgress = 0, stuck = false, lastKey = '', trips = 0;
  const rowOf = () => Math.round(m.y) - 1, col = () => Math.floor(m.x), secs = () => S.time - start;
  const levelRow = l => G + 3 + l * 3;
  const place = (k, c) => { if (K.canPlace(k, c).ok) sim.act('place', k, c, 1); };
  const centre = () => { const d = SX + 0.5 - m.x; return Math.abs(d) < 0.1 ? 0 : Math.sign(d); };
  const need = () => { const out = {}; let n = 0; for (const p of D.town.projects) { if (t.built[p.key] || !K.projectOpen(p.key)) continue; for (const [k, v] of Object.entries(K.costOf(p.cost))) out[k] = (out[k] || 0) + v; for (const r of K.recipesAt[p.key] || []) void r; if (++n >= 2) break; } for (const r of D.town.recipes) if (t.built[r.at]) for (const [g, v] of Object.entries(r.in)) out[g] = (out[g] || 0) + v * 6; return out; };
  function town() {
    trips++;
    for (let i = 0; i < t.orders.length; i++) sim.act('order', i);
    for (let pass = 0; pass < 3; pass++) for (const p of D.town.projects) if (!t.built[p.key] && K.projectOpen(p.key) && sim.act('project', p.key)) { built[p.key] = Math.round(secs()); log?.(`${(secs() / 60).toFixed(1)} min: built ${p.name}`); }
    for (const k of ['bag', 'pick', 'boots', 'bucket']) sim.act('upgrade', k);
    const keep = need();
    for (const g of D.goods) { const over = (t.stock[g.key] || 0) - (keep[g.key] || 0); if (over > 0 && g.price > 0 && !t.orders.some(o => o && o.good === g.key)) sim.act('sell', g.key, over); }
  }
  for (let i = 0; secs() < maxSecs && !t.built[until]; i++) {
    let mx = 0, my = 0; const r = rowOf(), x = col(), target = levelRow(level);
    if (mode === 'descend') {
      mx = centre();
      for (let y = G; y <= r; y++) { const c = at(SX, y); if (S.tile[c] === 0 && !(S.back[c] & F.LADDER)) place('ladder', c); }
      if (!mx) { if (r < target) my = 1; else mode = 'gallery'; }
    } else if (mode === 'gallery') {
      const key = `${level}:${dir}`; reach[key] = Math.max(reach[key] || 0, Math.abs(x - SX));
      const c = at(x, r), roof = D.rocks[S.tile[c - W]];
      if (roof && roof.span != null && x !== SX && (x % 3 === 0) && !(S.back[c] & F.PROP) && t.coins >= 12) place('prop', c);
      for (const [cr] of S.creaks) { const under = cr + W; if (S.tile[under] === 0 && Math.abs((cr % W) - x) < 8) place('prop', under); }
      if (S.tile[c] === 0 && Math.abs(x - SX) % 6 === 3 && !(S.back[c] & 0x30) && t.coins >= 60) place('torch', c);
      const ahead = at(x + dir, r), wet = (S.tile[ahead] === 0 && S.tile[ahead + W] === 0) || S.fluid[ahead] || S.fluid[ahead + dir] || S.gas[ahead] >= 2 || S.gas[ahead + dir] >= 2 || (S.tile[ahead] && K.digTime(ahead) === Infinity) || x + dir < 3 || x + dir > W - 4;
      if (m.bagW >= K.lvl('bag').cap) mode = 'return';
      else if (reach[key] >= 24 || wet) { reach[key] = 99; if (dir < 0) { dir = 1; mode = 'cross'; } else { dir = -1; level++; mode = 'cross'; } }
      else mx = dir;
    } else if (mode === 'cross') { mx = centre(); if (!mx || Math.abs(m.x - SX - 0.5) < 0.3) mode = rowOf() < levelRow(level) ? 'descend' : 'gallery'; if (Math.abs(m.x - SX - 0.5) >= 0.3) mx = Math.sign(SX + 0.5 - m.x); }
    else if (mode === 'return') {
      if (r >= G && Math.abs(m.x - SX - 0.5) > 0.12 && m.y > G + 0.5) mx = Math.sign(SX + 0.5 - m.x);
      else if (m.y > G + 0.02) { my = -1; mx = centre(); }
      else if (m.bag.length) mx = 1;
      else { town(); mode = 'back'; }
    } else if (mode === 'back') {
      if (m.y <= G + 0.02 && Math.abs(m.x - SX - 0.5) > 0.1) mx = Math.sign(SX + 0.5 - m.x);
      else if (r < target) { my = 1; mx = centre(); }
      else mode = 'gallery';
    }
    sim.setInput(mx, my); sim.step();
    const k = `${mode}${x},${r},${S.stats.dug},${m.bag.length}`; if (k !== lastKey) { lastKey = k; lastProgress = S.time; }
    if (S.time - lastProgress > 45) { stuck = true; log?.(`stuck in '${mode}' at ${x},${r} (level ${level}, dir ${dir})`); break; }
  }
  return { built, secs: Math.round(secs()), stuck, coins: t.coins, level, trips, dug: S.stats.dug, delivered: S.stats.delivered, falls: S.stats.falls, stock: { ...t.stock } };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/bot.mjs')) {
  const { newSim } = await import('../tests/helpers.mjs');
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const res = runBot(newSim({ seed: Number(arg('--seed', 1)) }), { until: arg('--until', 'steamworks'), maxSecs: Number(arg('--mins', 40)) * 60, log: s => console.log(s) });
  console.log(JSON.stringify({ ...res, stock: Object.fromEntries(Object.entries(res.stock).filter(([, v]) => v)) }, null, 1));
}
