// Fellhost online battles: the server runs the battle; every page runs the SAME battle (js/sim/battle.js) from the same
// setup and seed, fed the same server-stamped input stream, so 600 soldiers stay in step with no per-soldier traffic.
// Pure: no sockets, no clocks — the server (js/net/hub.js), the page (js/net/client.js) and the tests import it.
//
//   battleSetup({ seed, troops, T, captains, foes, perSide, fill })  → setup (plain JSON: sent once in 'start')
//   makeBattle(setup, troops)                                        → the battle (createBattle with the setup)
//   createBattleHost({ setup, troops, T })    server: input(pid, msg) / step() / takeFrame() / sync() / full()
//   createBattleMirror({ setup, troops, me }) page: frame(f) / check(s) / full(m) / update(dt) / heroPose(gid)
//
// Inputs ([tick, kind, …]; kinds: 'o' order, 'h' hero move, 'c' cast, 'a' group handed to / taken from the bots) are
// applied by applyInput() right BEFORE the step that makes `tick`, on the server and on every page alike.
// Correction: every SYNC_TICKS the server sends hash() + groupState(). A page whose hash differs pulls its groups to the
// server's (applyGroupState: positions, facing, order, morale — soldiers then walk back into their slots) and, if the
// difference stays or soldiers are missing, asks for the whole state (exportState/importState: exact, so it is back in
// step at once). Deaths the server saw are sent too and applied on top (a soldier alive on a page but dead on the server
// falls).
import { createBattle, STEP, ORDERS, SIDE_PLAYER, SIDE_FOE } from '../sim/battle.js';
import { SPELLS, SIDE_SLOTS, FRAME_TICKS, SYNC_TICKS, q } from './protocol.js';

const TAU = Math.PI * 2;
export const MAX_GROUP = 120;            // a company's troop type is split into groups of at most this many
export const BATTLE_SECONDS = 8 * 60;     // a battle nobody wins is called after this (the side with more standing wins)

/** Ability numbers for the online battle (the page maps its class abilities onto these kinds). Cooldowns in seconds. */
export const SPELL = {
  // F1 rebalance (2026-12-05): capped like the solo abilities (data/overlay.json "mass") — a cast clears a few files, not a wing
  chain: { cd: 8, dmg: 1.0, arcs: 10, range: 24, jump: 4.5, falloff: 0.7, stagger: 0.06 },
  nova: { cd: 16, dmg: 0.8, radius: 6, push: 3, down: 0.8, max: 10, edge: 0.4 },
  fire: { cd: 10, dmg: 0.7, length: 16, angle: 0.4, burn: 3, panic: 1.5, max: 8 },
  dodge: { cd: 1.1, time: 0.35 },
  heal: { cd: 12, amount: 90 },
  strike: { cd: 0.5, dmg: 1.1, arc: 1.9, reach: 3 },      // the hero's basic swing (the game page's held attack)
};

/** A bot captain's company: about n soldiers, half spears, 30% bows, 20% riders. */
export function botCompany(n) {
  const s = Math.round(n * 0.5), b = Math.round(n * 0.3);
  return { troops: { spearman: s, bowman: b, rider: Math.max(0, n - s - b) }, hero: { name: null, mount: true } };
}
const count = t => Object.values(t || {}).reduce((a, b) => a + b, 0);

/**
 * The battle as plain data. `captains` = [{ pid, name, company: { troops: { id: n }, hero } }] (humans, side 0);
 * `foes` = { id: n } (the band, side 1). With `fill`, bot captains join side 0 until it has `perSide` soldiers (and
 * the foes are scaled to `perSide`). Group ids: every troop group first (captain by captain, then the foes), then one
 * hero per captain — the first hero is createBattle's `hero`, the rest `heroes`.
 */
export function battleSetup({ seed = 1, troops, T = {}, captains = [], foes = {}, perSide = 300, fill = false, gap = null }) {
  const slots = captains.slice(0, SIDE_SLOTS).map(c => ({ side: SIDE_PLAYER, pid: c.pid, name: c.name || 'Captain', bot: false, company: c.company }));
  let have = slots.reduce((a, s) => a + count(s.company.troops), 0);
  if (fill || !slots.length) {
    const room = SIDE_SLOTS - slots.length, short = Math.max(0, perSide - have);
    const nb = !slots.length ? Math.max(1, Math.min(room, Math.ceil(short / 100))) : Math.min(room, Math.ceil(short / 100));
    for (let k = 0; k < nb; k++) { const n = Math.max(10, Math.round(short / nb)); slots.push({ side: SIDE_PLAYER, pid: null, name: 'Bot captain ' + (k + 1), bot: true, company: botCompany(n) }); have += n; }
  }
  let foeTroops = { ...foes };
  if (!count(foeTroops)) foeTroops = { reaver: Math.round(perSide * 0.6), reaver_bow: Math.round(perSide * 0.25), reaver_rider: Math.round(perSide * 0.15) };
  if (fill && count(foeTroops) < perSide) { const k = perSide / count(foeTroops); for (const id in foeTroops) foeTroops[id] = Math.round(foeTroops[id] * k); }
  const field = { w: 240, h: 240 };
  const half = (gap ?? T.fieldGap ?? 80) / 2;
  const groups = [], heroes = [];
  const width = 34;                                            // metres between captains along the line
  slots.forEach((s, k) => {
    s.groups = [];
    const cx = (k - (slots.length - 1) / 2) * width;
    // foot in front, bows behind, riders on the wing
    const ids = Object.keys(s.company.troops).filter(id => troops[id]);
    let row = 0;
    for (const id of ids) {
      let n = s.company.troops[id];
      const def = troops[id];
      while (n > 0) {
        const c = Math.min(MAX_GROUP, n); n -= c;
        const back = def.range ? 10 : def.mount ? 4 : 0, wing = def.mount ? 12 : 0;
        s.groups.push(groups.length);
        groups.push({ side: SIDE_PLAYER, troop: id, count: c, x: q(cx + wing + (row % 2 ? 6 : -6) * (row > 1 ? 1 : 0), 1), z: q(-half - back - Math.floor(row / 2) * 3, 1), facing: 0, order: 'hold', ai: s.bot, livery: s.bot ? 'bot' : '' });
        row++;
      }
    }
  });
  const foeSlot = { side: SIDE_FOE, pid: null, name: 'Foes', bot: true, groups: [] };
  const fids = Object.keys(foeTroops).filter(id => troops[id] && foeTroops[id] > 0);
  fids.forEach((id, k) => {
    let n = foeTroops[id]; const def = troops[id]; let part = 0;
    while (n > 0) {
      const c = Math.min(MAX_GROUP, n); n -= c;
      foeSlot.groups.push(groups.length);
      groups.push({ side: SIDE_FOE, troop: id, count: c, x: q((k - (fids.length - 1) / 2) * 30 + part * 14, 1), z: q(half + (def.range ? 10 : 0) + part * 4, 1), facing: q(Math.PI, 1000), order: 'advance', ai: true });
      part++;
    }
  });
  slots.forEach((s, k) => {
    s.hero = groups.length + heroes.length;
    const mount = !!s.company.hero?.mount;
    heroes.push({ side: SIDE_PLAYER, name: s.name, x: q((k - (slots.length - 1) / 2) * width, 1), z: -half - 8, yaw: 0, hp: T.heroHp || 420, atk: 14, def: T.heroArmor || 6, speed: mount ? (T.heroRideSpeed || 11) : (T.heroRunSpeed || 6.5), mount, cls: s.company.hero?.cls || null, banner: s.company.hero?.banner || null });   // cls + banner: how pages draw this captain
  });
  for (const s of slots) for (const gid of s.groups) groups[gid].leader = s.hero;
  return { seed: seed >>> 0, field, groups, heroes, slots: [...slots.map(s => ({ side: s.side, pid: s.pid, name: s.name, bot: s.bot, hero: s.hero, groups: s.groups })), foeSlot], power: T.heroPower || 28 };
}

export function makeBattle(setup, troops) {
  return createBattle({ seed: setup.seed, troops, field: setup.field, groups: setup.groups, hero: setup.heroes[0], heroes: setup.heroes.slice(1) });
}

const heroOf = (b, gid) => b.groups[gid]?.heroS || null;

/** Apply one stamped input to a battle. Same code on the server and every page — the battle stays the same. */
export function applyInput(b, rec, power = 28) {
  const kind = rec[1];
  if (kind === 'o') { const [, , gid, oi, x, z, f] = rec; const g = b.groups[gid]; if (g && !g.hero && g.order !== 'rout' && g.members.some(i => b.soldiers[i].alive)) b.order(gid, ORDERS[oi], x == null ? {} : { x, z, facing: f ?? undefined }); return; }
  if (kind === 'h') { const [, , gid, x, z, yaw] = rec; b.moveHero(x, z, yaw, gid); return; }
  if (kind === 'a') { const [, , gid, on] = rec; if (b.groups[gid]) b.groups[gid].ai = !!on; return; }
  if (kind === 'c') {
    const [, , gid, si, ax, az, dir] = rec, h = heroOf(b, gid);
    if (!h || !h.alive) return;
    const sp = SPELLS[si], P = SPELL[sp], side = h.side, foe = side === SIDE_PLAYER ? SIDE_FOE : SIDE_PLAYER;
    if (sp === 'chain') b.chain({ x: h.x, z: h.z, side, i: h.i }, { x: ax, z: az }, { dmg: power * P.dmg, arcs: P.arcs, range: P.range, jump: P.jump, falloff: P.falloff, stagger: P.stagger });
    else if (sp === 'nova' && b.burst) b.burst(h.x, h.z, P.radius, side, { dmg: power * P.dmg, push: P.push, down: P.down, by: h, kind: 'spell', max: P.max, edge: P.edge, scatter: { push: 1.6, panic: 1.2 } });
    else if (sp === 'fire') b.cone(h.x, h.z, dir ?? h.yaw, P.angle, P.length, { dmg: power * P.dmg, burn: P.burn, panic: P.panic, side: foe, by: h, max: P.max });
    else if (sp === 'dodge' && b.guard) b.guard(h.i, P.time);
    else if (sp === 'heal' && b.heal) b.heal(h.i, P.amount);
    else if (sp === 'strike' && b.sweep) b.sweep(h.x, h.z, dir ?? h.yaw, P.arc, P.reach + (h.def.mount ? 0.4 : 0), side, { dmg: power * P.dmg, by: h, kind: 'melee', push: 0.4 });
  }
}

/** The server's group snapshot pulled into a page's battle (positions, facing, order, morale; not single soldiers). */
export function applyGroupState(b, gs, blend = 1) {
  for (const [id, x, z, f, oi, , m] of gs) {
    const g = b.groups[id]; if (!g || g.hero) continue;
    g.x += (x - g.x) * blend; g.z += (z - g.z) * blend;
    g.facing = f / 65535 * TAU;
    g.order = oi >= 0 ? ORDERS[oi] : 'rout';                 // groupState() writes -1 for a routed group
    g.morale = m / 255;
  }
}
/** How far apart two group snapshots are: the largest position gap (m) and alive-count gap. */
export function groupGap(a, b) {
  let pos = 0, alive = 0;
  const byId = new Map(b.map(r => [r[0], r]));
  for (const r of a) { const o = byId.get(r[0]); if (!o) continue; pos = Math.max(pos, Math.hypot(r[1] - o[1], r[2] - o[2])); alive = Math.max(alive, Math.abs(r[5] - o[5])); }
  return { pos, alive };
}

/** Survivors per slot after a battle: { [slotIndex]: { troopId: alive } } (+ the hero's state). */
export function survivors(b, setup) {
  return setup.slots.map(s => {
    const out = {};
    for (const gid of s.groups) { const g = b.groups[gid]; let n = 0; for (const i of g.members) if (b.soldiers[i].alive || b.soldiers[i].fled) n++; out[g.troop] = (out[g.troop] || 0) + n; }
    const h = s.hero != null ? heroOf(b, s.hero) : null;
    return { pid: s.pid, troops: out, hero: h ? { alive: h.alive, hp: h.hp } : null };
  });
}

// ===================================================================================================== the server side
/**
 * One battle on the server. `input(pid, msg)` checks a player's order / hero / cast and stamps it for the next tick;
 * `step()` applies the stamped inputs + the bots' and moves the battle one tick; `takeFrame()` (every FRAME_TICKS)
 * → { upTo, inputs, deaths } for everybody; `sync()` (every SYNC_TICKS) → ['s', tick, hash, groups]; `full()` the whole
 * state. `release(pid)` hands a player's slot to the bots; `claim(pid)` gives a bot slot of side 0 to a player.
 */
export function createBattleHost({ setup, troops, T = {} }) {
  const b = makeBattle(setup, troops);
  const queue = [], outInputs = [], deaths = [];
  const lastHero = new Map(), cool = new Map(), acks = new Map();
  let ended = null, framed = 0;
  const slotOf = pid => setup.slots.find(s => s.pid === pid && pid != null);
  const stamp = rec => { queue.push(rec); };

  function input(pid, m) {
    const s = slotOf(pid); if (!s || ended) return false;
    const t = b.tick + 1;
    if (m.t === 'order') {
      if (!s.groups.includes(m.group)) return false;
      const x = m.x == null ? null : Math.max(-150, Math.min(150, q(m.x, 10))), z = m.z == null ? null : Math.max(-150, Math.min(150, q(m.z, 10)));
      stamp(x == null ? [t, 'o', m.group, ORDERS.indexOf(m.order)] : [t, 'o', m.group, ORDERS.indexOf(m.order), x, z, m.facing == null ? null : q(m.facing, 1000)]);
      return true;
    }
    const h = heroOf(b, s.hero); if (!h || !h.alive) return false;
    if (m.t === 'hero') {
      // trust the page's own hero but never faster than it can run (+ slack for a late frame): a clamp = a snap back
      const prev = lastHero.get(pid) || { x: h.x, z: h.z, t: b.tick - 2 };
      const dt = Math.max(1, t - prev.t) * STEP, max = h.def.speed * 1.6 * dt + 0.6;
      let x = q(m.x), z = q(m.z), snapped = 0;
      const d = Math.hypot(x - prev.x, z - prev.z);
      if (d > max) { x = q(prev.x + (x - prev.x) * max / d); z = q(prev.z + (z - prev.z) * max / d); snapped = 1; }
      const lim = setup.field.w * 0.7; x = Math.max(-lim, Math.min(lim, x)); z = Math.max(-lim, Math.min(lim, z));
      lastHero.set(pid, { x, z, t });
      if (m.seq != null) acks.set(pid, m.seq);
      stamp(snapped ? [t, 'h', s.hero, x, z, q(m.yaw, 1000), 1] : [t, 'h', s.hero, x, z, q(m.yaw, 1000)]);
      return true;
    }
    if (m.t === 'cast') {
      const si = SPELLS.indexOf(m.spell), key = pid + ':' + m.spell, P = SPELL[m.spell];
      if (si < 0 || (cool.get(key) ?? -1e9) > b.tick) return false;
      cool.set(key, b.tick + Math.round(P.cd / STEP));
      stamp([t, 'c', s.hero, si, q(m.ax ?? h.x), q(m.az ?? h.z), m.dir == null ? null : q(m.dir, 1000)]);
      return true;
    }
    return false;
  }

  // bots: a bot captain's hero walks with its troops and throws chain lightning into the nearest foes
  function bots() {
    if (b.tick % 4) return;
    for (const s of setup.slots) {
      if (!s.bot || s.hero == null) continue;
      const h = heroOf(b, s.hero); if (!h || !h.alive) continue;
      let best = null, bd = Infinity;
      for (const o of b.soldiers) { if (!o.alive || o.fled || o.side === h.side) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; best = o; } }
      if (!best) continue;
      const t = b.tick + 1;
      if (bd < 40) {
        const want = bd > 3 ? Math.min(h.def.speed * STEP * 4, bd - 3) : 0;
        const yaw = Math.atan2(best.x - h.x, best.z - h.z);
        if (want > 0.01) stamp([t, 'h', s.hero, q(h.x + Math.sin(yaw) * want), q(h.z + Math.cos(yaw) * want), q(yaw, 1000)]);
        const key = 'bot' + s.hero + ':chain';
        if (bd < 22 && (cool.get(key) ?? -1e9) <= b.tick) { cool.set(key, b.tick + Math.round(8 / STEP)); stamp([t, 'c', s.hero, SPELLS.indexOf('chain'), q(best.x), q(best.z), null]); }
      }
    }
  }

  function step() {
    if (ended) return;
    bots();
    const t = b.tick + 1;
    for (let k = 0; k < queue.length;) { if (queue[k][0] <= t) { const r = queue.splice(k, 1)[0]; r[0] = t; applyInput(b, r, setup.power); outInputs.push(r); } else k++; }
    b.step();
    for (const e of b.drain()) if (e.k === 'die') deaths.push(e.i);
    const r = b.result();
    if (r) ended = { ...r, tick: b.tick };
    else if (b.time >= BATTLE_SECONDS) {
      const res = { sides: [0, 1].map(side => ({ alive: b.soldiers.filter(o => o.side === side && o.alive && !o.fled).length })) };
      ended = { winner: res.sides[0].alive >= res.sides[1].alive ? SIDE_PLAYER : SIDE_FOE, sides: res.sides, tick: b.tick, timeUp: true };
    }
  }
  /** The frame for ticks since the last one (call when tick % FRAME_TICKS === 0, or before a 'full'). */
  function takeFrame() {
    framed = b.tick;
    return { upTo: b.tick, inputs: outInputs.splice(0), deaths: deaths.splice(0) };
  }
  const due = () => ({ frame: b.tick - framed >= FRAME_TICKS || !!ended, sync: b.tick % SYNC_TICKS === 0 });
  const sync = () => ['s', b.tick, b.hash(), b.groupState()];
  const full = () => b.exportState();
  function release(pid) {
    const s = slotOf(pid); if (!s) return;
    s.pid = null; s.bot = true;
    for (const gid of s.groups) stamp([b.tick + 1, 'a', gid, 1]);
  }
  function claim(pid, name) {
    const s = setup.slots.find(o => o.side === SIDE_PLAYER && o.bot && o.hero != null && heroOf(b, o.hero)?.alive);
    if (!s) return null;
    s.pid = pid; s.bot = false; s.name = name || s.name;
    for (const gid of s.groups) stamp([b.tick + 1, 'a', gid, 0]);
    return s;
  }
  return { b, setup, input, step, takeFrame, due, sync, full, release, claim, slotOf, ack: pid => acks.get(pid), get ended() { return ended; }, survivors: () => survivors(b, setup) };
}

// ===================================================================================================== the page side
/**
 * A page's copy of one battle. Feed it the server's messages (frame / check / full); call update(dt) every animation
 * frame: it steps the battle in real time but never past the last tick the server has confirmed (lockstep with a small
 * buffer; it catches up quickly after a stall). `alpha` = how far between the last two steps (for drawing soldiers at
 * px → x). Own hero: draw it from your own controls (predicted); `onEvents` gets { k: 'heroSnap', x, z } when the server
 * clamped a move. Other heroes: heroPose(gid) = their pose 2 ticks back, smoothed (the server's clock).
 */
export function createBattleMirror({ setup, troops, me = null, onEvents = null, requestResync = () => {} }) {
  const b = makeBattle(setup, troops);
  const frames = [], checks = new Map(), hist = new Map();
  let upTo = 0, acc = 0, drift = 0, asked = false;
  const stats = { checks: 0, agreed: 0, drifts: 0, blends: 0, resyncs: 0, maxBehind: 0 };
  const mySlot = setup.slots.find(s => s.pid === me && me != null) || null;

  function frame(f) { frames.push(f); upTo = Math.max(upTo, f[1]); }
  function check(s) { if (s[1] > b.tick) checks.set(s[1], s); }
  function full(state) {
    b.importState(state);
    hist.clear();
    for (let k = frames.length - 1; k >= 0; k--) { if (frames[k][1] <= b.tick) frames.splice(k, 1); else frames[k] = [frames[k][0], frames[k][1], frames[k][2].filter(r => r[0] > b.tick), frames[k][3], frames[k][4]]; }
    for (const t of [...checks.keys()]) if (t <= b.tick) checks.delete(t);
    upTo = Math.max(upTo, b.tick); asked = false; drift = 0; stats.resyncs++;
  }
  function stepOne() {
    const t = b.tick + 1;
    const f = frames[0];
    if (f) for (const r of f[2]) if (r[0] === t) {
      applyInput(b, r, setup.power);
      if (r[1] === 'h' && r[6] && mySlot && r[2] === mySlot.hero) onEvents?.([{ k: 'heroSnap', x: r[3], z: r[4] }]);
    }
    b.step();
    for (const h of b.heroes) { const a = hist.get(h.g) || []; a.push([b.tick, h.x, h.z, h.yaw]); if (a.length > 6) a.shift(); hist.set(h.g, a); }
    const ev = b.drain();
    if (f && f[1] === b.tick) {
      frames.shift();
      for (const i of f[3]) { const s = b.soldiers[i]; if (s && s.alive) { b.damage(i, 1e6, 'sync'); ev.push(...b.drain()); } }
    }
    if (ev.length) onEvents?.(ev);
    const c = checks.get(b.tick);
    if (c) {
      checks.delete(b.tick); stats.checks++;
      if (c[2] === b.hash()) { stats.agreed++; drift = 0; }
      else {
        stats.drifts++; drift++;
        const gap = groupGap(b.groupState(), c[3]);
        applyGroupState(b, c[3], 1); stats.blends++;
        if ((gap.alive > 2 || drift >= 3 || gap.pos > 6) && !asked) { asked = true; requestResync(); }
      }
    }
  }
  /** Step in real time up to the confirmed tick. Returns how many steps ran. */
  function update(dt) {
    acc += dt;
    const behind = upTo - b.tick;
    stats.maxBehind = Math.max(stats.maxBehind, behind);
    let n = 0;
    // more than ~3 frames behind: catch up faster (at most 8 steps a call)
    const want = behind > FRAME_TICKS * 3 ? Math.min(8, behind - FRAME_TICKS) : Math.floor(acc / STEP);
    while (n < want && b.tick < upTo) { stepOne(); n++; }
    acc = b.tick < upTo ? acc - n * STEP : 0;
    if (acc < 0) acc = 0;
    return n;
  }
  /** Run every confirmed step now (tests, a page coming back from the background). */
  function catchUp() { let n = 0; while (b.tick < upTo) { stepOne(); n++; } return n; }
  /** Another player's hero, drawn on the server's clock: 2 ticks back, interpolated by `alpha`. */
  function heroPose(gid, alpha = acc / STEP) {
    const a = hist.get(gid); if (!a || !a.length) { const h = heroOf(b, gid); return h ? { x: h.x, z: h.z, yaw: h.yaw } : null; }
    const i = Math.max(0, a.length - 3), p = a[i], n = a[Math.min(a.length - 1, i + 1)], k = Math.min(1, Math.max(0, alpha));
    return { x: p[1] + (n[1] - p[1]) * k, z: p[2] + (n[2] - p[2]) * k, yaw: p[3] + Math.atan2(Math.sin(n[3] - p[3]), Math.cos(n[3] - p[3])) * k };
  }
  return { b, setup, me: mySlot, frame, check, full, update, catchUp, heroPose, stats, get upTo() { return upTo; }, get alpha() { return Math.min(1, acc / STEP); } };
}
