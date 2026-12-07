// Deepmark online (round D6): the room's sim as the page sees it. The server runs the place; this keeps a MIRROR of its
// world in the shape play.js already reads (world.t, world.units with x / z / hp / alive / downed / casting …,
// world.projectiles), so the same drawing, targeting and HUD code runs solo and in a party. Your own hero is renamed 'hero'
// here (every event's ids too), so everything that asks "is this me?" stays as it is.
//
// Drawing (lessons 28): snapshots are applied on the page's own 50 ms step from a small queue (others move on the server's
// clock, never by packet arrival), play.js draws between the last two steps. Your hero is PREDICTED: every step the page
// moves it itself with the server's walking speed and the same walk (settle), remembers the step under its input number
// and sends the input; when a snapshot says which input the server has used (`ack`), the difference between where the
// server put the hero and where the page had it for that input shifts the prediction. While a roll, a leap, a charge or a
// cast moves (or holds) the hero, the page simply follows the server.
//
//   const R = createRemote({ net, walk, place: msg, myId })   R.world   R.hero   R.step(input) → events   R.dispose()
import { STEP, UF } from '../net/protocol.js';

const ID_KEYS = ['who', 'to', 'from', 'by', 'owner'];

export function createRemote({ net, walk, place, rules, char }) {
  const myId = place.you;
  const local = id => (id === myId ? 'hero' : id);
  const world = { t: 0, units: new Map(), projectiles: [], containers: new Map(), rules, rng: Math.random, zones: [], remote: true };
  const infos = new Map(net.infoNo === place.no ? net.infos : []);   // server id → info (sent once; net.js kept those that came while this page was loading)
  const frames = [];                   // [{ s, ev: [] }] waiting for the page's next step
  let q = 0, hist = [], px = null, pz = null, me = null, lastS = null, running = false;
  const named = new Map(Object.entries(place.named || {}).map(([k, v]) => [local(k), v]));

  const offs = [
    net.on('s', m => { if (m.no !== place.no) return; frames.push({ s: m, ev: [] }); if (frames.length > 8) frames.splice(0, frames.length - 4); }),
    net.on('ev', m => { if (m.no !== place.no) return; const f = frames.at(-1); if (f) f.ev.push(...m.e); else frames.push({ s: null, ev: [...m.e] }); }),
  ];

  /** One unit from a snapshot row into the mirror (a fresh object the first time; play.js keeps a reference as `u.u`). */
  function apply(row) {
    const [sid, x, z, f, hp, fl, mh, mp, mm] = row;
    const id = local(sid), inf = infos.get(sid);
    let u = world.units.get(id);
    if (!u) {
      if (!inf) return null;
      u = { id, kind: inf.k, side: inf.side, name: inf.n, level: inf.lv, defId: inf.def || null, art: inf.art || null, rank: inf.rank || 'normal', affixes: inf.ax || null, info: inf, x, z, facing: f, cooldowns: {}, statuses: {} };
      if (inf.nm) named.set(id, inf.n);
      world.units.set(id, u);
    } else if (inf && u.info !== inf) { Object.assign(u, { name: inf.n, level: inf.lv, info: inf }); }
    if (id !== 'hero') { u.x = x; u.z = z; }
    u.sx = x; u.sz = z;
    u.facing = f; u.hp = hp; u.maxHp = mh; u.alive = hp > 0 && !(fl & UF.downed);
    u.downed = fl & UF.downed ? { until: Infinity } : null;
    u.casting = fl & UF.casting ? (u.casting || { spell: null }) : null;
    u.channel = fl & UF.channel ? (u.channel || { spell: null }) : null;
    u.returning = !!(fl & UF.returning);
    if (mp != null) { u.mp = mp; u.maxMp = mm; }
    return u;
  }
  function applyFrame(fr) {
    const out = [];
    if (fr.s) {
      const s = fr.s;
      lastS = s; running = !!s.run;
      for (const [sid, inf] of Object.entries(s.i || {})) infos.set(sid, inf);
      world.t = s.w;
      const seen = new Set();
      for (const row of s.u) { const u = apply(row); if (u) seen.add(u.id); }
      for (const id of [...world.units.keys()]) if (!seen.has(id)) world.units.delete(id);
      world.projectiles = (s.p || []).map(([o, x, z, dx, dz, sp]) => ({ owner: local(o), x, z, dx, dz, speed: sp }));
      const h = world.units.get('hero');
      if (h && s.me) {
        me = s.me;
        h.mp = me.mp; h.maxMp = me.mm;
        h.potion = me.pot ? { left: me.pot[0], max: me.pot[1], refillAt: me.pot[2] } : null;
        h.cooldowns = me.cd || {};
        h.casting = me.cast ? { spell: me.cast } : null; h.channel = me.ch ? { spell: me.ch } : null;
        h.safeUntil = me.safe;
        h.char = char;
        if (me.dr != null && char.dm?.trip) char.dm.trip.draughts = me.dr;
        if (h.potion && char.dm?.trip) char.dm.trip.flask = h.potion.left;
        reconcile(h, s.ack);
      }
      if (s.bb) out.bossBar = s.bb;
    }
    for (const e of fr.ev) {
      const c = { ...e };
      for (const k of ID_KEYS) if (c[k] != null) c[k] = local(c[k]);
      if (Array.isArray(c.players)) c.players = c.players.map(local);
      out.push(c);
    }
    return out;
  }
  /** The server's word on my hero (input `ack` used): shift the prediction by the difference it had at that input. */
  function reconcile(h, ack) {
    const sx = h.sx, sz = h.sz;
    if (px == null || h.downed || me.busy) { px = sx; pz = sz; hist = []; h.x = px; h.z = pz; return; }
    const at = hist.find(e => e.q === ack);
    hist = hist.filter(e => e.q > ack);
    if (at) {
      const ex = sx - at.x, ez = sz - at.z;
      if (Math.hypot(ex, ez) > 2.5) { px = sx; pz = sz; hist = []; }
      else { px += ex; pz += ez; for (const e of hist) { e.x += ex; e.z += ez; } }
    } else if (!hist.length) { px = sx; pz = sz; }
    h.x = px; h.z = pz;
  }
  /** The page's step: send this step's input, move my hero ahead, take the next snapshot(s) in. */
  function step(input) {
    const h = world.units.get('hero');
    q++;
    const mv = input.move, aim = input.aim?.dir, c = input.cast;
    net.send({ t: 'in', q, mx: mv ? Math.round(mv.x * 1000) / 1000 : 0, mz: mv ? Math.round(mv.z * 1000) / 1000 : 0, ax: aim ? Math.round(aim[0] * 1000) / 1000 : 0, az: aim ? Math.round(aim[2] * 1000) / 1000 : 0,
      ...(input.attack ? { atk: true } : {}), ...(input.dodge ? { dg: true } : {}), ...(input.potion ? { pt: true } : {}),
      ...(c ? { cs: c.slot, ...(c.at ? { cat: [Math.round(c.at[0] * 100) / 100, 0, Math.round(c.at[2] * 100) / 100] } : {}), ...(c.held ? { ch: true } : {}) } : {}) });
    if (h && px != null && running && !h.downed && !me?.busy && mv && net.state === 'open') {
      const sp = (me?.sp || 4.2) * (h.casting ? 0.55 : 1);
      const s = walk.settle({ x: px, z: pz }, { x: px + mv.x * sp * STEP, z: pz + mv.z * sp * STEP }, { solid: true });
      px = s.x; pz = s.z;
      if (aim || mv) h.facing = Math.atan2(mv.x, mv.z);
    }
    if (px != null) { hist.push({ q, x: px, z: pz }); if (hist.length > 60) hist.shift(); }
    // the queue: one frame a step on the server's clock; two when it has backed up (a late burst of packets)
    const events = [];
    const n = frames.length > 3 ? frames.length - 2 : frames.length ? 1 : 0;
    for (let i = 0; i < n; i++) { const r = applyFrame(frames.shift()); events.push(...r); if (r.bossBar) events.bossBar = r.bossBar; }
    if (h && px != null) { h.x = px; h.z = pz; }
    return events;
  }
  return {
    world, named, myId,
    get hero() { return world.units.get('hero') || null; },
    get running() { return running; },
    /** Wait for the place's first snapshot (the units the loading screen builds bodies for). */
    first(ms = 15000) {
      return new Promise((res, rej) => {
        const t0 = performance.now();
        const look = () => {
          const f = frames.find(x => x.s);
          if (f) { while (frames.length && frames[0] !== f) frames.shift(); applyFrame(frames.shift()); return res(); }
          if (performance.now() - t0 > ms) return rej(new Error('The party server sent nothing for this place.'));
          setTimeout(look, 30);
        };
        look();
      });
    },
    step, dispose() { for (const o of offs) o(); },
    state: () => ({ q, ack: lastS?.ack ?? 0, queue: frames.length, running }),
  };
}
