// Far Wilds C4 — rare world events in play (the rules: js/rules/events.js, data/events.json).
//   * A fallen star: a scorched crater with glowing shards and a pale beam seen from afar; the ring's own monsters guard
//     it (the first an elite). Beat them and Use takes the star's cache (loot rolls at its level, crystals a tier up).
//   * A wandering champion: one named monster of the ring, much stronger, walking a long seeded route all day; it fights
//     where it is met and drops a cache of its own.
// Both last one game day (24 real minutes), are on the map (World events), and say so in the corner feed when one is in
// the ring you are in. What you did with each is kept with the hero (fw.events: id → 'taken' | 'beaten', today's only).
// Everything drawn is made once and moved (one crater, one beam: no new meshes per event — C4's long-session rule).
//
//   const EV = createEvents({ app, P, W })   EV.frame(dt)   EV.reach(x, z)   EV.onKill(unit)   EV.list()   EV.state()
import * as THREE from 'three';
import { dayOf, eventsOn, guardsOf, championOf, eventLoot, eventKind, routeAt } from '../rules/events.js';
import { addMats, matOf } from '../rules/gather.js';
import { bump } from '../rules/achieve.js';

/** 'The Greenfold' → 'the Greenfold' inside a sentence */
const inRing = e => String(e.ringName || 'the wilds').replace(/^The /, 'the ');
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

export function createEvents({ app, P, W }) {
  const { D, T } = app, fw = app.char.fw;
  fw.events ||= {};
  const scene = W.view.scene;
  let day = -1, list = [], said = new Set();
  const live = new Map();          // event id → { units: Set, champion: id }

  // ------------------------------------------------------------------ the crater (made once, moved to the nearest star)
  const crater = new THREE.Group(); crater.name = 'far wilds star'; crater.visible = false; scene.add(crater);
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshStandardMaterial({ map: paintScorch(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
  scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.08; scorch.renderOrder = 1; crater.add(scorch);
  const shardGeo = new THREE.OctahedronGeometry(1, 0);
  const shardMat = new THREE.MeshStandardMaterial({ color: '#9fc8ff', emissive: '#3f86ff', emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.92 });
  const stoneTex = paintStarStone();
  const rockMat = new THREE.MeshStandardMaterial({ map: stoneTex.map, emissive: '#ffffff', emissiveMap: stoneTex.glow, emissiveIntensity: 1.3, roughness: 0.9, flatShading: true });
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), rockMat); core.position.y = 0.7; core.scale.set(1.2, 0.8, 1); crater.add(core);
  const shards = [];
  for (let k = 0; k < 7; k++) {
    const m = new THREE.Mesh(shardGeo, shardMat), a = k * 0.9 + 0.3, r = k ? 1.3 + (k % 3) * 0.6 : 0;
    m.position.set(Math.cos(a) * r, k ? 0.5 : 2.2, Math.sin(a) * r); m.scale.set(0.55 + (k % 2) * 0.3, 1.4 + (k % 3) * 0.7, 0.55); m.rotation.set((k % 3) * 0.4 - 0.4, a, (k % 2) * 0.5 - 0.25);
    crater.add(m); shards.push(m);
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: '#9fd4ff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 90, 16, 1, true), beamMat); beam.position.y = 46; crater.add(beam);
  crater.traverse(o => { if (o.isMesh && o !== beam && o !== scorch) o.castShadow = true; });
  let craterOf = null;

  // ------------------------------------------------------------------ today's events
  function ctx() { return { start: P.start, ground: W.ground, water: W.water, towns: app.town?.towns || [] }; }
  function roll() {
    day = dayOf(fw.clock);
    list = eventsOn(D, T, app.seed, day, ctx());
    // what was done on another day is forgotten (the record holds today's only)
    for (const id of Object.keys(fw.events)) if (!list.some(e => e.id === id)) delete fw.events[id];
    for (const [id, L] of live) if (!list.some(e => e.id === id)) { for (const u of L.units) P.world.units.delete(u); if (L.champion) P.world.units.delete(L.champion); live.delete(id); }
    refreshMap();
  }
  const dirOf = (x, z) => { const h = P.hero, a = Math.atan2(z - h.z, x - h.x); return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]; };
  const km = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
  function announce() {
    if (app.dungeons?.inside) return;
    for (const e of list) {
      if (said.has(e.id) || fw.events[e.id]) continue;
      const d = Math.hypot(e.x - P.hero.x, e.z - P.hero.z);
      if (d > 2600) continue;
      said.add(e.id);
      app.toast(e.kind === 'starfall' ? `A star has fallen ${km(d)} to the ${dirOf(e.x, e.z)}: ${e.name}. It is on the map.` : `${e.name}, a wandering champion, walks ${inRing(e)} today. It is on the map.`, 'good', 5200, 'event');
    }
  }

  // ------------------------------------------------------------------ the map
  function refreshMap() { try { W.view.maps?.layers?.refresh?.(); } catch { /* the map is optional */ } }
  try {
    W.view.maps?.layers?.add({ id: 'fw-events', label: 'World events', colour: '#9fd4ff', shape: 'star', group: 'Far Wilds', order: 8, always: true, mini: true,
      items: () => list.filter(e => !fw.events[e.id]).map(e => {
        const at = e.kind === 'wanderer' ? champAt(e) : [e.x, e.z];
        return { id: e.id, x: at[0], z: at[1], label: e.name, sub: `Level ${e.level}`, colour: e.colour, card: { title: e.name, lines: [`${eventKind(D, e.kind)?.name || 'An event'} in ${inRing(e)}, level ${e.level}. Today only.`, e.line] } };
      }) });
  } catch (e) { console.warn('[farwilds] events map', e?.message || e); }
  const champAt = e => { const L = live.get(e.id), u = L?.champion && P.world.units.get(L.champion); return u ? [u.x, u.z] : routeAt(e, secondsInto()); };
  const secondsInto = () => (fw.clock || 0) - day * 1440;

  // ------------------------------------------------------------------ near you: the star's guards, the champion
  function wake() {
    const h = P.hero;
    for (const e of list) {
      if (fw.events[e.id]) continue;
      const L = live.get(e.id) || { units: new Set(), champion: null, spawned: false };
      if (e.kind === 'starfall') {
        const d = Math.hypot(e.x - h.x, e.z - h.z);
        if (!L.spawned && d < T.spawnRadius) {
          const pack = { id: `ev-${e.id}`, home: [e.x, e.z], ring: e.ring, night: false };
          const us = guardsOf(D, e).map((m, k) => { const a = k * 2.1, s = P.spotNear(e.x + Math.cos(a) * 4.5, e.z + Math.sin(a) * 4.5); return P.spawnMember({ monster: m.monster, level: m.level, elite: m.elite }, s, pack, null); }).filter(Boolean);
          for (const u of us) { u.fwEvent = e.id; L.units.add(u.id); }
          P.adopt(us, pack.id, pack.home);
          L.spawned = true; live.set(e.id, L);
        } else if (L.spawned && d > T.despawnRadius * 1.6 && ![...L.units].some(id => P.world.units.get(id)?.threat?.size)) {
          for (const id of L.units) P.world.units.delete(id);
          L.units.clear(); L.spawned = false;
        }
      } else if (e.kind === 'wanderer') {
        const at = champAt(e), d = Math.hypot(at[0] - h.x, at[1] - h.z);
        const u = L.champion && P.world.units.get(L.champion);
        if (!u && d < T.spawnRadius) {
          const C = championOf(D, T, e), s = P.spotNear(at[0], at[1]);
          const id = P.spawnSpecial({ ...C, at: [s[0] ?? at[0], s[1] ?? at[1]], key: e.id, kind: 'wanderer' });
          const v = id && P.world.units.get(id);
          if (v) { v.fwEvent = e.id; L.champion = id; live.set(e.id, L); P.adopt([v], `ev-${e.id}`, at); }
        } else if (u) {
          // it walks its road when nothing holds it (Oathwild's sim walks u.patrol); far behind you it goes on unseen
          if (!u.threat?.size) { const next = routeAt(e, secondsInto() + 40); u.patrol = [{ x: next[0], z: next[1] }]; u.patrolI = 0; u.wander = 0; }
          if (d > T.despawnRadius * 2 && !u.threat?.size) { P.world.units.delete(u.id); L.champion = null; }
        }
      }
    }
  }
  /** a monster of an event fell: the star's guards all down → its cache can be taken; the champion → its cache drops */
  function onKill(unit) {
    const id = unit?.fwEvent; if (!id) return;
    const e = list.find(o => o.id === id), L = live.get(id); if (!e || !L) return;
    if (e.kind === 'wanderer' && L.champion === unit.id) {
      fw.events[id] = 'beaten'; L.champion = null;
      give(e, { x: unit.x, z: unit.z });
      bump(app.profile, 'champions');
      app.toast(`${e.name} is beaten. Its cache lies where it fell.`, 'good', 3600, 'event');
      refreshMap(); app.save?.();
    } else if (e.kind === 'starfall') {
      L.units.delete(unit.id);
      if (!L.units.size) app.toast(`${e.name}: its guards are down. Use the star to take its stone.`, 'good', 3200, 'event');
    }
  }
  function give(e, at) {
    const Lt = eventLoot(D, e);
    P.rollInto(at, { level: e.level, table: Lt.table, family: null, monster: null, name: e.name }, Lt.rolls, Lt.better, Lt.gold, { kind: e.kind === 'wanderer' ? 'boss' : 'elite', ring: e.ring });
    addMats(fw, { [Lt.crystals.id]: Lt.crystals.n });
    const p = P.S.units.get('hero'); if (p) app.hud.number(p.x, p.y + 2.2, p.z, `+${Lt.crystals.n} ${matOf(D, Lt.crystals.id).name}`, 'heal', 'hero');
    P.fx.impact([at.x, P.heightAt(at.x, at.z) + 1, at.z], null, 'holy', 1.4);
    app.sfx('pickup.unique');
  }
  function reach(x, z) {
    let best = null;
    for (const e of list) {
      if (e.kind !== 'starfall' || fw.events[e.id]) continue;
      const d = Math.hypot(e.x - x, e.z - z); if (d > 6) continue;
      const L = live.get(e.id), guarded = L && [...L.units].some(id => P.world.units.get(id)?.alive);
      best = { kind: 'event', d, label: guarded ? `${e.name}: guarded` : `Take the star's stone`, run: guarded ? () => app.toast('Its guards are still here.', 'bad', 2000) : () => take(e) };
    }
    return best;
  }
  function take(e) {
    fw.events[e.id] = 'taken';
    give(e, { x: e.x + 2, z: e.z + 1 });
    bump(app.profile, 'stars');
    app.toast(`You take the stone of ${e.name}.`, 'good', 3200, 'event');
    refreshMap(); app.checkAch?.(); app.save?.();
  }

  // ------------------------------------------------------------------ each frame
  let slowT = 0, t = 0;
  function frame(dt) {
    t += dt;
    if (app.dungeons?.inside) { crater.visible = false; return; }
    if ((slowT -= dt) <= 0) {
      slowT = 1;
      if (dayOf(fw.clock) !== day) roll();
      announce(); wake();
      // the crater stands at the nearest star not yet taken within 1.5 km
      let near = null, nd = 1500;
      for (const e of list) { if (e.kind !== 'starfall' || fw.events[e.id]) continue; const d = Math.hypot(e.x - P.hero.x, e.z - P.hero.z); if (d < nd) { nd = d; near = e; } }
      if (near !== craterOf) { craterOf = near; if (near) crater.position.set(near.x, W.ground(near.x, near.z) - 0.25, near.z); }
      crater.visible = !!near;
      beam.visible = !!near && nd > 40;
    }
    if (crater.visible) {
      shardMat.emissiveIntensity = 0.9 + 0.35 * Math.sin(t * 2.1); rockMat.emissiveIntensity = 1.1 + 0.4 * Math.sin(t * 1.3);
      beamMat.opacity = 0.13 + 0.05 * Math.sin(t * 1.4);
      shards[0].rotation.y += dt * 0.6; shards[0].position.y = 2.2 + Math.sin(t * 1.3) * 0.15;
    }
  }
  return {
    frame, reach, onKill, list: () => list, roll,
    /** the crater burns the grass flat round it (play.js lays it into the ground cover's push points) */
    pushes: (x, z) => (crater.visible && craterOf ? [[craterOf.x, craterOf.z, 7.5, 2.8, Math.hypot(craterOf.x - x, craterOf.z - z) + 4]] : []),
    state: () => ({ day, events: list.map(e => ({ id: e.id, kind: e.kind, ring: e.ring, name: e.name, level: e.level, x: Math.round(e.x), z: Math.round(e.z), done: fw.events[e.id] || null, live: !!live.get(e.id)?.spawned || !!live.get(e.id)?.champion })), crater: craterOf?.id || null }),
  };
}

/** The scorched ground round a fallen star, painted in code: char black in the middle, a brown burn, cracks that glow. */
function paintScorch() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
  let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const grd = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  grd.addColorStop(0, 'rgba(18,14,12,1)'); grd.addColorStop(0.45, 'rgba(40,30,22,0.95)'); grd.addColorStop(0.75, 'rgba(70,52,34,0.6)'); grd.addColorStop(1, 'rgba(70,52,34,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 400; k++) { const a = rnd() * 6.28, r = rnd() * 110; g.fillStyle = `rgba(${rnd() > 0.5 ? '90,80,70' : '10,8,6'},${0.15 + rnd() * 0.25})`; g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2 + rnd() * 3, 2 + rnd() * 3); }
  g.lineCap = 'round';
  for (let k = 0; k < 11; k++) {
    let a = k * 0.57 + rnd() * 0.3, r = 10, x = 128, y = 128;
    g.strokeStyle = 'rgba(150,205,255,0.85)'; g.lineWidth = 2.2; g.shadowColor = '#7ab8ff'; g.shadowBlur = 6; g.beginPath(); g.moveTo(x, y);
    while (r < 70 + rnd() * 30) { r += 8 + rnd() * 8; a += (rnd() - 0.5) * 0.5; x = 128 + Math.cos(a) * r; y = 128 + Math.sin(a) * r; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** The star's stone, painted in code: dark basalt mottled grey-brown with pale flecks (map) and the cracks that still
 *  glow blue (emissive map: black but for the cracks). → { map, glow } */
function paintStarStone() {
  const mk = () => Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const c = mk(), e = mk(), g = c.getContext('2d'), h = e.getContext('2d');
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#4a423c'; g.fillRect(0, 0, 256, 256); h.fillStyle = '#000'; h.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 260; k++) { const v = 40 + rnd() * 50, r = 6 + rnd() * 22; g.fillStyle = `rgba(${v + 18},${v + 10},${v},${0.35 + rnd() * 0.4})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r, 0, 6.3); g.fill(); }
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(200,190,170,${0.2 + rnd() * 0.3})`; g.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); }
  for (const ctx of [g, h]) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
  for (let k = 0; k < 9; k++) {
    let x = rnd() * 256, y = rnd() * 256, a = rnd() * 6.3; const pts = [[x, y]];
    for (let s = 0; s < 7; s++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
    for (const [ctx, col, w] of [[g, '#1a2430', 4], [h, '#6fb4ff', 3], [h, '#d8f0ff', 1.2]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke(); }
  }
  const T = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  return { map: T(c), glow: T(e) };
}
