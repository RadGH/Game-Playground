// Far Wilds C2 — corruption fronts in play (the rules: js/rules/corruption.js, data/corruption.json), and the land's
// recoloured zones (the Realm Kit ground zones: a front's dark violet ground with glowing cracks; a ring's own ground,
// the Ashen Reach's black ash with glowing cracks — data/bands.json `ground`).
//   * Each front creeps outward with the world's clock (saved with the hero). Inside: the ground darkens with violet
//     cracks, the air turns a violet haze (Realm Kit's blight weather), blighted crystals, brambles and totems grow round
//     you, and every pack is blighted (js/rules/packs.js).
//   * The Blight Heart stands at the middle: destroy it (a boss fight: js/client/boss.js `blightHeart`) to drive the
//     front back and hold it still for a while — its rewards drop where it falls.
//   * Rifts open on the front's rim while you walk along it: waves of blighted monsters; close one (beat every wave)
//     to push the front back.
//   * Map: the fronts as shaded circles, the hearts and open rifts as pins.
//
//   const CF = createFronts({ app, P, W })   CF.frame(dt)   CF.at(x, z) (for the packs)   CF.here   CF.onKill(unit)
//   CF.state()   CF.prepare()   CF.line()
import * as THREE from 'three';
import { frontsOf, radiusOf, frontAt, nearFront, heartBeaten, riftClosed, quietLeft, frontWords, daySeconds } from '../rules/corruption.js';
import { distanceOf, levelAt } from '../rules/bands.js';
import { hash01 } from '../rules/packs.js';
import { resolveMonster } from '../rules/sky.js';
import { buildProps } from '../../../../biomekit/js/build.js';

const PROPS_URL = new URL('../../../../biomekit/data/props.json', import.meta.url);

export function createFronts({ app, P, W }) {
  const { D, T } = app, C = D.corruption, fw = app.char.fw;
  const start = P.start || W.start;
  const fronts = frontsOf(D, app.seed, { start, ground: W.ground, water: W.water, towns: app.townList?.() || [] });
  const clock = () => fw.clock || 0;
  let here = null, zonesT = 0, lastZones = '', propsAt = null, propsBusy = false, REF = null;
  const group = new THREE.Group(); group.name = 'corruption props'; W.ov.scene.add(group);
  const stats = { hearts: 0, rifts: 0, riftsOpened: 0 };

  // ------------------------------------------------------------------ the land's zones (fronts + rings with their own ground)
  const ringZones = [];
  D.bands.rings.forEach((r, i, a) => { if (r.ground) ringZones.push({ x: start[0], z: start[1], r0: i ? a[i - 1].to : 0, r1: r.to ?? 1e6, ...r.ground }); });
  function updateZones(force = false) {
    const h = P.hero, L = C.look;
    const list = [...ringZones];
    const fl = fronts.map(f => ({ f, r: radiusOf(D, fw, f.ring, clock()), d: Math.hypot(h.x - f.x, h.z - f.z) })).sort((a, b) => (a.d - a.r) - (b.d - b.r));
    for (const { f, r } of fl.slice(0, 4 - list.length)) list.push({ x: f.x, z: f.z, r0: 0, r1: r, colour: L.colour, share: L.share, glow: L.glow, glowK: L.glowK, edge: L.edge, wander: L.wander, crack: L.crack });
    const key = list.map(z => `${Math.round(z.x)},${Math.round(z.z)},${Math.round(z.r1)}`).join('|');
    if (!force && key === lastZones) return;
    lastZones = key;
    W.view.look?.setZones?.(app.dungeons?.inside ? [] : list);
    // C3: the trees inside a front blighted too (grey-violet; Realm Kit trees.setZones)
    const TT = L.trees;
    if (TT) W.view.trees?.setZones?.(app.dungeons?.inside ? [] : fl.slice(0, 4).map(({ f, r }) => ({ x: f.x, z: f.z, r, edge: TT.edge, colour: TT.colour, share: TT.share })));
  }

  // ------------------------------------------------------------------ blighted growth round you inside a front
  async function rebuildProps(cx, cz) {
    if (propsBusy) return; propsBusy = true;
    try {
      REF ||= await fetch(PROPS_URL).then(r => r.json()).then(j => Object.fromEntries(Object.entries(j.kinds).map(([k, v]) => [k, v.ref || 1]))).catch(() => ({}));
      const low = W.quality === 'low';
      // (a phone: about half the growth, and C3: one look of each piece — a third of the draws; the props cast no sun shadow)
      const items = [], R = 110, cell = low ? 11 : 8;
      for (let gz = Math.floor((cz - R) / cell); gz <= Math.floor((cz + R) / cell); gz++) for (let gx = Math.floor((cx - R) / cell); gx <= Math.floor((cx + R) / cell); gx++) {
        const u = hash01(app.seed, gx, gz, 777);
        let acc = 0, pick = null;
        for (const e of C.look.props) { acc += e.per * cell * cell / 10000; if (u < acc) { pick = e; break; } }
        if (!pick) continue;
        const x = (gx + 0.15 + 0.7 * hash01(app.seed, gx, gz, 778)) * cell, z = (gz + 0.15 + 0.7 * hash01(app.seed, gx, gz, 779)) * cell;
        const F = frontAt(D, fronts, fw, x, z, clock()); if (!F || F.edge < 6) continue;
        if (Math.hypot(x - F.front.x, z - F.front.z) < 14) continue;         // the heart's own ground stays clear
        const w = W.water(x, z), g = W.ground(x, z); if (w !== null && w > g - 0.2) continue;
        const size = pick.size[0] + (pick.size[1] - pick.size[0]) * hash01(app.seed, gx, gz, 780);
        items.push({ kind: pick.kind, look: low ? 0 : Math.floor(hash01(app.seed, gx, gz, 781) * 3), x, y: g - 0.1, z, rot: hash01(app.seed, gx, gz, 782) * 6.283, scale: size / (REF[pick.kind] || 1), tone: pick.tone || '#ffffff' });
      }
      group.traverse(o => o.userData?.props?.dispose?.());
      group.clear();
      if (items.length) { const pr = buildProps(items, { quality: low ? 'low' : 'medium' }); if (low) pr.group.traverse(o => { if (o.isMesh) o.castShadow = false; }); pr.group.userData.props = pr; group.add(pr.group); }
      propsAt = [cx, cz];
    } catch (e) { console.warn('[farwilds] blight props', e?.message || e); }
    propsBusy = false;
  }

  // ------------------------------------------------------------------ the hearts
  const hearts = new Map();          // ring → { id (unit), down }
  function heartSpec(f) {
    const H = C.heart, lv = levelAt(T, distanceOf(f.x, f.z, start)) + H.levels;
    return { key: `heart-${f.ring}`, monster: H.monster, name: `${H.name} of ${f.name.replace(/ Blight$/, '')}`, at: [f.x, f.z], level: lv, hp: H.hp, dmg: H.dmg, xp: H.xp, scale: H.scale, recolour: H.recolour, kind: 'heart' };
  }
  function wakeHearts() {
    const h = P.hero;
    for (const f of fronts) {
      const s = hearts.get(f.ring), d = Math.hypot(h.x - f.x, h.z - f.z);
      if (s?.id && P.world.units.has(s.id)) { if (d > T.despawnRadius * 1.5 && !P.world.units.get(s.id).threat?.size) { P.world.units.delete(s.id); s.id = null; } continue; }
      if (d > T.spawnRadius || quietLeft(D, fw, f.ring, clock()) > 0) continue;
      const w = heartSpec(f);
      const id = P.spawnSpecial(w);
      if (!id) continue;
      const u = P.world.units.get(id);
      u.fwKey = f.ring; u.fwBoss = true;
      const roster = (D.bands.rings.find(r => r.id === f.ring)?.roster || []).slice(0, 3).map(e => e.monster);
      P.bosses.add(id, C.heart.fight, { name: w.name, roster });
      hearts.set(f.ring, { id });
    }
  }
  function heartDown(unit) {
    const ring = unit.fwKey, f = fronts.find(o => o.ring === ring); if (!f) return;
    const R = C.heartReward, lv = unit.level || 1;
    heartBeaten(D, fw, ring, clock());
    hearts.set(ring, { id: null });
    stats.hearts++;
    P.rollInto({ x: unit.x, z: unit.z }, { level: lv, monster: unit.defId, name: unit.name }, R.rolls, R.better, 1, { kind: 'boss' });
    const gold = Math.round(R.gold * lv); app.char.gold = (app.char.gold || 0) + gold; app.hud.gold(gold);
    app.toast(`${unit.name} is destroyed! The blight shrinks back and holds still for ${C.quietDays} days. +${gold} gold.`, 'good', 5200);
    app.cue('levelup');
    app.bumpStat?.('hearts');
    app.seasons?.points(R.points, 'heart');
    refreshMap(); updateZones(true); propsAt = null;
    app.save?.();
  }

  // ------------------------------------------------------------------ rifts on the rim
  let rift = null, nextRift = 0;
  const riftLook = (() => {
    const g = new THREE.Group(); g.name = 'blight rift'; g.visible = false;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 26, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#b45cff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    col.position.y = 13; g.add(col);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.8, 30, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#f0d8ff', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    core.position.y = 15; g.add(core);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 40), new THREE.MeshBasicMaterial({ color: '#7a2ad0', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.15; g.add(disc);
    W.ov.scene.add(g);
    return g;
  })();
  function openRift(n) {
    const h = P.hero, f = n.front, a = Math.atan2(h.z - f.z, h.x - f.x), r = radiusOf(D, fw, f.ring, clock());
    let x = f.x + Math.cos(a) * (r - 6), z = f.z + Math.sin(a) * (r - 6);
    if (Math.hypot(x - h.x, z - h.z) < 12) { x += Math.cos(a + 1.57) * 14; z += Math.sin(a + 1.57) * 14; }
    const sp = P.spotNear(x, z) || [x, z];
    rift = { ring: f.ring, front: f, x: sp[0], z: sp[1], wave: -1, units: new Set(), opened: P.world.t, nextWave: P.world.t + 2.5, started: false };
    riftLook.position.set(rift.x, W.ground(rift.x, rift.z), rift.z); riftLook.visible = true;
    stats.riftsOpened++;
    app.toast('A rift tears open on the blight\'s edge! Close it: beat what comes out.', 'bad', 4200);
    app.sfx('kill.elite'); refreshMap();
  }
  function spawnWave() {
    const f = rift.front, ring = D.bands.rings.find(r => r.id === f.ring), n = C.rift.waves[rift.wave] || 3;
    const lv = levelAt(T, distanceOf(rift.x, rift.z, start));
    const pack = { id: `rift-${f.ring}-${Math.round(P.world.t)}`, home: [rift.x, rift.z], ring: f.ring, night: false };
    const out = [];
    for (let k = 0; k < n; k++) {
      const e = ring.roster[Math.floor(P.world.rng() * ring.roster.length)];
      const R = resolveMonster(D, e.monster), V = D.recolours[e.monster];
      const a = k * 2.4, s = P.spotNear(rift.x + Math.cos(a) * 3, rift.z + Math.sin(a) * 3) || [rift.x, rift.z];
      const m = { monster: R.monster, level: lv + C.blight.levels, name: `${C.blight.prefix} ${V?.name || R.name || ''}`.trim(), recolour: C.blight.recolour, blight: true, kind: e.monster };
      const u = P.spawnMember(m, s, pack, null);
      if (!u) continue;
      u.threat?.set?.('hero', 3); u.facing = Math.atan2(P.hero.x - u.x, P.hero.z - u.z);
      rift.units.add(u.id); out.push(u);
      P.fx.impact([s[0], W.ground(s[0], s[1]) + 1, s[1]], null, 'shadow', 1.2);
    }
    P.adopt(out, pack.id, pack.home);
  }
  function stepRift() {
    const h = P.hero, t = P.world.t;
    if (!rift) {
      if (t < nextRift || app.dungeons?.inside || P.S.dead) return;
      const n = nearFront(D, fronts, fw, h.x, h.z, clock(), C.rift.near);
      const fighting = [...P.world.units.values()].some(u => u.kind === 'monster' && u.alive && u.threat?.size);
      if (n && !fighting && quietLeft(D, fw, n.front.ring, clock()) <= 0) openRift(n);
      nextRift = t + (n ? C.rift.every : 8);
      return;
    }
    riftLook.rotation.y += 0.02;
    const d = Math.hypot(h.x - rift.x, h.z - rift.z);
    // gone if you walk away before it starts, or its time runs out unfought
    if ((!rift.started && (d > 160 || t - rift.opened > C.rift.seconds)) || d > 260) { closeRift(false); return; }
    for (const id of [...rift.units]) { const u = P.world.units.get(id); if (!u || !u.alive) rift.units.delete(id); }
    if (!rift.started && d < 30) rift.started = true;
    if (!rift.started) return;
    if (!rift.units.size && t >= rift.nextWave) {
      rift.wave++;
      if (rift.wave >= C.rift.waves.length) { closeRift(true); return; }
      spawnWave(); app.toast(`Rift: wave ${rift.wave + 1} of ${C.rift.waves.length}.`, '', 1800);
    } else if (rift.units.size) rift.nextWave = t + C.rift.between;
  }
  function closeRift(won) {
    const r = rift; rift = null; riftLook.visible = false;
    nextRift = P.world.t + C.rift.every;
    if (won) {
      const R = C.riftReward, lv = levelAt(T, distanceOf(r.x, r.z, start)) + C.blight.levels;
      riftClosed(D, fw, r.ring, clock());
      stats.rifts++;
      P.rollInto({ x: r.x, z: r.z }, { level: lv }, R.rolls, R.better, 1, { kind: 'elite' });
      const gold = Math.round(R.gold * lv); app.char.gold = (app.char.gold || 0) + gold; app.hud.gold(gold);
      P.giveXp(Math.round(lv * 40));
      app.toast(`The rift closes. The blight draws back ${C.rift.push} m. +${gold} gold.`, 'good', 4200);
      app.bumpStat?.('rifts'); app.seasons?.points(R.points, 'rift');
      updateZones(true); propsAt = null; app.save?.();
    } else app.toast('The rift fades.', '', 1800);
    refreshMap();
  }

  // ------------------------------------------------------------------ the map
  function refreshMap() { try { W.view.maps?.layers?.refresh?.(); } catch { /* the map is optional */ } }
  try {
    W.view.maps?.layers?.add({ id: 'fw-fronts', label: 'Blight', colour: '#b45cff', shape: 'drop', group: 'Far Wilds', order: 6, always: true, mini: true, edge: true,
      items: () => {
        const out = fronts.map(f => { const r = radiusOf(D, fw, f.ring, clock()), q = quietLeft(D, fw, f.ring, clock()); return { id: f.id, x: f.x, z: f.z, area: r, label: f.name, sub: q > 0 ? 'Held back' : 'Creeping', card: { title: f.name, lines: frontWords(D, f, r, q) } }; });
        if (rift) out.push({ id: 'rift', x: rift.x, z: rift.z, label: 'Open rift', shape: 'star', card: { title: 'A blight rift', lines: [`Waves of blighted monsters: ${C.rift.waves.length}. Close it to push the blight back ${C.rift.push} m.`] } });
        return out;
      } });
  } catch (e) { console.warn('[farwilds] fronts map', e?.message || e); }

  // ------------------------------------------------------------------ every frame
  let slowT = 0, saidFront = null;
  function frame(dt) {
    if (app.dungeons?.inside) { if (here) { here = null; } return; }
    const h = P.hero;
    if ((slowT -= dt) <= 0) {
      slowT = 0.5;
      const F = frontAt(D, fronts, fw, h.x, h.z, clock());
      const was = here?.front?.id; here = F;
      if (F && F.front.id !== was && saidFront !== F.front.id) { saidFront = F.front.id; app.toast(`You cross into ${F.front.name}: monsters here are blighted (+${C.blight.levels} levels, stronger, better loot). Its heart lies at the middle.`, 'bad', 5200); }
      if (!F && was) saidFront = null;
      wakeHearts();
      if ((zonesT -= 0.5) <= 0) { zonesT = 2; updateZones(); }
      if (F && (!propsAt || Math.hypot(h.x - propsAt[0], h.z - propsAt[1]) > 55)) rebuildProps(h.x, h.z);
      else if (!F && propsAt && group.children.length && Math.hypot(h.x - propsAt[0], h.z - propsAt[1]) > 160) { group.traverse(o => o.userData?.props?.dispose?.()); group.clear(); propsAt = null; }
    }
    stepRift();
  }
  function onKill(unit) {
    if (!unit) return;
    if (unit.fwSpecial === 'heart') heartDown(unit);
    if (unit.fwBlight) app.seasons?.points(2, 'blighted');
  }
  function setInside(on) { group.visible = !on; riftLook.visible = !on && !!rift; updateZones(true); }
  async function prepare() { updateZones(true); }
  return {
    fronts, frame, onKill, setInside, prepare, refreshMap,
    /** for the packs: the front a spot lies inside (null = none) */
    at: (x, z) => frontAt(D, fronts, fw, x, z, clock()),
    get here() { return here; },
    line() { return here ? `${here.front.name}: monsters +${C.blight.levels} levels` : null; },
    radius: ring => radiusOf(D, fw, ring, clock()),
    /** tests and the game eye */
    openRiftHere() { const h = P.hero, f = fronts.slice().sort((a, b) => Math.hypot(h.x - a.x, h.z - a.z) - Math.hypot(h.x - b.x, h.z - b.z))[0]; openRift({ front: f }); rift.started = true; rift.nextWave = P.world.t; },
    state: () => ({ here: here ? { id: here.front.id, ring: here.front.ring, edge: Math.round(here.edge) } : null, fronts: fronts.map(f => ({ id: f.id, ring: f.ring, x: f.x, z: f.z, r: radiusOf(D, fw, f.ring, clock()), quiet: Math.round(quietLeft(D, fw, f.ring, clock())) })), rift: rift ? { ring: rift.ring, wave: rift.wave, units: rift.units.size, started: rift.started } : null, props: group.children[0]?.children?.length || 0, ...stats, day: Math.round(clock() / daySeconds(D) * 100) / 100 }),
  };
}
