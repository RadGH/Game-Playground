// Far Wilds F5 — gathering on the land (the rules: js/rules/gather.js, data/gather.json). Attack gathers when no foe is
// near and something is in reach — the same three buttons, no new one:
//   * ore and crystal nodes: Biome Kit rock props (ore veins, crystal clusters) tinted by tier; herbs: Biome Kit forage
//     pieces; seeded per square, drawn instanced near you (one draw per kind × look), the grass parted round them;
//   * trees: the realm's own Tree Kit trees — chopped with Tree Kit's felling (chips, the notch, the fall), the blows a
//     tree takes set by your Woodcutting;
//   * hides: a beast you beat lies there a while; Attack on it skins it.
// Each blow: the hero swings at it, chips fly; the last one gives the materials (a number over it), the node is gone
// until it grows back and the skill gains. Names over what is near (Copper ore, Pine tree…); the Attack button says
// what it does (Mine, Chop, Pick, Cut, Skin).
//
//   const GA = createGathering({ app, P, W })   GA.tryGather() → true when Attack gathered   GA.frame(dt)   GA.tags(x, z)
//   GA.onKill(unit)   GA.prepare()   GA.pushes(x, z)   GA.state()
import * as THREE from 'three';
import { buildProps } from '../../../../biomekit/js/build.js';
import { forageGeometry, forageMaterial } from '../../../../biomekit/js/forage.js';
import { treeHp } from '../../../../treekit/js/fell.js';
import { nodesNear, regrown, gatherYield, gainSkill, addMats, matId, matOf, skillLevel, hitsFor, isBeast, gatherState, pruneTaken } from '../rules/gather.js';
import { ringAt, distanceOf } from '../rules/bands.js';

const PROPS_URL = new URL('../../../../biomekit/data/props.json', import.meta.url);
const NEAR = 110, REBUILD = 30, TAG = 15;
const CHUNK = { wood: 'bark', ore: 'stone', herb: 'bark', crystal: 'crystal', hide: 'flesh' };

export function createGathering({ app, P, W }) {
  const { D } = app, G = D.gather, fw = P.char.fw, start = P.start;
  gatherState(fw); pruneTaken(D, fw);
  const ground = (x, z) => W.ground(x, z);
  let REF = {};
  const group = new THREE.Group(); group.name = 'far wilds gathering nodes';
  W.ov.scene.add(group);
  let nodes = [], built = null, centre = null, dirty = true, busy = false;
  const work = new Map();                     // node / tree / body id → blows landed
  const bodies = new Map();                   // a beaten beast's body: id → { x, z, tier, until, name }
  let target = null, word = null, lastBlow = 0;
  const ringOf = (x, z) => ringAt(D, distanceOf(x, z, start)).index;
  const ctx = {
    start, ground, water: (x, z) => W.water(x, z),
    blocked: (x, z) => (app.townList?.() || []).some(t => Math.hypot(x - t.x, z - t.z) < (t.R || 60) + 25) || Math.hypot(x - start[0], z - start[1]) < 70 || !!app.base?.near(x, z, app.D.base.beacon.radius + 4),
  };

  // ------------------------------------------------------------------ drawing the nodes near you
  async function rebuild(cx, cz) {
    if (busy) return; busy = true;
    try {
      if (!Object.keys(REF).length) REF = await fetch(PROPS_URL).then(r => r.json()).then(j => Object.fromEntries(Object.entries(j.kinds).map(([k, v]) => [k, v.ref || 1]))).catch(() => ({}));
      nodes = nodesNear(D, app.seed, cx, cz, NEAR, ctx).filter(n => regrown(D, fw, n.id));
      const items = [], herbs = new Map();
      for (const n of nodes) {
        const y = ground(n.x, n.z);
        n.y = y;
        if (n.look.prop) items.push({ kind: n.look.prop, look: n.look.variant || 0, x: n.x, y: y - 0.12, z: n.z, rot: n.look.rot, scale: n.look.size / (REF[n.look.prop] || 1), tone: n.look.tone });
        else (herbs.get(n.look.forage) || herbs.set(n.look.forage, []).get(n.look.forage)).push(n);
      }
      const g = new THREE.Group();
      if (items.length) { const pr = buildProps(items, { quality: W.quality === 'low' ? 'low' : 'medium' }); g.add(pr.group); g.userData.props = pr; }
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (const [id, list] of herbs) {
        let geo; try { geo = forageGeometry(id); } catch { continue; }
        const m = new THREE.InstancedMesh(geo, forageMaterial(), list.length * 3);
        let k = 0;
        // a herb patch: three plants round the spot, so it reads from a few metres off over the grass
        for (const n of list) for (let j = 0; j < 3; j++) {
          const a = n.look.rot + j * 2.1, r = j ? 0.45 : 0, px = n.x + Math.cos(a) * r, pz = n.z + Math.sin(a) * r;
          Q.setFromAxisAngle(up, a); M.compose(new THREE.Vector3(px, ground(px, pz) - 0.02, pz), Q, new THREE.Vector3().setScalar((n.look.scale || 2) * (j ? 0.8 : 1)));
          m.setMatrixAt(k++, M);
        }
        m.name = `herb ${id}`; m.castShadow = false; g.add(m);
      }
      group.clear(); if (built?.userData?.props) built.userData.props.dispose?.();
      group.add(g); built = g; centre = [cx, cz]; dirty = false;
    } catch (e) { console.warn('[farwilds] gathering nodes', e?.message || e); }
    busy = false;
  }

  // ------------------------------------------------------------------ what is in reach
  const foeNear = () => { const h = P.hero; for (const u of P.world.units.values()) if (u.kind === 'monster' && u.alive && Math.hypot(u.x - h.x, u.z - h.z) < G.foeNear) return true; return false; };
  function findTarget(x, z) {
    let best = null, bd = G.reach + 0.6;
    for (const n of nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd && regrown(D, fw, n.id)) { bd = d; best = { type: 'node', id: n.id, kind: n.kind, tier: n.tier, x: n.x, z: n.z, node: n }; } }
    for (const [id, b] of bodies) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd && b.until > performance.now()) { bd = d; best = { type: 'body', id, kind: 'hide', tier: b.tier, x: b.x, z: b.z, body: b }; } }
    if (!best) {
      const t = W.view.trees.find?.(x, z, G.reach + 0.8);
      if (t && regrown(D, fw, `t${t.id}`, Date.now(), G.treeRegrow)) best = { type: 'tree', id: `t${t.id}`, kind: 'wood', tier: ringOf(t.x, t.z), x: t.x, z: t.z, tree: t };
    }
    return best;
  }
  const nameOf = t => (t.type === 'tree' ? `${G.kinds.wood.one[t.tier].replace(/ log$/, '')} tree` : t.type === 'body' ? `${t.body.name} (skin it)` : G.kinds[t.kind].one[t.tier]);

  /** Attack: one blow at what is in reach, when no foe is near. */
  function tryGather() {
    if (P.S.dead || P.travel?.holdsMove?.() || P.travel?.riding) return false;
    const h = P.hero, t = findTarget(h.x, h.z);
    if (!t || foeNear()) return false;
    const now = performance.now(); if (now - lastBlow < 330) return true;
    lastBlow = now;
    const K = G.kinds[t.kind], lv = skillLevel(D, fw, t.kind).level, need = hitsFor(D, t.kind, lv);
    // the swing: face it, the hero's own attack clip, chips flying
    h.facing = Math.atan2(t.x - h.x, t.z - h.z);
    P.actors.get('hero')?.act('attack');
    const y = (t.node?.y ?? ground(t.x, t.z)) + (t.type === 'tree' ? 1.1 : 0.5);
    if (app.settings.gfx?.debris !== false) P.impacts.chunks(t.x, y, t.z, t.type === 'tree' ? 3 : 4, CHUNK[t.kind] || 'stone', [t.x - h.x, t.z - h.z], 0.7);
    app.sfx(t.kind === 'ore' || t.kind === 'crystal' ? 'melee.crit' : 'melee.hit');
    let done = false;
    if (t.type === 'tree') {
      const max = treeHp(t.tree.species, t.tree.h, t.tree.state);
      const r = W.view.trees.chop(t.tree.id, { power: max / need + 0.001, from: [h.x, h.z] });
      done = !!r?.felled || r?.why === 'Already felled';
    } else {
      const n = (work.get(t.id) || 0) + 1; work.set(t.id, n);
      done = n >= need;
      if (!done) app.hud.number(t.x, y + 1, t.z, `${n} / ${need}`, 'tick');
    }
    if (done) finish(t, lv, y);
    return true;
  }
  function finish(t, lv, y) {
    work.delete(t.id);
    gatherState(fw).taken[t.id] = Date.now();
    if (t.type === 'body') bodies.delete(t.id);
    const got = gatherYield(D, t.kind, t.tier, lv, P.world.rng);
    if (t.type === 'tree' && t.tree.h > 16) got[matId('wood', t.tier)] += 1;
    addMats(fw, got);
    let k = 0;
    for (const [id, n] of Object.entries(got)) { const m = matOf(D, id); app.hud.number(t.x, y + 1.3 + k * 0.45, t.z, `+${n} ${n > 1 ? m.name : m.one}`, 'heal'); k++; }
    app.sfx('pickup.normal');
    const s = gainSkill(D, fw, t.kind, t.tier);
    if (s.up) { app.toast(`${s.name} ${s.level}: ${hitsFor(D, t.kind, s.level) < hitsFor(D, t.kind, s.level - 1) ? 'one blow fewer a node.' : 'a little more from each node.'}`, 'good', 2600); app.cue('levelup'); }
    if (!fw.gather.said?.[t.kind]) { (fw.gather.said ||= {})[t.kind] = true; app.toast(`${G.kinds[t.kind].name}: for crafting and for Hearthstead's projects. ☰ → Materials shows what you carry.`, '', 4200); }
    app.onGathered?.(t, got);
    if (t.type === 'node') dirty = true;
  }

  // ------------------------------------------------------------------ beasts' bodies
  function onKill(unit) {
    if (!unit || !isBeast(D, unit)) return;
    const id = `b${unit.id}`;
    bodies.set(id, { x: unit.x, z: unit.z, tier: ringOf(unit.x, unit.z), until: performance.now() + G.kinds.hide.bodySeconds * 1000, name: unit.name || 'Beast' });
  }

  // ------------------------------------------------------------------ each frame
  let slowT = 0;
  function frame(dt) {
    const h = P.hero;
    if ((slowT -= dt) <= 0) {
      slowT = 0.25;
      for (const [id, b] of bodies) if (b.until < performance.now()) bodies.delete(id);
      if (!busy && (dirty || !centre || Math.hypot(h.x - centre[0], h.z - centre[1]) > REBUILD)) rebuild(h.x, h.z);
      target = foeNear() ? null : findTarget(h.x, h.z);
      const w = target ? (target.type === 'body' ? G.kinds.hide.verb : G.kinds[target.kind].verb) : null;
      if (w !== word) { word = w; app.controls.setAttack?.(w); }
    }
  }
  /** Names over what you can gather near you (the town tags' look). */
  function tags(x, z) {
    const out = [];
    for (const n of nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < TAG && regrown(D, fw, n.id)) out.push({ id: n.id, x: n.x, y: (n.y ?? ground(n.x, n.z)) + 1.5, z: n.z, name: G.kinds[n.kind].one[n.tier], near: target?.id === n.id, kind: 'gather' }); }
    for (const [id, b] of bodies) if (Math.hypot(b.x - x, b.z - z) < TAG) out.push({ id, x: b.x, y: ground(b.x, b.z) + 1.4, z: b.z, name: 'Skin it', near: target?.id === id, kind: 'gather' });
    if (target?.type === 'tree') out.push({ id: target.id, x: target.x, y: ground(target.x, target.z) + 2.4, z: target.z, name: nameOf(target), near: true, kind: 'gather' });
    return out;
  }
  /** grass pressed down round the nodes near you (merged with the monsters' in play.js) */
  function pushes(x, z) { const out = []; for (const n of nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < 30) out.push([n.x, n.z, n.kind === 'herb' ? 1.4 : 1.9, 2.2, d + 6]); } return out; }

  async function prepare() {
    const h = P.hero;
    await rebuild(h.x, h.z);
    // make sure the node materials are built behind the loading screen (one of each kind, far below the world)
    try {
      const g = new THREE.Group();
      const pr = buildProps([{ kind: 'iron_node_impure', look: 0, x: h.x, y: -60, z: h.z, rot: 0, scale: 0.4, tone: '#ffffff' }, { kind: 'crystal_cluster', look: 0, x: h.x + 2, y: -60, z: h.z, rot: 0, scale: 1, tone: '#ffffff' }], { quality: W.quality === 'low' ? 'low' : 'medium' });
      g.add(pr.group);
      // (drawn instanced, so warmed instanced: three.js builds another shader for a plain mesh, and the herbs' own was built
      // in play, #350)
      const m = new THREE.InstancedMesh(forageGeometry('chamomile'), forageMaterial(), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.position.set(h.x, -60, h.z); g.add(m);
      W.ov.scene.add(g); await W.ov.warm(g, { hidden: true }); g.removeFromParent(); pr.dispose?.();
    } catch { /* a warm-up only */ }
  }

  return {
    tryGather, frame, tags, onKill, prepare, pushes,
    get target() { return target; },
    nodesNear: () => nodes,
    state: () => ({ nodes: nodes.length, kinds: nodes.reduce((o, n) => ((o[n.kind] = (o[n.kind] || 0) + 1), o), {}), bodies: bodies.size, target: target ? { type: target.type, kind: target.kind, tier: target.tier, id: target.id } : null, word, mats: { ...gatherState(fw).mats } }),
    dispose() { group.removeFromParent(); },
  };
}
