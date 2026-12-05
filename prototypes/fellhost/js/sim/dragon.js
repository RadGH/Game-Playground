// Fellhost — a dragon in a field battle (M2). Pure: no three.js, no clocks; driven by the battle's fixed step.
//
//   const d = createDragon(battle, { seed, hp, side: SIDE_FOE, ... });
//   each battle step: d.step()   (after battle.step())
//   d.state: 'circle' | 'approach' | 'warn' | 'breathe' | 'climb' | 'land' | 'ground' | 'takeoff' | 'dead'
//   d.x, d.y (height), d.z, d.yaw, d.hp, d.max; d.pass = { x, z, dir, angle, length, at } while a breath is coming
//   d.hurt(n, kind) — archers, the hero's abilities; returns damage dealt
//   d.drain() → events: { k: 'warn' | 'breath' | 'land' | 'swipe' | 'roar' | 'dragon-hit' | 'dragon-down', … }
//
// A pass (owner: "dragons that blow fire into your troops"): the dragon picks the player's densest formation, flies a
// straight line over it, and a long cone of fire is TELEGRAPHED on the ground for `warn` seconds (lessons rules 39 and
// 92: every big hit has a mark that fills to the moment it lands), then it breathes along that line; burning troops
// panic and scatter (battle.cone). Between passes it circles out of bow range; at half health it lands and fights on the
// ground for a while (tail swipes) — the window for melee and the hero.
import { crowdRng } from '../../../../shared/crowd.js';
import { STEP, SIDE_PLAYER, SIDE_FOE } from './battle.js';

export const DRAGON = {
  hp: 2400, armour: 6, flyHeight: 26, passHeight: 13, speed: 24, circleR: 95,
  warn: 1.6, breathLen: 70, breathAngle: 0.26, breathDmg: 26, burn: 4,
  passEvery: [9, 14], groundFor: 14, swipeEvery: 3.2, swipeR: 9, swipeDmg: 34, landAt: 0.5,
  arrowHitAir: 0.35, arrowHitGround: 0.8,
};

export function createDragon(battle, opts = {}) {
  const P = { ...DRAGON, ...(opts.tuning || {}) };
  const rng = crowdRng(opts.seed ?? 77);
  const side = opts.side ?? SIDE_FOE;
  const d = {
    name: opts.name || 'Ashfang', side, hp: opts.hp ?? P.hp, max: opts.hp ?? P.hp,
    x: opts.x ?? 0, y: P.flyHeight, z: opts.z ?? 140, yaw: Math.PI, state: 'circle', t: 0, ang: Math.PI / 2,
    pass: null, landed: false, events: [],
  };
  let wait = P.passEvery[0] + rng() * (P.passEvery[1] - P.passEvery[0]), sw = 0;
  const enemySide = side === SIDE_FOE ? SIDE_PLAYER : SIDE_FOE;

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
    const cx = best.x / best.n, cz = best.z / best.n;
    // the formation's long axis: the spread of soldiers within 30 m of the knot
    let sxx = 0, szz = 0, sxz = 0, n = 0;
    for (const s of battle.soldiers) { if (!s.alive || s.side !== enemySide) continue; const dx = s.x - cx, dz = s.z - cz; if (dx * dx + dz * dz > 900) continue; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; n++; }
    const axis = 0.5 * Math.atan2(2 * sxz, sxx - szz);          // angle of the long axis from +x
    let dir = Math.PI / 2 - axis;                                  // as a yaw (0 = +z)
    if (rng() < 0.5) dir += Math.PI;
    return { x: cx, z: cz, dir, n };
  }

  function fly(tx, ty, tz, speed) {
    const dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
    const stepLen = speed * STEP;
    if (dist > 0.01) { const k = Math.min(1, stepLen / dist); d.x += dx * k; d.z += dz * k; d.yaw = Math.atan2(dx, dz); }
    d.y += (ty - d.y) * Math.min(1, STEP * 1.6);
    return dist;
  }

  function step() {
    const ev = d.events;
    if (d.state === 'dead') { d.y = Math.max(0, d.y - 9 * STEP); return; }
    d.t += STEP;
    switch (d.state) {
      case 'circle': {
        d.ang += STEP * P.speed / P.circleR;
        fly(Math.cos(d.ang) * P.circleR, P.flyHeight, Math.sin(d.ang) * P.circleR, P.speed);
        wait -= STEP;
        if (!d.landed && d.hp < d.max * P.landAt) { const t = target(); if (t) { d.state = 'land'; d.pass = { x: t.x + 18, z: t.z + 18 }; ev.push({ k: 'roar' }); } break; }
        if (wait <= 0) {
          const t = target(); if (!t) { wait = 3; break; }
          // start the run-in far back along the line, so the pass flies straight over the knot
          const half = P.breathLen * 0.55;
          d.pass = { cx: t.x, cz: t.z, dir: t.dir, x: t.x - Math.sin(t.dir) * half, z: t.z - Math.cos(t.dir) * half, angle: P.breathAngle, length: P.breathLen, at: -1 };
          d.state = 'approach'; d.t = 0;
        }
        break;
      }
      case 'approach': {
        // come in low from 45 m behind the start of the line, so the pass runs straight down it
        const back = 45, ax = d.pass.x - Math.sin(d.pass.dir) * back, az = d.pass.z - Math.cos(d.pass.dir) * back;
        if (fly(ax, P.passHeight, az, P.speed * 1.2) <= 6) { d.pass.at = battle.time + P.warn; d.state = 'warn'; ev.push({ k: 'warn', ...d.pass, seconds: P.warn }); }
        if (d.t > 20) { d.state = 'circle'; wait = 2; }
        break;
      }
      case 'warn': {
        // keep flying down the line toward the start point; breathe when the mark is full
        fly(d.pass.x, P.passHeight, d.pass.z, P.speed * 0.9);
        if (battle.time >= d.pass.at) {
          const hit = battle.cone(d.pass.x, d.pass.z, d.pass.dir, d.pass.angle, d.pass.length, { dmg: P.breathDmg, burn: P.burn });
          ev.push({ k: 'breath', ...d.pass, hit: hit.length });
          d.state = 'breathe'; d.t = 0;
        }
        break;
      }
      case 'breathe': {
        const ex = d.pass.x + Math.sin(d.pass.dir) * d.pass.length, ez = d.pass.z + Math.cos(d.pass.dir) * d.pass.length;
        fly(ex, P.passHeight, ez, P.speed);
        if (d.t > 1.4) { d.state = 'climb'; d.t = 0; }
        break;
      }
      case 'climb': {
        fly(d.x + Math.sin(d.yaw) * 30, P.flyHeight, d.z + Math.cos(d.yaw) * 30, P.speed);
        if (d.t > 2.5) { d.state = 'circle'; d.ang = Math.atan2(d.z, d.x); d.pass = null; wait = P.passEvery[0] + rng() * (P.passEvery[1] - P.passEvery[0]); }
        break;
      }
      case 'land': {
        const dist = fly(d.pass.x, 0, d.pass.z, P.speed * 0.7);
        if (dist < 1 && d.y < 0.6) { d.y = 0; d.state = 'ground'; d.t = 0; d.landed = true; sw = 1.5; ev.push({ k: 'land', x: d.x, z: d.z }); }
        break;
      }
      case 'ground': {
        d.y = 0;
        sw -= STEP;
        // face the nearest enemy and swipe with tail and claws in a ring (telegraphed half a second before)
        let near = null, nd = Infinity;
        for (const s of battle.soldiers) { if (!s.alive || s.side !== enemySide) continue; const q = Math.hypot(s.x - d.x, s.z - d.z); if (q < nd) { nd = q; near = s; } }
        if (near) d.yaw = Math.atan2(near.x - d.x, near.z - d.z);
        if (sw <= 0.5 && !d.swipeWarned) { d.swipeWarned = true; ev.push({ k: 'swipe-warn', x: d.x, z: d.z, r: P.swipeR, seconds: 0.5 }); }
        if (sw <= 0) {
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
        if (d.t > P.groundFor) { d.state = 'takeoff'; d.t = 0; ev.push({ k: 'roar' }); }
        break;
      }
      case 'takeoff': {
        d.y += 8 * STEP;
        if (d.y >= P.flyHeight * 0.8) { d.state = 'circle'; d.ang = Math.atan2(d.z, d.x); wait = 4; }
        break;
      }
    }
  }

  /** Damage from arrows / abilities. In the air arrows mostly glance off (only `arrowHitAir` land). */
  function hurt(n, kind = 'hit') {
    if (d.state === 'dead') return 0;
    if (kind === 'arrow' && rng() > (d.y > 2 ? P.arrowHitAir : P.arrowHitGround)) return 0;
    const dealt = Math.max(1, Math.round(n * 40 / (40 + P.armour * 6)));
    d.hp = Math.max(0, d.hp - dealt);
    d.events.push({ k: 'dragon-hit', dmg: dealt, kind });
    if (d.hp <= 0) { d.state = 'dead'; d.events.push({ k: 'dragon-down', x: d.x, z: d.z }); }
    return dealt;
  }

  /** Is a ground point within reach of a bow shot at the dragon (for the archers' AI)? */
  function inBowRange(x, z, range) { return d.state !== 'dead' && Math.hypot(d.x - x, d.z - z) <= range && d.y < 30; }

  return Object.assign(d, { step, hurt, inBowRange, drain: () => d.events.splice(0, d.events.length), tuning: P });
}
