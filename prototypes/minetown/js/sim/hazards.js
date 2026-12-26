// Mine Town hazards: water and lava that flow, gas that rises and goes off at a flame, soft roofs that fall, the heat
// of the deep. None of them kills: a fall of rock or a blast knocks the miner down and spills half his bag.
import { W, H, N, G, F, ST, ROCK, WATER, LAVA, DEPTH, lampOf } from './defs.js';

export function installHazards(K) {
  const { S, D, T } = K, ev = K.ev;
  const { tile, ore, fluid, ftype, gas, struct, back } = S;
  const sameRow = (a, b) => ((a / W) | 0) === ((b / W) | 0);
  const minerCell = () => { const m = S.miner; return Math.floor(m.y - 0.45) * W + Math.floor(m.x); };

  /** A tile changed: whatever flows beside it gets looked at again. */
  K.wakeAround = c => {
    for (const n of [c, c - W, c + W, c - 1, c + 1]) {
      if (n < 0 || n >= N) continue;
      if (fluid[n]) (ftype[n] === LAVA ? S.lact : S.wact).add(n);
      if (gas[n]) S.gact.add(n);
    }
  };

  // ---- water and lava (level 0-8 a tile): down first, then level out sideways
  function lavaMeetsWater(lavaCell) {
    if (fluid[lavaCell] >= 3) { tile[lavaCell] = ROCK.OBSIDIAN; ore[lavaCell] = 0; for (const it of [...K.list(lavaCell)]) K.kill(it); K.wreck(lavaCell); S.mapDirty = true; }
    fluid[lavaCell] = 0; ftype[lavaCell] = 0; ev('steam', { c: lavaCell });
  }
  /** A pool that has stopped running: the water in one unbroken stretch of floor comes to one level. -> true if it changed. */
  function levelPool(c, act) {
    const held = n => { const b = n + W; return b >= N || tile[b] !== 0 || (ftype[b] === WATER && fluid[b] >= 8); };
    const wet = n => tile[n] === 0 && ftype[n] === WATER && fluid[n] > 0 && held(n);
    let a = c, b = c; while (sameRow(a - 1, c) && wet(a - 1)) a--; while (sameRow(b + 1, c) && wet(b + 1)) b++;
    const n = b - a + 1; if (n < 2 || !held(c)) return false;
    let total = 0, lo = 8, hi = 0; for (let k = a; k <= b; k++) { total += fluid[k]; lo = Math.min(lo, fluid[k]); hi = Math.max(hi, fluid[k]); }
    if (hi - lo < 2) return false;
    const base = Math.floor(total / n), rem = total - base * n;
    for (let k = a, i = 0; k <= b; k++, i++) { fluid[k] = base + (i < rem ? 1 : 0); act.add(k); }
    return true;
  }
  function flow(act, kind, gap) {
    if (!act.size) return;
    const cells = [...act].sort((a, b) => b - a); act.clear();
    const other = kind === WATER ? LAVA : WATER, flip = (S.tick >> 2) & 1;
    for (const c of cells) {
      let L = fluid[c]; if (!L || ftype[c] !== kind) continue;
      if (tile[c] !== 0) { fluid[c] = 0; ftype[c] = 0; continue; }
      let moved = false;
      const b = c + W;
      if (b < N && tile[b] === 0) {
        if (fluid[b] && ftype[b] === other) { lavaMeetsWater(kind === WATER ? b : c); if (kind === WATER) { fluid[c] = --L; } else L = 0; moved = true; }
        else if (fluid[b] < 8) { const m = Math.min(L, 8 - fluid[b]); fluid[b] += m; ftype[b] = kind; L -= m; fluid[c] = L; moved = true; act.add(b); }
      }
      if (L > 0) for (const d of flip ? [1, -1] : [-1, 1]) {
        const n = c + d; if (L <= 0 || !sameRow(n, c) || tile[n] !== 0) continue;
        if (fluid[n] && ftype[n] === other) { lavaMeetsWater(kind === WATER ? n : c); if (kind === WATER) fluid[c] = --L; else L = 0; moved = true; continue; }
        if (fluid[n] <= L - gap || (L === 1 && fluid[n] === 0 && n + W < N && tile[n + W] === 0 && fluid[n + W] < 8 && kind === WATER)) { fluid[n]++; ftype[n] = kind; fluid[c] = --L; moved = true; act.add(n); }
      }
      if (fluid[c] <= 0) { fluid[c] = 0; ftype[c] = 0; }
      if (kind === LAVA && fluid[c] >= 2 && (struct[c] || back[c])) K.wreck(c, 'lava');
      if (moved) { for (const n of [c, c - W, c - 1, c + 1]) if (n >= 0 && n < N && fluid[n]) act.add(n); }
      else if (kind === WATER && L > 1 && levelPool(c, act)) { /* (a still pool finds its level) */ }
      else if (L === 1 && kind === WATER) { if (K.rand() < 0.04) { fluid[c] = 0; ftype[c] = 0; } else if (K.rand() < 0.5) act.add(c); }
    }
    if (kind === LAVA) { const mc = minerCell(); if (fluid[mc] && ftype[mc] === LAVA) K.shoveMiner(mc); }
  }

  // ---- gas: rises, spreads, thins out; a flame sets the whole pocket off
  K.flameAt = c => {
    if (lampOf(back[c]) === 1) return true;
    if (struct[c] === ST.ENGINE) { const o = S.objs.get(c); if (o && o.fuel > 0) return true; }
    if (struct[c] === ST.CHARGE) return false;
    if (c === minerCell() && K.lvl('lamp').flame && S.miner.ride == null) return true;
    for (const n of [c - 1, c + 1, c - W, c + W]) if (n >= 0 && n < N && ftype[n] === LAVA && fluid[n]) return true;
    return false;
  };
  function stepGas() {
    const act = S.gact; if (!act.size) return;
    const cells = [...act].sort((a, b) => a - b); act.clear();
    const flip = (S.tick >> 3) & 1;
    for (const c of cells) {
      let g = gas[c]; if (!g) continue;
      if (tile[c] !== 0 || c < G * W) { gas[c] = 0; continue; }
      if (g >= 2 && K.flameAt(c)) { K.explode(c); return; }
      let moved = false; const up = c - W;
      if (up >= 0 && tile[up] === 0 && gas[up] < 8) { const m = Math.min(g, 8 - gas[up], 3); gas[up] += m; g -= m; moved = true; act.add(up); }
      if (g > 0) for (const d of flip ? [1, -1] : [-1, 1]) { const n = c + d; if (g > 0 && sameRow(n, c) && tile[n] === 0 && gas[n] < g - 1) { gas[n]++; g--; moved = true; act.add(n); } }
      gas[c] = g;
      if (moved) { for (const n of [c, c + W, c - 1, c + 1]) if (n >= 0 && n < N && gas[n]) act.add(n); }
      else if (g <= 2) { if (K.rand() < 0.12) gas[c] = g - 1; if (gas[c]) act.add(c); }
    }
  }
  /** The gas joined to tile c0 goes off. */
  K.explode = c0 => {
    const q = [c0], inQ = new Set(q), lv = new Map();
    for (let i = 0; i < q.length && i < 600; i++) { const c = q[i]; lv.set(c, gas[c]); gas[c] = 0; for (const n of [c - W, c + W, c - 1, c + 1]) if (n >= 0 && n < N && gas[n] && !inQ.has(n) && Math.abs((n % W) - (c % W)) <= 1) { inQ.add(n); q.push(n); } }
    S.stats.blasts++;
    const mc = minerCell(); let near = false;
    for (const [c, g] of lv) {
      if (c === mc || c === mc - 1 || c === mc + 1 || c === mc - W || c === mc + W) near = true;
      if (lampOf(back[c]) === 1) back[c] &= ~F.LAMP;
      if (g >= 3) { const st = struct[c]; if ((st === ST.PLANK || st === ST.CHUTE || st === ST.BELT) && K.rand() < 0.5) K.wreck(c, 'blast', true); }
      if (g >= 6) for (const n of [c - W, c + W, c - 1, c + 1]) if (n >= G * W && n < N && tile[n] && D.rocks[tile[n]].hard <= 2 && tile[n] !== ROCK.FOUNDATION && K.rand() < 0.6) K.digCell(n, { by: 'blast', share: 0.6 });
    }
    ev('blast', { c: c0, cells: q.slice(0, 80), gas: true });
    if (near) K.knock(2.5, -5);
    for (const c of q) K.checkSpan(c);
  };
  /** A blasting charge: the 3 by 3 round it. */
  K.blast = c => {
    const cx = c % W, cy = (c / W) | 0; let lit = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 1 || x >= W - 1 || y <= G || y >= H) continue;
      const n = y * W + x;
      if (tile[n] && D.rocks[tile[n]].hard <= 5) K.digCell(n, { by: 'blast', share: 0.7 });
      if (n !== c) K.wreck(n, 'blast');
      if (gas[n] >= 2) lit = n;
    }
    const m = S.miner; if (Math.abs(Math.floor(m.x) - cx) <= 2 && Math.abs(Math.floor(m.y - 0.45) - cy) <= 2) K.knock(2.2, -5);
    S.stats.blasts++; ev('blast', { c, cells: [c], gas: false });
    if (lit >= 0) K.explode(lit);
  };

  // ---- structures lost to rock, fire or lava
  K.wreck = (c, why = 'fall', mainOnly = false) => {
    const st = struct[c]; let any = false;
    if (st && st !== ST.DEPOT) { K.clearStruct(c, false); any = true; }
    if (!mainOnly && back[c]) { back[c] = 0; any = true; S.powerDirty = true; }
    for (let i = S.carts.length - 1; i >= 0; i--) { const k = S.carts[i]; if (k.y * W + Math.floor(k.x) === c) { for (const g of k.load) K.spawn(g, c); S.carts.splice(i, 1); any = true; } }
    if (any) ev('wreck', { c, st, why });
  };

  // ---- soft roofs
  const openRun = c => tile[c] === 0 && !(back[c] & F.PROP);
  function spanAt(c) {                                     // -> [a, b] the open run (no props) in c's row that holds c
    const y = (c / W) | 0, x = c % W; let a = x, b = x;
    while (a - 1 > 0 && x - a < 14 && openRun(y * W + a - 1)) a--;
    while (b + 1 < W - 1 && b - x < 14 && openRun(y * W + b + 1)) b++;
    return [a, b];
  }
  const loose = r => { const k = D.rocks[tile[r]]; return k && k.span != null ? k : null; };
  /** Open tile c: is the roof over its run too wide for the rock it is made of? Then the middle of it starts to creak. */
  K.checkSpan = c => {
    if (c < (G + 1) * W || c >= N || !openRun(c)) return;
    const y = (c / W) | 0, [a, b] = spanAt(c), w = b - a + 1;
    let best = -1, bestD = -1;
    for (let x = a; x <= b; x++) { const r = (y - 1) * W + x, k = loose(r); if (!k || w <= k.span) continue; if (S.creaks.has(r)) return; const d = Math.min(x - a, b - x); if (d > bestD) { best = r; bestD = d; } }
    if (best >= 0) { S.creaks.set(best, loose(best).creak * T.creakScale); ev('creak', { c: best }); }
  };
  const stillLoose = r => { const k = loose(r), under = r + W; if (!k || under >= N || !openRun(under)) return false; const [a, b] = spanAt(under); return b - a + 1 > k.span; };
  K.caveIn = r => {
    const rk = tile[r]; tile[r] = 0; ore[r] = 0;
    let L = r + W; while (L + W < N && tile[L + W] === 0 && struct[L + W] !== ST.PLANK && struct[L] !== ST.PLANK) L += W;
    if (fluid[L]) { const up = L - W; if (up !== r && tile[up] === 0 && (ftype[up] === ftype[L] || !fluid[up])) { ftype[up] = ftype[L]; fluid[up] = Math.min(8, fluid[up] + fluid[L]); } fluid[L] = 0; ftype[L] = 0; }
    gas[L] = 0;
    for (const it of [...K.list(L)]) K.kill(it);
    K.wreck(L, 'fall');
    tile[L] = ROCK.RUBBLE; S.stats.falls++;
    ev('cavein', { from: r, to: L, rock: rk });
    if (minerCell() === L) K.shoveMiner(L);
    else { const m = S.miner; if (Math.abs(m.x - (L % W) - 0.5) < 1.6 && Math.abs(m.y - 0.45 - ((L / W) | 0) - 0.5) < 1.6) K.knock(1.2); }
    K.wakeAround(r); K.wakeAround(L); K.checkSpan(r); if (L - W !== r) K.checkSpan(L - W); K.checkSpan(L + 1); K.checkSpan(L - 1);
    S.mapDirty = true; S.shaftDirty = true;
  };
  function stepCreaks(dt) {
    if (!S.creaks.size) return;
    for (const [r, t] of S.creaks) {
      if (t - dt > 0) { S.creaks.set(r, t - dt); continue; }
      S.creaks.delete(r);
      if (stillLoose(r)) K.caveIn(r); else ev('settle', { c: r });
    }
  }

  // ---- heat
  K.tempAt = c => {
    const y = (c / W) | 0, x = c % W, d = y - G; let t = d > T.heatFrom ? 30 + Math.min(1, (d - T.heatFrom) / (DEPTH - 6 - T.heatFrom)) * 70 : 0;
    if (d > 100) for (let dy = -3; dy <= 3 && t < 100; dy++) for (let dx = -3; dx <= 3; dx++) { const n = (y + dy) * W + x + dx; if (n >= 0 && n < N && ftype[n] === LAVA && fluid[n]) { t = Math.max(t, 60) + 25; break; } }
    if (!t) return 0;
    if (K.coolAt(c)) return 0;
    if (ftype[c] === WATER && fluid[c] >= 3) t *= 0.3;
    return Math.min(125, t);
  };
  K.minerHeat = (dt, c) => {
    const m = S.miner; if (c < 0) return;
    const t = m.temp = ((S.tick & 7) === 0 || m.temp == null) ? K.tempAt(c) : m.temp;
    m.heat = Math.max(0, Math.min(100, m.heat + (t > 30 ? (t - 30) / 14 * K.lvl('vest').heat : -22) * dt));
    if (m.heat >= 100 && !m.hot) { m.hot = true; ev('overheat'); } else if (m.hot && m.heat < 55) m.hot = false;
    // the canary: gas within a few tiles, seen or not
    if ((S.tick & 15) === 0) { const r = K.lvl('canary').warn; let near = 0; if (r) { const x = c % W, y = (c / W) | 0; for (let dy = -r; dy <= r && !near; dy++) for (let dx = -r; dx <= r; dx++) { const n = (y + dy) * W + x + dx; if (n >= 0 && n < N && gas[n] >= 2) { near = 1; break; } } } if (near && !m.gasNear) ev('canary'); m.gasNear = near; }
  };

  K.stepHazards = dt => {
    if (S.tick % 3 === 0) flow(S.wact, WATER, 2);
    if (S.tick % 12 === 0) flow(S.lact, LAVA, 3);
    if (S.tick % 5 === 0) stepGas();
    stepCreaks(dt);
  };
}
