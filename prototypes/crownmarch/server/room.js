// Crownmarch online (R4): one shared world. The room runs the game (the same js/sim/sim.js solo runs in its worker) at
// 20 steps a second while at least one person is in it (owner D7: the world pauses when everybody has left), and sends
// each page what it should see (js/net/snap.js: the units near its camera and every unit it commands; the corner map's
// dots for the rest; the events routed by EVENT_ROUTE). Pure apart from the clock it is handed: server/hub.js owns the
// sockets, server/store.js the files.
//
// Seats are an open list (owner D2: any number of players). A seat belongs to a browser (its token) and, when signed in on
// games.radgh.com, to the account too — so the same person gets the same seat back from this device or another one, for
// as long as the world is kept. A seat nobody is connected to keeps running: after AWAY_MS a caretaker looks after it if
// the room says so (care 'bot': it feeds the town, chops, defends, spends nothing — the full caretaker is R10) or it
// stands idle (care 'idle'). Bot seats (the host's choice, D3: bots optional) play with the R3 empire and hero bots.
//
//   const room = createRoom({ code, M0, data, now, log, randomToken, opts, blob })
//   room.attach(client, { token, acct, pname, role, take }) → { seat } | { error }      client: { send(obj), bin(u8) }
//   room.detach(client)   room.message(client, msg)   room.step()   room.save() → blob   room.meta()   room.close(why)
import { createSim, STEP } from '../js/sim/sim.js';
import { cloneMarch } from '../js/sim/march.js';
import { createEmpireBot, createHeroBot, createSiegeBot } from '../js/sim/bot.js';
import { createViewer, encodeShots } from '../js/net/snap.js';
import { diff } from '../js/net/diff.js';
import { SNAP_EVERY, BLIPS_EVERY, EMP_EVERY, SAVE_EVERY_MS, ROLES, CARE, PACE_NAMES, EVENT_ROUTE, VIEW, SEAT_TEAMS, HERO_CLASSES, HERO_WAYS, cleanName, cleanText } from '../js/net/protocol.js';
import { PACES } from '../js/sim/foes.js';

export const AWAY_MS = 60000;            // a closed tab: this long before the caretaker takes over (a reload is back long before)
export const ROOM_FORMAT = 2;            // 1: R4; 2: R10 — the session pace, away records ("While you were away")
const r1 = v => Math.round(v * 10) / 10;

/** Town sites for bot empires: a ring round the Crossing where a town hall fits, away from each other. */
export function townSites(S) {
  const W = S.works, g = S.grid, c = S.march.places.crossing.at, out = [];
  const E = { gold: 1e9, wood: 1e9, age: 20 };
  for (const r of [170, 250, 330, 210, 290]) for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + r * 0.01, x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r;
    const cell = g.cellAt(x, z); if (cell < 0) continue;
    const [ci, cj] = g.ij(cell);
    let ok = true;
    for (let dj = -6; dj <= 6 && ok; dj += 3) for (let di = -6; di <= 6 && ok; di += 3) if (!W.town.check(E, 9999, 'townhall', ci + di, cj + dj, { free: true }).ok) ok = false;
    if (ok && !out.some(p => Math.hypot(p[0] - x, p[1] - z) < 120)) out.push([x, z]);
  }
  return out;
}

export function createRoom({ code, M0, data, now = () => Date.now(), log = () => {}, randomToken, opts = {}, blob = null, build = 'dev' }) {
  const O = {
    name: cleanName(opts.name, 24) || 'A game on the March', public: !!opts.public,
    care: CARE.includes(opts.care) ? opts.care : 'bot', difficulty: Number.isInteger(opts.difficulty) ? Math.max(0, Math.min(7, opts.difficulty)) : 2,
    bots: Number.isInteger(opts.bots) ? Math.max(0, Math.min(15, opts.bots)) : 0, botRole: ROLES.includes(opts.botRole) ? opts.botRole : 'both',
    pace: PACE_NAMES.includes(opts.pace) ? opts.pace : 'map',
  };
  const M = cloneMarch(M0);
  const S = createSim({ march: M, kinds: data.kinds, tuning: { ...data.tuning, difficulty: O.difficulty, pace: PACES[O.pace] }, seed: (code.charCodeAt(0) * 7919 + code.charCodeAt(3)) >>> 0, data: data.buildings, ages: data.ages, foes: data.foes, rules: data.rules, research: data.research, heroes: data.heroes, items: data.items, quests: data.quests || null, keep: data.keep || null });
  const owners = [];               // seat → { token, acct, name, bot, kicked, seen }
  const banned = new Set();        // tokens / accounts the host sent out
  const bots = new Map();          // seat → { eb, hb, care }
  const clients = new Set();
  const away = new Map();          // R10: seat → what its town held when its player went away, and what happened since
  let host = null, paused = false, tick = 0, ended = false, dirty = true, lastSave = now(), created = now(), lastActive = now(), sites = null;
  let bpN = 0;
  const stats = { steps: 0, stepMs: 0, maxStepMs: 0, simMs: 0, bytesOut: 0, botMs: 0 };

  // ---------------------------------------------------------------- a saved world back
  if (blob) {
    S.loadState(blob.sim);
    Object.assign(O, blob.opts || {});
    // (a restart is not being away: everyone's minute starts again from the load — else the host and caretakers would change hands)
    owners.push(...(blob.owners || []).map(o => ({ ...o, seen: now() })));
    for (const b of blob.banned || []) banned.add(b);
    host = blob.host ?? null; created = blob.created || created; paused = !!blob.paused;
    if (!PACE_NAMES.includes(O.pace)) O.pace = 'map';
    // (R10: away records carry over a restart; their wall clock starts again from the load)
    for (const [seat, a] of blob.away || []) away.set(+seat, { ...a, wall0: now() - (a.wallSecs || 0) * 1000 });
    for (const [seat, st] of blob.bots || []) restoreBot(+seat, st);
  }

  // ---------------------------------------------------------------- seats
  const nameOf = s => owners[s]?.name || S.seats[s]?.name || `Player ${s + 1}`;
  const online = s => { for (const c of clients) if (c.seat === s && !c.watcher) return true; return false; };      // (a tools' watcher is not its player)
  const humans = () => { let n = 0; for (const c of clients) if (c.seat != null) n++; return n; };
  function addSeat({ name, role, bot = null, cls = null, way = null }) {
    const r = ROLES.includes(role) ? role : 'both';
    const seat = S.seats.length;
    S.addSeat({ name, team: SEAT_TEAMS[seat % SEAT_TEAMS.length], livery: 'seat' + (seat % SEAT_TEAMS.length), empire: r !== 'hero', hero: r !== 'empire', heroAt: heroSpot(seat), heroClass: HERO_CLASSES.includes(cls) ? cls : bot ? HERO_CLASSES[seat % HERO_CLASSES.length] : 'warrior', heroType: HERO_WAYS.includes(way) ? way : bot ? HERO_WAYS[seat % HERO_WAYS.length] : null });
    owners[seat] = { token: null, acct: null, name, bot, kicked: false, seen: now(), role: r };
    return seat;
  }
  /** Heroes wait round the Crossing's camp, each a few metres apart. */
  function heroSpot(seat) { const c = M.places.crossing.at, a = seat * 2.4 + 1.2, r = 10 + seat * 1.5; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; }
  function makeBot(seat, care) {
    const o = owners[seat], role = o.role;
    if (!sites) sites = townSites(S);
    const used = [...bots.values()].filter(b => b.home).length;
    const home = care ? null : sites[used % Math.max(1, sites.length)] || null;
    const b = { care, home, eb: null, hb: null };
    // (R12: a bot empire hires the next bot player's hero — the reference's way heroes are paid)
    const hire = care ? null : () => { const n = S.seats.length, hs = [...bots].filter(([s2, o]) => s2 !== seat && o.hb && !o.care).map(([s2]) => s2).sort((p, q) => (p - seat + n) % n - (q - seat + n) % n); return hs[0] ?? null; };
    if (role !== 'hero' && S.works.emp(seat)) b.eb = createEmpireBot(S, seat, { care, home, hire });
    if (role !== 'empire' && S.heroes.of(seat)) b.hb = createHeroBot(S, seat, { care, home: () => b.eb?.hall ? [b.eb.hall.x, b.eb.hall.z] : home || M.places.crossing.at });
    bots.set(seat, b);
    return b;
  }
  function restoreBot(seat, st) {
    const b = makeBot(seat, !!st.care);
    if (st.home) b.home = st.home;
    if (b.eb && st.eb) b.eb.loadState(st.eb);
    if (b.hb && st.hb) b.hb.loadState(st.hb);
  }
  // the host's bot players at the start (D3: bots optional)
  // (made after the first player sits down, so the host is seat 0 and the bots come after)
  // R8: the bot players lay siege to the Black Keep together (not the caretaker): from an hour in, with 30 soldiers or more
  // between them, falling back under a third of their strength and resting 15 minutes at home before trying again
  const siege = createSiegeBot(S, [], { start: 3600, minArmy: 30, rest: 900, party: () => { const bs = [...bots].filter(([, b]) => !b.care); return { seats: bs.map(([s]) => s), empireBots: bs.map(([, b]) => b.eb).filter(Boolean), heroBots: bs.map(([, b]) => b.hb).filter(Boolean) }; } });
  if (blob?.siege) siege.loadState(blob.siege);
  let botsMade = !!blob;
  function addStartBots() { if (botsMade) return; botsMade = true; for (let k = 0; k < O.bots; k++) { const s = addSeat({ name: `Bot ${k + 1}`, role: O.botRole, bot: O.botRole }); makeBot(s, false); S.timeline.add({ k: 'bot', s, a: nameOf(s) }); } }

  /** Who may command seat `owner`'s units and buildings: its player, and anyone it shares command with. */
  const may = (seat, owner) => seat != null && owner >= 0 && S.canControl(seat, owner);

  /**
   * A browser comes in: its own seat back (by token or account), a bot's or an empty seat it asked to take, or a new seat
   * (any number). → { seat } | { error }
   */
  function attach(client, { token, acct = null, pname = null, role = 'both', take = null, cls = null, way = null }) {
    if (ended) return { error: 'This game has ended.' };
    if (banned.has(token) || (acct && banned.has('a:' + acct))) return { error: 'The host sent you out of this game.' };
    let seat = owners.findIndex(o => o && !o.kicked && ((o.token && o.token === token) || (acct && o.acct === acct)));
    if (seat < 0 && Number.isInteger(take)) {
      const o = owners[take];
      if (!o || o.kicked === false && (o.token || o.acct) && !o.bot) return { error: 'That seat belongs to another player.' };
      seat = take;
      if (bots.has(seat)) bots.delete(seat);
      o.bot = null; o.kicked = false;
    }
    const name = cleanName(pname) || null;
    let fresh = false;
    if (seat < 0) { seat = addSeat({ name: name || `Player ${S.seats.length + 1}`, role, cls, way }); fresh = true; }
    const o = owners[seat];
    o.token = token; if (acct) o.acct = acct; o.seen = now();
    if (name) { o.name = name; S.seats[seat].name = name; }
    // back in: the caretaker steps aside (R10: with what it did, for the "While you were away" card)
    const b = bots.get(seat), helper = b?.care ? b.eb?.careReport() || {} : null;
    if (b?.care) bots.delete(seat);
    const was = away.get(seat); away.delete(seat);
    if (fresh) S.timeline.add({ k: 'join', s: seat, a: nameOf(seat) }); else if (was) S.timeline.add({ k: 'back', s: seat, a: nameOf(seat) });
    if (host == null || owners[host]?.bot || owners[host]?.kicked) host = seat;
    addStartBots();
    client.seat = seat; client.viewer = createViewer(S.grid); client.view = null; client.emp = null; client.bp = new Map(); client.ev = []; client.sent = 0; client.since = now();
    clients.add(client);
    dirty = true; lastActive = now();
    log('room.join', { code, seat, players: humans() });
    // the room first (the page swaps its sim for this room on it), then the world as it stands, then everyone else hears
    send(client, roomInfo(client));
    sendFull(client);
    for (const c of clients) if (c !== client) send(c, roomInfo(c));
    if (was) send(client, awaySummary(seat, was, helper));
    return { seat };
  }
  function detach(client) {
    if (!clients.delete(client)) return;
    const s = client.seat; client.seat = null;
    if (s != null && owners[s]) owners[s].seen = now();
    lastActive = now(); dirty = true;
    broadcastRoom();
  }

  // ---------------------------------------------------------------- what a page gets when it comes in
  function sendFull(c) {
    const W = S.works, ev = [];
    // (R5: every empire's age first, so each town is drawn in its era)
    for (const em of W.empires.values()) ev.push({ t: 'era', seat: em.seat, age: em.E.age });
    for (const b of W.town.buildings.values()) ev.push({ t: 'b+', b: W.record(b) });
    W.felled.forEach((f, i) => { if (f) ev.push({ t: 'tree', id: i, felled: true }); });
    for (const f of W.fires) ev.push({ t: 'fire+', id: f.id, b: f.b, at: [f.x, f.z] });
    for (const g of S.heroes?.items?.ground || []) ev.push({ t: 'item+', g: { ...g } });      // R6: things lying on the ground
    const e = W.empire(c.seat); if (e) { ev.push({ t: 'emp', seat: c.seat, e }); c.emp = JSON.parse(JSON.stringify(e)); }
    if (S.foes?.won) ev.push({ t: 'victory', at: [0, 0], time: S.time, old: true });
    c.brec = new Map(); for (const e of ev) if (e.t === 'b+') c.brec.set(e.b.id, e.b);
    send(c, { t: 'full', time: S.time, seat: c.seat, ev });
    c.viewer.reset(); c.full = true;
  }
  const send = (c, obj) => { const s = JSON.stringify(obj); c.sent += s.length; stats.bytesOut += s.length; c.send(s); };
  const bin = (c, u8) => { c.sent += u8.length; stats.bytesOut += u8.length; c.bin(u8); };
  function roomInfo(c) {
    return { t: 'room', code, name: O.name, you: c?.seat ?? null, host, public: O.public, care: O.care, pace: O.pace, day: S.day.dayNo, difficulty: S.foes ? S.foes.level : O.difficulty, voteOpen: !!S.foes?.voteOpen, paused, ended, time: Math.round(S.time),
      seats: S.seats.map((st, i) => { const o = owners[i] || {}; return { seat: i, name: nameOf(i), role: o.role || (st.empire && st.hero ? 'both' : st.empire ? 'empire' : 'hero'), bot: o.bot ? true : false, online: online(i), care: !!bots.get(i)?.care, kicked: !!o.kicked, open: !!(o.bot || (!o.token && !o.acct) || o.kicked), team: st.team }; }) };
  }
  function broadcastRoom() { for (const c of clients) send(c, roomInfo(c)); }
  const toAll = obj => { for (const c of clients) send(c, obj); };

  // ---------------------------------------------------------------- a page's messages (protocol.js has checked their shape)
  const isHost = c => c.seat != null && c.seat === host;
  function reply(c, ref, res) { if (ref != null) send(c, { t: 'res', ref, res }); }
  function message(c, m) {
    if (c.seat == null) return;
    lastActive = now();
    const me = c.seat;
    switch (m.t) {
      case 'view': c.view = { x: m.x, z: m.z, r: Math.max(VIEW.min, Math.min(VIEW.max, m.r)) }; return;
      case 'order': { const ids = mine(me, m.ids); const res = ids.length ? S.order(ids, m.x, m.z, { mode: ['move', 'amove', 'patrol'].includes(m.mode) ? m.mode : 'move' }) : null; dirty = true; return reply(c, m.ref, res); }
      case 'attack': { const ids = mine(me, m.ids); dirty = true; return reply(c, m.ref, ids.length ? S.attack(ids, m.target) : { ok: false, reason: 'Those are not yours to command.' }); }
      case 'stop': S.stop(mine(me, m.ids)); dirty = true; return;
      case 'hold': S.hold(mine(me, m.ids)); dirty = true; return;
      case 'cmd': {
        const seat = Number.isInteger(m.seat) ? m.seat : me;
        if (!may(me, seat)) return reply(c, m.ref, { ok: false, reason: `${nameOf(seat)} has not shared their town with you.` });
        const msg = { ...m.msg };
        if (Array.isArray(msg.ids)) msg.ids = mine(me, msg.ids);
        let res; try { res = S.works ? S.works.command(seat, msg) : { ok: false, reason: 'No empires here.' }; } catch (e) { log('room.cmd-error', { code, t: msg.t, err: String(e.message || e).slice(0, 200) }); res = { ok: false, reason: 'That could not be done.' }; }
        dirty = true; return reply(c, m.ref, res);
      }
      case 'hero': { let res; try { res = S.heroCmd(me, m.msg); } catch { res = { ok: false, reason: 'That could not be done.' }; } dirty = true; return reply(c, m.ref, res); }
      case 'coop': { const res = S.coopCmd(me, m.msg); dirty = true; return reply(c, m.ref, res); }
      case 'timeline': return reply(c, m.ref, { list: S.timeline.list(Number.isFinite(m.since) ? m.since : -1), time: Math.round(S.time), day: S.day, seats: S.seats.map((st, i) => ({ seat: i, name: nameOf(i), bot: !!owners[i]?.bot })) });
      case 'vote': { const res = S.vote(me, Number.isInteger(m.level) ? m.level : null); dirty = true; return reply(c, m.ref, res); }
      case 'unit': {
        const u = S.unit(m.id);
        return reply(c, m.ref, u && S.combat ? { id: u.id, kind: u.kind, seat: u.seat, state: u.state, mode: u.mode, dead: !!u.dead, captain: !!u.captain, bonus: S.combat.bonusOf(u), ...S.combat.statsOf(u) } : null);
      }
      case 'chat': { const text = cleanText(m.text); if (text) toAll({ t: 'chat', seat: me, name: nameOf(me), text }); return; }
      case 'mark': toAll({ t: 'mark', seat: me, name: nameOf(me), x: r1(m.x), z: r1(m.z) }); return;
      // the host's tools
      case 'kick': if (!isHost(c)) return send(c, { t: 'err', code: 'host', msg: 'Only the host can do that.' }); return kick(m.seat);
      case 'pause': if (!isHost(c)) return; paused = !!m.on; toAll({ t: 'say', seat: me, text: paused ? `${nameOf(me)} paused the game.` : `${nameOf(me)} carries the game on.` }); broadcastRoom(); dirty = true; return;
      case 'save': if (!isHost(c)) return; c.wantSave = true; return;
      case 'end': if (!isHost(c)) return; ended = true; c.wantEnd = true; return;
      case 'opt': {
        if (!isHost(c)) return;
        if (m.key === 'public' && typeof m.value === 'boolean') O.public = m.value;
        else if (m.key === 'care' && CARE.includes(m.value)) { O.care = m.value; if (O.care === 'idle') for (const [s, b] of [...bots]) if (b.care) bots.delete(s); }
        else if (m.key === 'pace' && PACE_NAMES.includes(m.value)) { O.pace = m.value; S.setTuning({ pace: PACES[O.pace] }); toAll({ t: 'say', seat: me, text: `${nameOf(me)} set the pace: ${PACE_WORDS[O.pace]}.` }); }
        else if (m.key === 'difficulty' && Number.isInteger(m.value)) { O.difficulty = Math.max(0, Math.min(7, m.value)); if (S.foes) S.foes.setDifficulty(O.difficulty); else S.setTuning({ difficulty: O.difficulty }); }
        else return;
        dirty = true; broadcastRoom(); return;
      }
      case 'bot': {
        if (!isHost(c)) return;
        if (ROLES.includes(m.add)) { const n = [...owners].filter(o => o?.bot).length + 1; const s = addSeat({ name: `Bot ${n}`, role: m.add, bot: m.add }); makeBot(s, false); toAll({ t: 'say', seat: me, text: `A bot player joins: ${nameOf(s)}.` }); }
        else if (Number.isInteger(m.remove) && owners[m.remove]?.bot) { bots.delete(m.remove); owners[m.remove].bot = null; owners[m.remove].name = `Empty seat ${m.remove + 1}`; }
        dirty = true; broadcastRoom(); return;
      }
    }
  }
  /** The ids a seat may command (its own, and those shared with it). */
  function mine(seat, ids) { const out = []; for (const id of ids || []) { const u = S.unit(id); if (u && may(seat, u.seat)) out.push(id); } return out; }
  function kick(seat) {
    const o = owners[seat]; if (!o || seat === host) return;
    o.kicked = true;
    if (o.token) banned.add(o.token); if (o.acct) banned.add('a:' + o.acct);
    for (const c of [...clients]) if (c.seat === seat) { send(c, { t: 'kicked' }); clients.delete(c); c.seat = null; c.kick?.(); }
    o.token = null; o.acct = null;
    if (O.care === 'bot' && !bots.has(seat)) makeBot(seat, true);
    toAll({ t: 'say', text: `${nameOf(seat)} was sent out of the game by the host.` });
    dirty = true; broadcastRoom();
  }

  // ---------------------------------------------------------------- the step
  function step() {
    if (ended) return;
    const t = now();
    // a player away long enough: the caretaker takes over (if the room wants one)
    // (R10: whatever the setting, the town's numbers are noted then, for the "While you were away" card)
    if (tick % 40 === 0 && humans() > 0) for (let s = 0; s < owners.length; s++) {
      const o = owners[s]; if (!o || o.bot || o.kicked || online(s) || t - o.seen < AWAY_MS) continue;
      if (!away.has(s)) { away.set(s, startAway(s)); S.timeline.add({ k: 'away', s, a: nameOf(s) }); }
      if (O.care === 'bot' && !bots.has(s)) makeBot(s, true);
    }
    // the host away that long: the first player here hosts (the host's tools must be in someone's hands)
    if (tick % 40 === 0 && host != null && !online(host) && t - (owners[host]?.seen || 0) > AWAY_MS) { for (const c of clients) if (c.seat != null) { host = c.seat; broadcastRoom(); break; } }
    if (paused || humans() === 0) return;           // the world waits (owner D7)
    const a = performance.now();
    for (const b of bots.values()) { b.eb?.step(); b.hb?.step(); }
    siege.step();
    const m = performance.now();
    S.step();
    const e = performance.now();
    stats.botMs += m - a; stats.simMs += e - m;
    const evs = S.drain();
    if (away.size) tallyAway(evs);
    route(evs);
    tick++;
    if (tick % SNAP_EVERY === 0) frames();
    const ms = performance.now() - a;
    stats.steps++; stats.stepMs += ms; stats.maxStepMs = Math.max(stats.maxStepMs, ms);
    dirty = true;
  }
  function inView(c, x, z, pad = 40) { const v = c.view; if (!v) return false; const r = v.r + VIEW.margin + pad; return (x - v.x) ** 2 + (z - v.z) ** 2 <= r * r; }
  function where(ev) { if (ev.at) return ev.at; if (ev.a) return ev.a; if (ev.x != null) return [ev.x, ev.z]; return null; }
  function route(evs) {
    for (const ev of evs) {
      const R = ev.t;
      if (R === 'emp') { for (const c of clients) if (c.seat === ev.seat) empDiff(c, ev.e); continue; }
      if (R === 'bp') { if ((bpN++ & 1) === 0) { const farToo = (bpN & 3) === 1; for (const c of clients) bpRows(c, ev.rows, farToo); } continue; }     // (once a second: the bars move slowly; R10: your own far buildings' every 2 s)
      if (EVENT_ROUTE.DROP.has(R)) { if (R === 'order' && false) continue; continue; }
      if (EVENT_ROUTE.ALL.has(R)) {
        // a building's stage or a gate's swing far from your view comes in a batch every 5 s, only its latest (sixteen towns
        // building were a steady stream to every page); new and removed buildings come at once
        const bid = R === 'b' ? ev.b.id : R === 'gate' ? ev.id : null, bb = bid != null ? S.works.town.buildings.get(bid) : null;
        for (const c of clients) {
          if (bb && !may(c.seat, bb.seat) && !inView(c, bb.x, bb.z, 30)) { (c.far ||= new Map()).set(R + bid, ev); continue; }
          if (R === 'b-') { c.far?.delete('b' + ev.id); c.far?.delete('gate' + ev.id); }
          c.ev.push(ev);
        }
        continue;
      }
      if (EVENT_ROUTE.SEAT.has(R)) { for (const c of clients) if (c.seat === ev.seat || (ev.seat == null && R === 'say')) c.ev.push(ev); continue; }
      const p = where(ev);
      // missiles travel in their own small binary frame (js/net/snap.js encodeShots)
      if (R === 'shot') { for (const c of clients) if ((p && inView(c, p[0], p[1])) || (ev.b && inView(c, ev.b[0], ev.b[1]))) (c.shots ||= []).push(ev); continue; }
      // 'cannot': only what the page says out loud (an order that cannot be walked, a worker with no trees or no way to a
      // site, the wagon kept out) — a unit stuck in a crowd for a moment is the sim's own business — and without the order's ids
      if (R === 'cannot') {
        if (!ev.ids && !['trees', 'site', 'wagon'].includes(ev.why)) continue;
        const id = ev.id ?? ev.ids?.[0], u = id != null ? S.unit(id) : null; if (!u) continue;
        const lean = ev.ids ? { t: 'cannot', why: ev.why, ids: [id] } : { t: 'cannot', why: ev.why, id };
        for (const c of clients) if (c.seat === u.seat) c.ev.push(lean);
        continue;
      }
      for (const c of clients) {
        if (EVENT_ROUTE.NEAR.has(R)) { if ((ev.seat != null && ev.seat === c.seat) || (p && inView(c, p[0], p[1])) || (R === 'shot' && ev.b && inView(c, ev.b[0], ev.b[1]))) c.ev.push(ev); }
        else if (ev.seat === c.seat || (p && inView(c, p[0], p[1]))) c.ev.push(ev);       // anything new: its seat, or near
      }
    }
  }
  /** R10: a building's record goes to a page as what changed since the record it last got of it (js/net/diff.js; a stage, a
   *  bar or a gate was its whole record, ~350 bytes); the page's link puts the record back together (js/client/net-link.js). */
  function slimB(c, evs) {
    const R = c.brec ||= new Map(), out = [];
    for (const ev of evs) {
      if (ev.t === 'b+') R.set(ev.b.id, ev.b);
      else if (ev.t === 'b-') R.delete(ev.id);
      else if (ev.t === 'b') { const prev = R.get(ev.b.id); R.set(ev.b.id, ev.b); if (prev) { const d = diff(prev, ev.b); if (!d) continue; out.push({ t: 'b', id: ev.b.id, d }); continue; } }
      out.push(ev);
    }
    return out;
  }
  /** The town numbers: only what changed since the last (two levels deep: the hero's life alone is a few bytes). */
  function empDiff(c, e) {
    if ((tick % EMP_EVERY) !== 0 && c.emp) { c.empNext = e; return; }
    const d = diff(c.emp, e);
    if (d) { c.ev.push({ t: 'emp', seat: c.seat, d }); c.emp = JSON.parse(JSON.stringify(e)); }
  }
  /** Building progress rows: those near this page's view and its own, and only rows that changed. */
  function bpRows(c, rows, farToo = true) {
    const out = [], B = S.works.town.buildings;
    for (const r of rows) {
      const b = B.get(r[0]); if (!b) continue;
      const near = inView(c, b.x, b.z, 20);
      if (!near && (!farToo || !may(c.seat, b.seat))) continue;
      // (R10: a house's people in steps of 2 — houses fill a little every second, and every house in view was a row a second)
      const k = r.slice(1).map((v, j) => (typeof v === 'number' ? (j === 3 && v >= 0 ? Math.round(v / 2) * 2 : Math.round(v)) : v)).join(',');
      if (c.bp.get(r[0]) === k) continue;
      c.bp.set(r[0], k); out.push(r);
    }
    if (out.length) c.ev.push({ t: 'bp', rows: out });
  }
  function frames() {
    let idx = null;
    for (const c of clients) {
      if (c.empNext && (tick % EMP_EVERY) < SNAP_EVERY) { empDiff(c, c.empNext); c.empNext = null; }
      const f = c.viewer.frame(S, { tick: tick / SNAP_EVERY, view: c.view, mine: s => may(c.seat, s), full: c.full });
      c.full = false;
      if (c.far?.size && tick % 100 === 0) { c.ev.push(...c.far.values()); c.far.clear(); }
      if (c.ev.length) c.ev = slimB(c, c.ev);
      if (c.ev.length || f.born.length) { send(c, { t: 'ev', ev: c.ev, born: f.born }); c.ev = []; }
      bin(c, f.bin);
      if (c.shots?.length) { if (!idx) { idx = new Map(); S.units.forEach((u, i) => idx.set(u.id, i)); } bin(c, encodeShots(c.shots, S.grid, id => idx.get(id) ?? -1)); c.shots = []; }
      if (tick % BLIPS_EVERY === 0) bin(c, c.viewer.blips(S, { mine: s => may(c.seat, s) }));
    }
  }

  // ---------------------------------------------------------------- R10: while you were away
  /** A seat's town and hero as they stand (the start of an away record). */
  function startAway(s) {
    const e = S.works?.empire(s), h = S.heroes?.of(s);
    return { t0: S.time, wall0: now(), care: O.care === 'bot', e: e ? { gold: e.gold, wood: e.wood, food: e.food, people: e.people ?? 0, age: e.age, buildings: countB(s) } : null,
      hero: h ? { level: h.hd.level, lives: h.hd.lives } : null, n: { soldiers: 0, workers: 0, buildings: 0, killed: 0, ages: [], levels: 0, mended: 0, fires: 0 } };
  }
  const countB = s => { let n = 0; for (const b of S.works?.town.buildings.values() || []) if (b.seat === s && !b.site && b.kind !== 'road') n++; return n; };
  /** What happened to away seats in this step's events. */
  function tallyAway(evs) {
    for (const ev of evs) {
      if (ev.t === 'died') {
        const a = away.get(ev.seat); if (a) { if (ev.kind === 'worker') a.n.workers++; else if (!S.combat?.row(ev.kind)?.hero) a.n.soldiers++; }
        const k = ev.seat < 0 && away.get(ev.bySeat); if (k) k.n.killed++;
      } else if (ev.t === 'b-') { const a = away.get(ev.seat); if (a && ev.why !== 'pulled' && ev.kind !== 'road') a.n.buildings++; }
      else if (ev.t === 'age') { const a = away.get(ev.seat); if (a) a.n.ages.push(ev.age); }
      else if (ev.t === 'levelup') { const a = away.get(ev.seat); if (a) a.n.levels++; }
      else if (ev.t === 'mended') { const a = away.get(ev.seat); if (a) a.n.mended++; }
      else if (ev.t === 'fire+') { const b = S.works?.town.buildings.get(ev.b); const a = b && away.get(b.seat); if (a) a.n.fires++; }
    }
  }
  /** The "While you were away" card: how long, the town then and now, what was lost and won, what the helper did, and the
   *  world's big moments meanwhile (from the timeline). */
  function awaySummary(s, a, helper) {
    const e = S.works?.empire(s), h = S.heroes?.of(s);
    const world = S.timeline.list(a.t0).filter(x => x.s !== s || x.k === 'age' || x.k === 'level' || x.k === 'fallen').filter(x => !['join', 'back', 'away', 'bot'].includes(x.k)).slice(-12);
    return { t: 'away', seat: s, secs: Math.round(S.time - a.t0), wallSecs: Math.round((now() - a.wall0) / 1000), care: a.care,
      then: a.e, now: e ? { gold: e.gold, wood: e.wood, food: e.food, people: e.people ?? 0, age: e.age, buildings: countB(s) } : null,
      hero: a.hero && h ? { from: a.hero.level, to: h.hd.level, lives: h.hd.lives, livesThen: a.hero.lives } : null,
      lost: { soldiers: a.n.soldiers, workers: a.n.workers, buildings: a.n.buildings }, killed: a.n.killed, ages: a.n.ages, fires: a.n.fires, mended: a.n.mended,
      helper: helper ? { repaired: helper.repaired || 0, rebuilt: helper.rebuilt || 0, trained: helper.trained || 0, workers: helper.workers || 0, finished: helper.finished || 0, rations: helper.rations || 0, tax: helper.tax || 0, level: helper.level || null } : null,
      world };
  }
  const PACE_WORDS = { map: "the map's own", steady: 'steady (the foes a quarter slower)', long: 'a long world (the foes half as fast)' };

  // ---------------------------------------------------------------- saving
  function save() {
    dirty = false; lastSave = now();
    const bs = [...bots].map(([s, b]) => [s, { care: b.care, home: b.home, eb: b.eb?.saveState() || null, hb: b.hb?.saveState() || null }]);
    return { format: ROOM_FORMAT, code, build, opts: { ...O }, owners: owners.map(o => ({ ...o })), banned: [...banned], host, created, paused, bots: bs, siege: siege.saveState(), away: [...away].map(([s, a]) => [s, { ...a, wallSecs: Math.round((now() - a.wall0) / 1000) }]), sim: S.saveState({ build }) };
  }
  /** Due an autosave? (every 30 s while it runs, when the last person left) */
  const wantsSave = () => dirty && (now() - lastSave >= SAVE_EVERY_MS || (humans() === 0 && now() - lastSave > 2000));
  function meta() {
    const E = [...(S.works?.empires.values() || [])].map(em => em.E);
    return { code, name: O.name, public: O.public, created, lastActive, time: Math.round(S.time), ended,
      day: S.day.dayNo, pace: O.pace,
      age: E.length ? Math.max(...E.map(e => e.age)) : 0, strength: S.foes?.strength || 0, won: !!S.foes?.won,
      players: humans(), seats: S.seats.length, bots: owners.filter(o => o?.bot).length,
      hostName: host != null ? nameOf(host) : null,
      owners: owners.map((o, i) => ({ seat: i, token: o?.token || null, acct: o?.acct || null, name: nameOf(i), role: o?.role || null, bot: !!o?.bot, kicked: !!o?.kicked })) };
  }
  function close(why = 'closed') { for (const c of clients) { send(c, { t: why === 'restart' ? 'restart' : 'ended', why }); } clients.clear(); }
  function takeFlags() { const out = { save: false, end: false }; for (const c of clients) { if (c.wantSave) { out.save = true; c.wantSave = false; } if (c.wantEnd) { out.end = true; c.wantEnd = false; } } if (ended) out.end = true; return out; }

  /** Tools only (tools/r4-load.mjs): a page that follows a seat a bot plays — it is sent exactly what that seat's player
   *  would be sent (the bandwidth and step-time measures at 8 and 16 seats), without taking the seat from its bot. */
  function watch(client, seat) {
    client.watcher = true; client.seat = seat; client.viewer = createViewer(S.grid); client.view = null; client.emp = null; client.bp = new Map(); client.ev = []; client.sent = 0; client.since = now();
    clients.add(client); sendFull(client);
  }

  return { code, S, O, owners, clients, stats, addStartBots, attach, detach, message, step, save, meta, close, wantsSave, takeFlags, roomInfo, broadcastRoom, toAll, send, watch,
    get paused() { return paused; }, get ended() { return ended; }, get host() { return host; }, get size() { return humans(); }, get lastActive() { return lastActive; }, get tick() { return tick; }, bots };
}

export { STEP };
