// Your own hero, predicted (adapted from Thousandvale's client/predict.js for the 20 Hz world): every 50 ms step the
// browser moves the hero itself with the same speed and the same ground check the server uses (js/game/ground.js),
// remembers the step under its input number, and sends the input. When the server's snapshot says which input it has
// used (`ack`), the browser compares where the server put the hero with where it predicted for that input; a small
// difference shifts the prediction (and the steps since) and fades out on screen; a big one (a teleport, a respawn)
// snaps. The hero is DRAWN between the last two steps (lessons rule 28: no jitter at 144 Hz).
//
//   const P = createPredictor({ ground, combat })   P.reset(x, z)   P.step(dir{x,z}, opts) → { q, x, z }
//   P.reconcile(ack, sx, sz, { snap })   P.drawn(alpha) → { x, z }   P.decay(dt, rate)
//   P.rush(kind, dir{x,z}, metres, dt)   a leap or a charge that started with this step's cast: the next steps carry the
//                                        hero along it exactly as js/rules/combat.js startRush/stepRush do (no snap back)
//   P.busy()                             true while a dodge roll, leap or charge is moving the hero
//   P.syncStamina(ack, [v, wait, winded, max, rate])  D9: the server's stamina bar after input `ack` (the snapshot's
//                                        `stm`); the steps since are replayed with js/rules/stamina.js, so a roll is
//                                        predicted only when the server will allow it (3 rolls, then a refill)
//   P.syncAct(ack, sw, sl, every, cast)  D2 kiting: the server's swing clock (`sw` s until the next swing may start)
//                                        and slow (`sl` steps left) after input `ack`; the steps since are replayed.
//                                        D3: `cast` = { cs, cc, cn } the server's wind-up steps left, channel steps
//                                        left and the channel that follows the wind-up
//
// D3/D4 casting (owner 2026-11-29): a spell with a cast time winds up for whole steps, a channel holds you for whole
// steps; moving stops both unless Walking Cast lets you walk at a share of your speed (js/rules/casting.js — the same
// formulas combat.js uses, in the same order: held at the move, stopped by a move or a dodge, counted down after it,
// no D2 slow after a wind-up (it already held you; an instant spell still slows), no weapon swing while casting). opts.cast = { spell, steps, chan } for a
// press the server will take this step; opts.castMove = my castMoveShare. A blow that pushes the wind-up back is the
// server's to know: the next snapshot's `cs` re-bases it.
//
// D2 (owner 2026-11-29, kiting): every attack and ability start slows the hero for a few steps and walking backwards
// is slower — js/rules/kite.js kiteMoveMult, the same formula (combat.js uses it), the same step counts. The browser does not know when
// the server will let the NEXT swing start (weapon speed, haste, combos), so it keeps the server's swing clock: a held
// attack starts a predicted swing when that clock runs out, and every snapshot re-bases the clock on the server's.
import { kiteMoveMult } from '../../rules/kite.js';
import { createStamina, dodgeCost, canSpend, spend, refill } from '../../rules/stamina.js';
import { castForgiven } from '../../rules/casting.js';

export function createPredictor({ ground, combat, q0 = 0 }) {
  const swimMult = combat.swimMult ?? 0.6;
  const S = combat.stamina;
  const K = combat.kite || null;
  const st = { q: q0 >>> 0, x: 0, z: 0, px: 0, pz: 0, ox: 0, oz: 0, hist: [], stamina: 0, dash: null, rush: null, dodgeWait: 0, slow: 0, swingWait: 0, swingEvery: 1,
    cs: 0, cc: 0, cn: 0, cspell: null, ctotal: 0, cctotal: 0, sta: null, staMax: 0, staRate: 0 };   // sta: D9 my stamina bar (js/rules/stamina.js)   // D3: wind-up steps left, channel steps left, the channel after the wind-up
  const slowSteps = dt => Math.max(0, Math.round((K?.actSlowSeconds ?? 0) / dt));   // = combat.js actSlowSteps
  const dashSteps = dt => Math.max(1, Math.round((S.dodgeSeconds ?? 0.25) / dt));   // = combat.js dashSteps
  const dodgeWaitSteps = dt => dashSteps(dt) + Math.round((S.dodgeCooldown ?? 0) / dt);   // = combat.js dodgeWaitSteps
  const R = combat.rush || {};
  const rushSteps = (kind, len, dt) => kind === 'blink' ? 1 : Math.max(1, Math.round((kind === 'leap' ? (R.leapSeconds ?? 0.45) : len / (R.dashSpeed ?? 34)) / dt));   // = combat.js rushSteps
  function stopCast() { st.cs = st.cc = st.cn = 0; st.cspell = null; }
  // report #198: a wind-up at least casting.forgiveShare done goes on while you move (= combat.js stepPlayer, castForgiven)
  const forgivenOf = t => t.cs > 0 && !(t.cc > 0) && castForgiven(combat.casting, t.cs, t.ctotal);
  /** combat.js stepCasting + the press, on any state with { slow, cs, cc, cn, cspell } (the live one or a replay) */
  function castTimers(t, cast, dt) {
    if (t.cc > 0) t.cc--;
    if (t.cs > 0 && --t.cs <= 0) { t.cc = t.cn; t.cctotal = t.cn; t.cn = 0; }   // the wind-up goes off (it held you: no D2 slow after)
    if (cast && !(cast.spell && cast.spell === t.cspell && (t.cs > 0 || t.cc > 0))) {
      t.cs = t.cc = t.cn = 0;                                       // another spell stops the one in hand
      t.cspell = cast.spell || null;
      if (cast.steps > 0) { t.cs = cast.steps; t.ctotal = cast.steps; t.cn = cast.chan || 0; }
      else { t.slow = slowSteps(dt); t.cc = cast.chan || 0; t.cctotal = t.cc; }
    }
    if (!(t.cs > 0 || t.cc > 0)) t.cspell = null;
  }
  return {
    state: st,
    reset(x, z) { st.x = st.px = x; st.z = st.pz = z; st.ox = st.oz = 0; st.hist.length = 0; st.dash = null; st.rush = null; st.dodgeWait = 0; st.slow = 0; st.cs = st.cc = st.cn = 0; st.cspell = null; },
    /** true while a wind-up or a channel is running (the cast bar, the walk) */
    casting: () => st.cs > 0 || st.cc > 0,
    rush(kind, dir, len, dt) {
      const l = Math.hypot(dir.x, dir.z) || 1, n = rushSteps(kind, len, dt);
      st.rush = { dx: dir.x / l * len / n, dz: dir.z / l * len / n, steps: n, kind };
      st.dash = null;
      return n * dt;
    },
    busy: () => !!(st.rush || (st.dash && st.dash.steps > 0)),
    /** One 50 ms step. opts: speed (walk m/s), sneak, dodge, canMove, stamina, mounted, facingDir,
     *  attack (the attack button is held and I may swing), cast (a cast the server will start this step). */
    step(dir, o, dt) {
      st.q++;
      st.px = st.x; st.pz = st.z;
      let nx = st.x, nz = st.z;
      // D9: the stamina refill first, as the server's step does (js/rules/stamina.js); a bar not heard of yet starts from
      // the snapshot's number
      if (!st.sta && o.maxStamina > 0) { st.sta = createStamina(o.stamina ?? o.maxStamina); st.staMax = o.maxStamina; st.staRate = o.staminaRegen || 0; }
      if (st.sta) refill(st.sta, st.staRate, st.staMax, dt);
      const slowed = st.slow > 0;                                 // = combat.js stepPlayer: counted before the move
      if (slowed) st.slow--;
      const dashing = (st.dash && st.dash.steps > 0) || !!st.rush;
      const casting = st.cs > 0 || st.cc > 0;                     // = combat.js isCasting, at the move
      const moving = !!(o.canMove && !dashing && (dir.x || dir.z));
      const forgiven = casting && forgivenOf(st);
      const share = forgiven ? 1 : casting ? (o.castMove || 0) : 1;
      if (moving && casting && !share) stopCast();
      if (moving) {
        // o.speed = the server's own walking speed for me (combat.js moveSpeedOf: slows, buffs, the horse); swimming here
        let v = o.speed * kiteMoveMult(K, dir, o.facingDir || { x: 0, z: 1 }, slowed, !!o.mounted) * (share || 1);
        if (o.sneak) v *= o.sneakMult ?? 0.55;
        const swimming = ground.swimming?.(st.x, st.z);           // the server checks the same ground each step
        if (swimming) v *= swimMult;
        const l = Math.hypot(dir.x, dir.z) || 1;
        nx += dir.x / l * v * dt; nz += dir.z / l * v * dt;
      }
      // the dodge roll, step for step as the server runs it (js/rules/combat.js): the way you move, or the crosshair
      if (st.dodgeWait > 0) st.dodgeWait--;
      if (o.dodge && o.canMove && !o.mounted && !dashing && !(st.dodgeWait > 0) && !ground.swimming?.(st.x, st.z) && (st.sta ? canSpend(st.sta, dodgeCost(S, st.staMax)) : o.stamina >= S.dodge)) {
        const d = dir.x || dir.z ? dir : o.facingDir;
        const l = Math.hypot(d.x, d.z) || 1;
        st.dash = { x: d.x / l, z: d.z / l, steps: dashSteps(dt) };
        st.dodgeWait = dodgeWaitSteps(dt);
        st.dodged = true;
        if (st.sta) spend(st.sta, S, dodgeCost(S, st.staMax), dt);   // D9: a third of the bar
        stopCast();                                                 // = combat.js: a dodge stops a cast
      } else st.dodged = false;
      if (st.dash && st.dash.steps > 0) {
        const k = S.dodgeMetres / dashSteps(dt);
        nx += st.dash.x * k; nz += st.dash.z * k;
        if (--st.dash.steps <= 0) st.dash = null;
      }
      if (st.rush) { nx += st.rush.dx; nz += st.rush.dz; if (--st.rush.steps <= 0) st.rush = null; }
      const p = ground.settle({ x: st.x, z: st.z }, { x: nx, z: nz });
      st.x = p.x; st.z = p.z;
      // the swing clock and the slow an attack / an ability start leaves (after the move, as on the server)
      const atk = !!o.attack, cast = o.cast ? (o.cast === true ? { steps: 0, chan: 0 } : o.cast) : null;
      const stop = (moving && !(o.castMove > 0)) || !!st.dodged;   // (a replay stops whatever the server had in hand)
      castTimers(st, cast, dt);                                     // = combat.js stepCasting, then the new press
      st.swingWait -= dt;
      st.swung = false;
      if (atk && !(st.cs > 0 || st.cc > 0) && st.swingWait <= 1e-9) { st.swingWait = st.swingEvery; st.slow = slowSteps(dt); st.swung = true; }
      // D9: a power attack spends stamina when its swing starts (combat.js basicAttack)
      const powered = !!(o.power && st.swung && st.sta && canSpend(st.sta, S.powerAttack ?? 20));
      if (powered) spend(st.sta, S, S.powerAttack ?? 20, dt);
      st.hist.push({ q: st.q, x: st.x, z: st.z, sw: st.swingWait, sl: st.slow, atk, cast, stop, dt, cs: st.cs, cc: st.cc, cn: st.cn, cspell: st.cspell, dodged: !!st.dodged, powered });
      if (st.hist.length > 80) st.hist.splice(0, st.hist.length - 80);
      return { q: st.q, x: st.x, z: st.z };
    },
    syncAct(ack, sw, sl, every, cast = null) {
      if (every > 0) st.swingEvery = every;
      const i = st.hist.findIndex(h => h.q === ack);
      if (i < 0 || sw == null) return;
      // replay the steps after `ack` from the server's clocks (same rules as step() above)
      let w = sw;
      const t = { slow: sl ?? st.hist[i].sl, cs: cast ? cast.cs || 0 : st.hist[i].cs, cc: cast ? cast.cc || 0 : st.hist[i].cc, cn: cast ? cast.cn || 0 : st.hist[i].cn, cspell: st.hist[i].cspell, ctotal: st.ctotal, cctotal: st.cctotal };
      Object.assign(st.hist[i], { sw: w, sl: t.slow, cs: t.cs, cc: t.cc, cn: t.cn });
      for (let k = i + 1; k < st.hist.length; k++) {
        const h = st.hist[k];
        if (t.slow > 0) t.slow--;
        if (h.dodged || (h.stop && !forgivenOf(t))) { t.cs = t.cc = t.cn = 0; }
        castTimers(t, h.cast, h.dt);
        w -= h.dt;
        if (h.atk && !(t.cs > 0 || t.cc > 0) && w <= 1e-9) { w = st.swingEvery; t.slow = slowSteps(h.dt); }
        Object.assign(h, { sw: w, sl: t.slow, cs: t.cs, cc: t.cc, cn: t.cn, cspell: t.cspell });
      }
      st.swingWait = w; st.slow = t.slow;
      st.cs = t.cs; st.cc = t.cc; st.cn = t.cn; st.cspell = t.cspell;
      if (st.cs > st.ctotal) st.ctotal = st.cs;                     // pushed back: the bar grows with it
      if (st.cc > st.cctotal) st.cctotal = st.cc;
    },
    syncStamina(ack, stm) {
      if (!Array.isArray(stm)) return;
      const [v, wait, winded, max, rate] = stm;
      if (max > 0) st.staMax = max;
      if (rate > 0) st.staRate = rate;
      if (!st.sta) st.sta = createStamina(v);
      const i = st.hist.findIndex(h => h.q === ack);
      const b = { v, wait: wait || 0, winded: !!winded };
      // replay the steps after `ack` from the server's bar (the order step() uses: refill, then a roll / power spend)
      if (i >= 0) for (let k = i + 1; k < st.hist.length; k++) {
        const h = st.hist[k];
        refill(b, st.staRate, st.staMax, h.dt);
        if (h.dodged) spend(b, S, dodgeCost(S, st.staMax), h.dt);
        if (h.powered) spend(b, S, S.powerAttack ?? 20, h.dt);
      }
      st.sta.v = b.v; st.sta.wait = b.wait; st.sta.winded = b.winded;
    },
    reconcile(ack, sx, sz, { snap = false } = {}) {
      const i = st.hist.findIndex(h => h.q === ack);
      if (snap || i < 0) {
        // report #208: an ack AHEAD of every input I sent (a server that still counts a page from before a rejoin) can never
        // be matched — take the server's spot rather than drift from it for good
        if (snap || ack > st.q || Math.hypot(sx - st.x, sz - st.z) > 4) { st.ox += st.x - sx; st.oz += st.z - sz; if (snap) { st.ox = st.oz = 0; } st.x = st.px = sx; st.z = st.pz = sz; st.hist.length = 0; }
        return 0;
      }
      const h = st.hist[i];
      const ex = sx - h.x, ez = sz - h.z, e = Math.hypot(ex, ez);
      st.hist.splice(0, i + 1);
      if (e < 0.02) return e;
      if (e > 6) { st.x = st.px = sx; st.z = st.pz = sz; st.hist.length = 0; st.ox = st.oz = 0; return e; }
      for (const k of st.hist) { k.x += ex; k.z += ez; }
      st.x += ex; st.z += ez; st.px += ex; st.pz += ez;
      st.ox -= ex; st.oz -= ez;                         // keep the drawn hero where it was; the offset fades
      return e;
    },
    drawn(alpha) { return { x: st.px + (st.x - st.px) * alpha + st.ox, z: st.pz + (st.z - st.pz) * alpha + st.oz }; },
    decay(dt, rate = 14) { const k = Math.exp(-dt * rate); st.ox *= k; st.oz *= k; if (Math.abs(st.ox) < 1e-3) st.ox = 0; if (Math.abs(st.oz) < 1e-3) st.oz = 0; },
  };
}
