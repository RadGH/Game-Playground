// Planet Kit — playing together on the page (M5): the "Play together" panel (make a room, join by code, the invite
// link and its QR), the room's clock driving the sim, this player's state sent every frame, the others drawn.
//
//   const multi = createMulti({ THREE, scene, flight, foot, shipView, makeHero, quality, sys, fingerprint, el })
//   multi.update(cam, mode)    every frame (after the ship / walker moved): sends, syncs the clock, draws the others
//   multi.event(type, data)    boarded · left-ship · landed · took-off · splash
//   multi.state → { room, me, players, stats }   (planetEye.net)
// The owner's rule: no time speed-up in a room (flight.setMaxWarp(1) while in one; the server refuses it too).
import { createNet, roomFromUrl } from './net.js';
import { createRemotes } from './remote.js';

export function createMulti({ THREE, scene, flight, foot, shipView, makeHero, quality, sys, fingerprint, el = {}, name = null }) {
  let net = null, room = null, lastErr = null, seen = null;
  const others = createRemotes({ THREE, scene, shipView, makeHero, quality });
  const myName = name || (() => { try { return localStorage.getItem('planetkit.name') || 'Traveller'; } catch { return 'Traveller'; } })();

  function ensureNet() {
    if (net) return net;
    net = createNet({ name: myName, fingerprint, moonState: t => sys.moonState(t) });
    net.on('error', e => { lastErr = e?.text || e?.message || String(e); show(); });
    net.on('join', show); net.on('leave', show); net.on('reconnecting', show); net.on('reconnected', show); net.on('close', () => { room = null; flight.setMaxWarp(Infinity); show(); });
    return net;
  }
  async function enter(r) {
    room = r; lastErr = null;
    flight.setMaxWarp(1);
    // the room's clock is the world's: the moon stands where everyone sees it
    flight.ship.t = net.serverTime();
    try { const u = new URL(location.href); u.searchParams.set('room', r.code); history.replaceState(null, '', u.toString()); } catch { /* fine */ }
    show();
  }
  async function create() { try { await enter(await ensureNet().create({ st: flight.ship.t })); } catch (e) { lastErr = e.message; show(); } return room; }
  async function join(code) { try { await enter(await ensureNet().join(String(code || '').trim().toUpperCase())); } catch (e) { lastErr = e.message; show(); } return room; }
  function leave() { net?.leave(); room = null; flight.setMaxWarp(Infinity); show(); }

  /** This player's state for the room. */
  function myState(mode) {
    if (mode === 'walk' && foot.state) {
      const s = foot.state;
      return { mode: 'walk', body: foot.body, p: s.pos, heading: s.heading, speed: s.speed, run: s.run, air: s.air, swim: s.swim >= 1, wade: s.wade > 0 && s.swim < 1, warp: 1 };
    }
    const sh = flight.ship, h = flight.hud();
    return { mode: 'ship', body: sh.body, p: sh.p, v: sh.v, q: sh.q, throttle: flight.ctl.throttle || 0, lift: flight.ctl.lift || 0, landed: !!sh.landed, afloat: !!sh.afloat, warp: h.warp || 1 };
  }
  // the others' ships: a walker sends only its body, so the ship it left is remembered where it stood
  const lastShip = new Map();
  function update(cam, mode) {
    if (!room || !net) { others.update(new Map(), cam, { centreOf: () => [0, 0, 0] }); return; }
    // the clock: the room's time (drift corrected gently; the moon and everyone's ships move on it)
    const st = net.serverTime(), d = st - flight.ship.t;
    if (Math.abs(d) > 2) flight.ship.t = st; else flight.ship.t += d * 0.1;
    const mine = myState(mode); net.send(mine);
    const list = net.others(), map = new Map();
    // for planetEye / the tests: where I am, and how far each drawn player is from me (m, same body only)
    seen = { mine: { mode: mine.mode, body: mine.body, p: mine.p.slice() }, others: list.filter(o => o.state).map(o => ({ id: o.id, mode: o.state.mode, body: o.state.body, d: o.state.body === mine.body ? Math.round(Math.hypot(o.state.p[0] - mine.p[0], o.state.p[1] - mine.p[1], o.state.p[2] - mine.p[2])) : null })) };
    for (const o of list) {
      const s = o.state; if (!s) continue;
      if (s.mode === 'ship') lastShip.set(o.id, { p: s.p, q: s.q, body: s.body });
      const shipOf = lastShip.get(o.id);
      const st2 = s.mode === 'walk' ? { ...s, pos: s.p, ship: shipOf && shipOf.body === s.body ? shipOf : null } : s;
      map.set(o.id, { name: o.name, colour: o.colour, state: st2 });
    }
    for (const id of lastShip.keys()) if (!map.has(id)) lastShip.delete(id);
    others.update(map, cam, { centreOf: body => (body === 'moon' ? sys.moonState(flight.ship.t).pos : [0, 0, 0]) });
  }
  function event(type, data) { if (room && net) net.event(type, data); }

  // ---- the panel
  async function show() {
    if (!el.box) return;
    const players = net ? [...net.players.values()] : [];
    el.status.textContent = room && net?.reconnecting ? `Reconnecting… (room ${room.code})` : room ? `Room ${room.code} · ${players.length + 1} here` : lastErr ? `Could not join: ${lastErr}` : 'Not in a room';
    el.code.textContent = room ? room.code : '—';
    el.inRoom.hidden = !room; el.outRoom.hidden = !!room;
    if (room) {
      el.link.value = net.inviteLink(room.code);
      el.list.innerHTML = [`<li><b>${esc(myName)}</b> (you)</li>`, ...players.map(p => `<li><i style="background:${esc(p.colour || '#ccc')}"></i>${esc(p.name)}${p.away ? ' · away' : ''}</li>`)].join('');
      try { el.qr.innerHTML = await net.qrSvg(room.code); } catch { el.qr.textContent = ''; }
    }
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  if (el.box) {
    el.create.addEventListener('click', create);
    el.join.addEventListener('click', () => join(el.input.value));
    el.input.addEventListener('keydown', e => { if (e.key === 'Enter') join(el.input.value); });
    el.leave.addEventListener('click', leave);
    el.copy.addEventListener('click', () => { navigator.clipboard?.writeText(el.link.value).catch(() => {}); el.copy.textContent = 'Copied'; setTimeout(() => { el.copy.textContent = 'Copy link'; }, 1500); });
    show();
  }
  const pending = roomFromUrl();
  return {
    create, join, leave, update, event, others,
    autoJoin: () => (pending && !room ? join(pending) : null),
    get state() { return { room: room && { code: room.code }, me: myName, players: net ? [...net.players.values()].map(p => ({ id: p.id, name: p.name, tier: p.tier, away: p.away })) : [], stats: net ? { ...net.stats } : null, others: { ...others.stats }, error: lastErr, reconnecting: !!net?.reconnecting, seen }; },
    get inRoom() { return !!room; },
  };
}
