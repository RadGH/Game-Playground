// Far Wilds F3 — boss fights beside Oathwild's sim (the rules: js/rules/bosses.js, data/bosses.json). Every dragon and
// every dungeon's end boss gets a bar at the top of the screen with its phase notches; its words come up at each phase.
// A dragon (Scorchwing, the young one, and the older ones farther out):
//   1. On the ground — Oathwild's marked blows: fire breath (a cone), tail sweep (a circle round it), wing buffet.
//   2. In the air (from 70 % health) — it rises onto the highest ground near the fight, out of reach (your blows and
//      spells cannot touch it up there), calls drakes round you, and breathes fire down LANES marked on the ground (one
//      straight at you, more beside it): each lane fills for a moment, then burns. Step out sideways. It comes down when
//      its time is up or its drakes are all down.
//   3. Enraged (from 35 %) — faster and harder blows, two more drakes.
// A dungeon boss keeps its own blows; at 60 % it calls for help (its floor's own monsters), at 30 % a last stand.
// C2 — phases may also carry (data/bosses.json): `shield` (pods stand round it; while any stands it cannot be hurt),
// `pulse` (a circle round it is marked, then bursts: step out), `waves` (lanes run out from it, one at you: step aside).
// The Blight Heart (a corruption front's middle), the Rot Mother and the Drowned Warden (C2 dungeons) use them.
//
//   const BF = createBossFights({ app, P, ground, water })
//   BF.add(unitId, kind, { name, roster })   BF.step()   BF.frame(dt)   BF.aloft(id) → metres up (0 on the ground)
//   BF.untouchable(id)   BF.state()   BF.clear()
import { hit } from '../../../oathwild/js/rules/combat.js';
import { fightOf, phaseIndex, phaseSpecials, sayOf, perchSpot, breathLanes, inLane } from '../rules/bosses.js';
import { spawnScaled } from '../rules/scale.js';
import { resolveMonster } from '../rules/sky.js';
import { inLine } from '../rules/behave.js';
import * as THREE from 'three';

export function createBossFights({ app, P, ground, water = null }) {
  const { D, rules, T } = app;
  const fights = new Map();          // unit id → fight state
  let shownId = null;

  function add(unitId, kind, opts = {}) {
    const u = P.world.units.get(unitId); if (!u) return null;
    const F = fightOf(D, kind); if (!F) return null;
    const f = { id: unitId, kind, F, phase: 0, seen: false, over: false, base: { speed: u.speed, dmg: [...u.dmg] }, own: u.specials || null,
      name: opts.name || u.name, roster: opts.roster || [], perch: null, perchDone: false, lanes: [], laneT: 0, adds: new Set(), lift: 0, held: 0, home: [u.x, u.z], marks: [], pods: null, pulseT: 0, waveT: 0 };
    fights.set(unitId, f);
    return f;
  }

  function spawnAdds(f, u, list) {
    const h = P.hero, out = [];
    let k = 0;
    for (const [monsterId, count] of list) {
      const R = resolveMonster(D, monsterId);
      for (let i = 0; i < count; i++, k++) {
        const a = k * 2.399 + 0.6, r = 6 + (k % 3);
        // round the hero's side of the fight, never on the hero (they stand up first: a moment to see them)
        let x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
        const s = P.spotNear ? P.spotNear(x, z) : [x, z]; if (!s) continue; [x, z] = s;
        const v = spawnScaled(P.world, T, R.monster, Math.max(1, u.level + (f.F.addLevel ?? -2)), [x, z], { home: [x, z] });
        if (!v) continue;
        if (R.name) v.name = R.name;
        if (R.recolour) v.fwRecolour = R.recolour;
        v.swingAt = P.world.t + 1.2; v.facing = Math.atan2(h.x - x, h.z - z);
        f.adds.add(v.id); out.push(v);
      }
    }
    P.adopt?.(out, `boss-${f.id}`, f.home);
    return out;
  }

  function enter(f, u, n) {
    const Ph = f.F.phases[n];
    f.phase = n;
    const sp = phaseSpecials(rules, f.F, n, f.own);
    u.specials = sp && sp.length ? sp : (f.kind === 'dragon' ? phaseSpecials(rules, f.F, 0) : f.own);
    u.specialNo = 0;
    u.speed = f.base.speed * (Ph.speed ?? 1);
    u.dmg = f.base.dmg.map(v => Math.max(1, Math.round(v * (Ph.dmg ?? 1))));
    const pause = f.F.pause ?? 1.4;
    u.swingAt = Math.max(u.swingAt || 0, P.world.t + pause); u.specialAt = P.world.t + pause + 0.6;
    if (u.windup) u.windup = null;
    if (Ph.adds?.length) spawnAdds(f, u, Ph.adds);
    if (Ph.addsFromRoster && f.roster.length) spawnAdds(f, u, f.roster.slice(0, 2).map(m => [m, Ph.addsFromRoster === 2 ? 1 : Ph.addsFromRoster]));
    if (Ph.perch && !f.perchDone) startPerch(f, u, Ph.perch);
    if (Ph.shield) raiseShield(f, u, Ph.shield);
    f.pulseT = Ph.pulse ? (Ph.pulse.first ?? 2.5) : 0; f.waveT = Ph.waves ? (Ph.waves.first ?? 3) : 0;
    if (n > 0 || f.kind === 'dragon') { const say = sayOf(Ph, f.name); if (say) app.toast(say, 'bad', 3200); }
    app.sfx(n > 0 ? 'kill.elite' : 'cast.start');
  }

  // ------------------------------------------------------------------ a dragon in the air
  function startPerch(f, u, Pp) {
    const at = [u.x, u.z];
    f.perch = { ...perchSpot(at, ground, water, (P.world.tick * 31 + f.id.length) >>> 0, Pp), P: Pp, until: P.world.t + (Pp.seconds || 20), from: [u.x, u.z] };
    f.held = u.hp;
    f.laneT = 1.6;
    u.fwAloft = true;
  }
  function endPerch(f, u) {
    for (const L of f.lanes) L.h?.stop();
    f.lanes = []; f.perch = null; f.perchDone = true; u.fwAloft = false;
    u.speed = f.base.speed * (f.F.phases[f.phase].speed ?? 1);
    u.specials = phaseSpecials(rules, f.F, 0); u.specialAt = P.world.t + 1.5; u.swingAt = P.world.t + 1;
    app.toast(`${f.name.split(',')[0]} lands. Strike now!`, 'good', 2600);
  }
  function stepPerch(f, u) {
    const pc = f.perch, h = P.hero;
    // up there: out of reach, held still, no blows of its own
    u.x = pc.x; u.z = pc.z; u.hp = Math.max(u.hp, f.held); u.swingAt = P.world.t + 1; u.specialAt = P.world.t + 1; u.windup = null;
    u.facing = Math.atan2(h.x - u.x, h.z - u.z);
    const L = pc.P.lanes;
    if ((f.laneT -= P.STEP) <= 0 && h.alive && !h.downed) {
      f.laneT = L.every;
      const n = L.count[0] + Math.floor(Math.random() * (L.count[1] - L.count[0] + 1));
      for (const lane of breathLanes(pc, h, n, pc.P)) {
        const hnd = P.fx.indicator('line', { at: { x: lane.from[0], z: lane.from[1] }, dir: { x: lane.dir[0], z: lane.dir[1] }, length: lane.length, width: lane.width, kind: 'danger', fill: 0 });
        f.lanes.push({ lane, h: hnd, t0: P.world.t, until: P.world.t + L.windup }); f.lanesMade = (f.lanesMade || 0) + 1;
      }
      P.actors.get(f.id)?.windup?.(L.windup);
      app.sfx('cast.start');
    }
    for (const ln of [...f.lanes]) {
      const k = (P.world.t - ln.t0) / (ln.until - ln.t0);
      if (k < 1) { ln.h?.set?.({ fill: Math.max(0, k) }); continue; }
      // it burns: fire down the lane, and on you if you are still in it (a roll in time saves you: Oathwild's dodge)
      ln.h?.flash?.(0.3) ?? ln.h?.stop();
      f.lanes.splice(f.lanes.indexOf(ln), 1);
      const { lane } = ln;
      for (let d = 3; d < lane.length; d += 5) {
        const x = lane.from[0] + lane.dir[0] * d, z = lane.from[1] + lane.dir[1] * d;
        P.fx.impact([x, P.heightAt(x, z) + 0.6, z], null, 'fire', 1.1);
      }
      if (inLane(lane, h.x, h.z)) hit(P.world, u, h, { mult: L.share, element: 'fire', applies: [] }, { basic: true, special: true });
      app.sfx('spell.fire.impact');
    }
    const addsUp = [...f.adds].some(id => P.world.units.get(id)?.alive);
    if (P.world.t >= pc.until || (!addsUp && P.world.t > pc.until - pc.P.seconds + 6)) endPerch(f, u);
  }

  // ------------------------------------------------------------------ C2: shields, pulses and waves
  const shieldMat = new THREE.MeshBasicMaterial({ color: '#b6f070', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const shieldGeo = new THREE.SphereGeometry(1, 20, 14);
  function raiseShield(f, u, Sh) {
    const R = resolveMonster(D, Sh.monster), out = [];
    for (let k = 0; k < Sh.pods; k++) {
      const a = k / Sh.pods * Math.PI * 2 + 0.4, x0 = u.x + Math.cos(a) * (Sh.ring || 7), z0 = u.z + Math.sin(a) * (Sh.ring || 7);
      const sp = P.spotNear ? P.spotNear(x0, z0) : [x0, z0]; if (!sp) continue;
      const v = spawnScaled(P.world, T, R.monster, Math.max(1, u.level + (Sh.levelShift ?? -2)), sp, { home: sp });
      if (!v) continue;
      if (R.name) v.name = R.name; if (R.recolour) v.fwRecolour = R.recolour;
      v.maxHp = v.hp = Math.max(1, Math.round(v.maxHp * (Sh.hp ?? 1))); v.speed = 0.01; v.wander = 0; v.fwScale = Sh.scale || 1;
      out.push(v);
    }
    // (no blow gets through: its health is padded while the pods stand — the bar shows the real numbers — and held there)
    const pad = f.pad ? 0 : 1e9; f.pad = (f.pad || 0) + pad; u.hp += pad; u.maxHp += pad;
    f.held = f.pods?.size ? Math.max(f.held || 0, u.hp) : u.hp; f.pods = new Set(out.map(v => v.id));
    P.adopt?.(out, `boss-${f.id}`, f.home);
    if (!f.shieldMesh) { f.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat); f.shieldMesh.name = 'boss shield'; scene()?.add(f.shieldMesh); }
    f.shieldMesh.visible = true;
    app.toast(Sh.say ? Sh.say.replace('{name}', f.name) : `${f.name} is shielded: destroy the pods round it!`, 'bad', 3600);
  }
  const scene = () => app.world?.ov?.scene || null;
  function stepShield(f, u) {
    if (!f.pods) return;
    for (const id of [...f.pods]) { const v = P.world.units.get(id); if (!v || !v.alive) f.pods.delete(id); }
    if (f.pods.size) { u.hp = Math.max(u.hp, f.held); return; }
    f.pods = null; if (f.shieldMesh) f.shieldMesh.visible = false; unpad(f, u);
    app.toast(`${f.name.split(',')[0]}'s shield falls. Strike now!`, 'good', 2600);
  }
  function mark(f, kind, o, windup, test, share, element, at) {
    const h = P.fx.indicator(kind, { ...o, kind: 'danger', fill: 0 });
    f.marks.push({ h, t0: P.world.t, until: P.world.t + windup, test, share, element, at });
  }
  function stepMarks(f, u) {
    const Ph = f.F.phases[f.phase], h = P.hero;
    if (Ph.pulse && (f.pulseT -= P.STEP) <= 0) {
      const Q = Ph.pulse; f.pulseT = Q.every;
      const cx = u.x, cz = u.z;
      mark(f, 'circle', { at: { x: cx, z: cz }, radius: Q.radius }, Q.windup, (x, z) => Math.hypot(x - cx, z - cz) <= Q.radius + 0.3, Q.share, Q.element || 'shadow', [[cx, cz]]);
      P.actors.get(f.id)?.windup?.(Q.windup); app.sfx('cast.start'); f.pulses = (f.pulses || 0) + 1;
    }
    if (Ph.waves && (f.waveT -= P.STEP) <= 0) {
      const Q = Ph.waves; f.waveT = Q.every;
      const n = Q.count[0] + Math.floor(Math.random() * (Q.count[1] - Q.count[0] + 1)), aim = Math.atan2(h.z - u.z, h.x - u.x);
      for (let k = 0; k < n; k++) {
        const a = k === 0 ? aim : aim + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI * 2 / Math.max(3, n + 1)), dir = [Math.cos(a), Math.sin(a)], from = [u.x + dir[0] * 1.5, u.z + dir[1] * 1.5];
        const pts = []; for (let d = 3; d < Q.length; d += 5) pts.push([from[0] + dir[0] * d, from[1] + dir[1] * d]);
        mark(f, 'line', { at: { x: from[0], z: from[1] }, dir: { x: dir[0], z: dir[1] }, length: Q.length, width: Q.width }, Q.windup, (x, z) => inLine(from, dir, Q.length, Q.width, x, z), Q.share, Q.element || 'physical', pts);
      }
      P.actors.get(f.id)?.windup?.(Q.windup); app.sfx('cast.start'); f.waves = (f.waves || 0) + n;
    }
    for (const m of [...f.marks]) {
      const k = (P.world.t - m.t0) / (m.until - m.t0);
      if (k < 1) { m.h?.set?.({ fill: Math.max(0, k) }); continue; }
      m.h?.flash?.(0.3) ?? m.h?.stop(); f.marks.splice(f.marks.indexOf(m), 1);
      for (const [x, z] of m.at) P.fx.impact([x, P.heightAt(x, z) + 0.6, z], null, m.element, 1.1);
      if (h.alive && !h.downed && m.test(h.x, h.z)) hit(P.world, u, h, { mult: m.share, element: m.element, applies: [] }, { basic: true, special: true });
      app.sfx(`spell.${m.element === 'ice' ? 'ice' : m.element}.impact`);
    }
  }
  function unpad(f, u) { if (!f.pad || !u) return; u.maxHp = Math.max(1, u.maxHp - f.pad); u.hp = Math.max(1, Math.min(u.maxHp, Math.min(u.hp, f.held) - f.pad)); f.pad = 0; }
  function endMarks(f) { for (const m of f.marks) m.h?.stop(); f.marks = []; if (f.shieldMesh) f.shieldMesh.visible = false; if (f.pad) { unpad(f, P.world.units.get(f.id)); f.pods = null; } }

  function step() {
    for (const f of fights.values()) {
      if (f.over) { if (P.world.t - (f.overAt ??= P.world.t) > 30) fights.delete(f.id); continue; }   // (C4: a fight over is forgotten after a while)
      const u = P.world.units.get(f.id);
      if (!u || !u.alive || u.hp <= 0) { f.over = true; for (const L of f.lanes) L.h?.stop(); f.lanes = []; endMarks(f); if (shownId === f.id) { shownId = null; app.hud.bossBar(null); } continue; }
      if (!f.seen) {
        if (!(u.threat?.size > 0) && u.hp >= u.maxHp) continue;
        f.seen = true; shownId = f.id;
        enter(f, u, 0);
      }
      stepShield(f, u);       // (first: a blow that landed on the shield is undone before the phase is read)
      const n = phaseIndex(f.F, (u.hp - (f.pad || 0)) / Math.max(1, u.maxHp - (f.pad || 0)), f.phase);
      if (n !== f.phase) enter(f, u, n);
      if (f.perch) stepPerch(f, u);
      stepMarks(f, u);
      // out of the fight (it went home and healed): the bar goes, the fight starts over next time
      if (f.seen && !(u.threat?.size > 0) && u.hp >= u.maxHp && !f.perch && !f.pods) { f.seen = false; f.phase = 0; f.perchDone = false; endMarks(f); Object.assign(u, { speed: f.base.speed, dmg: [...f.base.dmg] }); if (shownId === f.id) { shownId = null; app.hud.bossBar(null); } }
    }
    const f = shownId && fights.get(shownId), u = f && P.world.units.get(f.id);
    if (f && u) app.hud.bossBar({ name: f.name, hp: u.hp - (f.pad || 0), max: u.maxHp - (f.pad || 0), notches: f.F.phases.slice(1).map(p => p.from), phase: f.pods?.size ? `${f.F.phases[f.phase].name} · shielded (${f.pods.size} pods)` : f.F.phases[f.phase].name, aloft: !!f.perch });
  }
  /** The drawn height above the ground (eased up while it perches; the perch's own height). */
  function frame(dt) {
    for (const f of fights.values()) {
      if (f.shieldMesh?.visible) { const u = P.world.units.get(f.id); if (u) { const a = P.actors.get(f.id), r = Math.max(1.6, (a?.height || 2) * (a?.baseScale || 1) * 0.75); f.shieldMesh.position.set(u.x, P.heightAt(u.x, u.z) + r * 0.8, u.z); f.shieldMesh.scale.setScalar(r * (1 + Math.sin(performance.now() / 300) * 0.04)); } }
      const want = f.perch ? f.perch.y - ground(f.perch.x, f.perch.z) : 0;
      f.lift += (want - f.lift) * Math.min(1, dt * 1.6);
    }
  }
  /**
   * F4: a dragon in the air FLIES (the fal dragon body has no flying clip): after its clip is posed each frame, its wing
   * bones (any bone named wing…) beat, the body rises and falls with each beat, the nose lifts while it climbs and it
   * banks a little as it turns toward you; on the way down the wings spread and glide. Without wing bones the body still
   * bobs, pitches and banks. Called after the bodies are posed (play.js frame).
   */
  function post(dt) {
    for (const f of fights.values()) {
      if (f.kind !== 'dragon') continue;
      const a = P.actors.get(f.id); if (!a?.root || !a.body) continue;
      const want = f.perch ? 1 : 0;
      f.fly = (f.fly || 0) + (want - (f.fly || 0)) * Math.min(1, dt * 2.2);
      if (f.fly < 0.02 && !f.flyWas) continue;
      f.flyWas = f.fly >= 0.02;
      if (!f.wings) { f.wings = []; a.root.traverse(o => { if (o.isBone && /wing/i.test(o.name)) f.wings.push({ b: o, side: /(^|[_.\s-])(l|left)([_.\s-]|$)|left|_l\b|\.l\b/i.test(o.name) ? 1 : -1, depth: (o.name.match(/\d+/)?.[0] | 0) }); }); }
      f.flyT = (f.flyT || 0) + dt;
      const climbing = f.perch && f.lift < (f.perch.y - ground(f.perch.x, f.perch.z)) - 0.5;
      const beat = climbing ? 7.5 : f.perch ? 4.2 : 2.2;      // wingbeats a second / 2π: fast while it climbs, slow up there, gliding down
      const ph = f.flyT * beat, k = f.fly;
      const flap = Math.sin(ph);
      // (a bone its clip poses gets the beat on top of the pose; one no clip moves keeps its rest pose under the beat)
      for (const w of f.wings) {
        const r = w.b.rotation;
        if (w.setZ == null || Math.abs(r.z - w.setZ) > 1e-6 || Math.abs(r.x - w.setX) > 1e-6) { w.baseZ = r.z; w.baseX = r.x; }
        r.z = w.baseZ + w.side * flap * (0.55 + 0.15 * w.depth) * k; r.x = w.baseX + Math.cos(ph) * 0.12 * k;
        w.setZ = r.z; w.setX = r.x;
      }
      a.root.position.y += (Math.sin(ph - 0.6) * 0.45 + (f.perch ? 0.35 : 0)) * k;
      a.root.rotation.x = (climbing ? -0.32 : -0.08 + Math.sin(ph) * 0.04) * k;
      const turn = ((a.root.rotation.y - (f.lastYaw ?? a.root.rotation.y) + Math.PI * 3) % (Math.PI * 2)) - Math.PI; f.lastYaw = a.root.rotation.y;
      f.bank = (f.bank || 0) + (Math.max(-0.35, Math.min(0.35, -turn / Math.max(dt, 1e-3) * 0.12)) - (f.bank || 0)) * Math.min(1, dt * 3);
      a.root.rotation.z = (f.bank + Math.sin(ph * 0.5) * 0.05) * k;
      if (k < 0.02) { a.root.rotation.x = 0; a.root.rotation.z = 0; }
    }
  }
  const aloft = id => fights.get(id)?.lift || 0;
  /** The camera sits further back while a dragon is up on its perch (its lanes and its perch in view). */
  const focusFar = () => { for (const f of fights.values()) if (f.perch) return 1.5; return 1; };
  const untouchable = id => { const f = fights.get(id); return !!f && (!!f.perch || !!f.pods?.size); };
  function clear() { for (const f of fights.values()) { for (const L of f.lanes) L.h?.stop(); endMarks(f); } fights.clear(); shownId = null; app.hud.bossBar(null); }
  return { add, step, frame, post, flying: id => (fights.get(id)?.fly || 0) > 0.5, wingBones: id => fights.get(id)?.wings?.length ?? null, aloft, untouchable, focusFar, clear, has: id => fights.has(id), state: () => [...fights.values()].map(f => ({ id: f.id, kind: f.kind, phase: f.phase + 1, name: f.F.phases[f.phase].name, aloft: !!f.perch, seen: f.seen, over: f.over, adds: f.adds.size, lanes: f.lanes.length, lanesMade: f.lanesMade || 0, pods: f.pods?.size || 0, pulses: f.pulses || 0, waves: f.waves || 0, marks: f.marks.length })) };
}
