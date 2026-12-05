// Fellhost — riding the overworld: the painted map (js/render/overworld-view.js), the party token moved by a tap, the
// stick or WASD (W = screen north), time passing while you ride (or wait), bands roaming, chasing and fleeing, towns
// and meetings opening their screens. Pure rules in js/sim/overworld.js; this file is the loop and the input.
//
//   const M = await createMapPlay(app, { progress })   M.frame(dt) · M.toggleWait() · M.rideAt(partyId) · M.dispose()
import { advance, setTarget, setTargetTown, steer, moving, bandCount, terrainAt } from '../sim/overworld.js';
import { createOverworldView } from '../render/overworld-view.js';

export async function createMapPlay(app, { progress = () => {} } = {}) {
  const { renderer, R, T } = app;
  const view = await createOverworldView({ renderer, map: app.map, W: R.world, quality: app.quality, progress });
  document.getElementById('labels').replaceChildren(view.labels);
  let waiting = false, chaseId = null, ignore = null, sel = null;
  const canvas = renderer.domElement;

  // ------------------------------------------------------------------ input: taps, wheel, pinch
  let down = null, pinch = null;
  const pointers = new Map();
  function onDown(e) {
    if (app.mode !== 'map' || app.windows.count()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); down = null; return; }
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
  function onMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); view.zoomBy(pinch / d); pinch = d; }
  }
  function onUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!down || app.mode !== 'map' || app.windows.count()) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { down = null; return; }
    down = null;
    tap(e.clientX, e.clientY);
  }
  function tap(x, y) {
    const town = view.pickTown(x, y);
    if (town) { setTargetTown(app.world, app.map, town); chaseId = null; const t = app.map.towns.find(q => q.id === town); view.marker(t.x, t.z); app.sound('ui.click'); app.screens.bandCard(null); return; }
    const pid = view.pickParty(x, y);
    if (pid != null) { const p = app.world.parties.find(q => q.id === pid); if (p) { app.screens.bandCard(p); sel = pid; return; } }
    const g = view.pick(x, y);
    if (g && terrainAt(app.map, g.x, g.z) !== 'lake') { setTarget(app.world, g.x, g.z); chaseId = null; view.marker(g.x, g.z); app.sound('ui.click'); app.screens.bandCard(null); }
  }
  const onWheel = e => { if (app.mode !== 'map') return; e.preventDefault(); view.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12); };
  canvas.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  function rideAt(pid) { chaseId = pid; }
  function toggleWait() { waiting = !waiting; app.screens.updateMapHud(); }

  let hudT = 0;
  function frame(dt) {
    const st = app.world;
    // stick / keys: a direction in map axes, W = north = -z
    const mv = app.mapMove();
    if (Math.hypot(mv.x, mv.z) > 0.15) { steer(st, mv.x, mv.z); chaseId = null; app.screens.bandCard(null); }
    else if (st.player.sx || st.player.sz) steer(st, 0, 0);
    if (chaseId != null) { const p = st.parties.find(q => q.id === chaseId); if (p) { st.player.tx = p.x; st.player.tz = p.z; st.player.town = null; } else chaseId = null; }
    const go = moving(st) || waiting;
    if (go && !app.paused && !app.windows.count()) {
      if (moving(st) && waiting) waiting = false;
      const ev = advance(st, app.map, R.world, dt * T.hoursPerSecond * (waiting ? 2 : 1), { strength: app.companyStrength(), T, size: app.companySize(), troops: R.troops, ignore });
      for (const e of ev) {
        if (e.k === 'day') app.newDay(e.day);
        else if (e.k === 'arrive') { waiting = false; app.enterTown(e.town); }
        else if (e.k === 'dragon') { waiting = false; chaseId = null; app.dragonMeet(e.why); }
        else if (e.k === 'meet') { waiting = false; chaseId = null; st.player.tx = st.player.tz = null; st.player.sx = st.player.sz = 0; app.meet(e.party, e.chased); }
      }
      if (ignore != null) { const p = st.parties.find(q => q.id === ignore); if (!p || Math.hypot(p.x - st.player.x, p.z - st.player.z) > T.meetRange * 3) ignore = null; }
      app.autosaveSoon();
    }
    const parties = st.parties.map(p => { const b = R.world.bands[p.kind]; return { id: p.id, kind: p.kind, x: p.x, z: p.z, count: bandCount(p), label: `${b.short} ${bandCount(p)}`, color: b.color, mode: p.mode }; });
    view.update(dt, { player: { x: st.player.x, z: st.player.z, moving: moving(st) }, parties, hour: st.hour, day: st.day });
    view.render();
    hudT -= dt; if (hudT <= 0) { hudT = 0.25; app.screens.updateMapHud(); }
  }
  return {
    view, frame, rideAt, toggleWait, get waiting() { return waiting; }, ignoreParty(id) { ignore = id; }, resize: (w, h) => view.resize(w, h),
    dispose() { canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); canvas.removeEventListener('wheel', onWheel); view.dispose(); document.getElementById('labels').replaceChildren(); },
    tap, state: () => ({ waiting, chase: chaseId, selected: sel }),
  };
}
