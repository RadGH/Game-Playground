// Mine Town machines: hoists (winch, steam hoist, electric lift), carts on rails, hoppers, power lines and engines,
// pumps and pipes, fans, coolers, drill rigs, tunnellers, tubes and blasting charges. Belts, chutes, sorters and belt
// lifts are "movers" handled with the lumps in sim.js.
import { W, H, N, G, F, ST, ROCK, WATER, LAVA, REST, lampOf } from './defs.js';

export function installMachines(K) {
  const { S, D, T } = K, ev = K.ev;
  const { tile, fluid, ftype, gas, struct, sdir, back } = S;
  const dirOf = c => (sdir[c] ? 1 : -1);
  const minerCell = () => { const m = S.miner; return Math.floor(m.y - 0.45) * W + Math.floor(m.x); };
  const setStatus = (o, s) => { o.status = s; };

  // ---- power: machines that touch, or are joined by drive line, share one supply
  const joins = c => (back[c] & F.WIRE) !== 0 || D.powered.has(struct[c]) || D.makers.has(struct[c]) || lampOf(back[c]) === 3;
  function power() {
    S.netOf.fill(0); const nets = S.nets = [null]; const stack = [];
    for (let c0 = 0; c0 < N; c0++) {
      if (S.netOf[c0] || !joins(c0)) continue;
      const id = nets.length, net = { gen: 0, need: 0, ratio: 0, n: 0 }; nets.push(net);
      stack.push(c0); S.netOf[c0] = id;
      while (stack.length) {
        const c = stack.pop(), st = struct[c], def = D.byId[st]; net.n++;
        if (def && def.gen) { const o = S.objs.get(c); if (o && (o.fuel > 0 || (c < G * W && S.town.stock.coal > 0)) && !K.flooded(c)) net.gen += def.gen * K.lvl('boiler').mult; }
        else if (def && def.power && !K.flooded(c)) net.need += def.power;
        if (lampOf(back[c]) === 3) net.need += D.struct.elamp.power;
        const x = c % W;
        if (x > 0 && !S.netOf[c - 1] && joins(c - 1)) { S.netOf[c - 1] = id; stack.push(c - 1); }
        if (x < W - 1 && !S.netOf[c + 1] && joins(c + 1)) { S.netOf[c + 1] = id; stack.push(c + 1); }
        if (c >= W && !S.netOf[c - W] && joins(c - W)) { S.netOf[c - W] = id; stack.push(c - W); }
        if (c + W < N && !S.netOf[c + W] && joins(c + W)) { S.netOf[c + W] = id; stack.push(c + W); }
      }
      net.ratio = net.need > 0 ? Math.min(1, net.gen / net.need) : net.gen > 0 ? 1 : 0;
    }
    S.powerDirty = false;
  }
  K.netAt = c => S.nets[S.netOf[c]] || null;
  function stepEngine(c, o, dt, def) {
    const net = K.netAt(c), load = net && net.need > 0 ? Math.min(1, net.need / Math.max(1e-6, net.gen || def.gen)) : 0;
    if (K.flooded(c)) { setStatus(o, 'Flooded'); return; }
    if (load > 0 && o.fuel > 0) { o.fuel = Math.max(0, o.fuel - dt / def.burn * Math.max(0.25, load)); o.run = true; } else o.run = false;
    if (o.fuel < 0.05 && c < G * W && S.town.stock.coal > 0) { S.town.stock.coal--; o.fuel += 1; }
    if (o.fuel <= 0 && !o.dry) { o.dry = true; S.powerDirty = true; ev('nofuel', { c }); } else if (o.fuel > 0 && o.dry) { o.dry = false; S.powerDirty = true; }
    setStatus(o, o.fuel <= 0 ? 'Out of coal' : load <= 0 ? 'Nothing to drive' : '');
  }

  // ---- hoists
  function hoistBottom(c, len) { const hx = c % W; let y = (c / W) | 0, n = 0; while (n < len && y + 1 < H && tile[(y + 1) * W + hx] === 0 && struct[(y + 1) * W + hx] === 0) { y++; n++; } return y; }
  function stepHoist(c, o, dt, def) {
    const h = def.hoist, hx = c % W, hy = (c / W) | 0, m = S.miner;
    if (o.bottom == null || S.shaftDirty || (S.tick & 31) === 0) o.bottom = hoistBottom(c, h.len);
    if (o.bottom === hy) { setStatus(o, 'Needs an open shaft under it'); o.y = hy; return; }
    S.hoistFeet.add(o.bottom * W + hx);
    const pr = def.power ? K.ratio(c) : 1, cap = Math.round(h.cap * K.lvl('bucket').mult);
    let speed = h.speed * K.lvl('winder').mult * pr; if (o.rider) speed = Math.max(speed, 0.8);          // (never stuck in the cage)
    const foot = o.bottom * W + hx;
    if (o.y > o.bottom) o.y = o.bottom;
    if (o.phase === 'load') {
      o.y = o.bottom;
      if (pr <= 0.02 && def.power) setStatus(o, 'No power'); else setStatus(o, o.w ? 'Filling' : 'Waiting for lumps');
      o.takeT = (o.takeT || 0) + dt * 10; let waiting = false;
      while (o.takeT >= 1) { let took = false; for (const it of K.list(foot)) if (it.mode === REST && !it.dead) { if (o.w + K.wOf(it.g) > cap) { waiting = true; continue; } o.load.push(it.g); o.w += K.wOf(it.g); K.kill(it); o.idle = 0; took = true; break; } if (!took) { o.takeT = 0; break; } o.takeT -= 1; }
      o.idle += dt;
      if (o.call === 3 && h.ride && minerCell() === foot && m.ride == null && m.daze <= 0) { o.rider = true; m.ride = c; o.call = 0; }
      else if (o.call === 3 && minerCell() !== foot) o.call = 0;
      if (speed > 0 && (o.rider || o.call === 1 || (o.w > 0 && (o.w >= cap || waiting || o.idle > 2.5)))) { o.phase = 'up'; ev('hoist', { c, up: true }); }
    } else if (o.phase === 'up') {
      setStatus(o, speed > 0 ? 'Going up' : 'No power'); o.y -= speed * dt;
      if (o.y <= hy) { o.y = hy; o.phase = 'tip'; o.tipT = 0; }
    } else if (o.phase === 'tip') {
      if (o.rider) { o.rider = false; m.ride = null; const d = dirOf(c), a = hy * W + hx - d, b = hy * W + hx + d; const to = tile[a] === 0 && struct[a] !== ST.DEPOT ? a : tile[b] === 0 ? b : a; m.x = (to % W) + 0.5; m.y = hy + 1; m.vx = m.vy = 0; m.lastCell = -1; ev('ridden', { c }); }
      const side = hy * W + hx + dirOf(c); o.tipT += dt * 10; setStatus(o, 'Tipping');
      while (o.tipT >= 1 && o.load.length) { if (K.emit(o.load[o.load.length - 1], side, 'side')) { const g = o.load.pop(); o.w -= K.wOf(g); o.tipT -= 1; } else { setStatus(o, 'Nowhere to tip: the tile beside it is full'); o.tipT = 0; break; } }
      if (!o.load.length) {
        o.w = 0;
        if (o.call === 1) { const near = Math.abs(Math.floor(m.x) - hx) <= 1 && Math.abs(Math.floor(m.y - 0.45) - hy) <= 1; if (near && h.ride && m.ride == null) { o.rider = true; m.ride = c; } o.call = 0; }
        o.phase = 'down';
      }
    } else {
      setStatus(o, speed > 0 ? 'Going down' : 'No power'); o.y += speed * dt;
      if (o.y >= o.bottom) { o.y = o.bottom; o.phase = 'load'; o.idle = 0; if (o.rider) { o.rider = false; m.ride = null; m.x = hx + 0.5; m.y = o.bottom + 1; m.vx = m.vy = 0; m.lastCell = -1; ev('ridden', { c }); } }
    }
    if (o.rider) { m.x = hx + 0.5; m.y = o.y + 1; m.vx = m.vy = 0; if ((S.tick & 7) === 0) K.reveal(hx, Math.floor(o.y), K.lvl('lamp').light); }
  }
  /** Use: ride the cage (from its foot, or call it from beside the winder). -> a word for the HUD, or null. */
  K.useTarget = () => {
    const m = S.miner; if (m.ride != null || m.daze > 0) return null;
    const mc = minerCell(), mx = mc % W, my = (mc / W) | 0;
    for (const [c, o] of S.objs) {
      const def = D.byId[struct[c]]; if (!def || !def.hoist || !def.hoist.ride || o.bottom == null) continue;
      const hx = c % W, hy = (c / W) | 0;
      if (o.bottom !== hy && mc === o.bottom * W + hx) return { c, o, where: 'foot', label: 'Ride up' };
      if (Math.abs(mx - hx) <= 1 && my === hy && o.bottom !== hy) return { c, o, where: 'head', label: 'Ride down' };
    }
    return null;
  };
  K.actions.use = () => { const u = K.useTarget(); if (!u) return false; u.o.call = u.where === 'foot' ? 3 : 1; ev('called', { c: u.c }); return true; };

  // ---- carts
  const isRail = c => struct[c] === ST.RAIL || struct[c] === ST.TIP;
  function stepCart(k, dt) {
    const cx = Math.floor(k.x), c = k.y * W + cx;
    if (!isRail(c)) return false;
    let a = cx, b = cx; while (a > 0 && isRail(k.y * W + a - 1)) a--; while (b < W - 1 && isRail(k.y * W + b + 1)) b++;
    const tipX = struct[k.y * W + a] === ST.TIP ? a : struct[k.y * W + b] === ST.TIP ? b : -1;
    if (tipX < 0 || a === b) { k.status = 'Needs a tip stop at one end of the rail'; return true; }
    const home = tipX === a ? b : a, d = Math.sign(tipX - home), def = D.struct.cart, cap = Math.round(def.cap * K.lvl('carts').mult), speed = def.speed * dt;
    if (k.phase === 'load') {
      const hx = home + 0.5;
      if (Math.abs(k.x - hx) > 0.02) { k.x += Math.sign(hx - k.x) * Math.min(speed, Math.abs(hx - k.x)); k.status = 'Coming back'; return true; }
      const cell = k.y * W + home; k.takeT = (k.takeT || 0) + dt * 10; let waiting = false; k.status = k.w ? 'Filling' : 'Waiting for lumps';
      while (k.takeT >= 1) { let took = false; for (const it of K.list(cell)) if (it.mode === REST && !it.dead) { if (k.w + K.wOf(it.g) > cap) { waiting = true; continue; } k.load.push(it.g); k.w += K.wOf(it.g); K.kill(it); k.idle = 0; took = true; break; } if (!took) { k.takeT = 0; break; } k.takeT -= 1; }
      k.idle += dt;
      if (k.w > 0 && (k.w >= cap || waiting || k.idle > 3)) { k.phase = 'go'; ev('cart', { c: cell }); }
    } else if (k.phase === 'go') {
      const tx = tipX + 0.5; k.status = 'Loaded, going to tip';
      k.x += Math.sign(tx - k.x) * Math.min(speed, Math.abs(tx - k.x));
      if (Math.abs(k.x - tx) < 0.02) { k.phase = 'tip'; k.tipT = 0; }
    } else {
      const over = k.y * W + tipX + d; k.tipT += dt * 12; k.status = 'Tipping';
      while (k.tipT >= 1 && k.load.length) { if (tipX + d >= 0 && tipX + d < W && K.emit(k.load[k.load.length - 1], over, 'side')) { const g = k.load.pop(); k.w -= K.wOf(g); k.tipT -= 1; } else { k.status = 'The tip is blocked'; k.tipT = 0; break; } }
      if (!k.load.length) { k.w = 0; k.phase = 'load'; k.idle = 0; }
    }
    return true;
  }
  K.cartAt = c => S.carts.find(k => k.y * W + Math.floor(k.x) === c) || null;

  // ---- pumps and pipes
  function outlet(c) {                                     // where the pipe from pump c ends: 'tank' (the surface) or the highest open end
    const q = [c], inQ = new Set(q); let best = -1;
    for (let i = 0; i < q.length && i < 500; i++) {
      const p = q[i]; if (p < G * W) return 'tank';
      let links = 0;
      for (const n of [p - W, p + W, p - 1, p + 1]) { if (n < 0 || n >= N || Math.abs((n % W) - (p % W)) > 1 || !(back[n] & F.PIPE)) continue; links++; if (!inQ.has(n)) { inQ.add(n); q.push(n); } }
      if (p !== c && links <= 1 && (best < 0 || p < best)) best = p;
    }
    return best;
  }
  function stepPump(c, o, dt) {
    const pr = K.ratio(c); if (pr <= 0.02) return setStatus(o, 'No power');
    if ((S.tick & 31) === 0 || o.out == null) o.out = outlet(c);
    if (o.out === -1) return setStatus(o, 'Needs a pipe to carry the water away');
    o.t = (o.t || 0) + dt * 4 * K.lvl('pumps').mult * pr;
    while (o.t >= 1) {
      o.t -= 1; let src = -1, most = 0;
      for (const n of [c, c - 1, c + 1, c + W]) if (n >= 0 && n < N && ftype[n] === WATER && fluid[n] > most) { most = fluid[n]; src = n; }
      if (src < 0) { o.t = 0; return setStatus(o, 'Dry: no water to lift'); }
      if (o.out === 'tank') { if (S.town.stock.water >= 200) { o.t = 0; return setStatus(o, 'The tank is full'); } S.town.waterPart = (S.town.waterPart || 0) + 1; if (S.town.waterPart >= 4) { S.town.waterPart = 0; S.town.stock.water++; } }
      else { const e = o.out; if (tile[e] !== 0 || (fluid[e] >= 8 && ftype[e] === WATER)) { o.t = 0; return setStatus(o, 'The pipe end is under water'); } if (ftype[e] === LAVA && fluid[e]) { if (fluid[e] >= 3) { tile[e] = ROCK.OBSIDIAN; S.mapDirty = true; } fluid[e] = 0; ftype[e] = 0; ev('steam', { c: e }); } else { fluid[e]++; ftype[e] = WATER; S.wact.add(e); } }
      fluid[src]--; if (!fluid[src]) ftype[src] = 0; K.wakeAround(src);
      setStatus(o, o.out === 'tank' ? 'Pumping to the tank' : 'Pumping');
    }
  }

  // ---- drill rig: bores straight down, the cuttings come out beside it
  function wetOrGas(n) { return n >= 0 && n < N && tile[n] === 0 && (fluid[n] >= 1 ? (ftype[n] === LAVA ? 'lava' : 'water') : gas[n] >= 2 ? 'gas' : ''); }
  function stepRig(c, o, dt, def) {
    const side = c + dirOf(c);
    if (o.out.length) { o.outT = (o.outT || 0) + dt * 6; while (o.outT >= 1 && o.out.length) { if (K.emit(o.out[o.out.length - 1], side, 'side')) { o.out.pop(); o.outT -= 1; } else { o.outT = 0; return setStatus(o, 'The tile beside it is full'); } } if (o.out.length) return; }
    const pr = K.ratio(c); if (pr <= 0.02) return setStatus(o, 'No power');
    const depth = def.depth, bits = K.lvl('bits'); let y = ((c / W) | 0) + 1, n = 0; const x = c % W;
    while (y < H && n < depth && tile[y * W + x] === 0) { const w = wetOrGas(y * W + x); if (w && !o.force) return setStatus(o, `Stopped: ${w} below`); y++; n++; }
    o.done = n;
    if (n >= depth || y >= H) return setStatus(o, `Finished: ${depth} tiles down`);
    const t = y * W + x, rk = D.rocks[tile[t]];
    if (rk.hard > bits.hard) return setStatus(o, `${rk.name} is too hard for these bits`);
    if (!o.force) for (const q of [t - 1, t + 1, t + W]) { const w = wetOrGas(q); if (w) return setStatus(o, `Stopped: ${w} close by`); }
    o.p += dt * pr * bits.mult / (T.digBase * Math.pow(rk.hard, 1.35) * 1.4);
    setStatus(o, 'Drilling');
    if (o.p >= 1) { o.p = 0; K.digCell(t, { by: 'rig', collect: o.out }); }
  }
  // ---- tunneller: drives a level tunnel, trailing its own drive line
  function stepBorer(c, o, dt) {
    const d = dirOf(c), x = c % W, a = c + d;
    const pr = K.ratio(c); if (pr <= 0.02) return setStatus(o, 'No power');
    if (x + d < 1 || x + d > W - 2) return setStatus(o, 'Stopped: the edge of the claim');
    if (tile[a + W] === 0 && struct[a + W] !== ST.PLANK) return setStatus(o, 'Stopped: a drop ahead');
    const bits = K.lvl('bits');
    if (tile[a] !== 0) {
      const rk = D.rocks[tile[a]]; if (rk.hard > bits.hard + 1 || rk.hard >= 99) return setStatus(o, `${rk.name} is too hard for these bits`);
      if (!o.force) for (const q of [a + d, a - W]) { const w = wetOrGas(q); if (w) return setStatus(o, `Stopped: ${w} ahead`); }
      o.p += dt * pr * bits.mult / (T.digBase * Math.pow(rk.hard, 1.35) * 1.1);
      setStatus(o, 'Tunnelling');
      if (o.p < 1) return;
      o.p = 0; const out = []; K.digCell(a, { by: 'borer', collect: out }); o.carry = (o.carry || []).concat(out);
    } else {
      const w = wetOrGas(a); if (w && !o.force) return setStatus(o, `Stopped: ${w} ahead`);
      if (struct[a] !== 0 || K.cartAt(a)) return setStatus(o, 'Stopped: something in the way');
      o.p += dt * pr * 3; if (o.p < 1) return; o.p = 0;
    }
    if (tile[a] !== 0 || struct[a] !== 0) return;
    struct[a] = ST.BORER; sdir[a] = sdir[c]; S.objs.set(a, o); S.objs.delete(c); struct[c] = 0; back[c] |= F.WIRE; S.powerDirty = true;
    for (const g of o.carry || []) K.spawn(g, c); o.carry = [];
    ev('bored', { c: a });
  }

  K.coolAt = c => {
    if (!S.coolers || !S.coolers.length) return false;
    const x = c % W, y = (c / W) | 0, r = D.struct.cooler.reach;
    for (const k of S.coolers) if (Math.abs((k % W) - x) <= r && Math.abs(((k / W) | 0) - y) <= r && K.ratio(k) > 0.3) return true;
    return false;
  };

  K.stepMachines = dt => {
    if (S.powerDirty || S.tick % 15 === 0) power();
    S.hoistFeet.clear(); const coolers = [];
    for (const [c, o] of [...S.objs]) {
      const st = struct[c], def = D.byId[st];
      if (!def) { S.objs.delete(c); continue; }
      if (def.hoist) stepHoist(c, o, dt, def);
      else if (def.gen) stepEngine(c, o, dt, def);
      else if (st === ST.HOPPER) {
        o.t = (o.t || 0) + dt * 5;
        if (o.t >= 1 && o.items.length) { o.t = 0; const g = o.items[0]; if (K.emit(g, c + W, 'above')) { o.items.shift(); o.w -= K.wOf(g); } }
        else if (o.t > 1) o.t = 1;
        o.status = o.items.length ? `Holding ${o.w}` : 'Empty';
      }
      else if (st === ST.PUMP) stepPump(c, o, dt);
      else if (st === ST.FAN) {
        const pr = K.ratio(c); setStatus(o, pr > 0.02 ? 'Running' : 'No power');
        if (pr > 0.02 && S.tick % 15 === 0) { const r = def.reach, x = c % W, y = (c / W) | 0; let n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const q = (y + dy) * W + x + dx; if (q >= 0 && q < N && gas[q]) { gas[q]--; n++; S.gact.add(q); } } o.clearing = n > 0; }
      }
      else if (st === ST.COOLER) { coolers.push(c); setStatus(o, K.ratio(c) > 0.3 ? 'Cooling' : 'Short of power'); }
      else if (st === ST.RIG) stepRig(c, o, dt, def);
      else if (st === ST.BORER) stepBorer(c, o, dt);
      else if (st === ST.TUBE) {
        const pr = K.ratio(c); setStatus(o, pr > 0.05 ? (o.q.length || o.fly.length ? 'Sending' : 'Waiting for lumps') : 'No power');
        o.t = (o.t || 0) + dt * 3 * pr; const secs = Math.max(0.5, (((c / W) | 0) - G) / 45);
        while (o.t >= 1 && o.q.length) { o.t -= 1; o.fly.push([o.q.shift(), secs]); ev('tube', { c }); } if (!o.q.length && o.t > 1) o.t = 1;
        for (let i = o.fly.length - 1; i >= 0; i--) { o.fly[i][1] -= dt; if (o.fly[i][1] <= 0) { K.stockAdd(D.goods[o.fly[i][0]].key, 1, true); o.fly.splice(i, 1); } }
      }
      else if (st === ST.CHARGE) { o.fuse -= dt; if (o.fuse <= 0) { S.objs.delete(c); struct[c] = 0; K.blast(c); } }
      else if (st === ST.SORTER) { /* (its filter is read by the lumps) */ }
    }
    S.coolers = coolers; S.shaftDirty = false;
    for (let i = S.carts.length - 1; i >= 0; i--) if (!stepCart(S.carts[i], dt)) { const k = S.carts[i], c = k.y * W + Math.floor(k.x); for (const g of k.load) K.spawn(g, c); K.refund('cart'); S.carts.splice(i, 1); ev('cartlost', { c }); }
  };
}
