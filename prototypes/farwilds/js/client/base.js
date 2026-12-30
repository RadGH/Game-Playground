// Far Wilds — the player's own base in the world, and the town portal (owner report 362; the rules: js/rules/base.js,
// data/base.json; the shapes: js/client/baseparts.js; the windows: js/client/basewin.js).
//   * Drawn: everything you placed is ONE House Kit mesh (made again when a piece changes), its crystal, flames and lamps;
//     the ground under shelters, pens and the beacon is levelled by Realm Kit ground edits (grass and trees go with it and
//     come back with it), made again from the save each time the game loads. In a shelter its walls sink to waist height.
//   * Build mode: a ghost of the piece where you point (the cursor, a tap on the ground, else in front of you), against
//     the nearest wall indoors, end to end for fences. No new keys: Attack or Use places, Jump or Dodge turns, Skill cancels or
//     takes back, Bag opens the pieces, Menu is done; on a phone its own buttons stand where the fight buttons were.
//   * Animals: Fauna Kit models walking about their pen; their time runs in the rules (also while the game is closed).
//   * The portal: one action. Out in the wilds a short cast takes you home and leaves a portal there; at home it takes you
//     back to the very spot. Walk up to either end and Use does the same. Kept with the hero (fw.portal).
//
//   const BS = await createBase({ app, P, W })   BS.frame(dt)   BS.reach(x, z)   BS.near(x, z)   BS.boomBoxes(x, z, r)
//   BS.building(name, phase) → true when build mode took the press   BS.portal()   BS.open()   BS.respawn()   BS.state()
import * as THREE from 'three';
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { keyName, padName } from '../../../../uikit/js/bindings.js';
import { loadAnimal } from '../../../../faunakit/js/models.js';
import { loadYoung } from '../../../../faunakit/js/young.js';
import { makeBird } from '../../../../faunakit/js/draw.js';
import * as R from '../rules/base.js';
import { hourOf, darkness } from '../rules/sky.js';
import { ringAt, distanceOf } from '../rules/bands.js';
import { partsOf } from './baseparts.js';
import { openBase, openCatalogue, openPen, openFound } from './basewin.js';
import { icon } from './icons.js';

const SEEN = 420, FLOOR = 0.14, TAG0 = 700000, YOUNG_OF = { sheep: 'lamb', goat: 'kid', pig: 'piglet', cow: 'calf' };
const STEP15 = Math.PI / 12, near15 = f => Math.round(f / STEP15) * STEP15;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export async function createBase({ app, P, W }) {
  const { D } = app, char = app.char, fw = char.fw, C = D.base, scene = W.view.scene, h = P.hero;
  const hk = W.view.towns?.kit?.(); if (!hk) throw new Error('the House Kit is not ready');
  const edits = W.realm.edits;
  const base = () => R.baseState(fw);
  const live = () => { const b = base(); return R.isPlaced(b) ? b : null; };
  if (R.landCheck(fw)) app.toastLater = [app.toastLater, 'The land has changed under your base: everything is packed with its beacon stone. Set it down where you like (☰ Your base).'].filter(Boolean).join(' ');

  // ------------------------------------------------------------------ the mesh
  const group = new THREE.Group(); group.name = 'far wilds base'; scene.add(group);
  const mat = hk.kit.material, S = hk.kit.S;
  const shapes = new Map();
  const shapeOf = k => { if (!shapes.has(k)) shapes.set(k, partsOf(D, k, S)); return shapes.get(k); };
  function meshOf(k) { const sink = hk.kit.sink(); hk.kit.addParts(sink, shapeOf(k).parts, { at: [0, 0], facing: 0, y0: 0 }); const m = new THREE.Mesh(sink.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; }
  // the kit's y0 only lines up the pictures and the wall cut: the parts themselves come in at their height
  const raised = (parts, y) => (Math.abs(y) < 1e-4 ? parts : parts.map(q => ({ ...q, p: [q.p?.[0] || 0, (q.p?.[1] || 0) + y, q.p?.[2] || 0] })));
  let mesh = null, boxes = [], spots = [], drawMs = 0;
  /** The height a piece stands at: the floor of its shelter, the levelled yard, or the ground there. */
  function heightOf(b, p) { const def = R.defOf(D, p.k); if (def.ground) return p.y ?? b.y; return standsAt(b, def, b.x + p.x, b.z + p.z, p.f); }
  function standsAt(b, def, x, z, f) { const s = R.shelterAt(D, b, x, z); if (s) return (s.y ?? b.y) + FLOOR; const g = R.groundUnder((p, q) => W.ground(p, q), { x, z, w: def.size[0], d: def.size[1], f }); return g.lo + (g.mid - g.lo) * 0.4; }
  const boxOf = (q, X, Z, Y, f, extra) => { const [x, z] = R.toWorld([X, Z], f, q.x, q.z); return { x, z, w: q.w, d: q.d, yaw: (q.yaw || 0) + f, y0: Y + q.y0, y1: Y + q.y1, ...extra }; };
  function redraw() {
    const t0 = performance.now(), b = live();
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    boxes = []; spots = [];
    crystal.visible = !!b;
    if (b) {
      group.position.set(b.x, b.y, b.z);
      const sink = hk.kit.sink();
      hk.kit.addParts(sink, shapeOf('beacon').parts, { at: [0, 0], facing: b.yaw, y0: 0 });
      for (const q of shapeOf('beacon').boxes) boxes.push(boxOf(q, b.x, b.z, b.y, b.yaw));
      for (const p of b.pieces) {
        const def = R.defOf(D, p.k); if (!def) continue;
        const Y = heightOf(b, p), sh = shapeOf(p.k), X = b.x + p.x, Z = b.z + p.z;
        hk.kit.addParts(sink, raised(sh.parts, Y - b.y), { at: [p.x, p.z], facing: p.f, y0: Y - b.y, ...(def.shape ? { cut: { tag: TAG0 + p.id, w: def.shape.w, d: def.shape.d, seed: (p.id * 0.37) % 1 } } : {}) });
        for (const q of sh.boxes) boxes.push(boxOf(q, X, Z, Y, p.f, { piece: p.id, wall: !!q.wall }));
        if (def.fire) { const [x, z] = R.toWorld([X, Z], p.f, def.fire[0], def.fire[2]); spots.push({ x, y: Y + def.fire[1], z, s: p.k === 'campfire' ? 1.5 : 1, fire: true }); }
        if (p.k === 'lamp') spots.push({ x: X, y: Y + 4.35, z: Z, s: 2.2 }); if (p.k === 'floor-lamp') spots.push({ x: X, y: Y + 1.6, z: Z, s: 1.1 });
      }
      mesh = new THREE.Mesh(sink.geometry(), mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
      placeLights();
    } else for (const s of lights) s.visible = false;
    cutOf = null; drawMs = performance.now() - t0;
    refreshMap();
  }

  // the crystal over the stone, flames and lamps (made once, moved: nothing new is compiled in play)
  const crystalM = new THREE.MeshStandardMaterial({ color: '#bff4ff', emissive: '#62d8ff', emissiveIntensity: 1.5, roughness: 0.25, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalM); crystal.scale.set(1, 1.55, 1); crystal.castShadow = true; group.add(crystal);
  const dot = dotTexture();
  const fireM = new THREE.SpriteMaterial({ map: dot, color: '#ff9a3c', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const lampM = new THREE.SpriteMaterial({ map: dot, color: '#ffc46a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const lights = Array.from({ length: 24 }, () => { const s = new THREE.Sprite(fireM); s.visible = false; scene.add(s); return s; });
  function placeLights() { lights.forEach((s, i) => { const q = spots[i]; s.visible = !!q; if (q) { s.material = q.fire ? fireM : lampM; s.position.set(q.x, q.y, q.z); s.scale.setScalar(q.s); s.userData.s = q.s; s.userData.fire = !!q.fire; } }); }

  // ------------------------------------------------------------------ the ground: levelled yards, cleared grass
  const editId = id => `base-${id}`;
  const mine = new Set();
  const addEdit = (id, r) => { const key = editId(id); if (edits.get(key)) edits.remove(key); try { edits.add({ id: key, ...r }); mine.add(key); } catch (e) { console.warn('[farwilds] base ground', e?.message || e); } };
  const dropEdit = id => { const key = editId(id); if (edits.get(key)) edits.remove(key); mine.delete(key); };
  function editPiece(b, p) {
    const def = R.defOf(D, p.k), x = b.x + p.x, z = b.z + p.z;
    if (def.ground) addEdit(p.id, { kind: 'pad', x, z, w: def.size[0] + 2.6, d: def.size[1] + 2.6, yaw: -p.f, y: p.y ?? b.y });
    else if (!R.shelterAt(D, b, x, z)) addEdit(p.id, { kind: 'clear', x, z, r: Math.hypot(def.size[0], def.size[1]) / 2 + 0.25 });
    else dropEdit(p.id);
  }
  function editAll() {
    for (const k of [...mine]) { edits.remove(k); } mine.clear();
    const b = live(); if (!b) return;
    b.y ??= W.ground(b.x, b.z);
    const q = R.beaconPad(b);
    addEdit('stone', { kind: 'pad', x: q.x, z: q.z, w: q.w, d: q.d, yaw: -b.yaw, y: b.y });
    for (const p of b.pieces) editPiece(b, p);
  }

  // ------------------------------------------------------------------ what the rules ask of the land
  let roadsAt = null, roadsNear = [];
  function nearRoads(x, z) {
    if (roadsAt && Math.hypot(roadsAt[0] - x, roadsAt[1] - z) < 60) return roadsNear;
    roadsAt = [x, z]; roadsNear = [];
    for (const r of W.realm?.net?.roads || []) { const p = r.pts || []; for (let i = 0; i + 7 < p.length; i += 4) if (Math.min(p[i], p[i + 4]) < x + 130 && Math.max(p[i], p[i + 4]) > x - 130 && Math.min(p[i + 1], p[i + 5]) < z + 130 && Math.max(p[i + 1], p[i + 5]) > z - 130) roadsNear.push({ pts: Array.from(p.slice(i, i + 8)) }); }
    return roadsNear;
  }
  const foes = () => [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive);
  const fighting = () => foes().some(u => u.threat?.has?.('hero'));
  const ctx = (x = h.x, z = h.z) => ({ start: P.start, ground: (a, b) => W.ground(a, b), water: (a, b) => W.water(a, b), towns: app.town?.towns || [], roads: nearRoads(x, z), stones: app.town?.stones || [], dungeons: app.dungeons?.sites || [], foes: foes(), hero: { x: h.x, z: h.z }, inside: !!app.dungeons?.inside });

  // ------------------------------------------------------------------ colliders
  const off = b => !b || Math.abs(h.x - b.x) > SEEN + 200 || Math.abs(h.z - b.z) > SEEN + 200;
  const boxesNear = (x, z, r) => { const b = live(); if (!b || Math.abs(x - b.x) > C.beacon.radius + 14 || Math.abs(z - b.z) > C.beacon.radius + 14) return []; return boxes.filter(q => Math.abs(q.x - x) < r + (q.w + q.d) / 2 && Math.abs(q.z - z) < r + (q.w + q.d) / 2); };
  W.addBoxes?.((x, z) => boxesNear(x, z, 1.5));
  /** For the camera: the walls of the shelter you are in stand only as high as they are drawn. */
  function boomBoxes(x, z, r) { const L = boxesNear(x, z, r); return cutOf == null ? L : L.map(q => (q.piece === cutOf && q.wall ? { ...q, y1: q.y0 + 1.5 } : q)); }
  const near = (x, z, m = C.limits.quietMetres) => { const b = live(); return !!b && Math.hypot(x - b.x, z - b.z) < m; };
  /** How much higher than the ground you stand here: a shelter's floor. */
  const floorAt = (x, z) => { const b = live(); return b && Math.abs(x - b.x) < C.beacon.radius && Math.abs(z - b.z) < C.beacon.radius && R.shelterAt(D, b, x, z, 0.3) ? FLOOR : 0; };
  let cutOf = null;
  function cutaway() {
    const b = live(), s = b && !app.dungeons?.inside && near(h.x, h.z, C.beacon.radius + 12) ? R.shelterAt(D, b, h.x, h.z, 0.15) : null, id = s ? s.id : null;
    if (id === cutOf) return; cutOf = id;
    hk.cutaway(id == null ? 0 : TAG0 + id, { cutY: 1.1, backY: 1.1 });
  }

  // ------------------------------------------------------------------ the beacon stone
  function foundAt(x, z, yaw) {
    const c = ctx(x, z), why = R.foundRefusal(D, fw, char, x, z, c);
    if (why) { app.toast(why, 'bad', 2800); app.sfx('ui.click'); return false; }
    for (const k of [...mine]) edits.remove(k); mine.clear();              // (measured on the land as it was, not on the old yard)
    const r = R.found(D, fw, char, x, z, c, { yaw }); if (!r) { editAll(); return false; }
    editAll(); redraw(); dropFlocks();
    app.cue('levelup'); P.fx?.impact?.([x, r.base.y + 1.6, z], 'arcane_bolt', 'arcane', 1.2);
    app.toast(r.first ? 'Your beacon stone stands. The town portal brings you here from now on.' : `Your base stands here now.${r.returned.length ? ` ${fmt(r.returned.length)} ${r.returned.length === 1 ? 'piece did' : 'pieces did'} not fit and went back into your satchel as materials.` : ''}`, 'good', 5200);
    app.save?.(); return true;
  }
  function packUp() { if (!R.packUp(fw)) return; editAll(); redraw(); dropFlocks(); if (fw.home === 'base') { fw.home = null; app.homeName = app.town?.homeTown()?.name || app.homeName; } app.toast('Packed. Everything waits in the beacon stone until you set it down again.', '', 4200); app.save?.(); }

  // ------------------------------------------------------------------ build mode
  const ghost = new THREE.Group(); ghost.name = 'far wilds build ghost'; ghost.visible = false; scene.add(ghost);
  const plateM = { ok: new THREE.MeshBasicMaterial({ color: '#7fe08a', transparent: true, opacity: 0.34, depthWrite: false, depthTest: false, fog: false }), no: new THREE.MeshBasicMaterial({ color: '#ff5a48', transparent: true, opacity: 0.42, depthWrite: false, depthTest: false, fog: false }) };
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), plateM.ok); plate.renderOrder = 3; ghost.add(plate);
  const frontMark = new THREE.Mesh(new THREE.CircleGeometry(0.34, 3, Math.PI / 6).rotateX(-Math.PI / 2), plateM.ok); frontMark.renderOrder = 3; ghost.add(frontMark);
  const picked = new THREE.Mesh(plate.geometry, new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.36, depthWrite: false, depthTest: false, fog: false })); picked.renderOrder = 3; picked.visible = false; scene.add(picked);
  let B = null, ghostMesh = null, whyT = 0;
  const swallowed = new Set();
  function startBuild(k = null, { move = null } = {}) {
    if (P.S.dead) return false;
    if (app.dungeons?.inside) { app.toast('Not in here: a base stands on open ground.', 'bad', 2600); return false; }
    const why = fighting() ? 'Not while you are fighting.' : P.travel?.holdsMove?.() || h.swimming ? 'Stand on solid ground first.' : null;
    if (why) { app.toast(why, 'bad', 2600); return false; }
    if (k !== 'beacon' && !near(h.x, h.z, C.beacon.radius + 14)) { app.toast(live() ? 'Go to your base first: you build round its beacon stone.' : 'Set your beacon stone first.', 'bad', 3000); return false; }
    stopCast(null);
    const m = move != null ? base()?.pieces.find(p => p.id === move) : null;
    B = { k, move, f: m ? m.f : 0, turned: !!m, x: h.x, z: h.z, why: null, spot: null, hp: h.hp, sel: null };
    if (ghostMesh) { ghost.remove(ghostMesh); ghostMesh.geometry.dispose(); ghostMesh = null; }
    if (k) { ghostMesh = meshOf(k); ghost.add(ghostMesh); }
    app.windows.closeAll?.(); document.body.classList.add('fw-building'); bar.hidden = false; barKey = ''; whyT = 0;
    placeGhost(); return true;
  }
  function stopBuild() { if (!B) return; B = null; ghost.visible = picked.visible = false; bar.hidden = true; document.body.classList.remove('fw-building'); app.controls.releaseAll?.(); }
  function pointer(reachM) {
    const q = pointAt(reachM); B.px = q.x; B.pz = q.z; return q;
  }
  function pointAt(reachM) {
    const c = app.controls.state, cur = c.cursor;
    // the mouse on the bar's own buttons: the piece stays where it was
    if (c.device === 'keys' && B.px != null && bar.matches(':hover')) return { x: B.px, z: B.pz };
    if (c.device === 'keys' && cur && performance.now() - cur.at < 6e4) { const p = W.view.ctl.pick(cur.nx, cur.ny); if (p) { const d = Math.hypot(p[0] - h.x, p[2] - h.z), k = d > 15 ? 15 / d : 1; return { x: h.x + (p[0] - h.x) * k, z: h.z + (p[2] - h.z) * k }; } }
    if (B.spot) { if (Math.hypot(B.spot.hx - h.x, B.spot.hz - h.z) < 1) return { x: B.spot.x, z: B.spot.z }; B.spot = null; }
    return { x: h.x + Math.sin(h.facing) * reachM, z: h.z + Math.cos(h.facing) * reachM };
  }
  function placeGhost() {
    const b = live(), def = B.k && R.defOf(D, B.k);
    if (!B.k) {                                                          // nothing in hand: the piece you point at
      const q = pointer(1.6); let best = null, bd = 2.2;
      for (const p of b?.pieces || []) { const s = R.defOf(D, p.k).size, [lx, lz] = R.toLocal([b.x + p.x, b.z + p.z], p.f, q.x, q.z), d = Math.hypot(Math.max(Math.abs(lx) - s[0] / 2, 0), Math.max(Math.abs(lz) - s[1] / 2, 0)) + (R.defOf(D, p.k).ground ? 0.8 : 0) + (R.defOf(D, p.k).flat ? 0.4 : 0); if (d < bd) { bd = d; best = p; } }
      B.sel = best; picked.visible = !!best;
      if (best) { const s = R.defOf(D, best.k).size; picked.position.set(b.x + best.x, heightOf(b, best) + 0.13, b.z + best.z); picked.rotation.y = best.f; picked.scale.set(s[0] + 0.3, 1, s[1] + 0.3); }
      ghost.visible = false; return;
    }
    picked.visible = false;
    const [w, d] = def.size, big = Math.max(w, d);
    let { x, z } = pointer(Math.min(9, d / 2 + 1.5 + (def.shape ? 1 : 0)));
    const pieces = b ? { ...b, pieces: b.pieces.filter(p => p.id !== B.move) } : null;
    const home = b && B.k !== 'beacon' && !def.ground ? R.shelterAt(D, pieces, x, z, 0.35) : null;
    if (home) {
      const H = R.pieceAt(b, home), Q = C.pieces[home.k].shape, hx = Q.w / 2 - Q.wall, hz = Q.d / 2 - Q.wall;
      let [lx, lz] = R.toLocal([H.x, H.z], H.f, x, z);
      if (!B.turned) {
        if (def.flat) B.f = H.f;
        else { const gaps = [[hz - lz, 0], [hz + lz, Math.PI], [hx - lx, Math.PI / 2], [hx + lx, -Math.PI / 2]].sort((p, q) => p[0] - q[0]); B.f = H.f + gaps[0][1]; }
      }
      // keep it inside, and against the wall it is next to
      const rel = B.f - H.f, ex = Math.abs(Math.cos(rel)) * w / 2 + Math.abs(Math.sin(rel)) * d / 2 + 0.04, ez = Math.abs(Math.sin(rel)) * w / 2 + Math.abs(Math.cos(rel)) * d / 2 + 0.04;
      const snap = (v, half, e) => { const m = Math.max(0, half - e); return !def.flat && m - Math.abs(v) < 0.45 ? Math.sign(v || 1) * m : Math.max(-m, Math.min(m, v)); };
      lx = snap(lx, hx, ex); lz = snap(lz, hz, ez); [x, z] = R.toWorld([H.x, H.z], H.f, lx, lz);
    } else {
      if (!B.turned) B.f = near15(Math.atan2(x - h.x, z - h.z));         // its front toward you
      if (def.touch && b) {
        let bd = 1.1, at = null;
        for (const p of b.pieces) if (p.k === B.k && p.id !== B.move) for (const e of [-1, 1]) for (const m of [-1, 1]) { const [px, pz] = R.toWorld([b.x + p.x, b.z + p.z], p.f, e * w / 2, 0), [ex, ez] = R.toWorld([0, 0], B.f, m * w / 2, 0), q = Math.hypot(px - ex - x, pz - ez - z); if (q < bd) { bd = q; at = [px - ex, pz - ez]; } }
        if (at) [x, z] = at;
      }
    }
    B.x = x; B.z = z; B.f = wrap(B.f);
    const y = B.k === 'beacon' || !b ? W.ground(x, z) : def.ground ? R.levelFor(D, b, { k: B.k, x, z, f: B.f }, ctx(x, z), pieces.pieces).y ?? W.ground(x, z) : standsAt(pieces, def, x, z, B.f);
    ghost.visible = true; ghost.position.set(x, y, z); ghost.rotation.y = B.f;
    if (ghostMesh) ghostMesh.position.y = 0.02;
    plate.position.y = frontMark.position.y = 0.14; plate.scale.set(w + 0.2, 1, d + 0.2); frontMark.position.z = -d / 2 - 0.55; frontMark.scale.setScalar(big > 4 ? 1.8 : 1); frontMark.visible = !def.touch && !def.flat;
  }
  const askWhy = () => (B.k === 'beacon' ? R.foundRefusal(D, fw, char, B.x, B.z, ctx(B.x, B.z)) : B.k ? R.placeRefusal(D, fw, char, { k: B.k, x: B.x, z: B.z, f: B.f }, ctx(B.x, B.z), { move: B.move }) : null);
  function doPlace() {
    if (!B.k) { if (B.sel) startBuild(B.sel.k, { move: B.sel.id }); else app.act('base-pieces'); return; }
    placeGhost(); const why = B.why = askWhy(); barKey = '';
    if (why) { app.sfx('ui.click'); bar.classList.remove('fw-shake'); void bar.offsetWidth; bar.classList.add('fw-shake'); return; }
    if (B.k === 'beacon') { const { x, z, f } = B; stopBuild(); foundAt(x, z, f); return; }
    const want = { k: B.k, x: B.x, z: B.z, f: B.f }, moved = B.move != null, b = base();
    const kids = moved && R.defOf(D, B.k).shape ? R.insideOf(D, b, b.pieces.find(p => p.id === B.move)) : [];
    const p = moved ? R.movePiece(D, fw, char, B.move, want, ctx(B.x, B.z)) : R.place(D, fw, char, want, ctx(B.x, B.z)); if (!p) return;
    for (const q of [p, ...kids]) editPiece(b, q);
    redraw(); if (R.defOf(D, p.k).pen) dropFlocks();
    app.sfx('equip'); app.save?.();
    const again = !moved && (R.defOf(D, p.k).touch || p.k === 'flowers') && !R.costMissing(D, fw, char, R.defOf(D, p.k).cost, R.defOf(D, p.k).gold);
    if (again) { whyT = 0; barKey = ''; } else startBuild(null);
  }
  async function doTake() {
    const p = B?.move != null ? base().pieces.find(q => q.id === B.move) : B?.sel; if (!p) return;
    const why = R.takeRefusal(D, fw, p.id); if (why) { app.toast(why, 'bad', 3000); return; }
    const inside = R.defOf(D, p.k).shape ? R.insideOf(D, base(), p).length : 0;
    if (inside) { const { ask } = await import('../../../../shared/dialog.js'); if (!(await ask({ title: `Take back the ${R.defOf(D, p.k).name.toLowerCase()}?`, text: `The ${inside === 1 ? 'piece' : `${fmt(inside)} pieces`} inside come back too. Everything you paid returns to your satchel.`, ok: 'Take it back', cancel: 'Keep it' }))) return; }
    const got = R.takeBack(D, fw, char, p.id); if (!got) return;
    for (const q of got.pieces) dropEdit(q.id);
    redraw(); dropFlocks(); app.sfx('pickup.normal');
    app.toast(`${R.defOf(D, p.k).name} taken back: ${fmt(Object.values(got.mats).reduce((a, n) => a + n, 0))} materials${got.gold ? ` and ${fmt(got.gold)} gold` : ''} returned.`, '', 2800);
    app.save?.(); if (B) startBuild(null);
  }
  const turn = () => { if (!B?.k) return; B.turned = true; const b = live(), s = b && R.shelterAt(D, b, B.x, B.z); B.f = wrap(s ? B.f + Math.PI / 4 : near15(B.f + STEP15)); app.sfx('ui.click'); placeGhost(); whyT = 0; };
  const cancel = () => { if (!B) return; if (B.k === 'beacon') stopBuild(); else if (B.k) startBuild(null); else doTake(); };
  const DO = { place: doPlace, turn, cancel, pieces: () => app.act('base-pieces'), done: stopBuild };
  let tapAt = 0;
  function building(n, ph) {
    if (ph === 'up' && swallowed.has(n)) { swallowed.delete(n); return true; }
    if (!B) return false;
    const act = { attack: 'place', use: 'place', skill: 'cancel', jump: 'turn', dodge: 'turn', mount: '', bag: 'pieces', menu: 'done', ult: '', potion: '', portal: '' }[n];
    if (act === undefined) return false;
    if (app.windows.count()) return n !== 'menu' && n !== 'bag';
    if (ph === 'down') swallowed.add(n);
    if (ph === 'up') return true;
    if (n === 'attack' && performance.now() - tapAt < 700) return true;     // (a finger's tap on the ground sets the spot, it does not place)
    if (act) DO[act]();
    return true;
  }
  // a tap on the ground: the piece goes there
  let tap = null; const canvas = document.getElementById('view');
  canvas?.addEventListener('pointerdown', e => { if (B && e.pointerType !== 'mouse') tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
  addEventListener('pointerup', e => {
    if (!B || !tap || e.pointerId !== tap.id) return; const q = tap; tap = null;
    if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 12 || performance.now() - q.t > 350) return;
    tapAt = performance.now(); app.controls.state.device = 'touch';
    const p = W.view.ctl.pick(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); if (!p) return;
    const d = Math.hypot(p[0] - h.x, p[2] - h.z), k = d > 15 ? 15 / d : 1;
    B.spot = { x: h.x + (p[0] - h.x) * k, z: h.z + (p[2] - h.z) * k, hx: h.x, hz: h.z }; whyT = 0;
  });

  // ------------------------------------------------------------------ the bar: what is in hand, why not, the buttons
  const hud = document.getElementById('hud');
  const bar = Object.assign(document.createElement('div'), { className: 'fw-bbar2', hidden: true }); hud.append(bar);
  bar.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b && !b.disabled) { e.stopPropagation(); b.blur(); DO[b.dataset.b]?.(); } });
  let barKey = '';
  const cap = id => { const d = app.controls.state.device; if (d === 'touch') return ''; const b = app.controls.bindings[id]; const t = d === 'pad' ? b?.pad?.[0] != null && padName(b.pad[0]) : b?.keys?.[0] && keyName(b.keys[0]); return t ? `<kbd>${esc(t)}</kbd>` : ''; };
  const costOf = def => Object.entries(def.cost || {}).map(([k, n]) => `${fmt(n)} ${n > 1 && ['herb', 'crystal', 'hide'].includes(k) ? `${k}s` : k}`).concat(def.gold ? [`${fmt(def.gold)} gold`] : []).join(', ');
  function drawBar() {
    const def = B.k && R.defOf(D, B.k), sel = !B.k && B.sel && R.defOf(D, B.sel.k), dev = app.controls.state.device;
    const why = B.why, key = [B.k, B.move, B.sel?.id, why, dev, base()?.pieces.length].join('|'); if (key === barKey) return; barKey = key;
    const free = B.k === 'beacon' ? !!base() : B.move != null;
    const line = B.k ? why || (free ? (B.k === 'beacon' ? 'Your whole base goes with it.' : 'Moving is free.') : `Costs ${costOf(def)}.`) : sel ? 'Move it, or take it back for everything it cost.' : dev === 'touch' ? 'Tap a piece to move it, or open the pieces.' : 'Point at a piece to move it, or open the pieces.';
    const btn = (id, ico, label, k, cls = '', on = true) => `<button type="button" data-b="${id}" class="fw-bb ${cls}"${on ? '' : ' disabled'}>${icon(ico, 22)}<span>${label}</span>${cap(k)}</button>`;
    bar.innerHTML = `<p class="fw-bb-say${why ? ' fw-no' : ''}"><b>${esc(def?.name || sel?.name || 'Building')}</b><span>${esc(line)}</span></p><div class="fw-bb-row">
      ${B.k ? btn('place', 'check', 'Place', 'attack', 'fw-main', !why) + btn('turn', 'turn', 'Turn', 'jump') + btn('cancel', 'close', 'Cancel', 'skill')
        : sel ? btn('place', 'hand', 'Move', 'attack', 'fw-main') + btn('cancel', 'back', 'Take back', 'skill') + btn('pieces', 'plus', 'Pieces', 'bag')
          : btn('pieces', 'plus', 'Pieces', 'bag', 'fw-main fw-bb-wide')}
      ${btn('done', 'home', 'Done', 'menu')}</div>`;
  }

  // ------------------------------------------------------------------ animals
  const flocks = new Map(); let flockN = 0;                     // pen id → Map(animal id → { o, young, x, z, tx, tz, wait })
  function dropFlocks() { flockN++; for (const F of flocks.values()) for (const a of F.values()) if (a.o) { scene.remove(a.o.group); a.o.dispose?.(); } flocks.clear(); }
  async function bodyOf(kind, young) {
    if (kind === 'hen') { const one = makeBird(young ? 'chick' : 'hen', { seed: (Math.random() * 99) | 0, quality: 'high' }), g = new THREE.Group(); one.object.castShadow = true; one.object.frustumCulled = false; g.add(one.object); let t = Math.random() * 20; return { group: g, update(dt, moving) { t += dt; one.pose({ mode: 'perch', t, at: [0, moving ? Math.abs(Math.sin(t * 9)) * 0.03 : 0, 0], yaw: 0 }); }, dispose: () => one.dispose() }; }
    const a = young ? await loadYoung(YOUNG_OF[kind], {}) : await loadAnimal(`fa_${kind}`, {});
    a.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return a;
  }
  const penBox = p => { const s = R.defOf(D, p.k).size; return { x: s[0] / 2 - 1.1, z0: -s[1] / 2 + 1.9, z1: s[1] / 2 - 2 }; };
  const wander = (p, a) => { const b = penBox(p); a.tx = (Math.random() * 2 - 1) * b.x; a.tz = b.z0 + Math.random() * (b.z1 - b.z0); };
  function herd(dt) {
    const b = live(), show = !!b && !app.dungeons?.inside && Math.hypot(h.x - b.x, h.z - b.z) < 120;
    for (const p of b?.pieces || []) {
      if (!R.defOf(D, p.k).pen || !p.pen) continue;
      let F = flocks.get(p.id); if (!F) { if (!show) continue; flocks.set(p.id, F = new Map()); }
      for (const [id, a] of F) if (!p.pen.list.some(q => q.id === id)) { if (a.o) { scene.remove(a.o.group); a.o.dispose?.(); } F.delete(id); }
      for (const q of p.pen.list) {
        const young = q.grown < 1; let a = F.get(q.id);
        if (a && a.o && a.young && !young) { scene.remove(a.o.group); a.o.dispose?.(); const keep = { x: a.x, z: a.z }; F.delete(q.id); a = null; F.set(q.id, a = { ...keep, young: false }); load(F, a, p, q.id); }
        if (!a && show) { a = { young }; wander(p, a); a.x = a.tx; a.z = a.tz; F.set(q.id, a); load(F, a, p, q.id); }
        if (!a?.o) continue;
        a.o.group.visible = show; if (!show) continue;
        if ((a.wait -= dt) > 0) { a.moving = false; } else {
          const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz), sp = p.pen.kind === 'hen' ? 0.45 : 0.6;
          if (d < 0.15) { a.wait = 2 + Math.random() * 7; wander(p, a); }
          else {
            // turn first, then walk; a neighbour in the way: wait a moment
            const want = Math.atan2(dx, dz), t = wrap(want - a.f); a.f = wrap(a.f + Math.sign(t) * Math.min(Math.abs(t), dt * 1.8)); a.moving = Math.abs(t) < 0.7;
            if (a.moving) { const nx = a.x + Math.sin(a.f) * sp * dt, nz = a.z + Math.cos(a.f) * sp * dt, gap = p.pen.kind === 'hen' ? 0.45 : p.pen.kind === 'cow' ? 1.7 : 1.1; if ([...F.values()].some(o => o !== a && o.o && Math.hypot(o.x - nx, o.z - nz) < gap && Math.hypot(o.x - nx, o.z - nz) < Math.hypot(o.x - a.x, o.z - a.z))) { a.wait = 1 + Math.random() * 3; wander(p, a); a.moving = false; } else { a.x = nx; a.z = nz; } }
          }
        }
        const [x, z] = R.toWorld([b.x + p.x, b.z + p.z], p.f, a.x, a.z); a.o.group.position.set(x, p.y ?? b.y, z); a.o.group.rotation.y = a.f + p.f; a.o.update(dt, a.moving);
      }
    }
  }
  async function load(F, a, p, id) {
    const n = flockN; a.f = Math.random() * 6.28 - 3.14; a.wait = Math.random() * 5; a.tx ??= a.x; a.tz ??= a.z;
    try { const o = await bodyOf(p.pen.kind, a.young); try { await W.ov.warm(o.group, { hidden: true }); } catch { /* a warm-up only */ } if (n !== flockN || F.get(id) !== a) { o.dispose?.(); return; } o.group.visible = false; scene.add(o.group); a.o = o; } catch (e) { console.warn('[farwilds] animal', e?.message || e); }
  }
  let farmT = 0;
  function farm(now = Date.now()) {
    const b = base(); if (!b) return;
    for (const p of b.pieces) if (p.pen?.list?.length) {
      const r = R.tickPen(D, p, now), K = R.animalOf(D, p.pen.kind);
      if (r.born) app.toast(`${r.born === 1 ? `A ${K.young.toLowerCase()} was` : `${fmt(r.born)} ${K.youngs.toLowerCase()} were`} born at your base.`, 'good', 3600);
    }
  }

  // ------------------------------------------------------------------ the town portal
  const gate = new THREE.Group(); gate.name = 'far wilds portal'; gate.visible = false; scene.add(gate);
  const ringM = new THREE.MeshStandardMaterial({ color: '#8d97a8', roughness: 0.85, flatShading: true, emissive: '#2a4a86', emissiveIntensity: 0.7 });
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + 0.05 * (i % 3), 0), ringM); m.position.set(Math.cos(a) * 1.02, 1.5 + Math.sin(a) * 1.42, 0); m.rotation.set(i, i * 2, a); m.castShadow = true; gate.add(m); }
  const swirlT = swirlTexture(), diskM = new THREE.MeshBasicMaterial({ map: swirlT, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), diskM2 = new THREE.MeshBasicMaterial({ map: swirlT, color: '#9fc8ff', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const disk = new THREE.Group(); disk.position.y = 1.5; disk.scale.set(1, 1.4, 1); gate.add(disk);
  const d1 = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), diskM), d2 = new THREE.Mesh(new THREE.CircleGeometry(0.98, 40), diskM2); d2.position.z = 0.04; d1.renderOrder = 2; d2.renderOrder = 3; disk.add(d1, d2);
  let cast = null, gateK = 0;
  /** Home: the base's beacon; without a base, Hearthstead's waystone. */
  function home() {
    const b = live();
    if (b) { const g = R.beaconPortalAt(D, b), [x, z] = R.toWorld([g.x, g.z], b.yaw, 0, -2.6); return { base: true, name: b.name, gate: g, x, z, yaw: b.yaw }; }
    const TS = app.town, t = TS?.towns.find(q => q.start), s = t && (TS.stones.find(q => q.id === `ws-${t.id}`) || t); if (!s) return null;
    return { base: false, name: t.name, gate: { x: s.x + 4.2, z: s.z + 1.6, yaw: -Math.PI * 0.77 }, x: s.x + 5.9, z: s.z + 3.5, yaw: -Math.PI * 0.77 };
  }
  const atHome = (o = home()) => !!o && !app.dungeons?.inside && Math.hypot(h.x - o.gate.x, h.z - o.gate.z) < (o.base ? C.beacon.radius + 14 : 60);
  const moving = () => (h.swimming ? 'swim' : P.travel?.holdsMove?.() ? P.travel.mode : null);
  const portalWhy = () => R.portalRefusal({ dead: !!P.S.dead, fighting: fighting(), moving: moving(), atHome: atHome(), open: !!R.portalOf(fw) });
  /** One button: home, or back. Pressed again while it opens: it stops. */
  function portal() {
    if (app.mode !== 'play' || app.busyOn) return false;
    if (cast) { stopCast('You let the portal go.'); return false; }
    if (B) stopBuild();
    const why = portalWhy(); if (why) { app.toast(why, 'bad', 3000); return false; }
    cast = { t: 0, x: h.x, z: h.z, hp: h.hp, back: atHome() && !!R.portalOf(fw), f: h.facing };
    app.cue('cast.start'); pill.hidden = false; return true;
  }
  function stopCast(say) { if (!cast) return; cast = null; pill.hidden = true; if (say) app.toast(say, '', 2000); }
  function stepHome() {
    const o = home(); if (!o) return;
    const inside = app.dungeons?.inside, at = inside ? app.dungeons.returnAt() : [h.x, h.z], name = inside ? `the door of ${inside.site?.name || 'the dungeon'}` : placeName(at[0], at[1]);
    R.openPortal(fw, at[0], at[1], h.facing, name);
    if (inside) app.dungeons.leave(true);
    arrive(o.x, o.z, o.yaw); app.toast(`${o.name}. ${inside ? 'The portal beside you leads back to the dungeon door.' : 'The portal beside you leads back to where you were.'}`, 'good', 4200);
    app.save?.();
  }
  function stepBack() {
    const p = R.closePortal(fw); if (!p) return;
    arrive(p.back[0], p.back[1], p.back[2]); h.safeUntil = P.world.t + 3; app.toast(`Back at ${p.from}. The portal closes behind you.`, '', 2800); app.save?.();
  }
  function arrive(x, z, yaw) { stopCast(null); app.closeMap?.(); P.travelTo(x, z); h.facing = yaw; P.cam.snap({ x, y: W.ground(x, z), z }, yaw + Math.PI); app.cue('blink'); gateK = 0; reachT = 0; }
  const placeName = (x, z) => { const t = (app.town?.towns || []).find(q => Math.hypot(q.x - x, q.z - z) < (q.R || 60) + 30); return t ? t.name : ringAt(D, distanceOf(x, z, P.start)).name.replace(/^The /, 'the '); };
  /** Travel between the beacon and lit waystones. */
  function travelBase() {
    const b = live(), TS = app.town; if (!b) return false;
    const s = TS.stones.find(q => fw.lit.includes(q.id) && Math.hypot(q.x - h.x, q.z - h.z) < D.wilds.waystones.useMetres);
    const why = P.S.dead ? 'Not now.' : fighting() ? 'Not while you are fighting.' : app.dungeons?.inside ? 'Leave the dungeon first.' : !s ? 'Stand at a lit waystone to travel, or open a town portal.' : null;
    if (why) { app.toast(why, 'bad', 2800); return false; }
    const o = home(); arrive(o.x, o.z, o.yaw); app.toast(`${b.name}.`, '', 2000); app.save?.(); return true;
  }
  function travelFrom(id) {
    const s = app.town.stones.find(q => q.id === id); if (!s || !fw.lit.includes(id)) return false;
    const why = P.S.dead ? 'Not now.' : fighting() ? 'Not while you are fighting.' : !near(h.x, h.z, 9) ? 'Stand at your beacon stone to travel.' : null;
    if (why) { app.toast(why, 'bad', 2600); return false; }
    arrive(s.x + 2.5, s.z + 2.5, -Math.PI * 0.75); app.toast(`You step out at ${s.name}.`, '', 2200); app.save?.(); return true;
  }
  const pill = Object.assign(document.createElement('div'), { className: 'fw-cast', hidden: true, innerHTML: '<span></span><i></i>' }); hud.append(pill);
  const tbtn = Object.assign(document.createElement('button'), { type: 'button', className: 'fw-portalbtn', innerHTML: `${icon('portal', 26)}<span>Home</span>` }); tbtn.dataset.act = 'portal'; tbtn.setAttribute('aria-label', 'Town portal'); hud.append(tbtn);
  let tbtnKey = '';
  function portals(dt) {
    const inside = !!app.dungeons?.inside, o = home(), open = R.portalOf(fw);
    // which end is near: at home beside the stone, or the spot you left
    let at = null;
    if (cast) at = { x: cast.x + Math.sin(cast.f) * 1.9, z: cast.z + Math.cos(cast.f) * 1.9, yaw: cast.f, k: Math.min(1, cast.t / C.portal.castSeconds) };
    else if (open && !inside) { if (o && Math.hypot(h.x - o.gate.x, h.z - o.gate.z) < 130) at = { ...o.gate, k: 1 }; else if (Math.hypot(h.x - open.back[0], h.z - open.back[1]) < 130) at = { x: open.back[0] + Math.sin(open.back[2]) * 1.9, z: open.back[1] + Math.cos(open.back[2]) * 1.9, yaw: open.back[2], k: 1 }; }
    gate.visible = !!at; if (at) {
      gateK += ((at.k < 1 ? at.k : 1) - gateK) * Math.min(1, dt * 6); const y = P.heightAt(at.x, at.z);
      gate.position.set(at.x, y, at.z); gate.rotation.y = at.yaw; gate.scale.set(Math.max(0.05, gateK), Math.max(0.05, 0.3 + 0.7 * gateK), 1); d1.rotation.z -= dt * 1.1; d2.rotation.z += dt * 1.9;
    } else gateK = 0;
    if (cast) {
      if (!app.paused) cast.t += dt;
      if (Math.hypot(h.x - cast.x, h.z - cast.z) > C.portal.moveMetres) stopCast('You moved: the portal faded.');
      else if (h.hp < cast.hp || P.S.dead) stopCast('You were hit: the portal faded.');
      else {
        cast.hp = h.hp;
        pill.firstChild.textContent = cast.back ? 'Opening the way back' : `Opening a portal to ${o?.name || 'home'}`; pill.lastChild.style.transform = `scaleX(${Math.min(1, cast.t / C.portal.castSeconds)})`;
        if (cast.t >= C.portal.castSeconds) { const back = cast.back; stopCast(null); if (back) stepBack(); else stepHome(); }
      }
    }
    const word = cast ? 'Stop' : open && !inside && atHome(o) ? 'Back' : 'Home', hide = !!(atHome(o) && !open) || !!P.S.dead, key = word + hide;
    if (key !== tbtnKey) { tbtnKey = key; tbtn.lastChild.textContent = word; tbtn.classList.toggle('fw-off', hide); }
  }

  // ------------------------------------------------------------------ Use: what is in reach
  let reachT = 0;
  function reach(x, z) {
    if (B) return { kind: 'build', label: B.k ? 'Place' : 'Building', d: 0, run: () => building('use', 'press') };
    let best = null, bd = 1e9; const offer = (d, m, label, run, kind = 'base') => { if (d < m && d < bd) { bd = d; best = { kind, label, d, run }; } };
    const open = R.portalOf(fw), o = open && home();
    if (open && gate.visible && !cast) {
      const d = Math.hypot(gate.position.x - x, gate.position.z - z);
      if (atHome(o)) offer(d, C.portal.useMetres, `Back to ${open.from}`, stepBack, 'portal'); else offer(d, C.portal.useMetres, `Home to ${o?.name || 'base'}`, () => { if (fighting()) app.toast('Not while you are fighting.', 'bad', 2600); else { const q = open.back.slice(); stepHome(); fw.portal.back = q; fw.portal.from = open.from; } }, 'portal');
    }
    const b = live(); if (!b || Math.hypot(b.x - x, b.z - z) > C.beacon.radius + 6) return best;
    offer(Math.max(0, Math.hypot(b.x - x, b.z - z) - 1.3), 1.7, b.name, () => openBase(app));
    for (const p of b.pieces) {
      const def = R.defOf(D, p.k); if (!def.station && !def.pen && !def.use) continue;
      const [lx, lz] = R.toLocal([b.x + p.x, b.z + p.z], p.f, x, z), d = Math.hypot(Math.max(Math.abs(lx) - def.size[0] / 2, 0), Math.max(Math.abs(lz) - def.size[1] / 2, 0));
      if (def.station) offer(d, 1.5, def.name, () => app.openStation(def.station, { id: 'base', name: b.name, base: true }));
      else if (def.pen) offer(d, 1.6, p.pen?.kind ? `Tend ${R.animalOf(D, p.pen.kind).many.toLowerCase()}` : def.name, () => openPen(app, p.id));
      else offer(d, 1.1, 'Rest', rest);
    }
    return best;
  }
  function rest() {
    if (fighting()) { app.toast('Not while you are fighting.', 'bad', 2600); return; }
    h.hp = h.maxHp; h.mp = h.maxMp; const was = fw.home; fw.home = 'base'; app.homeName = base().name;
    app.cue('heal'); app.toast(`You wake rested: full health and mana.${was !== 'base' ? ' If you fall, you get back up here.' : ''}`, 'good', 3600); app.save?.();
  }
  /** Where a fallen hero gets up when they last slept in their own bed (null: the town's inn). */
  function respawn() { if (fw.home !== 'base') return null; const b = live(); if (!b || !b.pieces.some(p => R.defOf(D, p.k)?.use === 'rest')) return null; const o = home(); return [o.x, o.z]; }
  if (fw.home === 'base' && live()) app.homeName = base().name;

  // ------------------------------------------------------------------ the map
  function refreshMap() { try { W.view.maps?.layers?.refresh?.(); } catch { /* the map is optional */ } }
  try {
    W.view.maps?.layers?.add({ id: 'fw-base', label: 'Your base', colour: '#8fe0ff', shape: 'star', group: 'Far Wilds', order: 0, always: true, mini: true, edge: true,
      items: () => { const b = live(), p = R.portalOf(fw), L = []; if (b) L.push({ id: 'base', x: b.x, z: b.z, label: b.name, sub: 'Your base', card: { title: b.name, lines: ['Your base. Travel here from any lit waystone, or open a town portal anywhere.'], actions: [{ id: 'travel', label: 'Travel here' }] } }); if (p) L.push({ id: 'portal', x: p.back[0], z: p.back[1], label: 'Your portal', sub: 'The way back', card: { title: 'Your portal', lines: [`Open at ${p.from}. Step through its other end at home to come back here.`] } }); return L; },
      onAction: act => { if (act === 'travel') travelBase(); } });
  } catch (e) { console.warn('[farwilds] base map', e?.message || e); }

  // ------------------------------------------------------------------ each frame
  let slow = 0, t = 0;
  function frame(dt) {
    const b = live(), inside = !!app.dungeons?.inside, seen = !!b && !inside && !off(b);
    t += dt; group.visible = seen; for (let i = 0; i < lights.length; i++) if (spots[i]) { lights[i].visible = seen && (lights[i].userData.fire || lampM.opacity > 0.02); if (lights[i].userData.fire) lights[i].scale.setScalar(lights[i].userData.s * (1 + 0.12 * Math.sin(t * 11 + i * 2) + 0.07 * Math.sin(t * 23 + i))); }
    if (seen) { crystal.position.y = 2.25 + Math.sin(t * 1.4) * 0.08; crystal.rotation.y += dt * 0.9; }
    if ((slow -= dt) <= 0) { slow = 0.4; lampM.opacity = 0.9 * darkness(D, hourOf(D, fw.clock)); }
    cutaway(); portals(dt);
    if (seen || flocks.size) herd(dt);
    if ((farmT -= dt) <= 0) { farmT = 20; farm(); }
    if (B) {
      if (P.S.dead || inside || (h.hp < B.hp - 0.5 && fighting())) { stopBuild(); if (!P.S.dead) app.toast('You are under attack: building stops.', 'bad', 2600); return; }
      B.hp = h.hp;
      if (!app.windows.count()) { placeGhost(); if ((whyT -= dt) <= 0) { whyT = 0.12; B.why = askWhy(); } const m = B.why ? plateM.no : plateM.ok; plate.material = frontMark.material = m; drawBar(); }
    }
  }

  // ------------------------------------------------------------------ pictures of the pieces (once, at load; one sheet)
  const pics = { url: null, cols: 7, rows: 0, at: new Map(), ms: 0 };
  function takePictures() {
    const t0 = performance.now(), ids = ['beacon', ...Object.keys(C.pieces)], r = W.view.renderer, N = app.phone ? 176 : 208; pics.rows = Math.ceil(ids.length / pics.cols);
    const w = pics.cols * N, hh = pics.rows * N, rt = new THREE.WebGLRenderTarget(w, hh, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
    const sun = new THREE.DirectionalLight('#fff2da', 3.1); sun.position.set(-4, 7, -6); sc.add(sun, new THREE.HemisphereLight('#dfeaff', '#8a7a62', 1.9));
    const was = { rt: r.getRenderTarget(), auto: r.autoClear, sh: r.shadowMap.autoUpdate, a: r.getClearAlpha(), c: r.getClearColor(new THREE.Color()) };
    r.setRenderTarget(rt); r.setClearColor('#000000', 0); r.autoClear = false; r.shadowMap.autoUpdate = false; r.clear();
    ids.forEach((k, i) => {
      const m = meshOf(k); m.castShadow = m.receiveShadow = false; sc.add(m); const cr = k === 'beacon' ? new THREE.Mesh(crystal.geometry, crystalM) : null; if (cr) { cr.scale.copy(crystal.scale); cr.position.y = 2.25; sc.add(cr); } m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
      const s = m.geometry.boundingSphere, bx = m.geometry.boundingBox.getCenter(new THREE.Vector3()), dist = s.radius / Math.sin(12 * Math.PI / 180) * 0.93; cam.position.set(bx.x - dist * 0.5, bx.y + dist * 0.42, bx.z - dist * 0.76); cam.lookAt(bx);
      const x = (i % pics.cols) * N, y = (pics.rows - 1 - Math.floor(i / pics.cols)) * N; rt.viewport.set(x, y, N, N); rt.scissor.set(x, y, N, N); rt.scissorTest = true; r.setRenderTarget(rt); r.render(sc, cam);
      pics.at.set(k, [i % pics.cols, Math.floor(i / pics.cols)]); sc.remove(m); if (cr) sc.remove(cr); m.geometry.dispose();
    });
    const px = new Uint8Array(w * hh * 4); r.readRenderTargetPixels(rt, 0, 0, w, hh, px);
    r.setRenderTarget(was.rt); r.setClearColor(was.c, was.a); r.autoClear = was.auto; r.shadowMap.autoUpdate = was.sh; rt.dispose();
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: hh }), g = cv.getContext('2d'), im = g.createImageData(w, hh), lut = Uint8ClampedArray.from({ length: 256 }, (_, v) => { const l = v / 255; return 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055); });
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const a = ((hh - 1 - y) * w + x) * 4, q = (y * w + x) * 4; im.data[q] = lut[px[a]]; im.data[q + 1] = lut[px[a + 1]]; im.data[q + 2] = lut[px[a + 2]]; im.data[q + 3] = px[a + 3]; }
    g.putImageData(im, 0, 0); cv.toBlob(bl => { if (bl) pics.url = URL.createObjectURL(bl); }); pics.ms = Math.round(performance.now() - t0);
  }
  /** <i> with a piece's picture. */
  function picture(k, size = 84) { const a = pics.at.get(k); return pics.url && a ? `<i class="fw-bpic" style="width:${size}px;height:${size}px;background-image:url(${pics.url});background-size:${pics.cols * size}px ${pics.rows * size}px;background-position:${-a[0] * size}px ${-a[1] * size}px"></i>` : `<i class="fw-bpic fw-bpic-none" style="width:${size}px;height:${size}px">${icon('home', size * 0.5)}</i>`; }

  editAll(); redraw(); farm();
  /** Behind the loading card: every material of the base compiled once, the pieces' pictures taken. */
  async function warm() {
    const g = new THREE.Group(); g.add(new THREE.Mesh(crystal.geometry, crystalM), new THREE.Mesh(plate.geometry, ringM), new THREE.Mesh(plate.geometry, diskM), new THREE.Mesh(plate.geometry, diskM2), new THREE.Mesh(plate.geometry, plateM.ok), new THREE.Mesh(plate.geometry, picked.material), new THREE.Sprite(fireM), meshOf('chest'));
    try { await W.ov.warm(g, { hidden: true }); } catch { /* a warm-up only */ }
    try { takePictures(); } catch (e) { console.warn('[farwilds] base pictures', e?.message || e); }
  }
  const penAct = fn => (id, ...a) => { const p = live()?.pieces.find(q => q.id === id); if (!p) return 0; const v = fn(p, ...a); app.save?.(); return v; };
  const BS = {
    frame, reach, near, boomBoxes, floorAt, building, portal, startBuild, stopBuild, packUp, travelBase, travelFrom, respawn, picture, warm, redraw, rest, atHome, portalWhy, placeGhost, ctx, home,
    get b() { return base(); }, get live() { return live(); }, get buildState() { return B; }, get pics() { return pics; },
    stations: () => R.stationsOf(D, base()),
    open() { if (base()) return openBase(app); return openFound(app); },
    pieces: () => openCatalogue(app),
    piece: id => live()?.pieces.find(p => p.id === id) || null,
    rename(n) { const b = base(); if (b && n?.trim()) { b.name = n.trim().slice(0, 24); if (fw.home === 'base') app.homeName = b.name; refreshMap(); app.save?.(); } },
    buy: penAct((p, k) => R.buyPair(D, char, p, k)), feed: penAct((p, n) => R.feed(D, fw, p, n)), sell: penAct((p, a) => R.sellAnimal(D, char, p, a)), take: penAct((p, a) => R.takeAnimal(D, fw, p, a)),
    state: () => ({ base: live() ? { x: live().x, z: live().z, pieces: live().pieces.length } : null, packed: !!base() && !live(), build: B && { k: B.k, why: B.why, sel: B.sel?.k || null }, portal: R.portalOf(fw), cast: cast ? cast.t : null, gate: gate.visible, cut: cutOf, drawMs: Math.round(drawMs), picMs: pics.ms, animals: [...flocks.values()].reduce((n, F) => n + [...F.values()].filter(a => a.o).length, 0), boxes: boxes.length }),
  };
  return BS;
}

function dotTexture() { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
/** The portal's surface: strokes of blue and pale light winding into the middle. */
function swirlTexture() {
  const n = 256, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = c.getContext('2d'), q = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2);
  q.addColorStop(0, '#f4fbff'); q.addColorStop(0.16, '#9fd8ff'); q.addColorStop(0.5, '#2f6fd0'); q.addColorStop(0.85, '#173a86'); q.addColorStop(1, '#0d1f52'); g.fillStyle = q; g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, 7); g.fill();
  g.lineCap = 'round';
  for (let k = 0; k < 26; k++) { const a0 = k * 2.399, len = 1.6 + (k % 5) * 0.35, r0 = 26 + (k * 37) % 92; g.strokeStyle = ['rgba(210,240,255,.55)', 'rgba(120,190,255,.5)', 'rgba(20,50,130,.5)', 'rgba(150,130,255,.4)'][k % 4]; g.lineWidth = 2 + (k * 5) % 7; g.beginPath(); for (let i = 0; i <= 22; i++) { const u = i / 22, a = a0 + u * len, r = r0 * (1 - u * 0.62); g[i ? 'lineTo' : 'moveTo'](n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
