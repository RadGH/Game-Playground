// Fellhost — a dragon in a field battle (M2; flight + landings rebuilt for reports #272 / #273, 2026-12-05). Pure: no
// three.js, no clocks; driven by the battle's fixed step.
//
//   const d = createDragon(battle, { seed, hp, side: SIDE_FOE, ... });
//   each battle step: d.step()   (after battle.step())
//   d.state: 'circle' | 'approach' | 'breathe' | 'climb' | 'land' | 'ground' | 'rise' | 'takeoff' | 'dead'
//   d.x, d.y (height), d.z, d.yaw (heading), d.v (air speed), d.vy (climb), d.bank (roll into a turn), d.flap (0 glide …
//   1 hard wing beats: what the view's wings do), d.hp, d.max; d.pass = { x, z, dir, angle, length, at } while a breath
//   is coming; d.grounded
//   d.hurt(n, kind, by) — the hero's attacks, archers, troops; returns damage dealt
//   d.drain() → events: { k: 'warn' | 'breath' | 'land' | 'rise' | 'takeoff' | 'swipe-warn' | 'swipe' | 'roar' |
//               'dragon-hit' | 'volley' | 'dragon-down', … }
//
// FLYING (owner #272: "the dragon runs around in the air, it does not fly correctly"): the dragon has a heading and an
// air speed and can only turn `turnRate` radians a second — it banks into every turn (d.bank), climbs and sinks at
// limited rates, beats its wings hard when it climbs or hangs slow (d.flap → 1) and glides when it dives or cruises
// level (d.flap → low). Between passes it CIRCLES the fight at `circleR`, low enough for archers; a pass is a strafing
// run: it lines up far behind the formation, glides in down the line, the cone of fire is TELEGRAPHED on the ground
// for the whole run-in (lessons rules 39 and 92: the mark fills to the moment it breathes), then it climbs away.
// LANDING (owner #273: "no viable way to attack the dragon. It should land and become attackable every once in a
// while"): after `landEvery` seconds in the air, or sooner once it has lost `landAfterHurt` of its health since it
// took off, it comes down near your army and fights on the ground for `groundFor` seconds — tail swipes (warned), one
// warned breath along the ground — while troops and the hero's melee can reach it; `riseWarn` seconds before it takes
// off it rears up with its wings raised (the 'rise' event: the tell). In the air only arrows, bolts and aimed spells
// reach it, at `airMult` of their damage.
import { crowdRng } from '../../../../shared/crowd.js';
import { STEP, SIDE_PLAYER, SIDE_FOE } from './battle.js';

export const DRAGON = {
  hp: 2100, armour: 1, bodyR: 5,
  // flight
  flyHeight: 19, passHeight: 11, cruise: 15, passSpeed: 20, turnRate: 1.0, climbRate: 5, sinkRate: 7, circleR: 45,
  // passes
  warnMin: 1.6, breathLen: 64, breathAngle: 0.26, breathDmg: 22, burn: 2, passEvery: [9, 14], runIn: 60,
  // landings
  landEvery: [16, 22], landAfterHurt: 0.14, groundFor: [10, 12], riseWarn: 1.6, swipeEvery: 3.2, swipeR: 9, swipeDmg: 26,
  groundBreathAt: 3.5, groundBreathWarn: 1.3, groundBreathLen: 26, groundBreathAngle: 0.42, groundBreathDmg: 18,
  // who can hurt it
  groundMult: 1.35,   // down on the ground its belly and wing joints are open: the window to strike (#273)
  airMult: 0.65, arrowHitAir: 0.6, arrowHitGround: 0.95, meleeCeiling: 4, airReach: 30, troopEvery: 1,
  // troops chip at it: a soldier's blow or arrow is troopMult of what it does to a man, and only meleeCap fit round its body
  troopMult: 0.4, meleeCap: 24, arrowCap: 30,   // (only so many arrows find a moving dragon: a 300-strong army doesn't melt it)
};

const TAU = Math.PI * 2;
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createDragon(battle, opts = {}) {
  const P = { ...DRAGON, ...(opts.tuning || {}) };
  const rng = crowdRng(opts.seed ?? 77);
  const rand = ([a, b]) => a + (b - a) * rng();
  const side = opts.side ?? SIDE_FOE;
  const d = {
    name: opts.name || 'Ashfang', side, hp: opts.hp ?? P.hp, max: opts.hp ?? P.hp, bodyR: P.bodyR,
    x: opts.x ?? 0, y: P.flyHeight, z: opts.z ?? 140, yaw: Math.PI, v: P.cruise, vy: 0, bank: 0, flap: 0.4,
    state: 'circle', t: 0, ang: 0, pass: null, grounded: false, events: [],
    airT: 0, hurtSince: 0, landNext: rand(P.landEvery), groundLen: 0, landings: 0,
  };
  d.ang = Math.atan2(d.z, d.x);
  let wait = rand(P.passEvery), sw = 0, troopT = 0, cx = 0, cz = 0, gb = null;
  const enemySide = side === SIDE_FOE ? SIDE_PLAYER : SIDE_FOE;
  const ev = d.events;

  /** The middle of the fight (all living soldiers), smoothed: the dragon circles it. */
  function centre() {
    let x = 0, z = 0, n = 0;
    for (const s of battle.soldiers) if (s.alive && !s.fled) { x += s.x; z += s.z; n++; }
    if (n) { cx += (x / n - cx) * 0.2; cz += (z / n - cz) * 0.2; }
  }

  /** The densest knot of enemy soldiers (a coarse 12 m grid), and the line through it along its long axis. */
  function target() {
    const cells = new Map();
    for (const s of battle.soldiers) {
      if (!s.alive || s.fled || s.side !== enemySide) continue;
      const k = Math.floor(s.x / 12) + ',' + Math.floor(s.z / 12);
      const c = cells.get(k) || { n: 0, x: 0, z: 0 }; c.n++; c.x += s.x; c.z += s.z; cells.set(k, c);
    }
    let best = null;
    for (const c of cells.values()) if (!best || c.n > best.n) best = c;
    if (!best) return null;
    const kx = best.x / best.n, kz = best.z / best.n;
    let sxx = 0, szz = 0, sxz = 0;
    for (const s of battle.soldiers) { if (!s.alive || s.side !== enemySide) continue; const dx = s.x - kx, dz = s.z - kz; if (dx * dx + dz * dz > 900) continue; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    const axis = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    let dir = Math.PI / 2 - axis;
    // run in from the side it is already on (a long turn otherwise)
    if (Math.cos(dir) * (kz - d.z) + Math.sin(dir) * (kx - d.x) < 0) dir += Math.PI;
    return { x: kx, z: kz, dir: wrapA(dir), n: best.n };
  }

  /**
   * Fly toward (tx, ty, tz) at `speed`: turn at most turnRate a second (and bank into it), speed up / slow down
   * gently, climb or sink at limited rates; the wings beat hard when climbing or slow, glide when diving or fast.
   */
  function fly(tx, ty, tz, speed, turnK = 1, hover = false) {
    const dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
    if (dist > 0.3) {
      const want = Math.atan2(dx, dz), maxT = P.turnRate * turnK * STEP;
      const turn = clamp(wrapA(want - d.yaw), -maxT, maxT);
      d.yaw = wrapA(d.yaw + turn);
      d.bank += (clamp(-turn / STEP * 1.1, -0.8, 0.8) - d.bank) * Math.min(1, STEP * 3);
    } else d.bank *= 1 - Math.min(1, STEP * 3);
    d.v += clamp(speed - d.v, -7 * STEP, 5 * STEP);
    // a flying body never stops in the air: it keeps going and turns back round (only a landing hovers onto its spot)
    const go = hover ? Math.min(d.v * STEP, dist) : d.v * STEP;
    d.x += Math.sin(d.yaw) * go; d.z += Math.cos(d.yaw) * go;
    const wantVy = clamp((ty - d.y) * 1.1, -P.sinkRate, P.climbRate);
    d.vy += clamp(wantVy - d.vy, -9 * STEP, 9 * STEP);
    d.y = Math.max(0, d.y + d.vy * STEP);
    // wing beats: climbing or slow = hard; diving = glide; level cruise = a slow beat
    const slow = clamp(1 - d.v / P.cruise, 0, 1);
    const want = clamp(0.3 + d.vy / P.climbRate * 0.7 + slow * 0.9 - (d.vy < -1.5 ? 0.4 : 0), 0, 1);
    d.flap += (want - d.flap) * Math.min(1, STEP * 3);
    return dist;
  }
  /** Fly down a line (pure pursuit of a point `ahead` metres along it): it settles onto the line however it came in. */
  function flyLine(p, height, speed, ahead = 16) {
    const fx = Math.sin(p.dir), fz = Math.cos(p.dir);
    const along = (d.x - p.x) * fx + (d.z - p.z) * fz;
    fly(p.x + fx * (along + ahead), height, p.z + fz * (along + ahead), speed, 1.4);
    return along;
  }

  /** Archers loose at it in reach; foot soldiers next to a grounded dragon strike it (once a second, in bulk). */
  function troopsAttack() {
    let arrows = 0, melee = 0, shots = 0, blows = 0;
    const low = d.y < P.meleeCeiling;
    for (const s of battle.soldiers) {
      if (!s.alive || s.fled || s.side !== enemySide || s.hero) continue;
      const q = Math.hypot(s.x - d.x, s.z - d.z), def = s.def, per = (def.atk || 0) * P.troopMult * P.troopEvery / (def.every || 1.2);
      if (def.range) {
        if (shots >= P.arrowCap || q > def.range + P.bodyR || d.y > P.airReach) continue;
        shots++;
        if (rng() < (low ? P.arrowHitGround : P.arrowHitAir)) arrows += per;
      } else if (low && blows < P.meleeCap && q <= P.bodyR + (def.reach || 1.4) + s.r + 1) { melee += per; blows++; }
    }
    if (shots) ev.push({ k: 'volley', n: shots, x: d.x, y: d.y, z: d.z });
    if (arrows > 0) hurt(arrows, 'arrow', 'troops');
    if (melee > 0) hurt(melee, 'melee', 'troops', { n: blows });
  }

  function takeOff() {
    d.state = 'takeoff'; d.t = 0; d.grounded = false; d.swipeWarned = false; gb = null;
    battle.setBoss?.(d);
    ev.push({ k: 'takeoff', x: d.x, z: d.z }); ev.push({ k: 'roar' });
  }

  function step() {
    if (d.state === 'dead') { d.y = Math.max(0, d.y - 9 * STEP); d.flap = 0; d.bank *= 0.9; return; }
    d.t += STEP;
    if ((battle.tick & 15) === 0) centre();
    if ((troopT += STEP) >= P.troopEvery) { troopT -= P.troopEvery; troopsAttack(); if (d.state === 'dead') return; }
    const airborne = !d.grounded && d.state !== 'land';
    if (airborne) d.airT += STEP;
    const wantLand = d.airT >= d.landNext || d.hurtSince >= d.max * P.landAfterHurt;
    switch (d.state) {
      case 'circle': {
        // orbit the fight: chase a point a little ahead on the circle (a steady banked turn)
        d.ang += STEP * d.v / P.circleR;
        // it rises and dips as it circles (beating up, gliding down), never a flat carousel
        fly(cx + Math.cos(d.ang + 0.45) * P.circleR, P.flyHeight + Math.sin(d.t * 0.7) * 4, cz + Math.sin(d.ang + 0.45) * P.circleR, P.cruise);
        wait -= STEP;
        if (wantLand) { beginLand(); break; }
        if (wait <= 0) {
          const t = target(); if (!t) { wait = 3; break; }
          const half = P.breathLen * 0.5;
          d.pass = { cx: t.x, cz: t.z, dir: t.dir, x: t.x - Math.sin(t.dir) * half, z: t.z - Math.cos(t.dir) * half, angle: P.breathAngle, length: P.breathLen, at: -1 };
          d.state = 'approach'; d.t = 0;
        }
        break;
      }
      case 'approach': {
        // swing round to a point far back along the line, then glide in down it; the mark goes down for the whole run-in
        const p = d.pass, fx = Math.sin(p.dir), fz = Math.cos(p.dir);
        const along = (d.x - p.x) * fx + (d.z - p.z) * fz, aside = Math.abs((d.x - p.x) * fz - (d.z - p.z) * fx);
        // far behind the line and roughly on it: glide in down it (pure pursuit settles it onto the line); otherwise
        // swing wide round to a gate point well back along it
        const inLane = along < -P.runIn * 0.45 && along > -P.runIn - 60 && aside < 40;
        if (inLane || p.lane) { p.lane = true; flyLine(p, P.passHeight, P.passSpeed); }
        else fly(p.x - fx * (P.runIn + 25), P.passHeight + 6, p.z - fz * (P.runIn + 25), P.cruise * 1.2);
        if (p.lane && p.at < 0 && Math.cos(d.yaw - p.dir) > 0.92 && aside < 10) {
          const secs = Math.max(P.warnMin, -along / P.passSpeed);
          p.at = battle.time + secs;
          ev.push({ k: 'warn', ...p, seconds: secs });
        }
        if (p.at > 0 && battle.time >= p.at) {
          const hit = battle.cone(p.x, p.z, p.dir, p.angle, p.length, { dmg: P.breathDmg, burn: P.burn });
          ev.push({ k: 'breath', ...p, hit: hit.length });
          d.state = 'breathe'; d.t = 0;
        }
        if (d.t > 22 && p.at < 0) { d.state = 'circle'; d.pass = null; wait = 2; }
        break;
      }
      case 'breathe': {
        flyLine(d.pass, P.passHeight, P.passSpeed);
        if (d.t > d.pass.length / P.passSpeed) { d.state = 'climb'; d.t = 0; }
        break;
      }
      case 'climb': {
        fly(d.x + Math.sin(d.yaw) * 40, P.flyHeight + 4, d.z + Math.cos(d.yaw) * 40, P.cruise);
        if (d.t > 2.5) { d.state = 'circle'; d.ang = Math.atan2(d.z - cz, d.x - cx); d.pass = null; wait = rand(P.passEvery); }
        break;
      }
      case 'land': {
        const dist = Math.hypot(d.pass.x - d.x, d.pass.z - d.z);
        // slow and sink as it comes in; the last stretch hovers on beating wings
        fly(d.pass.x, Math.min(P.flyHeight, Math.max(0, (dist - 4) * 0.4)), d.pass.z, clamp(dist * 0.5, 2, P.cruise), dist < 30 ? 2 : 1, dist < 12);
        if (dist < 30) d.flap = Math.max(d.flap, 0.9);
        if ((dist < 2.5 && d.y < 0.8) || d.t > 25) {
          d.y = 0; d.vy = 0; d.v = 0; d.bank = 0; d.state = 'ground'; d.t = 0; d.grounded = true; d.landings++;
          d.groundLen = rand(P.groundFor); sw = 1.8; gb = null;
          battle.setBoss?.(d);
          ev.push({ k: 'land', x: d.x, z: d.z, seconds: d.groundLen });
        }
        break;
      }
      case 'ground': case 'rise': {
        d.y = 0; d.flap = d.state === 'rise' ? 1 : 0; d.v = 0;
        sw -= STEP;
        let near = null, nd = Infinity;
        for (const s of battle.soldiers) { if (!s.alive || s.fled || s.side !== enemySide) continue; const q = Math.hypot(s.x - d.x, s.z - d.z); if (q < nd) { nd = q; near = s; } }
        if (near && d.state === 'ground') d.yaw = wrapA(d.yaw + clamp(wrapA(Math.atan2(near.x - d.x, near.z - d.z) - d.yaw), -2 * STEP, 2 * STEP));
        // tail and claws in a ring, warned half a second before
        if (d.state === 'ground' && sw <= 0.5 && !d.swipeWarned) { d.swipeWarned = true; ev.push({ k: 'swipe-warn', x: d.x, z: d.z, r: P.swipeR, seconds: 0.5 }); }
        if (d.state === 'ground' && sw <= 0) {
          sw = P.swipeEvery; d.swipeWarned = false;
          let n = 0;
          for (const s of battle.soldiers) {
            if (!s.alive || s.side !== enemySide) continue;
            const q = Math.hypot(s.x - d.x, s.z - d.z); if (q > P.swipeR) continue;
            battle.damage(s.i, P.swipeDmg * (1 - 0.4 * q / P.swipeR), 'dragon'); n++;
            if (!s.fixed && s.alive) { const k = (P.swipeR - q) / P.swipeR * 3; s.x += (s.x - d.x) / Math.max(q, 0.5) * k; s.z += (s.z - d.z) / Math.max(q, 0.5) * k; }
          }
          ev.push({ k: 'swipe', x: d.x, z: d.z, r: P.swipeR, hit: n });
        }
        // one breath along the ground, warned, at whoever stands in front
        if (d.state === 'ground' && !gb && d.t >= P.groundBreathAt && near) {
          gb = { x: d.x + Math.sin(d.yaw) * 3, z: d.z + Math.cos(d.yaw) * 3, dir: d.yaw, angle: P.groundBreathAngle, length: P.groundBreathLen, at: battle.time + P.groundBreathWarn, ground: true };
          ev.push({ k: 'warn', ...gb, seconds: P.groundBreathWarn });
        }
        if (gb && !gb.done && battle.time >= gb.at) {
          gb.done = true;
          const hit = battle.cone(gb.x, gb.z, gb.dir, gb.angle, gb.length, { dmg: P.groundBreathDmg, burn: P.burn * 0.6 });
          ev.push({ k: 'breath', ...gb, hit: hit.length });
        }
        // the tell: it rears up, wings raised, before it takes off
        if (d.state === 'ground' && d.t >= d.groundLen - P.riseWarn) { d.state = 'rise'; ev.push({ k: 'rise', x: d.x, z: d.z, seconds: P.riseWarn }); }
        if (d.state === 'rise' && d.t >= d.groundLen) takeOff();
        break;
      }
      case 'takeoff': {
        // straight up on hard beats, then away
        d.flap = 1;
        d.vy = Math.min(P.climbRate * 1.2, d.vy + 10 * STEP); d.y += d.vy * STEP;
        d.v = Math.min(P.cruise, d.v + 3 * STEP); d.x += Math.sin(d.yaw) * d.v * STEP; d.z += Math.cos(d.yaw) * d.v * STEP;
        if (d.y >= P.flyHeight * 0.75) { d.state = 'circle'; d.ang = Math.atan2(d.z - cz, d.x - cx); wait = rand(P.passEvery) * 0.6; d.airT = 0; d.hurtSince = 0; d.landNext = rand(P.landEvery); d.pass = null; }
        break;
      }
    }
  }

  /** Down near the enemy army: a spot 16 m out from its densest knot, on the dragon's side. */
  function beginLand() {
    const t = target(); if (!t) { d.airT = 0; return; }
    const dx = d.x - t.x, dz = d.z - t.z, l = Math.hypot(dx, dz) || 1;
    d.pass = { x: t.x + dx / l * 16, z: t.z + dz / l * 16 };
    d.state = 'land'; d.t = 0;
    ev.push({ k: 'roar' }); ev.push({ k: 'descend', x: d.pass.x, z: d.pass.z });
  }

  /**
   * Damage from the hero, arrows and troops. Armour takes its share; in the air everything but a blow at a grounded
   * dragon deals airMult. → damage dealt. `by`: 'hero' | 'troops' (for the numbers on screen).
   */
  function hurt(n, kind = 'hit', by = 'hero', extra = null) {
    if (d.state === 'dead' || !(n > 0)) return 0;
    if (kind === 'melee' && d.y >= P.meleeCeiling) return 0;
    const air = d.y >= 2 ? P.airMult : d.grounded ? P.groundMult : 1;
    const dealt = Math.max(1, Math.round(n * air * 40 / (40 + P.armour * 6)));
    d.hp = Math.max(0, d.hp - dealt);
    if (!d.grounded) d.hurtSince += dealt;
    d.events.push({ k: 'dragon-hit', dmg: dealt, kind, by, air: air < 1, ...(extra || {}) });
    if (d.hp <= 0) { d.state = 'dead'; d.grounded = false; battle.setBoss?.(null); d.events.push({ k: 'dragon-down', x: d.x, z: d.z }); }
    return dealt;
  }

  /** Can something at (x, z) with `range` reach the dragon's body now? `melee`: only when it is down low. */
  function reachable(x, z, range, melee = false) {
    if (d.state === 'dead' || d.y > (melee ? P.meleeCeiling : P.airReach)) return false;
    return Math.hypot(d.x - x, d.z - z) <= range + P.bodyR;
  }
  /** Is a ground point within reach of a bow shot at the dragon? */
  function inBowRange(x, z, range) { return reachable(x, z, range); }

  return Object.assign(d, { step, hurt, reachable, inBowRange, drain: () => d.events.splice(0, d.events.length), tuning: P });
}
