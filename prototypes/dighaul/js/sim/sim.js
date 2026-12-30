// Dig and Haul: the simulation. Pure and fixed-step (30 a second, seeded): node tests and the page run the same code.
//   const sim = createSim({ data: { materials, pieces, upgrades }, tuning, seed, save })
//   sim.setInput(ix, iy); const events = sim.step(); sim.act('place', 'belt', cell, 1); sim.serialize()
//   sim.act('lay', 'belt', 1): Lay as I drive. Every tile the machine leaves or reaches gets the piece (report #337);
//   pieces.json says which moves lay it (lay: h / v / any) and whether it goes under the machine (under: platforms).
// This file: the state, the machine (a tile at a time, drilling, hop and thrust, heat, charges), the lumps (fall, heap,
// roll, sink in mud) and saving. rig.js: every piece. hq.js: money, stock, upgrades.
// There is no bag and nothing is ever carried: a lump moves only by gravity, by the rig, or pushed by the plough.
import { W, H, G, N, SUB, SW, SH, DT, HQ, P, BACK, F, HEADS, HEAD_CLS, buildDefs, hash2, packBytes, unpackBytes } from './defs.js';
import { generate } from './world.js';
import { createRig } from './rig.js';
import { createHq } from './hq.js';

export { DT };

export function createSim({ data, tuning, seed = 1, save = null }) {
  const D = buildDefs(data), T = tuning;
  if (save) seed = save.seed;
  const gen = generate(seed, D), NS = SW * SH;
  const S = {
    v: 1, seed, tick: 0, base: gen.tile.slice(), tile: gen.tile, ore: gen.ore, rich: gen.rich, hot: gen.hot,
    back: new Uint8Array(N), seen: new Uint8Array(N), sig: new Uint8Array(N), piece: new Uint8Array(N),
    flag: new Uint8Array(NS), lk: new Uint8Array(NS), lv: new Uint8Array(NS), ldx: new Int8Array(NS), ldy: new Int8Array(NS), lmt: new Uint8Array(NS), ldur: new Uint8Array(NS), lrest: new Uint16Array(NS), lst: new Uint8Array(NS),
    objs: new Map(), lifts: [], beltsR: [], beltsL: [], tubes: [], hoppers: [], relays: [], lumps: 0, beltTick: 0,
    m: { x: HQ.start[0], y: HQ.start[1], fx: HQ.start[0], fy: HQ.start[1], p: 1, mode: 'idle', dx: 1, ddx: 0, ddy: 1, drilling: false, dig: 0, digT: 1, digC: -1, fuel: 0, heat: 0, over: false, stun: 0, head: 0, hang: 0, falls: 0, thrust: false, chargeAt: 0 },
    hq: { level: 1, credits: T.startCredits, stock: {}, got: {}, up: {} },
    stats: { dug: 0, delivered: 0, value: 0, lost: 0, deepest: 0, placed: 0, spent: 0 },
    falls: [], charges: [], in: { x: 0, y: 0 }, noteAt: {},
  };
  let ev = [];
  const emit = (type, d) => { ev.push(d ? Object.assign({ type }, d) : { type }); };
  /** A message event, at most once every two seconds for each kind. */
  const note = (type, d) => { if ((S.noteAt[type] || -999) + 60 > S.tick) return; S.noteAt[type] = S.tick; emit(type, d); };
  const isIntake = c => ((c / W) | 0) === HQ.y && (c % W === HQ.intakes[0] || c % W === HQ.intakes[1]);
  const mud = D.rocks.map(r => (r && r.mud ? 1 : 0));
  const X = { S, D, T, emit, note, isIntake };
  const K = X.K = createHq(X);
  const rig = createRig(X);
  const { lk, lv, ldx, ldy, lmt, ldur, lrest, lst, flag } = S;

  // ---------------------------------------------------------------- lumps
  const free = i => { const f = flag[i]; return f !== F.solid && f !== F.slip && !lk[i]; };
  /** Put a new lump at a place. False when the place is taken. An intake pays for it, a hopper's mouth swallows it. */
  function spawn(i, k) {
    const f = flag[i]; if (f === F.solid || f === F.slip || lk[i]) return false;
    if (f === F.intake) { K.deliver(k, i); return true; }
    if (f === F.mouth) return rig.hopperTake(i, k);
    lk[i] = k; lv[i] = (hash2(i, S.tick, k) * 4) | 0; ldur[i] = 0; lrest[i] = 0; S.lumps++; return true;
  }
  function moveLump(i, j, dx, dy, dur = 1) {
    const k = lk[i], f = flag[j]; lk[i] = 0; ldur[i] = 0; lrest[i] = 0;
    if (f === F.intake) { S.lumps--; K.deliver(k, j); return; }
    if (f === F.mouth && rig.hopperTake(j, k)) { S.lumps--; return; }
    lk[j] = k; lv[j] = lv[i]; ldx[j] = -dx; ldy[j] = -dy; lmt[j] = S.tick & 255; ldur[j] = dur; lrest[j] = 0; lst[j] = stamp;
  }
  X.free = free; X.spawn = spawn; X.moveLump = moveLump;
  X.dropLump = i => { if (lk[i]) { lk[i] = 0; ldur[i] = 0; lrest[i] = 0; S.lumps--; } };
  let stamp = 1;
  function stepLumps() {
    const t = S.tick, mudLimit = (T.mudTime * 30) >> 2, mudTick = (t & 3) === 0;
    for (let sy = SH - 1; sy >= 0; sy--) {
      const row = sy * SW, flip = (t + sy) & 1;
      for (let n = 0; n < SW; n++) {
        const sx = flip ? SW - 1 - n : n, i = row + sx;
        if (!lk[i] || lst[i] === stamp) continue;
        if (ldur[i] && ((t - lmt[i]) & 255) >= ldur[i]) ldur[i] = 0;
        if (sy === SH - 1) continue;
        if (flag[i] === F.boot && sy % SUB === SUB - 1) continue;      // (a lift's bottom tile is a tray: nothing falls out of it)
        const b = i + SW, fb = flag[b];
        if (fb !== F.solid && fb !== F.slip && !lk[b]) { moveLump(i, b, 0, 1); continue; }
        const fi = flag[i], chute = fi === F.chuteR ? 1 : fi === F.chuteL ? -1 : 0;
        if (chute || fb === F.slip || lk[b]) {
          // on a lump or a slope: roll off sideways and down (a chute only its own way; a heap either, a little slowly)
          let moved = false;
          if (chute) { const s = i + chute; if (free(s)) { if (free(s + SW)) moveLump(i, s + SW, chute, 1); else moveLump(i, s, chute, 0); moved = true; } else if (sx % SUB === (chute > 0 ? SUB - 1 : 0) && rig.feedAt(s, lk[i], chute)) { X.dropLump(i); moved = true; } }
          else if (fb === F.slip || hash2(i, t, 3) < 0.6) {
            const d0 = hash2(sx, t >> 1, sy) < 0.5 ? 1 : -1;
            for (const d of [d0, -d0]) { const s = i + d; if (free(s) && free(s + SW)) { moveLump(i, s + SW, d, 1); moved = true; break; } }
          }
          if (moved) continue;
        }
        // at rest: on wet clay it sinks
        if (fb === F.solid && mud[S.tile[(((sy + 1) / SUB) | 0) * W + ((sx / SUB) | 0)]]) {
          if (mudTick && ++lrest[i] > mudLimit) { emit('sunk', { i, k: lk[i] }); S.stats.lost++; X.dropLump(i); }
        } else if (lrest[i]) lrest[i] = 0;
      }
    }
  }

  // ---------------------------------------------------------------- the ground
  function reveal(x, y, r) { const r2 = r * r; for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, Math.ceil(y + r)); yy++) for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, Math.ceil(x + r)); xx++) if ((xx - x) * (xx - x) + (yy - y) * (yy - y) <= r2) S.seen[yy * W + xx] = 1; }
  X.reveal = reveal;
  /** Break a tile of rock open. Its ore, and the rubble of hard rock, drop as lumps in the hole. */
  function breakTile(c, by) {
    const rock = S.tile[c], R = D.rocks[rock]; if (!rock || R.fixed) return false;
    const k = S.ore[c], n = k ? S.rich[c] : 0, x = c % W, y = (c / W) | 0;
    S.tile[c] = 0; S.ore[c] = 0; S.rich[c] = 0; S.seen[c] = 1; rig.refresh(c);
    let rub = by === 'fall' ? T.gravelLumps : R.rubble; if (S.lumps > T.maxLumps) rub = 0;
    const base = y * SUB * SW + x * SUB, order = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => hash2(a, c, S.tick) - hash2(b, c, S.tick));
    let q = 0; const put = kind => { while (q < 9) { const o = order[q++]; if (spawn(base + ((o / 3) | 0) * SW + (o % 3), kind)) return; } };
    for (let j = 0; j < n; j++) put(k);
    for (let j = 0; j < rub; j++) put(D.lumpId.rubble);
    S.stats.dug++; if (y - G + 1 > S.stats.deepest) S.stats.deepest = y - G + 1;
    emit('dug', { c, rock, ore: k, n, by });
    if (y > G && D.rocks[S.tile[c - W]]?.flows) S.falls.push({ c: c - W, at: S.tick + Math.max(1, Math.round(T.gravelDelay * 30)) });
    return true;
  }
  X.breakTile = breakTile;
  function stepFalls() {
    if (!S.falls.length) return;
    const due = S.falls.filter(f => f.at <= S.tick); if (!due.length) return;
    S.falls = S.falls.filter(f => f.at > S.tick);
    for (const f of due) if (D.rocks[S.tile[f.c]]?.flows && S.tile[f.c + W] === 0) { breakTile(f.c, 'fall'); emit('gravelfall', { c: f.c }); }
  }
  function stepCharges() {
    for (let n = S.charges.length - 1; n >= 0; n--) {
      const ch = S.charges[n]; if (ch.at > S.tick) continue;
      S.charges.splice(n, 1);
      const cx = ch.c % W, cy = (ch.c / W) | 0, r = ch.r;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx, y = cy + dy; if (x < 1 || x >= W - 1 || y < G || y >= H || (r > 1 && Math.abs(dx) + Math.abs(dy) > r + 1)) continue;
        const c = y * W + x; if (S.tile[c]) breakTile(c, 'blast'); else rig.wreck(c);
      }
      if (Math.abs(S.m.x - cx) <= r && Math.abs(S.m.y - cy) <= r) S.m.stun = 30;
      emit('blast', { c: ch.c, r });
    }
  }

  // ---------------------------------------------------------------- the machine
  const m = S.m;
  function footing(x, y) {
    if (y + 1 >= H) return true;
    const c = y * W + x; if (S.tile[c + W]) return true;
    if (S.back[c] & BACK.rail) return true;
    const p = S.piece[c]; if (p === P.belt || p === P.sorter || p === P.splitter) return true;
    const pb = S.piece[c + W]; return pb === P.lift || pb === P.hopper || pb === P.tube || pb === P.deck;   // (a platform is the top of the tile under)
  }
  X.footing = footing;
  const canEnter = (x, y) => { if (x < 1 || x >= W - 1 || y < 0 || y >= H) return false; const c = y * W + x; return !S.tile[c] && !isIntake(c) && !!S.sig[c]; };
  function startMove(dx, dy, mode) { m.fx = m.x; m.fy = m.y; m.x += dx; m.y += dy; m.p = 0; m.mode = mode; if (dx) m.dx = dx; m.dig = 0; m.digC = -1; layAt(m.fx, m.fy, dx, dy); }
  /** Lay as I drive: the piece goes into a tile the machine passes, when the move suits it (ladders and lifts up and
   *  down, belts, chutes and platforms sideways, tubes any way). A tile already holding it is left (a belt pointing
   *  the other way is turned, free); a tile it cannot go in is skipped. Short of credits it says so. */
  function layAt(x, y, dx, dy) {
    const L = S.lay; if (!L) return;
    const def = D.piece[L.key]; if (!def || !def.run) return;
    const how = def.lay || 'any'; if ((how === 'h' && !dx) || (how === 'v' && !dy)) return;
    const ty = def.under ? y + 1 : y; if (ty < 0 || ty >= H) return;
    const c = ty * W + x, r = rig.canPlace(L.key, c, L.dir);
    if (r.turn && L.key === 'lift') return;   // (driving along a lift never turns it: report #345)
    if (r.ok) { rig.place(L.key, c, L.dir); return; }
    if (/^Needs \d+ credits/.test(r.why)) note('laypoor', { key: L.key, cost: r.cost });
  }
  /** The blade as it enters each third of the next tile: a row of lumps touching it is pushed along, if there is room. */
  function plough(third) {
    const cap = K.val('plough'), d = m.x - m.fx, sx = m.x * SUB + (d > 0 ? third : SUB - 1 - third);
    for (let r = SUB - 1; r >= 0; r--) {
      const i = (m.y * SUB + r) * SW + sx; if (!lk[i]) continue;
      let j = i, n = 0; while (lk[j] && n <= cap) { j += d; n++; }
      if (n > cap || flag[j] === F.solid || flag[j] === F.slip) continue;
      for (let q = j; q !== i; q -= d) moveLump(q - d, q, d, 0, 2);
    }
  }
  function arrive(fell) {
    reveal(m.x, m.y, K.val('scanner'));
    if (m.y - G + 1 > S.stats.deepest) S.stats.deepest = m.y - G + 1;
    layAt(m.x, m.y, m.x - m.fx, m.y - m.fy);
    if (fell && footing(m.x, m.y)) { emit('land', { n: m.falls }); m.falls = 0; }
  }
  /** Drill the rock at a tile next to the machine. True when the tile took the machine's turn (drilling or refused). */
  function drill(tc, dx, dy) {
    const rock = S.tile[tc], R = D.rocks[rock];
    if (R.fixed) { m.dig = 0; if (R.key === 'bedrock') note('bedrock'); return true; }
    if (K.val('autohead')) { const want = HEADS.findIndex(h => HEAD_CLS[h] === R.cls); if (want >= 0 && want !== m.head && K.headOwned(want)) { m.head = want; emit('head', { head: want, auto: true }); } }
    const head = HEADS[m.head];
    if (R.cls === 'hard' && head !== 'cutter') { m.dig = 0; note('needcutter', { rock, have: K.headOwned(2) }); return true; }
    if (m.over) { m.dig = 0; note('toohot'); return true; }
    const right = HEAD_CLS[head] === R.cls, pw = right ? 1 : T.wrongHead;
    if (m.digC !== tc) { m.digC = tc; m.dig = 0; }
    m.digT = T.digBase * R.hard * (S.ore[tc] ? T.oreHard : 1) / (K.val('drill') * pw);
    m.dig += DT; m.ddx = dx; m.ddy = dy; m.drilling = true; if (dx) m.dx = dx;
    if (S.tick % 4 === 0) emit('chip', { c: tc, rock, ore: S.ore[tc] });
    if (!right && m.dig > 0.5) note('slowhead', { rock, want: HEADS.findIndex(h => HEAD_CLS[h] === R.cls) });
    if (m.dig >= m.digT) { breakTile(tc, 'drill'); m.dig = 0; m.digC = -1; }
    return true;
  }
  function stepMachine() {
    const c0 = m.y * W + m.x;
    // heat
    if (S.hot[c0] && K.val('cooling') > 0) m.heat = Math.min(100, m.heat + T.heatUp * K.val('cooling') * DT); else m.heat = Math.max(0, m.heat - T.heatDown * DT);
    if (!m.over && m.heat >= 100) { m.over = true; emit('overheat'); } else if (m.over && m.heat < 55) { m.over = false; emit('cooled'); }
    m.drilling = false;
    if (m.stun > 0) { m.stun--; return; }
    if (m.mode !== 'idle') {
      const spd = m.mode === 'fall' ? Math.min(16, T.fallSpeed + m.falls * 3) : K.val('tracks') * (m.over ? 0.5 : 1), before = m.p;
      m.p += spd * DT;
      if (m.mode === 'move' && m.y === m.fy && K.val('plough') > 0) for (let k = 0; k < SUB; k++) { const th = (k + 0.5) / SUB; if (before < th && m.p >= th) plough(k); }
      if (m.p < 1) return;
      m.p = 1; const fell = m.mode === 'fall'; m.mode = 'idle'; arrive(fell);
    }
    const c = m.y * W + m.x, foot = footing(m.x, m.y), ix = S.in.x, iy = ix ? 0 : S.in.y;
    m.thrust = false;
    if (!foot) {
      // in the air: thrust up, drift or drill sideways while fuel lasts, hang a moment after a hop, then fall
      if (m.fuel > 0.05) {
        const tx = m.x + ix, ty = m.y + iy, tc = ty * W + tx;
        if ((ix || iy < 0) && tx > 0 && tx < W - 1 && ty >= 0 && S.sig[tc] && S.tile[tc]) { m.fuel = Math.max(0, m.fuel - DT * 1.5); m.thrust = true; drill(tc, ix, iy); return; }
        if (iy < 0 && m.fuel >= 1 && canEnter(m.x, m.y - 1)) { m.fuel -= 1; startMove(0, -1, 'move'); m.thrust = true; m.hang = T.hangTicks; return; }
        if (ix && canEnter(m.x + ix, m.y)) { m.fuel = Math.max(0, m.fuel - 0.25); startMove(ix, 0, 'move'); m.thrust = true; m.hang = T.hangTicks; return; }
        if (m.hang > 0 && iy <= 0) { m.hang--; m.fuel = Math.max(0, m.fuel - DT * 0.5); m.thrust = true; return; }
      }
      m.falls++; startMove(0, 1, 'fall'); if (!S.sig[m.y * W + m.x]) note('stranded'); return;
    }
    m.fuel = Math.min(K.val('thrust'), m.fuel + T.fuelBack * DT); m.hang = 0; m.falls = 0;
    if (!ix && !iy) { m.dig = 0; m.digC = -1; return; }
    const tx = m.x + ix, ty = m.y + iy; if (tx < 0 || tx >= W || ty < 0 || ty >= H) return;
    const tc = ty * W + tx; if (ix) m.dx = ix;
    if (!S.sig[tc]) { m.dig = 0; note('nosignal'); return; }
    if (S.tile[tc]) { drill(tc, ix, iy); return; }
    m.dig = 0; m.digC = -1;
    if (isIntake(tc)) return;
    if (iy < 0) {
      if (S.back[c] & BACK.rail) { startMove(0, -1, 'move'); m.hang = T.hangTicks; return; }
      if (m.fuel >= 1) { m.fuel -= 1; startMove(0, -1, 'move'); m.thrust = true; m.hang = T.hangTicks; return; }
      note('noclimb'); return;
    }
    startMove(ix, iy, 'move');
  }

  // ---------------------------------------------------------------- one step
  function step() {
    S.tick++; stamp = (S.tick & 127) + 1;
    stepMachine(); stepFalls(); stepCharges();
    rig.step();
    stepLumps();
    const out = ev; ev = []; return out;   // (what act() did since the last step is in here too)
  }

  /** Everything a player can do besides driving. Returns true (or a name) when it happened. */
  function act(name, a, b, c) {
    switch (name) {
      case 'place': return rig.place(a, b, c);
      case 'remove': return rig.remove(a);
      case 'flip': return rig.flip(a);
      case 'lay': { const def = a && D.piece[a]; S.lay = def && def.run && K.unlocked(a) ? { key: a, dir: b ?? 1 } : null; if (S.lay) layAt(m.x, m.y, 1, 1); return !!S.lay; }
      case 'hopper': return rig.setHopper(a, b);
      case 'sorter': return rig.setSorter(a, b);
      case 'head': {
        let h = typeof a === 'number' ? a : m.head; if (typeof a !== 'number') for (let n = 0; n < 3; n++) { h = (h + 1) % 3; if (K.headOwned(h)) break; }
        if (!K.headOwned(h) || h === m.head) return false; m.head = h; m.dig = 0; emit('head', { head: h }); return true;
      }
      case 'charge': {
        if (!(K.val('charges') > 0) || S.tick < m.chargeAt || S.hq.credits < T.chargeCost || m.y < G) return false;
        S.hq.credits -= T.chargeCost; m.chargeAt = S.tick + Math.round(T.chargeWait * 30);
        S.charges.push({ c: m.y * W + m.x, at: S.tick + Math.round(T.chargeFuse * 30), r: K.val('charges') }); emit('charge', { c: m.y * W + m.x }); return true;
      }
      case 'recall': {
        // the winch home: free when the machine has lost the signal, a small fee otherwise
        const lost = !S.sig[m.y * W + m.x], fee = lost ? 0 : Math.min(T.recallCost, S.hq.credits);
        S.hq.credits -= fee; m.x = m.fx = HQ.start[0]; m.y = m.fy = HQ.start[1]; m.p = 1; m.mode = 'idle'; m.falls = 0; m.dig = 0; m.digC = -1; m.stun = 20; m.fuel = K.val('thrust');
        emit('recall', { fee }); return true;
      }
      case 'upgrade': return K.upgrade(a);
      case 'hqup': return K.hqUp();
      default: return false;
    }
  }

  // ---------------------------------------------------------------- saving
  function serialize() {
    const lumps = []; for (let i = 0; i < NS; i++) if (lk[i]) lumps.push(i, lk[i]);
    return { v: 2, seed: S.seed, tick: S.tick, tile: packBytes(S.tile), ore: packBytes(S.ore), rich: packBytes(S.rich), back: packBytes(S.back), seen: packBytes(S.seen),
      objs: [...S.objs.values()].map(o => { const q = JSON.parse(JSON.stringify(o)); delete q.moved; return q; }), lifts: S.lifts.map(l => ({ boot: l.boot, len: l.len, ph: l.ph, b: l.b })), lumps,
      m: { ...m }, hq: JSON.parse(JSON.stringify(S.hq)), stats: { ...S.stats }, falls: S.falls.map(f => ({ ...f })), charges: S.charges.map(f => ({ ...f })) };
  }
  function load(g) {
    S.tick = g.tick | 0;
    unpackBytes(g.tile, S.tile); unpackBytes(g.ore, S.ore); unpackBytes(g.rich, S.rich); unpackBytes(g.back, S.back); unpackBytes(g.seen, S.seen);
    Object.assign(m, g.m); S.hq = X.S.hq = { level: g.hq.level | 0 || 1, credits: +g.hq.credits || 0, stock: { ...g.hq.stock }, got: { ...g.hq.got }, up: { ...g.hq.up } };
    Object.assign(S.stats, g.stats); S.falls = (g.falls || []).map(f => ({ ...f })); S.charges = (g.charges || []).map(f => ({ ...f }));
    const objs = (g.objs || []).map(o => { const q = { ...o }; delete q.moved; return q; });
    if (!(g.v >= 2)) {
      // saves from before platforms sat on the top of their tile (report #340): a deck was a floor across the bottom
      // of its tile, so it moves down one tile to stay the same floor; with no open tile there, its price comes back
      const taken = new Set(objs.filter(o => o.id !== P.deck).map(o => o.c));
      for (const o of objs.filter(q => q.id === P.deck).sort((a, b) => b.c - a.c)) { const to = o.c + W; if (to < N && !S.tile[to] && !taken.has(to) && !isIntake(to)) o.c = to; else { o.gone = true; S.hq.credits += D.piece.deck.cost; } if (!o.gone) taken.add(o.c); }
    }
    // a relay was a main piece until report #348: it moves to the back wall of the same tile
    for (const q of objs) if (q.id === P.relay) { q.gone = true; S.back[q.c] |= BACK.relay; }
    for (const q of objs) { if (q.gone) continue; S.objs.set(q.c, q); S.piece[q.c] = q.id; }
    rig.rebuild(g.lifts || []);
    for (let n = 0; n < (g.lumps || []).length; n += 2) { const i = g.lumps[n]; if (i >= 0 && i < NS && !lk[i] && flag[i] !== F.solid && flag[i] !== F.slip) { lk[i] = g.lumps[n + 1]; lv[i] = i & 3; S.lumps++; } }
  }

  if (save) load(save);
  else {
    for (let y = 0; y < G + 3; y++) for (let x = 0; x < W; x++) S.seen[y * W + x] = 1;
    m.fuel = K.val('thrust'); rig.rebuild([]); reveal(m.x, m.y, K.val('scanner') + 1);
  }

  return { S, D, T, K, rig, step, act, serialize, setInput: (x, y) => { S.in.x = Math.sign(x); S.in.y = Math.sign(y); }, footing, isIntake, free, spawn, breakTile, reveal };
}
