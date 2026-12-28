// Far Wilds C2 — monsters that fight differently, played beside Oathwild's sim (the numbers: data/behave.json through
// js/rules/behave.js). Every step after the sim's own (the boss fights' place in play.js):
//   charger  — lowers its head (a lane marked on the ground), then charges straight down it; caught = a heavy blow; it
//              stands dazed after (your moment).
//   burrower — dives into the ground (out of reach; a trail of dust moves under the land toward you), a circle is marked
//              where it will come up, then it bursts out; it fights on top a while before diving again.
//   flier    — circles over you out of reach, then swoops (marked where it lands) and fights on the ground a while.
//   caster   — keeps its distance, blinks away when you close in, and marks a pool under you that bursts.
//   swarmer  — many small ones; the more of them round you, the harder each one bites.
//
//   const BH = createBehaviours({ app, P })   BH.add(unit, rosterId)   BH.step()   BH.post()
//   BH.aloft(id) → metres up (drawn)   BH.untouchable(id)   BH.state()   BH.clear()
import { hit } from '../../../oathwild/js/rules/combat.js';
import { behaveOf, statsFor, between, swarmBonus, inLine } from '../rules/behave.js';

export function createBehaviours({ app, P }) {
  const { D } = app;
  const list = new Map();          // unit id → state
  const counts = { charges: 0, chargeHits: 0, burrows: 0, bursts: 0, swoops: 0, blinks: 0, pools: 0 };
  const rnd = () => P.world.rng();

  /** A spawned monster that fights its own way: its size, health and speed, and its state from now on. */
  function add(u, id) {
    const B = behaveOf(D, id); if (!u || !B) return null;
    const S = statsFor(D, id);
    if (S.scale !== 1) u.fwScale = S.scale;
    if (S.hp !== 1) u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * S.hp));
    if (S.dmg !== 1) u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * S.dmg)));
    if (S.speed !== 1 && u.speed) u.speed *= S.speed;
    u.fwBehave = B.kind;
    const s = { id: u.id, kind: B.kind, K: B.K, M: B.M, el: B.M.element || 'physical', st: 'idle', t0: 0, next: P.world.t + 1.5 + rnd() * 2, lift: B.kind === 'flier' ? 1.2 : 0, want: B.kind === 'flier' ? 1.2 : 0, held: 0, ind: null, base: [...u.dmg], ang: rnd() * 6.283 };
    list.set(u.id, s);
    return s;
  }

  const hero = () => P.hero;
  const engaged = u => u.threat?.size > 0 && hero().alive && !hero().downed;
  const stop = s => { s.ind?.stop?.(); s.ind = null; };
  function hold(u, s) { u.swingAt = Math.max(u.swingAt || 0, P.world.t + 0.4); u.specialAt = Math.max(u.specialAt || 0, P.world.t + 0.4); u.windup = null; if (s.held) u.hp = Math.max(u.hp, s.held); }
  function moveTo(u, x, z, r = 0.5) {
    const s = P.settle ? P.settle({ x: u.x, z: u.z }, { x, z }, r) : { x, z };
    const moved = Math.hypot(s.x - u.x, s.z - u.z);
    u.x = s.x; u.z = s.z;
    return moved;
  }
  const blow = (u, share, element) => { try { hit(P.world, u, hero(), { mult: share, element, applies: [] }, { basic: true, special: true }); } catch { /* the sim's rules only */ } };
  const at = (x, z, up = 0.6) => [x, P.heightAt(x, z) + up, z];

  // ------------------------------------------------------------------ each way of fighting
  function charger(u, s) {
    const h = hero(), K = s.K, t = P.world.t;
    if (s.st === 'idle') {
      const d = Math.hypot(h.x - u.x, h.z - u.z);
      if (!engaged(u) || t < s.next || d > K.range[1]) return;
      // too close to build up speed: it backs off first (trots away from you), then turns and charges
      if (d < K.range[0] && !s.forced) { s.st = 'back'; s.t0 = t; }
    }
    if (s.st === 'back') {
      hold(u, s);
      const dx = u.x - h.x, dz = u.z - h.z, d = Math.hypot(dx, dz) || 1, step = (u.speed || 5) * 0.9 * P.STEP;
      moveTo(u, u.x + dx / d * step, u.z + dz / d * step, Math.min(1.2, (u.fwScale || 1) * 0.5));
      u.facing = Math.atan2(dx, dz);
      if (d < K.range[0] + 3 && t - s.t0 < 2.2) return;
      s.st = 'idle'; s.forced = true;      // (backed off as far as it could: it charges from here)
    }
    if (s.st === 'idle') {
      const d = Math.hypot(h.x - u.x, h.z - u.z);
      if (!engaged(u) || t < s.next || (!s.forced && d < K.range[0] - 2) || d > K.range[1]) return;
      s.forced = false;
      const l = d || 1; s.dir = [(h.x - u.x) / l, (h.z - u.z) / l]; s.from = [u.x, u.z]; s.st = 'wind'; s.t0 = t;
      s.ind = P.fx.indicator('line', { at: { x: u.x, z: u.z }, dir: { x: s.dir[0], z: s.dir[1] }, length: K.metres, width: K.width, kind: 'danger', fill: 0 });
      u.facing = Math.atan2(s.dir[0], s.dir[1]);
      P.actors.get(u.id)?.windup?.(K.windup);
      counts.charges++;
    }
    if (s.st === 'wind') {
      hold(u, s); u.x = s.from[0]; u.z = s.from[1];
      const k = (t - s.t0) / K.windup;
      if (k < 1) { s.ind?.set?.({ fill: k }); return; }
      s.ind?.flash?.(0.25) ?? stop(s); s.ind = null;
      s.st = 'rush'; s.t0 = t; s.gone = 0; s.struck = false;
      app.sfx('melee.swing');
    }
    if (s.st === 'rush') {
      hold(u, s);
      const step = K.speed * P.STEP, moved = moveTo(u, u.x + s.dir[0] * step, u.z + s.dir[1] * step, Math.min(1.2, (u.fwScale || 1) * 0.5));
      s.gone += moved;
      P.actors.get(u.id)?.lunge?.({ seconds: 0.2, delay: 0 });
      if (!s.struck && Math.hypot(h.x - u.x, h.z - u.z) < 1.4 + (u.fwScale || 1) * 0.5 && inLine(s.from, s.dir, K.metres, K.width, h.x, h.z)) {
        s.struck = true; counts.chargeHits++;
        blow(u, K.share, s.el);
        // thrown back along the charge (the hero is settled against the world)
        const kb = K.knock || 3; if (!P.place) { const n = P.settle({ x: h.x, z: h.z }, { x: h.x + s.dir[0] * kb, z: h.z + s.dir[1] * kb }, 0.4); h.x = n.x; h.z = n.z; }
        P.fx.impact(at(h.x, h.z, 1), null, s.el, 1.2);
        app.sfx('melee.crit');
      }
      if (s.gone >= K.metres - 0.2 || moved < step * 0.25) { s.st = 'dazed'; s.t0 = t; P.fx.impact(at(u.x, u.z, 0.3), null, 'physical', 0.9); }
      return;
    }
    if (s.st === 'dazed') {
      u.swingAt = Math.max(u.swingAt || 0, s.t0 + K.dazed); u.specialAt = Math.max(u.specialAt || 0, s.t0 + K.dazed);
      if (t - s.t0 >= K.dazed) { s.st = 'idle'; s.next = t + between(K.every, rnd()); }
    }
  }

  function burrower(u, s) {
    const h = hero(), K = s.K, t = P.world.t;
    if (s.st === 'idle') {
      const d = Math.hypot(h.x - u.x, h.z - u.z);
      // (close in or far off: it dives and comes up under you)
      if (!engaged(u) || t < s.next || d > K.range[1]) return;
      s.st = 'under'; s.t0 = t; s.until = t + between(K.under, rnd()); s.held = u.hp; s.dust = 0;
      P.fx.impact(at(u.x, u.z, 0.2), null, 'physical', 1.1); counts.burrows++;
      app.sfx('melee.swing');
    }
    if (s.st === 'under') {
      hold(u, s);
      const dx = h.x - u.x, dz = h.z - u.z, d = Math.hypot(dx, dz);
      if (d > 0.8) { const step = Math.min(d - 0.6, (u.speed || 5) * K.speed * P.STEP); moveTo(u, u.x + dx / d * step, u.z + dz / d * step, 0.3); }
      if ((s.dust -= P.STEP) <= 0) { s.dust = 0.3; P.fx.impact(at(u.x, u.z, 0.1), null, 'physical', 0.45); }
      if (t >= s.until) { s.st = 'rise'; s.t0 = t; s.spot = [u.x, u.z]; s.ind = P.fx.indicator('circle', { at: { x: u.x, z: u.z }, radius: K.radius, kind: 'danger', fill: 0 }); }
      return;
    }
    if (s.st === 'rise') {
      hold(u, s); u.x = s.spot[0]; u.z = s.spot[1];
      const k = (t - s.t0) / K.windup;
      if (k < 1) { s.ind?.set?.({ fill: k }); return; }
      s.ind?.flash?.(0.25) ?? stop(s); s.ind = null; s.held = 0;
      if (Math.hypot(h.x - u.x, h.z - u.z) <= K.radius + 0.3) blow(u, K.share, s.el);
      P.fx.impact(at(u.x, u.z, 0.4), null, s.el === 'physical' ? 'physical' : s.el, 1.6); counts.bursts++;
      app.sfx('melee.crit');
      s.st = 'top'; s.t0 = t; u.swingAt = t + 0.6;
      return;
    }
    if (s.st === 'top' && t - s.t0 >= K.after) { s.st = 'idle'; s.next = t + between(K.every, rnd()) * 0.4; }
  }

  function flier(u, s) {
    const h = hero(), K = s.K, t = P.world.t;
    if (!engaged(u)) { if (s.st !== 'idle') { stop(s); s.st = 'idle'; s.held = 0; } s.want = 1.2; return; }
    if (s.st === 'idle') { s.st = 'up'; s.t0 = t; s.until = t + between(K.up, rnd()) * 0.6; s.held = u.hp; }
    if (s.st === 'up') {
      hold(u, s); s.want = K.height;
      s.ang += P.STEP * 0.9;
      const ox = h.x + Math.cos(s.ang) * K.orbit, oz = h.z + Math.sin(s.ang) * K.orbit;
      const dx = ox - u.x, dz = oz - u.z, d = Math.hypot(dx, dz), step = Math.min(d, (u.speed || 6) * 1.3 * P.STEP);
      if (d > 0.05) { u.x += dx / d * step; u.z += dz / d * step; }
      u.facing = Math.atan2(h.x - u.x, h.z - u.z);
      if (t >= s.until) { s.st = 'swoop'; s.t0 = t; s.spot = [h.x, h.z]; s.from = [u.x, u.z]; s.ind = P.fx.indicator('circle', { at: { x: h.x, z: h.z }, radius: K.swoopRadius, kind: 'danger', fill: 0 }); counts.swoops++; }
      return;
    }
    if (s.st === 'swoop') {
      hold(u, s);
      const k = Math.min(1, (t - s.t0) / K.swoopWindup);
      u.x = s.from[0] + (s.spot[0] - s.from[0]) * k; u.z = s.from[1] + (s.spot[1] - s.from[1]) * k;
      s.want = K.height * (1 - k);
      s.ind?.set?.({ fill: k });
      if (k < 1) return;
      s.ind?.flash?.(0.25) ?? stop(s); s.ind = null; s.held = 0;
      if (Math.hypot(h.x - u.x, h.z - u.z) <= K.swoopRadius + 0.3) blow(u, K.swoopShare, s.el);
      P.fx.impact(at(u.x, u.z, 0.5), null, s.el, 1.0);
      s.st = 'down'; s.t0 = t; s.until = t + between(K.down, rnd()); s.want = 0;
      return;
    }
    if (s.st === 'down' && t >= s.until) { s.st = 'up'; s.t0 = t; s.until = t + between(K.up, rnd()); s.held = u.hp; }
  }

  function caster(u, s) {
    const h = hero(), K = s.K, t = P.world.t;
    if (!engaged(u)) { stop(s); s.pool = null; return; }
    const d = Math.hypot(h.x - u.x, h.z - u.z);
    s.blinkAt ??= t + 2; s.poolAt ??= t + 2.5 + rnd() * 2;
    if (d < K.blinkWhen && t >= s.blinkAt) {
      const l = d || 1, want = [u.x + (u.x - h.x) / l * K.blinkMetres, u.z + (u.z - h.z) / l * K.blinkMetres];
      const sp = P.spotNear(want[0], want[1]) || want;
      P.fx.impact(at(u.x, u.z, 1), null, s.el, 1.0);
      u.x = sp[0]; u.z = sp[1];
      P.fx.impact(at(u.x, u.z, 1), null, s.el, 1.0);
      s.blinkAt = t + K.blinkEvery; counts.blinks++;
      app.sfx('cast.start');
    }
    if (!s.pool && t >= s.poolAt && d < K.keep[1] + 10) {
      s.pool = { x: h.x, z: h.z, t0: t };
      s.ind = P.fx.indicator('circle', { at: { x: h.x, z: h.z }, radius: K.poolRadius, kind: 'danger', fill: 0 });
      P.actors.get(u.id)?.windup?.(K.poolWindup); P.actors.get(u.id)?.act?.('cast');
      counts.pools++;
    }
    if (s.pool) {
      const k = (t - s.pool.t0) / K.poolWindup;
      if (k < 1) { s.ind?.set?.({ fill: k }); return; }
      s.ind?.flash?.(0.3) ?? stop(s); s.ind = null;
      if (Math.hypot(h.x - s.pool.x, h.z - s.pool.z) <= K.poolRadius + 0.3) blow(u, K.poolShare, s.el);
      P.fx.impact(at(s.pool.x, s.pool.z, 0.3), null, s.el, 1.5);
      app.sfx(`spell.${s.el === 'ice' ? 'ice' : s.el}.impact`);
      s.pool = null; s.poolAt = t + K.poolEvery;
    }
  }

  function swarmer(u, s) {
    const h = hero(), K = s.K;
    let n = 0;
    for (const o of list.values()) { if (o === s || o.kind !== 'swarmer') continue; const v = P.world.units.get(o.id); if (v?.alive && Math.hypot(v.x - h.x, v.z - h.z) < K.near) n++; }
    const k = 1 + swarmBonus(K, Math.hypot(u.x - h.x, u.z - h.z) < K.near ? n : 0);
    if (k !== s.k) { s.k = k; u.dmg = s.base.map(v => Math.max(1, Math.round(v * k))); }
  }
  const RUN = { charger, burrower, flier, caster, swarmer };

  function step() {
    for (const [id, s] of list) {
      const u = P.world.units.get(id);
      if (!u || !u.alive || u.hp <= 0) { stop(s); list.delete(id); continue; }
      RUN[s.kind]?.(u, s);
    }
  }
  /** After the bodies are posed: a burrowed body is hidden (only its dust shows); the drawn height eases. */
  function post(dt) {
    for (const s of list.values()) {
      s.lift += (s.want - s.lift) * Math.min(1, dt * 4);
      const a = P.actors.get(s.id); if (!a?.root) continue;
      const hidden = s.st === 'under';
      if (hidden && a.root.visible) a.root.visible = false;
      else if (!hidden && s.wasHidden) a.root.visible = true;
      s.wasHidden = hidden;
      if (s.kind === 'flier' && s.lift > 0.3) a.root.position.y += Math.sin(performance.now() / 160 + s.ang * 3) * 0.12;
    }
  }
  const aloft = id => list.get(id)?.lift || 0;
  const untouchable = id => { const s = list.get(id); return !!s && (s.st === 'under' || s.st === 'up' || (s.st === 'swoop' && s.lift > 1.5)); };
  function clear() { for (const s of list.values()) stop(s); list.clear(); }
  return { add, step, post, aloft, untouchable, clear, has: id => list.has(id), state: () => ({ units: [...list.values()].map(s => ({ id: s.id, kind: s.kind, st: s.st })), counts: { ...counts } }) };
}
