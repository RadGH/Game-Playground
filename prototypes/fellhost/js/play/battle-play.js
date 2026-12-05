// Fellhost — a field battle on screen: the generated field (Biome Kit ground, rocks and big Tree Kit trees round the
// edges, nothing inside the formations), both armies through the three-tier army renderer, your hero third-person
// on foot or horseback, abilities with big readable looks, quick orders answered at once, and the fixed-step loop.
//
//   const B = await createBattlePlay(app, { band, partyId, terrain, seed, progress })
//   B.frame(dt) each animation frame · B.input (set by the input layer) · B.order(what) · B.state() · B.dispose()
//   B.onEnd(fn) → fn({ won, retreated, battle, tally, F }) once the field is decided (or you leave it)
import * as THREE from 'three';
import { createBattle, STEP, SIDE_PLAYER, SIDE_FOE } from '../sim/battle.js';
import { createHero } from '../sim/hero.js';
import { fieldBattle, tally } from '../sim/field.js';
import { heroStats } from '../sim/company.js';
import { createArmyRenderer } from '../render/army.js';
import { createFx } from '../render/fx.js';
import { heroCharacter } from '../render/hero-look.js';
import { createSpellLooks } from '../render/spell-looks.js';
import { planBiome, buildBiome } from '../../../../biomekit/js/kit.js';

export const ORDER_LIST = [
  { id: 'follow', name: 'Follow me' },
  { id: 'hold', name: 'Hold here' },
  { id: 'charge', name: 'Charge' },
  { id: 'line', name: 'Form a line' },
];
export const WHO = [
  { id: 'all', name: 'Everyone' },
  { id: 'foot', name: 'Foot' },
  { id: 'bows', name: 'Archers' },
  { id: 'riders', name: 'Riders' },
];
const BIOME_OF = { meadow: 'meadow', road: 'meadow', forest: 'temperate_deciduous', hills: 'hills', marsh: 'fen', burnt: 'ash_plain', lake: 'meadow' };
export const LIVERY_FOE = { faction: 'stonehollow', team: '#e2b437' };

export async function createBattlePlay(app, { band, partyId = null, terrain = 'meadow', seed = 1, progress = () => {} }) {
  const { R, T, renderer, quality } = app;
  const company = app.company;
  const cap = quality === 'phone' ? T.sideCapPhone : T.sideCapDesktop;
  const hs = { ...heroStats(company, T), mount: company.hero.mount !== false };
  const F = fieldBattle({ company, band, troops: R.troops, T, cap, seed, hero: hs });
  const battle = createBattle({ ...F.opts, tuning: {} });
  const hero = createHero(battle, { cls: R.byClass[company.cls], stats: hs, T, overlay: R.overlay });

  // ------------------------------------------------------------------ scene
  const scene = new THREE.Scene();
  const SKY = new THREE.Color(terrain === 'burnt' ? '#b9a48f' : '#a9c3d8');
  scene.background = SKY; scene.fog = new THREE.Fog(SKY, 110, quality === 'phone' ? 260 : 340);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4a38, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(40, 80, 30); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 700);

  progress('Laying out the field', 0.02);
  const span = F.opts.field.w;
  // the field: a Biome Kit place, its trees and rocks kept to the edges (nothing inside the formations)
  const keepOut = (x, z) => Math.abs(z) < T.fieldGap / 2 + 40 && Math.abs(x) < span / 2 - 10;
  const plan = planBiome(BIOME_OF[terrain] || 'meadow', { size: span + 120, seed, keep: (x, z) => !keepOut(x, z), density: quality === 'phone' ? 0.5 : 0.8 });
  const land = await buildBiome(plan, { quality: quality === 'phone' ? 'low' : 'medium', ground: true, grass: false });   // no tall grass: it hid whole ranks
  scene.add(land.group || land);

  // ------------------------------------------------------------------ armies
  const bannerColor = app.bannerColor(company.banner);
  const kinds = F.kinds.map(k => ({ key: k.key, troop: R.troops[k.troop], faction: k.livery === 'player' ? company.banner : LIVERY_FOE.faction, side: k.side, team: k.livery === 'player' ? bannerColor : LIVERY_FOE.team, capacity: k.count + 8 }));
  // spell looks + their two pooled lights exist BEFORE the shader warm-up, so nothing compiles mid-battle (lessons 29)
  const fx = createFx(scene, camera);
  const spells = createSpellLooks(scene, camera, { quality });
  const army = createArmyRenderer({ renderer, scene, camera, kinds, quality });
  await army.prepare((t, p) => progress(t, 0.1 + p * 0.75));
  progress('Your captain mounts up', 0.88);
  const look = await heroCharacter({ cls: R.byClass[company.cls], banner: company.banner, mount: hs.mount, texSize: quality === 'phone' ? 512 : 1024 });
  scene.add(look.group);
  renderer.compile(scene, camera);
  progress('Ready', 1);

  // ------------------------------------------------------------------ the loop
  const input = { fwd: 0, strafe: 0, attack: false, cast: null, dodge: false, camYaw: 0, camPitch: 0.32, zoom: 1, aim: null, look: 0 };
  let acc = 0, ended = false, endAt = 0, endCb = null, who = 'all', shake = 0, slowmo = 0;
  const me = battle.hero;
  let px = me.x, pz = me.z, drawX = me.x, drawZ = me.z;
  const frames = [];
  const markers = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);
  function marker(x, z, r = 4, color = '#ffd27a', life = 1.2) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.set(x, 0.12, z); m.scale.setScalar(r); scene.add(m); markers.push({ m, age: 0, life, r });
  }
  const roleOf = g => { const t = g.def; return t.range ? 'bows' : (t.mount || t.speed > 6.5) ? 'riders' : 'foot'; };
  const mine = () => battle.groups.filter(g => g.side === SIDE_PLAYER && !g.hero && (who === 'all' || roleOf(g) === who) && g.members.some(i => battle.soldiers[i].alive && !battle.soldiers[i].fled));
  function centreOf(g) { let x = 0, z = 0, n = 0; for (const i of g.members) { const s = battle.soldiers[i]; if (s.alive && !s.fled) { x += s.x; z += s.z; n++; } } return n ? { x: x / n, z: z / n } : { x: g.x, z: g.z }; }
  /** An order: obeyed at once, answered with a ring where they go and a sound (genres: RTS staples). */
  function order(what) {
    const gs = mine(); if (!gs.length) return 0;
    const yaw = me.yaw, fx2 = Math.sin(yaw), fz2 = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    if (what === 'line') {
      // side by side across the hero's facing, 10 m ahead of the hero, archers a step behind
      const widths = gs.map(g => Math.max(6, Math.ceil(g.members.filter(i => battle.soldiers[i].alive).length / 3) * (g.def.spacing || (g.def.mount ? 2.4 : 1.25)) + 3));
      let off = -widths.reduce((a, b) => a + b, 0) / 2;
      gs.forEach((g, k) => { const s = off + widths[k] / 2, back = g.def.range ? -9 : 0; const x = me.x + fx2 * (10 + back) + rx * s, z = me.z + fz2 * (10 + back) + rz * s; battle.order(g.id, 'line', { x, z, facing: yaw }); marker(x, z, Math.min(14, widths[k] / 2)); off += widths[k]; });
    } else if (what === 'hold') {
      for (const g of gs) { const c = centreOf(g); battle.order(g.id, 'hold', { x: c.x, z: c.z, facing: g.facing }); marker(c.x, c.z, 5); }
    } else {
      for (const g of gs) battle.order(g.id, what);
      if (what === 'follow') marker(me.x - fx2 * 7, me.z - fz2 * 7, 6, '#9be29b');
      else { const c = foeCentre(); marker(c.x, c.z, 10, '#e7776b'); }
    }
    app.sound('hvf.horn');
    return gs.length;
  }
  function foeCentre() { let x = 0, z = 0, n = 0; for (const s of battle.soldiers) if (s.side === SIDE_FOE && s.alive && !s.fled) { x += s.x; z += s.z; n++; } return n ? { x: x / n, z: z / n } : { x: 0, z: 0 }; }
  function setWho(id) { who = id; }

  let actPending = null;
  function stepOnce() {
    const yawWanted = input.attack || input.cast != null ? input.camYaw : null;
    // movement is camera-relative: W = away from the camera (the way you look)
    const cy = input.camYaw, fwdX = Math.sin(cy), fwdZ = Math.cos(cy), rX = -Math.cos(cy), rZ = Math.sin(cy);
    const mx = fwdX * input.fwd + rX * input.strafe, mz = fwdZ * input.fwd + rZ * input.strafe;
    px = me.x; pz = me.z;
    hero.step({ mx, mz, yaw: yawWanted ?? (Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : null), attack: input.attack, cast: input.cast, dodge: input.dodge, aim: input.aim });
    input.cast = null; input.dodge = false;
    battle.step();
  }
  function handleLooks() {
    for (const e of battle.drain()) {
      fx.event(e, battle);
      if (e.k === 'hit' && e.i === me.i) { look.act('hit'); shake = Math.max(shake, 0.35); app.hudFlash?.('hurt'); }
      if (e.k === 'die' && e.i === me.i) { look.act('die'); app.toast('You are down. Your company fights on.', 'bad', 4000); }
      if (e.k === 'rout') { const g = battle.groups[e.g]; app.toast(g.side === SIDE_FOE ? `${R.troops[g.troop]?.name || 'Foes'} break and run` : `Your ${(R.troops[g.troop]?.name || 'troops').toLowerCase()} break and run`, g.side === SIDE_FOE ? 'good' : 'bad'); }
    }
    for (const l of hero.drain()) {
      if (l.k === 'swing') { look.act('attack'); if (l.hits) { app.sound('melee.hit'); shake = Math.max(shake, 0.18); } else app.sound('melee.swing'); }
      else if (l.k === 'cast') { look.act('cast'); app.sound(`spell.${l.element}.launch`); spells.cast(l, me); }
      else if (l.k === 'chain') { fx.chain({ x: l.from.x, z: l.from.z }, l.arcs); spells.chain(l); app.sound('spell.lightning.impact'); app.sound('thunder'); shake = Math.max(shake, 0.45); slowmo = 0.055; }
      else if (l.k === 'impact') { spells.impact(l); app.sound(l.explode ? 'explosion.small' : `spell.${l.element}.impact`); shake = Math.max(shake, l.explode || l.shape === 'ring' ? 0.4 : 0.28); if (l.hits >= 6) slowmo = 0.055; }
      else if (l.k === 'shot') { spells.shot(l); if (!l.basic) app.sound(`spell.${l.element}.travel`); else { look.act('attack'); app.sound(l.element === 'physical' ? 'arrow.shot' : 'magic.missile'); } }
      else if (l.k === 'mark') spells.mark(l);
      else if (l.k === 'heal') { spells.heal(l); app.sound('heal'); }
      else if (l.k === 'dodge') { look.act('dodge'); app.sound('travel.step'); }
      else if (l.k === 'refuse') { app.refuse?.(l); app.sound('ui.error'); }
    }
  }

  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3();
  let camReady = false, downT = 0;
  function frame(dtRaw) {
    const c0 = performance.now();
    let dt = Math.min(0.1, dtRaw);
    if (slowmo > 0) { slowmo -= dt; dt *= 0.15; }          // the hit-stop on a big hit (§14.7)
    if (!app.paused) {
      acc += dt;
      let steps = 0; while (acc >= STEP && steps < 4) { stepOnce(); acc -= STEP; steps++; }
      if (steps === 4) acc = 0;
      handleLooks();
    }
    const alpha = acc / STEP;
    // the drawn hero (between the last two steps), and the camera follows the DRAWN hero (lessons 28, 51)
    drawX = px + (me.x - px) * alpha; drawZ = pz + (me.z - pz) * alpha;
    look.group.position.set(drawX, 0, drawZ);
    let dy = me.yaw - look.group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); look.group.rotation.y += dy * Math.min(1, dt * 14);
    look.setMoving(Math.hypot(me.vx || 0, me.vz || 0));
    look.update(dt);
    // camera: behind and above the hero; when the hero is down it circles the field
    const dist = T.camDistance * input.zoom * (hs.mount ? 1.25 : 1), hgt = T.camHeight * input.zoom * (hs.mount ? 1.3 : 1);
    if (!me.alive) { downT += dt; input.camYaw += dt * 0.08; }
    const cx = drawX - Math.sin(input.camYaw) * Math.cos(input.camPitch) * dist, cz = drawZ - Math.cos(input.camYaw) * Math.cos(input.camPitch) * dist;
    const want = new THREE.Vector3(cx, hgt + Math.sin(input.camPitch) * dist * 0.6 + (me.alive ? 0 : 14), cz);
    const at = new THREE.Vector3(drawX + Math.sin(input.camYaw) * 6, 1.6 + (hs.mount ? 1 : 0), drawZ + Math.cos(input.camYaw) * 6);
    if (!camReady) { camPos.copy(want); camAt.copy(at); camReady = true; }
    camPos.lerp(want, Math.min(1, dt * 10)); camAt.lerp(at, Math.min(1, dt * 12));
    camera.position.copy(camPos);
    if (shake > 0 && app.settings.shake) { camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.4; shake = Math.max(0, shake - dt * 1.6); }   // lint-ok: camera shake is a look, not the sim
    camera.lookAt(camAt);
    army.update(battle, alpha, dt);
    fx.update(dt); spells.update(dt);
    for (let k = markers.length - 1; k >= 0; k--) { const m = markers[k]; m.age += dt; const f = m.age / m.life; m.m.material.opacity = 0.9 * (1 - f); m.m.scale.setScalar(m.r * (0.85 + 0.15 * f)); if (f >= 1) { scene.remove(m.m); m.m.material.dispose(); markers.splice(k, 1); } }
    renderer.render(scene, camera);
    frames.push({ dt: dtRaw * 1000, cpu: performance.now() - c0 }); if (frames.length > 1200) frames.splice(0, 600);
    // the end
    if (!ended) {
      const res = battle.result();
      if (res) { ended = true; endAt = performance.now(); setTimeout(() => finish(res.winner === SIDE_PLAYER, false), 1600); }
    }
  }
  function finish(won, retreated) {
    if (endCb == null) return;
    const cb = endCb; endCb = null;
    cb({ won, retreated, battle, tally: tally(battle, F.field), F, partyId, band });
  }
  function leave() { ended = true; finish(false, true); }

  function stats() {
    const f = frames.slice(-600); if (!f.length) return null;
    const dts = f.map(x => x.dt).sort((a, b) => a - b), cpus = f.map(x => x.cpu).sort((a, b) => a - b);
    const avg = a => a.reduce((p, q) => p + q, 0) / a.length, pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    const s = army.stats();
    return { fps: 1000 / avg(dts), frameMs: avg(dts), p95Ms: pct(dts, 0.95), cpuMs: avg(cpus), cpuP95: pct(cpus, 0.95), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, near: s.near, mid: s.mid, far: s.far };
  }
  function resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function dispose() {
    scene.traverse(o => { if (o.geometry) o.geometry.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose?.(); } });
    look.dispose?.();
  }
  return {
    battle, hero, F, input, order, setWho, get who() { return who; }, frame, resize, dispose, leave, stats, scene, camera,
    onEnd(fn) { endCb = fn; },
    resetFrames() { frames.length = 0; },
    state() {
      const h = hero.state();
      let mine2 = 0, foes = 0; for (const s of battle.soldiers) { if (s.hero || !s.alive || s.fled) continue; if (s.side === SIDE_PLAYER) mine2++; else foes++; }
      return { hero: h, yours: mine2, foes, soldiers: battle.soldiers.length, time: battle.time, ended, who, frames: stats() };
    },
  };
}
