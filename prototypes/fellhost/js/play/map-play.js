// Fellhost — riding the overworld: the painted map (js/render/overworld-view.js), the party token moved by a tap, the
// stick or WASD (W = screen north), time passing while you ride (or wait), bands roaming, chasing and fleeing, towns
// and meetings opening their screens. Pure rules in js/sim/overworld.js; this file is the loop and the input.
//
//   const M = await createMapPlay(app, { progress })   M.frame(dt) · M.toggleWait() · M.rideAt(partyId) · M.dispose()
import { advance, setTarget, setTargetTown, steer, moving, bandCount, terrainAt } from '../sim/overworld.js';
import { createOverworldView } from '../render/overworld-view.js';
import { campHeal } from '../sim/camp.js';
import * as THREE from 'three';

export async function createMapPlay(app, { progress = () => {} } = {}) {
  const { renderer, R, T } = app;
  const view = await createOverworldView({ renderer, map: app.map, W: R.world, quality: app.quality, progress });
  document.getElementById('labels').replaceChildren(view.labels);
  let waiting = false, chaseId = null, ignore = null, sel = null;
  // ---- camp (F1.6): the company stops; resting runs the clock T.campHoursMult × faster and the wounded heal at the
  // camp rate; any ride, or a band finding you, breaks camp. camp = { rest: hours left | 'heal' | 0 (set up, idle) }
  let camp = null;
  const fire = campfire(); fire.visible = false; view.scene.add(fire);
  function setCamp(on) {
    if (on && !camp) { camp = { rest: 0, healed: 0 }; waiting = false; chaseId = null; app.world.player.tx = app.world.player.tz = null; steer(app.world, 0, 0); app.sound('fire.whoosh'); }
    else if (!on && camp) { if (camp.healed) app.toast(`Camp broken. ${camp.healed} wounded were tended back to health.`, 'good', 2600); camp = null; }
    fire.visible = !!camp; app.screens.updateMapHud();
  }
  function restCamp({ hours = 0, heal = false } = {}) {
    if (!camp) setCamp(true);
    camp.rest = heal ? 'heal' : Math.max(0.5, hours);
    app.toast(heal ? 'You rest until the wounded are fit.' : `You rest for ${Math.round(camp.rest)} hours.`, '', 1800);
  }
  function campLine() {
    if (!camp) return null;
    const w = Object.values(app.company.roster).reduce((a, s2) => a + s2.wounded, 0);
    return camp.rest === 'heal' ? `Camped · resting until the wounded are fit (${w} left)` : camp.rest > 0 ? `Camped · resting ${Math.ceil(camp.rest)} h more` : `Camped${w ? ` · ${w} wounded` : ''}`;
  }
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

  let hudT = 0, fireT = 0;
  function frame(dt) {
    const st = app.world;
    // stick / keys: a direction in map axes, W = north = -z
    const mv = app.mapMove();
    if (Math.hypot(mv.x, mv.z) > 0.15) { if (camp) setCamp(false); steer(st, mv.x, mv.z); chaseId = null; app.screens.bandCard(null); }
    else if (st.player.sx || st.player.sz) steer(st, 0, 0);
    if (camp && (st.player.tx != null || chaseId != null)) setCamp(false);    // tapped somewhere: break camp and ride
    if (chaseId != null) { const p = st.parties.find(q => q.id === chaseId); if (p) { st.player.tx = p.x; st.player.tz = p.z; st.player.town = null; } else chaseId = null; }
    const resting = !!camp && (camp.rest === 'heal' || camp.rest > 0);
    const go = moving(st) || waiting || resting;
    if (go && !app.paused && !app.windows.count()) {
      if (moving(st) && waiting) waiting = false;
      const hours = dt * T.hoursPerSecond * (resting ? T.campHoursMult : waiting ? 2 : 1);
      const ev = advance(st, app.map, R.world, hours, { strength: app.companyStrength(), T, size: app.companySize(), troops: R.troops, ignore });
      if (resting) {
        camp.healed += campHeal(app.company, hours, T);
        const left = Object.values(app.company.roster).reduce((a, s2) => a + s2.wounded, 0);
        if (camp.rest === 'heal' ? left === 0 : (camp.rest -= hours) <= 0) { camp.rest = 0; app.toast(left ? 'You have rested. The camp stands until you ride on.' : 'Everyone is fit again.', 'good', 2600); app.sound('bell.toll'); }
      }
      for (const e of ev) {
        if (e.k === 'day') app.newDay(e.day);
        else if (e.k === 'arrive') { waiting = false; app.enterTown(e.town); }
        else if (e.k === 'dragon') { waiting = false; chaseId = null; app.dragonMeet(e.why); }
        else if (e.k === 'meet') { if (camp) { app.toast('A band has found your camp!', 'bad', 2400); setCamp(false); } waiting = false; chaseId = null; st.player.tx = st.player.tz = null; st.player.sx = st.player.sz = 0; app.meet(e.party, e.chased); }
      }
      if (ignore != null) { const p = st.parties.find(q => q.id === ignore); if (!p || Math.hypot(p.x - st.player.x, p.z - st.player.z) > T.meetRange * 3) ignore = null; }
      app.autosaveSoon();
    }
    const parties = st.parties.map(p => { const b = R.world.bands[p.kind]; return { id: p.id, kind: p.kind, x: p.x, z: p.z, count: bandCount(p), label: `${b.short} ${bandCount(p)}`, color: b.color, mode: p.mode }; });
    view.update(dt, { player: { x: st.player.x, z: st.player.z, moving: moving(st) }, parties, hour: st.hour, day: st.day });
    if (camp) { fire.position.set(st.player.x + 2.2, view.groundY(st.player.x + 2.2, st.player.z + 1.2), st.player.z + 1.2); fireT += dt; fire.userData.flame.scale.set(1, 0.85 + 0.25 * Math.sin(fireT * 11) * Math.sin(fireT * 7.3), 1); fire.userData.light.opacity = 0.3 + 0.08 * Math.sin(fireT * 13); }
    view.render();
    hudT -= dt; if (hudT <= 0) { hudT = 0.25; app.screens.updateMapHud(); }
  }
  return {
    view, frame, rideAt, toggleWait, setCamp, restCamp, toggleCamp: () => setCamp(!camp), get camp() { return campLine(); }, get camped() { return !!camp; }, get waiting() { return waiting; }, ignoreParty(id) { ignore = id; }, resize: (w, h) => view.resize(w, h),
    dispose() { canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); canvas.removeEventListener('wheel', onWheel); view.dispose(); document.getElementById('labels').replaceChildren(); },
    tap, state: () => ({ waiting, chase: chaseId, selected: sel }),
  };
}

/** The camp on the map: two little tents and a fire with a glow on the ground (map units: ~1 = 25 m, so it is drawn big). */
function campfire() {
  const g = new THREE.Group(); g.name = 'camp';
  const canvas = new THREE.MeshLambertMaterial({ color: '#d9c9a3' }), wood = new THREE.MeshLambertMaterial({ color: '#5a3b22' });
  for (const [x, z, r] of [[-1.6, -0.6, 0.5], [1.4, -1.1, -0.4]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.5, 4), canvas); t.position.set(x, 0.75, z); t.rotation.y = r + Math.PI / 4; g.add(t); }
  for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 5), wood); l.rotation.z = Math.PI / 2; l.rotation.y = k * Math.PI / 3; l.position.y = 0.12; g.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 7), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9 }));
  flame.position.y = 0.7; g.add(flame);
  // no new light: a light added or switched mid-play rebuilds every lit shader (lessons 29); a glow disc stands in
  const glow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.35, depthWrite: false }));
  glow.position.y = 0.06; g.add(glow);
  g.userData.flame = flame; g.userData.light = glow.material;
  return g;
}
