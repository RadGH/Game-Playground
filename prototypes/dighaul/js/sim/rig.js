// Dig and Haul: the rig. Every piece the player builds, how each moves lumps, and the signal they all need.
//   Belt      lumps on it ride one lump-place every `beltspeed` ticks; what will not fit piles up and spills.
//   Lift      a run of lift tiles in one column: the bottom tile (the boot) is open, buckets scoop from it, ride up and
//             tip into the tile beside the top. A belt, chute or tube that ends against its side puts lumps straight into
//             the bucket passing that height (report #342: belts against a lift partway up only piled up). Any height: a whole column of lift tiles is one lift (owner 12-27: no height
//             limit, no Taller lifts upgrade; report #334 found 6-tall lifts tipping out halfway up a stack).
//   Chute     a slope lumps slide down. Hopper: swallows, stores, lets out at a rate. Deck (shown as Platform): a thin
//             floor across the TOP of its tile, flush with the ground beside it (report #340), for the machine and lumps.
//   Sorter    a belt whose trapdoor drops the ticked kinds. Splitter: drops every second lump.
//   Tube      a closed pipe, one lump a tile, any of four ways; its open end sucks from the tile behind.
//   Relay     carries the signal. Relay, rail and lamp sit on the back wall: any main piece fits in front (report #348).
//   A lift has ONE tipping side, the same on all its tiles (report #345): a tile built onto it takes the lift's side, and
//   turning any tile turns the whole lift. Lumps lying on its head are swept off to that side (report #349).
// Pieces cost credits; taking one down gives the whole price back (owner report #336). Nothing runs outside the signal.
import { W, H, G, N, SUB, SW, HQ, P, BACK, F, DIR4 } from './defs.js';

const BELTISH = id => id === P.belt || id === P.sorter || id === P.splitter;

export function createRig(X) {
  const { S, D, T, emit, note, isIntake } = X, K = X.K;
  const backKey = b => (b & BACK.lamp ? 'lamp' : b & BACK.relay ? 'relay' : b & BACK.rail ? 'rail' : '');   // what Take down reaches first on the back wall
  const { lk, flag, lst } = S;
  const subBase = c => ((c / W) | 0) * SUB * SW + (c % W) * SUB;

  // ---------------------------------------------------------------- what a tile is to lumps
  function squeeze(i) {
    // a lump caught inside something solid: up first, then anywhere close; lost only if walled in
    for (let j = i - SW, n = 0; j >= 0 && n < 9; j -= SW, n++) { if (flag[j] === F.solid || flag[j] === F.slip) continue; if (!lk[j]) { X.moveLump(i, j, 0, 0, 0); return; } }
    for (const d of [-1, 1, -2, 2, -3, 3]) for (const dy of [0, -SW, SW]) { const j = i + d + dy; if (j >= 0 && j < flag.length && X.free(j)) { X.moveLump(i, j, 0, 0, 0); return; } }
    X.dropLump(i); S.stats.lost++;
  }
  function refresh(c) {
    const b = subBase(c), o = S.objs.get(c), t = S.tile[c];
    const fill = v => { for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) flag[b + r * SW + q] = v; };
    const set = (q, r, v) => { flag[b + r * SW + q] = v; };
    fill(t ? F.solid : isIntake(c) ? F.intake : F.open);
    if (!t && o) {
      if (BELTISH(o.id)) { set(0, 2, F.solid); set(1, 2, F.solid); set(2, 2, F.solid); }
      else if (o.id === P.deck) { set(0, 0, F.solid); set(1, 0, F.solid); set(2, 0, F.solid); }
      else if (o.id === P.chute) { const R = o.dir > 0; fill(R ? F.chuteR : F.chuteL); set(R ? 0 : 2, 1, F.slip); set(R ? 0 : 2, 2, F.solid); set(1, 2, F.slip); }
      else if (o.id === P.hopper) {
        fill(F.solid);
        for (let q = 0; q < 3; q++) { const i = b + q; if (lk[i] && o.store.length < K.val('hoppers')) { o.store.push(lk[i]); X.dropLump(i); } }
        if (o.store.length < K.val('hoppers')) for (let q = 0; q < 3; q++) set(q, 0, F.mouth);
      }
      else if (o.id === P.lift) fill(o.boot ? F.boot : F.solid);
      else if (o.id === P.tube) fill(F.solid);
    }
    for (let r = 2; r >= 0; r--) for (let q = 0; q < 3; q++) { const i = b + r * SW + q; if (!lk[i]) continue; const f = flag[i]; if (f === F.solid || f === F.slip) squeeze(i); else if (f === F.intake) { const k = lk[i]; X.dropLump(i); K.deliver(k, i); } }
  }
  /** A hopper's mouth takes a lump. False when it has just filled. */
  function hopperTake(i, k) {
    const c = (((i / SW) | 0) / SUB | 0) * W + (((i % SW) / SUB) | 0), o = S.objs.get(c); if (!o || o.id !== P.hopper) return false;
    const cap = K.val('hoppers'); if (o.store.length >= cap) return false;
    o.store.push(k); if (o.store.length >= cap) { const b = subBase(c); for (let q = 0; q < 3; q++) flag[b + q] = F.solid; }
    return true;
  }

  // ---------------------------------------------------------------- the signal
  function signal() {
    S.sig.fill(0);
    for (let y = 0; y < G; y++) for (let x = 1; x < W - 1; x++) S.sig[y * W + x] = 1;
    const disc = (cx, cy, r) => { const r2 = r * r; for (let y = Math.max(G, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(W - 2, Math.ceil(cx + r)); x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) S.sig[y * W + x] = 1; };
    disc(HQ.cx, HQ.y, K.val('aerial'));
    for (const o of S.relays) o.on = false;
    for (let again = true; again;) { again = false; for (const o of S.relays) if (!o.on && S.sig[o.c]) { o.on = true; again = true; disc(o.c % W, (o.c / W) | 0, K.val('relay')); } }
  }

  // ---------------------------------------------------------------- lists rebuilt when the rig changes
  function spill(c, kinds) { const b = subBase(c); for (const k of kinds) { let done = false; for (let n = 0; n < 9 && !done; n++) done = X.spawn(b + ((n / 3) | 0) * SW + (n % 3), k); if (!done) for (const d of [-3, 3, -3 * SW]) { if (done) break; for (let n = 0; n < 9 && !done; n++) { const j = b + d + ((n / 3) | 0) * SW + (n % 3); if (j >= 0) done = X.spawn(j, k); } } if (!done) S.stats.lost++; } }
  /** Which lift a lift tile belongs to (rebuilt with the lifts). */
  const liftAt = new Map();
  /** A belt, chute or tube ends against a lift tile: the bucket passing that height takes the lump if it has room.
   *  The bottom tile is open (lumps fall in the usual way). The top tile takes them too (report #344), but not from the
   *  side it tips to: they would only go round. d: which way the lump is moving (0 = from above). */
  function feedSide(c, kind, d = 0) {
    const l = liftAt.get(c); if (!l || !S.sig[l.boot]) return false;
    const lvl = ((l.boot - c) / W) | 0; if (lvl <= 0 || (lvl === l.len - 1 && d === -liftDir(l))) return false;
    if (D.lumps[kind].heavy && !(K.val('heavy') > 0)) { note('tooheavy', { c: l.boot }); return false; }
    const b = l.b[lvl]; if (!b || b.length >= K.val('buckets')) return false;
    b.push(kind); emit('feed', { c }); return true;
  }
  /** feedSide for a lump place (the sim's chutes use it). */
  const feedAt = (j, kind, d = 0) => { const c = (((j / SW) | 0) / SUB | 0) * W + (((j % SW) / SUB) | 0); return S.piece[c] === P.lift && feedSide(c, kind, d); };
  const liftDir = l => S.objs.get(l.boot).dir || 1;
  /** Every tile of the lift through this tile gets the same tipping side. */
  function setLiftDir(c, dir) { for (const st of [-W, W]) for (let q = c; S.piece[q] === P.lift; q += st) S.objs.get(q).dir = dir; }
  function rebuildLifts(saved = null) {
    const old = new Map(S.lifts.map(l => [`${l.boot}:${l.len}`, l])), max = H, next = [];
    for (const o of S.objs.values()) if (o.id === P.lift) o.boot = false;
    for (let x = 1; x < W - 1; x++) for (let y = H - 1; y >= 0; y--) {
      const c = y * W + x; if (S.piece[c] !== P.lift) continue;
      let len = 1; while (len < max && y - len >= 0 && S.piece[c - len * W] === P.lift) len++;
      const key = `${c}:${len}`, had = old.get(key), o = S.objs.get(c); o.boot = true;
      if (had) { old.delete(key); next.push(had); } else { const sv = saved?.find(l => l.boot === c && l.len === len); next.push({ boot: c, len, ph: sv ? sv.ph : 0, b: sv ? sv.b.map(a => [...a]) : Array.from({ length: len }, () => []), state: 'run' }); }
      y -= len - 1;
    }
    S.lifts = next; liftAt.clear();
    for (const l of next) { setLiftDir(l.boot, liftDir(l)); for (let k = 0; k < l.len; k++) liftAt.set(l.boot - k * W, l); }
    for (const o of S.objs.values()) if (o.id === P.lift) refresh(o.c);
    for (const l of old.values()) l.b.forEach((kinds, k) => spill(l.boot - Math.min(k, l.len - 1) * W, kinds));   // (a lift that is gone drops what it carried)
  }
  function lists() {
    const all = [...S.objs.values()];
    S.beltsR = all.filter(o => BELTISH(o.id) && o.dir > 0).sort((a, b) => (b.c % W) - (a.c % W));
    S.beltsL = all.filter(o => BELTISH(o.id) && o.dir < 0).sort((a, b) => (a.c % W) - (b.c % W));
    S.tubes = all.filter(o => o.id === P.tube); S.hoppers = all.filter(o => o.id === P.hopper);
  }
  function listRelays() { const was = new Map(S.relays.map(o => [o.c, o.on])); S.relays = []; for (let c = 0; c < N; c++) if (S.back[c] & BACK.relay) S.relays.push({ c, on: !!was.get(c) }); }
  function rebuild(savedLifts) { lists(); listRelays(); for (let c = 0; c < N; c++) refresh(c); rebuildLifts(savedLifts); signal(); }

  // ---------------------------------------------------------------- placing and removing
  /** May this piece go here? `{ ok, why, cost, turn }` (turn: the same piece is there and would only be turned). */
  function canPlace(key, c, dir = 1) {
    const def = D.piece[key], x = c % W, y = (c / W) | 0, cost = def.cost;
    const no = why => ({ ok: false, why, cost });
    if (!K.unlocked(key)) return no(`${def.name} comes with an upgrade at HQ.`);
    if (c < 0 || c >= N || x < 1 || x >= W - 1) return no('Outside the claim.');
    if (S.tile[c]) return no(D.rocks[S.tile[c]].fixed ? 'Nothing can be built here.' : 'Rock: drill it out first.');
    if (isIntake(c)) return no('That is the HQ intake.');
    if (!S.sig[c]) return no('No signal here. Build a relay closer.');
    if (def.layer === 'back') { if (S.back[c] & BACK[key]) return no(`A ${def.name.toLowerCase()} is here already.`); }
    else {
      const o = S.objs.get(c);
      if (o) { if (o.id === def.id && def.dir !== 'none' && o.dir !== dir) return { ok: true, why: '', cost: 0, turn: true, note: key === 'lift' ? `Turns this whole lift to tip ${dir > 0 ? 'right' : 'left'}, free.` : '' }; return no(o.id === def.id ? `A ${def.name.toLowerCase()} is here already.` : `The ${D.mainById[o.id].name.toLowerCase()} is in the way.`); }
      if (y < 1) return no('Too high.');
    }
    if (S.hq.credits < cost) return no(`Needs ${cost} credits. Lumps that reach HQ pay for it.`);
    return { ok: true, why: '', cost, note: '' };
  }
  function place(key, c, dir = 1) {
    const r = canPlace(key, c, dir); if (!r.ok) return false;
    const def = D.piece[key];
    if (r.turn) return flip(c, dir);
    S.hq.credits -= r.cost; S.stats.placed++; S.stats.spent += r.cost;
    if (def.layer === 'back') { S.back[c] |= BACK[key]; if (key === 'lamp') X.reveal(c % W, (c / W) | 0, 2.5); if (key === 'relay') { listRelays(); signal(); X.reveal(c % W, (c / W) | 0, 3); } emit('placed', { c, key }); return true; }
    const o = { id: def.id, c, dir: def.dir === 'none' ? 0 : dir };
    if (BELTISH(def.id)) { o.wear = 0; o.burnt = false; }
    if (def.id === P.hopper) { o.store = []; o.rate = 1; }
    if (def.id === P.sorter) o.drop = { rubble: true };
    if (def.id === P.splitter) o.n = 0;
    if (def.id === P.tube) { o.k = 0; o.p = 0; }
    if (def.id === P.lift) { const by = S.objs.get(c - W)?.id === P.lift ? S.objs.get(c - W) : S.objs.get(c + W); if (by?.id === P.lift) o.dir = by.dir || o.dir; }   // (joining a lift never turns it; joining two, the upper one's side holds)
    S.objs.set(c, o); S.piece[c] = def.id; lists();
    if (def.id === P.lift) { setLiftDir(c, o.dir); rebuildLifts(); } else refresh(c);
    emit('placed', { c, key }); return true;
  }
  /** Take down what is in a tile: the main piece first, then what is on the back wall. Returns its name. */
  function remove(c, { pay = true } = {}) {
    const o = S.objs.get(c); let def = null;
    if (o) {
      def = D.mainById[o.id]; S.objs.delete(c); S.piece[c] = 0; lists();
      if (o.id === P.hopper) { refresh(c); spill(c, o.store); } else if (o.id === P.tube) { refresh(c); if (o.k) spill(c, [o.k]); } else { refresh(c); if (o.id === P.lift) rebuildLifts(); }   // (the tile itself is cleared first: a lift tile left solid held lumps up in mid-air, report #346)
    } else if (S.back[c]) { const key = backKey(S.back[c]); def = D.piece[key]; S.back[c] &= ~BACK[key]; if (key === 'relay') { listRelays(); signal(); } }
    if (!def) return false;
    const back = pay && !(o && o.burnt) ? def.cost : 0; S.hq.credits += back;
    emit(pay ? 'removed' : 'wreck', { c, key: def.key, back }); return def.name;
  }
  const wreck = c => { let any = false; while (S.objs.has(c) || S.back[c]) { remove(c, { pay: false }); any = true; } return any; };
  function flip(c, to = null) {
    const o = S.objs.get(c); if (!o) return false; const def = D.mainById[o.id];
    if (o.id === P.lift) setLiftDir(c, to ?? -(o.dir || 1)); else if (def.dir === 'h') o.dir = to ?? -o.dir; else if (def.dir === 'v4') o.dir = to ?? (o.dir + 1) % 4; else return false;
    lists(); refresh(c); emit('turned', { c }); return true;
  }
  function setHopper(c, rate) { const o = S.objs.get(c); if (!o || o.id !== P.hopper) return false; o.rate = rate == null ? (o.rate + 1) % 3 : rate; return true; }
  function setSorter(c, key) { const o = S.objs.get(c); if (!o || o.id !== P.sorter || !D.lumpId[key]) return false; if (o.drop[key]) delete o.drop[key]; else o.drop[key] = true; return true; }

  // ---------------------------------------------------------------- running
  function runBelt(o, d, steel) {
    if (o.burnt || !S.sig[o.c]) return;
    const row = subBase(o.c) + SW, slow = S.beltTick & 1, per = K.val('beltspeed');
    for (let n = 0; n < 3; n++) {
      const q = d > 0 ? 2 - n : n, i = row + q, k = lk[i]; if (!k || lst[i] === X.stamp()) continue;
      if (D.lumps[k].heavy && slow) continue;
      if (q === 1 && o.id !== P.belt) {
        const down = o.id === P.sorter ? !!o.drop[D.lumps[k].key] : (o.n & 1) === 1, j = i + 2 * SW;
        if (down && j < flag.length && X.free(j)) { X.moveLump(i, j, 0, 2, 2); if (o.id === P.splitter) o.n++; continue; }
        if (X.free(i + d)) { X.moveLump(i, i + d, d, 0, per); if (o.id === P.splitter) o.n++; }
        continue;
      }
      if (X.free(i + d)) X.moveLump(i, i + d, d, 0, per);
      else if (q === (d > 0 ? 2 : 0) && S.piece[o.c + d] === P.lift && feedSide(o.c + d, k, d)) X.dropLump(i);
    }
    void steel;
  }
  function stepBelts() {
    if (S.tick % K.val('beltspeed')) return;
    S.beltTick++;
    for (const o of S.beltsR) runBelt(o, 1); for (const o of S.beltsL) runBelt(o, -1);
  }
  function stepBurn() {
    if (S.tick % 30 || K.val('steel')) return;
    for (const list of [S.beltsR, S.beltsL]) for (const o of list) if (S.hot[o.c] && !o.burnt) { if (++o.wear >= T.burnTime) { o.burnt = true; emit('burnt', { c: o.c }); } else if (o.wear === 3) note('burning', { c: o.c }); }
  }
  function scoop(l) {
    const cap = K.val('buckets'), heavyOk = K.val('heavy') > 0, b = subBase(l.boot), out = []; let heavy = false;
    for (let r = 2; r >= 0 && out.length < cap; r--) for (let q = 0; q < 3 && out.length < cap; q++) { const i = b + r * SW + q, k = lk[i]; if (!k) continue; if (D.lumps[k].heavy && !heavyOk) { heavy = true; continue; } out.push(k); X.dropLump(i); }
    if (heavy && !out.length) note('tooheavy', { c: l.boot });
    return out;
  }
  /** Lumps lying on a lift's head: swept a place at a time to the side it tips; with rock in the way they go into the
   *  top bucket instead (report #349: they lay there for good). */
  function sweepHead(l, per) {
    const c = l.boot - l.len * W; if (l.len < 2 || c < 0 || S.piece[c]) return;
    const d = liftDir(l), row = subBase(c) + 2 * SW, top = l.b[l.len - 1];
    for (let n = 0; n < 3; n++) {
      const i = row + (d > 0 ? 2 - n : n), k = lk[i]; if (!k || lst[i] === X.stamp()) continue;
      if (X.free(i + d)) X.moveLump(i, i + d, d, 0, per);
      else if (top.length < K.val('buckets') && !(D.lumps[k].heavy && !(K.val('heavy') > 0))) { top.push(k); X.dropLump(i); }
    }
  }
  function stepLifts() {
    const spd = K.val('liftspeed'), per = K.val('beltspeed'), sweep = S.tick % per === 0;
    for (const l of S.lifts) {
      if (!S.sig[l.boot]) { l.state = 'nosignal'; continue; }
      if (sweep) sweepHead(l, per);
      if (l.ph >= 1) {
        const top = l.b[l.len - 1], d = liftDir(l), tc = l.boot - (l.len - 1) * W + d, ob = subBase(tc), spots = d > 0 ? [0, 1, 2] : [2, 1, 0];
        while (top.length) { let ok = false; for (let n = 0; n < spots.length && !ok; n++) ok = X.spawn(ob + spots[n], top[top.length - 1]); if (!ok) break; top.pop(); }
        if (top.length) { l.state = 'blocked'; continue; }
        l.b.pop(); l.b.unshift(scoop(l)); l.ph -= 1; emit('tip', { c: tc });
      }
      l.state = 'run'; l.ph += spd / 30;
    }
  }
  function stepHoppers() {
    for (const o of S.hoppers) {
      if (!o.rate || !o.store.length || S.tick % (o.rate === 1 ? T.hopperSlow : T.hopperFast)) continue;
      const y = (o.c / W) | 0; if (y + 1 >= H) continue;
      const full = o.store.length >= K.val('hoppers');
      if (X.spawn(subBase(o.c + W) + 1, o.store[0])) { o.store.shift(); if (full) refresh(o.c); }
    }
  }
  const TUBE_OUT = [[0, 1], [1, 0], [2, 1], [1, 2]];   // where a lump leaves into the next tile: its near side
  function stepTubes() {
    const v = T.tubeSpeed / 30;
    for (const o of S.tubes) {
      if (!S.sig[o.c]) continue;
      const [dx, dy] = DIR4[o.dir], nc = o.c + dy * W + dx;
      if (o.k) {
        if (o.moved === S.tick) continue;
        o.p = Math.min(1, o.p + v); if (o.p < 1) continue;
        const no = S.objs.get(nc);
        if (no && no.id === P.tube) { if (!no.k && (no.dir + 2) % 4 !== o.dir) { no.k = o.k; no.p = 0; no.moved = S.tick; o.k = 0; o.p = 0; } }
        else if (nc >= 0 && nc < N) { const [q, r] = TUBE_OUT[o.dir]; if (X.spawn(subBase(nc) + r * SW + q, o.k) || (S.piece[nc] === P.lift && feedSide(nc, o.k, dx))) { o.k = 0; o.p = 0; } }
      } else if (S.tick % 3 === 0) {
        const bc = o.c - dy * W - dx; if (bc < 0 || bc >= N || S.tile[bc]) continue;
        const bo = S.objs.get(bc); if (bo && (bo.id === P.tube || bo.id === P.lift || bo.id === P.hopper)) continue;
        const b = subBase(bc);
        for (let r = 2; r >= 0 && !o.k; r--) for (let q = 0; q < 3; q++) { const i = b + r * SW + q; if (lk[i]) { o.k = lk[i]; o.p = 0; o.moved = S.tick; X.dropLump(i); emit('suck', { c: o.c }); break; } }
      }
    }
  }
  function step() { stepBelts(); stepTubes(); stepLifts(); stepHoppers(); stepBurn(); }

  const relayStatus = r => (r.on ? { state: 'ok', text: 'Carrying the signal.' } : { state: 'bad', text: 'Out of the signal: it carries nothing.' });
  /** How a piece is doing, for its card: `{ state, text }`. */
  function status(c) {
    const o = S.objs.get(c);
    if (!o) { const r = S.back[c] & BACK.relay && S.relays.find(q => q.c === c); return r ? relayStatus(r) : null; }
    const def = D.mainById[o.id];
    if (o.burnt) return { state: 'bad', text: 'Burnt out by the hot rock. Take it down.' };
    if (def.powered && !S.sig[c]) return { state: 'bad', text: 'No signal: it has stopped.' };
    if (o.id === P.lift) { const l = S.lifts.find(q => q.boot <= c + (q.len - 1) * W && q.boot >= c && (q.boot - c) % W === 0); if (!l) return null; const n = l.b.reduce((a, q) => a + q.length, 0);
      if (!S.sig[l.boot]) return { state: 'bad', text: 'No signal at its bottom tile: it has stopped.' };
      return l.state === 'blocked' ? { state: 'bad', text: 'Stopped: nothing can leave its top. Clear the tile it tips into.', lift: l } : { state: 'ok', text: `${l.len} tall, ${n} in its buckets.`, lift: l }; }
    if (o.id === P.hopper) return { state: o.store.length >= K.val('hoppers') ? 'bad' : 'ok', text: `${o.store.length} of ${K.val('hoppers')} held.` };
    if (BELTISH(o.id) && S.hot[c] && !K.val('steel')) return { state: 'bad', text: `Beside hot rock: it burns out in ${Math.max(1, Math.round(T.burnTime - o.wear))} s.` };
    return { state: 'ok', text: '' };
  }

  X.stamp = () => (S.tick & 127) + 1;
  X.refreshSignal = signal; X.rebuildLifts = rebuildLifts; X.refreshHoppers = () => { for (const o of S.hoppers) refresh(o.c); };
  return { backKey, refresh, hopperTake, feedSide, feedAt, signal, rebuild, canPlace, place, remove, wreck, flip, setHopper, setSorter, step, status };
}
