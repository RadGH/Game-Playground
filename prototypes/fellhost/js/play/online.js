// Fellhost — playing with friends (docs/NETCODE.md). The title's "Play with friends" opens this: connect to the game
// server, then create a room (a shared map, or a quick battle), join one by its code or an invite link (?code=ABCD),
// quick join, or pick a public room. A shared map shows every friend's company; a band that meets you pulls in the
// friends nearby. Battles run on the server and every page draws the same battle (js/play/battle-play.js, net mode).
// Solo play never comes through here.
//
//   const online = createOnline(app)   online.open() · online.create(opts) · online.join(code) · online.quick() · online.leave()
//   online.frame(dt) from the page's loop while app.mode is 'netmap' or 'lobby'; online.state() for gameEye
import { connect } from '../net/client.js';
import { worldMap, clockText } from '../sim/overworld.js';
import { pickField, applyBattle } from '../sim/company.js';
import { tally } from '../sim/field.js';

/** The game server for this page: ?server=… wins; the live site goes through its own address (Caddy passes
 *  wss://games.radgh.com/ws/fellhost to the server on the RGS droplet); else this host, port 8690 (http pages) / 8691 (https pages). */
export function serverUrl(loc = location, params = new URLSearchParams(loc.search)) {
  const s = params.get('server'); if (s) return s;
  if (/(^|\.)games\.radgh\.com$/.test(loc.hostname || '')) return `wss://${loc.host || loc.hostname}/ws/fellhost`;
  const secure = loc.protocol === 'https:';
  return `${secure ? 'wss' : 'ws'}://${loc.hostname || 'localhost'}:${secure ? 8691 : 8690}/ws`;
}

export function createOnline(app) {
  const { R, T } = app;
  let pendingCode = null;
  let net = null, view = null, viewSeed = null, lastRide = 0, lastSteer = '', rooms = [], busy = null;
  const off = [];

  /** What this page declares as its company: who is fit to fight (up to 300) and how the captain looks. */
  const declared = () => { const c = app.company; return { troops: pickField(c, 300), hero: { name: c.name, mount: c.hero.mount !== false, cls: c.cls, banner: c.banner } }; };

  function ensure() {
    if (net) return net;
    net = connect(serverUrl(), { troops: R.troops, name: app.company?.name || 'Captain', kinds: Object.keys(R.world.bands) });
    off.push(net.on('status', () => app.screens.onlineStatus?.()));
    off.push(net.on('rooms', m => { rooms = m.list || []; if (app.mode === 'online') app.screens.online(); }));
    off.push(net.on('room', m => onRoom(m)));
    off.push(net.on('err', m => { busy = null; app.toast(m.why || 'The server said no.', 'bad', 3500); if (app.mode === 'online') app.screens.online(); }));
    off.push(net.on('left', m => { leftRoom(m.why); }));
    off.push(net.on('start', m => startBattle(m)));
    off.push(net.on('result', m => endBattle(m)));
    off.push(net.on('meet', () => { app.sound('hvf.horn'); app.toast('A band rides at you. Friends nearby join the fight.', 'bad', 2500); }));
    off.push(net.on('arrive', m => { if (app.mode === 'netmap') app.enterTown(m.town); }));
    off.push(net.on('welcome', () => { net.listRooms(); if (pendingCode) { const c = pendingCode; pendingCode = null; join(c); } }));
    return net;
  }

  function open() {
    if (!app.company) { app.pendingOnline = true; app.newCompanyScreen(); return; }
    app.goOnline();
    ensure();
    if (net.room) onRoom(net.room); else { app.mode = 'online'; app.screens.online(); net.listRooms(); }
  }
  function create({ mode = 'world', pub = false, perSide = null } = {}) { ensure(); busy = 'create'; net.createRoom({ name: `${app.company.name} and friends`, public: pub, mode, perSide: perSide || app.sideCap(), company: declared() }); }
  function join(code) { ensure(); busy = 'join'; net.joinRoom(code ? String(code).toUpperCase() : null, declared()); }
  const quick = () => join(null);
  function leave() { if (net?.room) net.leave(); }
  function closeAll() { leave(); for (const f of off.splice(0)) f(); net?.close(); net = null; disposeView(); }

  function onRoom(m) {
    busy = null;
    if (app.mode === 'battle' || app.mode === 'loading' || app.mode === 'results') return;   // the room screen comes back after the fight
    if (m.mode === 'world') { if (app.mode !== 'netmap') toNetMap(); else app.screens.updateMapHud(); }
    else { app.mode = 'lobby'; disposeView(); app.screens.lobby(m); }
  }
  function leftRoom(why) {
    disposeView();
    if (net) net.battle = null;                           // a battle of the room we left is over for this page
    if (app.mode === 'battle' && app.currentBattle?.net) { app.goOnline(); }
    app.mode = 'online'; app.screens.online();
    if (why && why !== 'left') app.toast(why === 'closed' ? 'The room was closed.' : 'You left the room.', '', 2500);
  }

  // ------------------------------------------------------------------ the shared map
  async function toNetMap() {
    app.mode = 'netmap';
    const seed = net.room.seed;
    app.map = worldMap(seed, R.world);
    app.world = { seed, day: net.world?.day || 1, hour: net.world?.hour || 8, player: { x: 0, z: 0 }, parties: [], recruitsTaken: app.world?.recruitsTaken || {}, online: true };
    if (!view || viewSeed !== seed) {
      disposeView();
      app.screens.loading('Unrolling the shared map', 0.1);
      const { createOverworldView } = await import('../render/overworld-view.js');   // (loaded here: node tests import this file)
      view = await createOverworldView({ renderer: app.renderer, map: app.map, W: R.world, quality: app.quality, progress: (t, p) => app.screens.loading(t, p) });
      viewSeed = seed;
      document.getElementById('labels').replaceChildren(view.labels);
      app.map3d = view;
    }
    if (app.mode !== 'netmap') return;
    app.screens.mapHud({ online: true }); app.touch?.showMap();
  }
  function disposeView() { if (view) { view.dispose(); view = null; viewSeed = null; app.map3d = null; document.getElementById('labels').replaceChildren(); } }

  function tap(x, y) {
    if (!view || !net?.room) return;
    const town = view.pickTown(x, y);
    if (town) { net.ride({ town }); const t = app.map.towns.find(q => q.id === town); view.marker(t.x, t.z); app.sound('ui.click'); return; }
    const pid = view.pickParty(x, y);
    if (pid != null && typeof pid === 'number') { const p = net.world?.parties.find(q => q.id === pid); if (p) { net.ride({ x: p.x, z: p.z }); view.marker(p.x, p.z); return; } }
    const g = view.pick(x, y); if (g) { net.ride({ x: g.x, z: g.z }); view.marker(g.x, g.z); app.sound('ui.click'); }
  }

  function frame(dt) {
    if (!net) return;
    net.update(dt);
    if (app.mode !== 'netmap' || !view) return;
    const w = net.world;
    // stick / keys: steer (sent when it changes, at most 6 a second)
    const mv = app.mapMove(), key = `${Math.round(mv.x * 4)},${Math.round(mv.z * 4)}`, now = performance.now();
    if (key !== lastSteer && now - lastRide > 160) { lastSteer = key; lastRide = now; if (Math.hypot(mv.x, mv.z) > 0.15) net.ride({ sx: Math.round(mv.x * 100) / 100, sz: Math.round(mv.z * 100) / 100 }); else net.ride({ sx: 0, sz: 0 }); }
    if (w) {
      Object.assign(app.world, { day: w.day, hour: w.hour }); app.world.player.x = w.you.x; app.world.player.z = w.you.z;
      const names = new Map((net.room?.seats || []).map(s => [s.pid, s.name]));
      const parties = w.parties.map(p => { const b = R.world.bands[p.kind] || { short: 'Band', color: '#888' }; return { id: p.id, kind: p.kind, x: p.x, z: p.z, count: p.n, label: `${b.short} ${p.n}`, color: b.color, mode: p.mode }; });
      for (const f of w.players) if (f.pid !== net.you) parties.push({ id: 'f' + f.pid, kind: 'friend', x: f.x, z: f.z, count: 30, label: names.get(f.pid) || 'A friend', color: '#3f6fd1', mode: f.busy ? 'chase' : 'wander' });
      view.update(dt, { player: { x: w.you.x, z: w.you.z, moving: true }, parties, hour: w.hour, day: w.day });
    } else view.update(dt, { player: { x: 0, z: 0, moving: false }, parties: [], hour: 8, day: 1 });
    view.render();
  }

  // ------------------------------------------------------------------ battles with friends
  let battleField = null, battleRoomMode = null;
  async function startBattle(m) {
    battleRoomMode = net.room?.mode || 'world';
    disposeView();
    await app.startBattle({ net, kind: 'reavers', terrain: 'meadow', seed: m.setup.seed });
    battleField = app.currentBattle?.F?.field || {};
  }
  function endBattle(m) {
    const B = app.currentBattle;
    if (!B?.net || app.mode !== 'battle') return;          // we already left that battle (left the room)
    const c = app.company, won = m.result?.winner === 0;
    const survivors = m.mine?.troops || {};
    const fallen = {};
    for (const [id, n] of Object.entries(battleField || {})) { const k = Math.max(0, n - (survivors[id] || 0)); if (k) fallen[id] = k; }
    const t = B ? tally(B.battle, battleField || {}) : { foesBeaten: 0, foesFallen: {}, foesFled: 0 };
    let r = 9; const rng = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const loot = won ? R.rollLoot(rng, Math.max(1, Math.round((net.world?.day || 1) / 4) + 1), ['road_thug'], 1) : [];
    const out = applyBattle(c, { won, retreated: !won, field: battleField || {}, fallen, foesBeaten: t.foesBeaten, loot }, R.troops, T, rng);
    app.saveNow();
    app.showResults(out, { field: battleField || {}, foesFallen: t.foesFallen, foesFled: t.foesFled, retreated: !won, bandName: battleRoomMode === 'skirmish' ? 'A battle with friends' : 'A band on the shared map', townName: '', online: true });
  }
  /** After the results: back to the shared map or the room's lobby. */
  function back() { if (!net?.room) { app.mode = 'online'; app.screens.online(); return; } onRoom(net.room); }

  return {
    openWithCode(code) { pendingCode = code; open(); if (net?.status === 'online' && pendingCode) { pendingCode = null; join(code); } },
    open, create, join, quick, leave, closeAll, frame, tap, back,
    get net() { return net; }, get rooms() { return rooms; }, get busy() { return busy; }, get view() { return view; },
    inviteLink: code => { const u = new URL(location.href); u.search = ''; u.searchParams.set('code', code); return u.href; },
    state: () => (net ? { status: net.status, room: net.room ? { code: net.room.code, mode: net.room.mode, phase: net.room.phase, seats: net.room.seats.length, you: net.room.you, host: net.room.host } : null, world: net.world ? { you: net.world.you, players: net.world.players.length, parties: net.world.parties.length, clock: clockText({ day: net.world.day, hour: net.world.hour }) } : null, battle: !!net.battle } : null),
  };
}
