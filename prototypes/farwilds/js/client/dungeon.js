// Far Wilds F3 — dungeons in the rings (the rules: js/rules/dungeons.js, data/dungeons.json). Entrances stand on the land
// (a cave mouth in the Deepwood and the Red Breaks, a barrow door in the High Cold, a ruined keep's gate in the Greenfold and
// the Far Wilds), marked on the map with their level. Use at one goes in: the Dungeon Kit lays out and dresses its theme
// (the same layout on every device for this world), Oathwild's own walk grid is the ground (dungeon/kit.js: walls,
// columns, ramps, shut gates, every solid piece), its sight and paths steer the monsters (dungeon/place.js dungeonAI),
// the kit's shared builder draws it (dungeonkit/js/scene3d.js: the painted stone and pieces, the baked fire light) and a
// few real lights follow you (a fixed pool, made on the way in). Same three buttons; Use opens chests, pulls levers, takes
// keys, unlocks doors, searches walls and leaves. Traps show their tells; stepping on one marks it on the ground before
// it goes off (a roll gets you out). The end boss fights its fight (js/client/boss.js). Leaving puts you back at the
// entrance. While inside, the land waits: no realm drawing, no getting-around (glide, climb, boats, mounts).
//
//   const DG = await createDungeons({ app, P, W })
//   DG.reach(x, z) (for the Use button outside)   DG.inside → { site, name, level } | null   DG.use()   DG.frame(dt)
//   DG.enter(siteId)   DG.leave()   DG.sites   DG.state()
import * as THREE from 'three';
import { hit } from '../../../oathwild/js/rules/combat.js';
import { applyAura } from '../../../oathwild/js/rules/auras.js';
import { buildKitDungeon } from '../../../oathwild/js/world/dungeon/kit.js';
import { dungeonAI } from '../../../oathwild/js/world/dungeon/place.js';
import { cameraBoom } from '../../../oathwild/js/world/dungeon/camera.js';
import { sitesOf, buildFor, levelShift, chestOf, trapOf, inTrap, briefOf, themeLine as themeLineOf, themeFight } from '../rules/dungeons.js';
import { rollElite, makeElite } from '../rules/elites.js';
import { resolveMonster } from '../rules/sky.js';
import { spawnScaled } from '../rules/scale.js';
import { ringAt, distanceOf } from '../rules/bands.js';

const KIT = new URL('../../../../dungeonkit/', import.meta.url);
const THEMES = ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow'];
const LOOT_WORD = { chest: 'chest', urn: 'urn', sarcophagus: 'stone coffin', reliquary: 'reliquary', corpse: 'fallen adventurer', cache: 'hidden cache', hoard: 'hoard' };
const TIER_WORD = ['', 'iron-bound ', 'gilded ', 'great '];
const TABLE = ['chest_common', 'chest_common', 'chest_camp', 'chest_boss'];
const WAKE = 42, SLEEP = 70;

export async function createDungeons({ app, P, W }) {
  const { D, T } = app;
  const fw = app.char.fw;
  fw.dungeons ||= {};                // per site: { cleared: { packId: time }, opened: [lootId], open: { featureId: true }, boss: time }
  const scene = W.view.scene;
  const sites = sitesOf(D, T, app.seed, { start: P.start, ground: W.ground, water: W.water, towns: app.town?.towns || [] });
  let kit = null, inside = null;

  // ------------------------------------------------------------------ the entrances on the land
  const marks = new Map();
  // painted in code: weathered ashlar blocks (each a little different, dark mortar, moss low down) and a grassy turf
  const stone = new THREE.MeshStandardMaterial({ map: paintedTexture('stone'), roughness: 0.95 });
  const moss = new THREE.MeshStandardMaterial({ map: paintedTexture('turf'), roughness: 1 });
  const dark = new THREE.MeshBasicMaterial({ color: '#07090c' });
  const beamM = new THREE.MeshBasicMaterial({ color: '#ffb36b', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  let art = null, caveGeo = null;
  async function loadArt() {
    if (art) return;
    const A = await import('../../../../dungeonkit/js/art.js');
    art = await A.loadDungeonArt();
    caveGeo = (await A.loadPieceFile(new URL('models/cave-mouth.glb', KIT).href).catch(() => null))?.get('cave-mouth') || art.pieces.get('cave-mouth') || null;
    art.instancePieces = A.instancePieces;
  }
  /** One entrance: painted pieces + simple stone, facing the start; a dark doorway you walk up to. */
  function entranceMesh(s) {
    const g = new THREE.Group(); g.name = `entrance ${s.id}`;
    const y = W.ground(s.x, s.z);
    g.position.set(s.x, y - 0.2, s.z); g.rotation.y = s.facing;
    const pieceMat = entPieceMat ||= art.pieceMaterial({ value: 0 });   // (C4: one for every entrance, was one each)
    const pieces = [];
    if (s.entrance === 'cave') {
      if (caveGeo) { const m = new THREE.Mesh(caveGeo, pieceMat); m.scale.setScalar(1.25); m.rotation.y = Math.PI; g.add(m); }
      pieces.push({ id: 'torch', at: [-4.2, 1.6, 1.6], facing: Math.PI }, { id: 'torch', at: [4.2, 1.6, 1.6], facing: Math.PI }, { id: 'bone-pile', at: [3.5, 0.1, 4], facing: 0.6, scale: 0.6 });
    } else if (s.entrance === 'barrow') {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), moss); mound.scale.set(1.2, 0.55, 1); mound.position.z = -6; g.add(mound);
      for (const sx of [-2.6, 2.6]) { const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), stone); post.position.set(sx, 2.2, -1.2); g.add(post); }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1, 1.4), stone); lintel.position.set(0, 4.7, -1.2); g.add(lintel);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.2), dark); hole.position.set(0, 2.1, -1.25); g.add(hole);
      pieces.push({ id: 'statue', at: [-4.6, 0, 0.6], facing: Math.PI }, { id: 'statue', at: [4.6, 0, 0.6], facing: Math.PI }, { id: 'urn', at: [3, 0, 1.6], facing: 0 });
    } else {
      for (const sx of [-5.2, 5.2]) {
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 9 + (sx > 0 ? 2.5 : 0), 8), stone); tw.position.set(sx, (9 + (sx > 0 ? 2.5 : 0)) / 2, -1); g.add(tw);
      }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 6.4, 1.6), stone); wall.position.set(0, 3.2, -1.6); g.add(wall);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5), dark); hole.position.set(0, 2.5, -0.75); g.add(hole);
      pieces.push({ id: 'portcullis', at: [0, 3.4, -0.6], facing: 0, scale: 0.85 }, { id: 'banner', at: [-3, 2.8, -0.7], facing: 0 }, { id: 'brazier', at: [3.6, 0, 1.2], facing: 0 });
    }
    if (pieces.length && art.instancePieces) g.add(art.instancePieces(art, pieces, pieceMat));
    // a soft column of light over it (seen from afar, like the artifacts' beams but warm and low)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, 70, 16, 1, true), beamM); beam.position.set(0, 41, -2); beam.name = 'beam'; g.add(beam); g.userData.beam = beam;
    // C4: what this entrance made for itself (its stones, its piece copies) is freed when it is put away (dropMark);
    // the cave mouth's shape is shared
    g.userData.own = [];
    g.traverse(o => { if (o.isMesh) { o.frustumCulled = true; if (o.geometry !== caveGeo) g.userData.own.push(o.geometry); } });
    scene.add(g);
    return g;
  }
  await loadArt().catch(e => console.warn('[farwilds] dungeon art', e?.message || e));
  let slowT = 0, entPieceMat = null;
  /** C4 (long sessions): an entrance far behind you is put away — its meshes freed — and made again if you come back
   *  (the marks used to pile up: one more for every entrance ever passed) */
  function dropMark(id) { const m = marks.get(id); if (!m) return; m.removeFromParent(); for (const g of m.userData.own || []) g.dispose(); m.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); marks.delete(id); }
  function showEntrances(x, z) {
    for (const s of sites) {
      const d = Math.hypot(s.x - x, s.z - z), near = d < 900;
      if (near && !marks.has(s.id) && art) marks.set(s.id, entranceMesh(s));
      else if (d > 1400 && marks.has(s.id) && !inside) dropMark(s.id);
      const m = marks.get(s.id); if (m) m.visible = near && !inside;
    }
  }
  /** The door you walk into: a few metres in front of the opening. */
  const doorOf = s => [s.x + Math.sin(s.facing) * 3.5, s.z + Math.cos(s.facing) * 3.5];

  // the map
  try {
    W.view.maps?.layers?.add({ id: 'fw-dungeons', label: 'Dungeons', colour: '#c58a5a', shape: 'square', group: 'Far Wilds', order: 5, always: true, mini: true,
      items: () => sites.map(s => { const st = fw.dungeons[s.id]; return { id: s.id, x: s.x, z: s.z, label: s.name, sub: `Level ${s.level}`, card: { title: s.name, lines: [`${D.dungeons.entranceNames[s.entrance]}, level ${s.level}. ${themeLine(s.theme)}`, st?.boss ? 'You have beaten its boss.' : st ? 'You have been inside.' : 'Not explored yet.'] } }; }) });
  } catch (e) { console.warn('[farwilds] dungeon map', e?.message || e); }
  const themeLine = th => themeLineOf(D, th);

  // ------------------------------------------------------------------ the Use button outside
  function reach(x, z) {
    if (inside) return null;
    let best = null;
    for (const s of sites) {
      const [dx, dz] = doorOf(s), d = Math.hypot(dx - x, dz - z);
      if (d < 5.5 && (!best || d < best.d)) best = { kind: 'dungeon', label: `Enter: ${s.name} (level ${s.level})`, d, run: () => enter(s.id) };
    }
    return best;
  }

  // ------------------------------------------------------------------ going in
  async function loadKit() {
    if (kit) return kit;
    const [dg, val, sc, purposes, ...briefs] = await Promise.all([
      import('../../../../dungeonkit/js/dungeon.js'), import('../../../../dungeonkit/js/validate.js'), import('../../../../dungeonkit/js/scene3d.js'),
      fetch(new URL('data/purposes.json', KIT)).then(r => r.json()),
      ...THEMES.map(t => fetch(new URL(`data/themes/${t}.json`, KIT)).then(r => r.json())),
    ]);
    kit = { buildDungeon: dg.buildDungeon, compactPlan: dg.compactPlan, validateDungeon: val.validateDungeon, buildDungeonScene: sc.buildDungeonScene, tickFluids: sc.tickFluids, purposes, briefs: Object.fromEntries(THEMES.map((t, i) => [t, briefs[i]])) };
    return kit;
  }

  const saved = { exposure: 1, bg: null, lights: [], shadowAuto: true };
  let built = null;
  async function enter(id) {
    const s = sites.find(o => o.id === id); if (!s || inside || P.S.dead) return false;
    if ([...P.world.units.values()].some(u => u.kind === 'monster' && u.alive && u.threat?.has?.('hero'))) { app.toast('Not while you are fighting.', 'bad', 2400); return false; }
    app.busy?.(`Into ${s.name}`, 'Lighting the torches', 0.1);
    try {
      const K = await loadKit();
      app.busy?.(null, 'Laying out the halls', 0.3);
      await new Promise(r => setTimeout(r, 30));
      const made = buildFor(D, K, s, app.seed);
      const st = fw.dungeons[s.id] ||= { cleared: {}, opened: [], open: {}, boss: 0 };
      const Dg = buildKitDungeon(K.compactPlan(made.plan), { open: { ...st.open } });
      app.busy?.(null, 'Building the stone', 0.5);
      const S3 = await K.buildDungeonScene(made.plan, { quality: W.quality === 'low' ? 'low' : 'medium', roof: true });
      built = { site: s, plan: made.plan, Dg, S3, st, shift: levelShift(made.plan, s), group: new THREE.Group(), lights: [], traps: [], awake: new Map(), anim: [], opened: new Set(st.opened), keys: new Set(), bossId: null };
      for (const lv of S3.levels.values()) built.group.add(lv.group);
      for (const L of made.plan.loot) if (built.opened.has(L.id)) showOpened(built, L);
      built.group.name = `dungeon ${s.id}`;
      // ----- the place swaps in: the land hidden, its lights dimmed, a few real lights for the torches near you
      // (the realm's lights stay in the scene, dimmed below: a light hidden or removed would change every material's program)
      app.realmKids.forEach(o => { if (o.isLight) return; o.userData.fwWas = o.visible; o.visible = false; });
      for (const m of marks.values()) m.visible = false;
      scene.add(built.group);
      saved.bg = scene.background; scene.background = new THREE.Color(made.plan.style?.fog || '#0d0f13');
      saved.shadowAuto = W.view.renderer.shadowMap.autoUpdate; W.view.renderer.shadowMap.autoUpdate = false;
      saved.lights = [];
      scene.traverse(o => { if (o.isLight && (o.isDirectionalLight || o.isHemisphereLight) && (app.realmKids.includes(o) || app.realmKids.includes(rootOf(o)))) saved.lights.push({ o, i: o.intensity, c: o.color.clone(), g: o.groundColor?.clone() }); });
      // (C3: a theme's own fill — the Salt Tomb's warm pale light off white stone — and how bright its fire is baked: style.fill / style.bake)
      const SY = made.plan.style || {};
      for (const L of saved.lights) { if (L.o.isDirectionalLight) L.o.intensity = 0; else { L.o.intensity = SY.fillK || 1.6; L.o.color.set(SY.fill || '#a8b4cc'); L.o.groundColor?.set('#3a3028'); } }
      // (C3 hard look: the keeps' halls read near black on a phone — a little more of the fire baked in everywhere)
      if (S3.bake) S3.bake.value = SY.bake || 1.3;
      saved.exposure = W.view.renderer.toneMappingExposure; W.view.renderer.toneMappingExposure = 1.22;
      const n = W.quality === 'low' ? 3 : 5;
      for (let i = 0; i < n; i++) { const l = new THREE.PointLight('#ffb36b', 0, 14, 1.8); scene.add(l); built.lights.push(l); }
      built.heroLight = new THREE.PointLight('#ffd8a0', 2.4, 15, 1.5); scene.add(built.heroLight);
      app.sky?.setInside(true); app.fronts?.setInside(true);
      // ----- the ground and the sim
      const walk = Dg.walk;
      const main = Dg.plan.entrances.find(e => e.id === 'main') || Dg.plan.entrances[0];
      const arrive = walk.standAt(main.at[0] + Math.sin(main.facing || 0) * 6, main.at[1] + Math.cos(main.facing || 0) * 6);
      const place = {
        // (off the floor — rock, a wall, a column — the height of the floor you stand on: marks draped on the ground near a wall
        // climbed it as a tall slab, because rock tiles keep the top level's height)
        y: (x, z) => (walk.walkable(x, z) ? walk.y(x, z) : walk.y(P.hero.x, P.hero.z)), walkable: (x, z) => walk.walkable(x, z), standAt: (x, z) => walk.standAt(x, z),
        settle: (a, b, o) => walk.settle(a, b, o),
        boom: (target, yaw, pitch, want) => cameraBoom(walk, { x: target.x, y: target.y, z: target.z }, yaw + Math.PI, pitch, want),
        step, render,
      };
      P.setPlace(place, [arrive.x, arrive.z]);
      Object.assign(P.world, dungeonAI({ dungeon: Dg }));
      inside = { site: s, name: s.name, level: s.level, id: s.id };
      app.dungeonEntered?.(s);
      // traps (each armed; the kit's tell is drawn by its pieces)
      built.traps = made.plan.hazards.filter(h => h.trigger && h.at).map(h => ({ hz: h, armed: true, t: 0, h: null }));
      // packs near you now; the rest wake as you come
      wake(true);
      app.busy?.(null, 'Waking what lives there', 0.8);
      await warmAll();
      P.cam.snap({ x: arrive.x, y: walk.y(arrive.x, arrive.z), z: arrive.z }, (main.facing || 0) + Math.PI);
      app.busy?.(false);
      app.toast(`${s.name}, level ${s.level}. Use the way you came in to leave.`, '', 3600);
      return true;
    } catch (e) {
      console.error('[farwilds] dungeon', e);
      app.busy?.(false);
      if (inside) leave(true);
      app.toast('The way in is blocked (the dungeon could not be built).', 'bad', 3000);
      return false;
    }
  }
  const rootOf = o => { while (o.parent && o.parent !== scene) o = o.parent; return o; };
  async function warmAll() {
    // the lights changed: every material is built again here, behind the loading card, not in the first fight (lessons 29)
    for (let i = 0; i < 8; i++) { P.frame(1 / 60); await new Promise(r => requestAnimationFrame(r)); }
    try { await W.ov.warm(scene, { hidden: false }); } catch { /* a warm-up only */ }
  }

  function leave(quiet = false) {
    if (!inside || !built) { inside = null; return; }
    const s = built.site, st = built.st;
    st.opened = [...built.opened];
    scene.remove(built.group);
    try { built.S3.dispose?.(); } catch { /* drawing only */ }
    // C4 (long sessions): the opened chests' copies and their cut shapes were kept after leaving (one set per dungeon)
    built.group.traverse(o => { if (o.userData?.opened) o.geometry?.dispose(); });
    for (const g of openGeo.values()) g.dispose(); openGeo.clear();
    for (const l of built.lights) scene.remove(l);
    if (built.heroLight) scene.remove(built.heroLight);
    for (const t of built.traps) t.h?.stop?.();
    app.realmKids.forEach(o => { if (!o.isLight) o.visible = o.userData.fwWas !== false; });
    scene.background = saved.bg;
    W.view.renderer.shadowMap.autoUpdate = saved.shadowAuto;
    for (const L of saved.lights) { L.o.intensity = L.i; L.o.color.copy(L.c); if (L.g) L.o.groundColor.copy(L.g); }
    W.view.renderer.toneMappingExposure = saved.exposure;
    delete P.world.sight; delete P.world.steer;
    built = null; inside = null;
    app.sky?.setInside(false); app.fronts?.setInside(false);
    const [x, z] = doorOf(s);
    P.setPlace(null, [x, z]);
    W.placeAt(x, z); W.follow(x, z, 0);
    P.cam.snap({ x, y: W.ground(x, z), z }, s.facing + Math.PI);
    showEntrances(x, z);
    if (!quiet) app.toast(`Back out at ${s.name}.`, '', 2400);
    app.save?.();
  }

  // ------------------------------------------------------------------ inside: monsters wake near you
  function wake(first = false) {
    const B = built; if (!B) return;
    const h = P.hero, now = Date.now();
    for (const pk of B.Dg.encounters.packs) {
      if (B.awake.has(pk.id)) continue;
      if (B.st.cleared[pk.id] && now - B.st.cleared[pk.id] < 600000) continue;
      const d = Math.hypot(pk.home[0] - h.x, pk.home[1] - h.z);
      // F4: an ambush stays out of sight (not there at all) until you step inside its trigger; then it springs
      const trigger = pk.ambush ? pk.ambush.trigger : WAKE;
      if (d > trigger) continue;
      // never on top of you as you come in
      if (first && d < 14) continue;
      const ids = new Set();
      const boss = pk.kind === 'boss';
      const props = boss ? null : rollElite(D, app.seed, `${B.site.id}-${pk.id}`, B.site.ring, B.site.level, {});
      pk.members.forEach((m, i) => {
        const R = resolveMonster(D, m.monster);
        const p = B.Dg.walk.standAt(m.at[0], m.at[1]);
        const isBoss = m.rank === 'boss';
        const lv = Math.max(1, m.level + B.shift);
        const u = spawnScaled(P.world, T, R.monster, lv, [p.x, p.z], { camp: `dg-${pk.id}`, home: pk.home, ...(isBoss ? { rank: 'boss' } : props && i === 0 ? { rank: D.elites.rank || 'champion' } : m.rank === 'rare' ? { rank: 'champion' } : {}) });
        if (!u) return;
        if (R.name) u.name = R.name;
        if (m.name) u.name = m.name;
        if (R.recolour) u.fwRecolour = R.recolour;
        if (props && i === 0 && !isBoss) makeElite(P.world, D, u, props);
        if (!isBoss) P.behave?.add(u, m.monster);      // C2: a monster that fights its own way (data/behave.json)
        u.facing = m.facing || 0;
        // F4: a patrol walks its corridor end to end and back (Oathwild's sim walks u.patrol); each member a step to the side
        if (pk.patrol?.length > 1) { const side = (i - (pk.members.length - 1) / 2) * 1.3; u.patrol = pk.patrol.map(([x, z], k) => { const nx = pk.patrol[Math.min(k + 1, pk.patrol.length - 1)], px = pk.patrol[Math.max(k - 1, 0)], dx = nx[0] - px[0], dz = nx[1] - px[1], l = Math.hypot(dx, dz) || 1; const q = B.Dg.walk.standAt(x - dz / l * side, z + dx / l * side); return { x: q.x, z: q.z }; }); u.patrolI = 1; u.wander = 0; }
        if (pk.ambush) { u.aggroRange = Math.max(u.aggroRange || 0, 24); u.fwAmbush = true; }
        if (isBoss) {
          u.fwBoss = true; u.fwScale = 1.25; B.bossId = u.id;
          const floor = B.plan.levels?.[B.plan.levels.length - 1] || null;
          const roster = floorRoster(B, floor);
          P.bosses.add(u.id, themeFight(D, B.site.theme), { name: u.name, roster });
        }
        ids.add(u.id);
      });
      if (!ids.size) continue;
      if (pk.ambush) springAmbush(B, pk, ids);
      B.awake.set(pk.id, { pk, ids });
      P.adopt([...ids].map(i => P.world.units.get(i)).filter(Boolean), `dg-${pk.id}`, pk.home);
    }
  }
  /** F4: an ambush springs — dust and shadow burst where each one rises, a shout, and they come at once. */
  function springAmbush(B, pk, ids) {
    for (const id of ids) { const u = P.world.units.get(id); if (!u) continue; P.fx.impact([u.x, P.heightAt(u.x, u.z) + 0.6, u.z], null, 'shadow', 1.4); P.impacts?.chunks(u.x, P.heightAt(u.x, u.z) + 0.2, u.z, 4, 'stone', [0, 0], 0.8); u.swingAt = P.world.t + 0.8; }
    B.ambushes = (B.ambushes || 0) + 1;
    app.toast('Ambush!', 'bad', 1800); app.sfx('kill.elite');
  }
  function floorRoster(B, floor) {
    const brief = briefOf(D, kit, B.site.theme);
    const lv = brief.levels[brief.levels.length - 1];
    const r = lv?.roster || brief.roster || {};
    return [r.melee?.[0], r.minion?.[0] || r.skirmisher?.[0]].filter(Boolean);
  }
  /** A pack of this dungeon cleared (the page's pack bookkeeping calls back): kept for this world for ten minutes. */
  function packCleared(packId) {
    if (!built || !packId.startsWith('dg-')) return;
    const id = packId.slice(3);
    built.st.cleared[id] = Date.now();
    built.awake.delete(id);
    if (built.bossId && !P.world.units.get(built.bossId)) { built.st.boss = Date.now(); app.onDungeonBoss?.(built.site); built.bossId = null; }
  }

  // ------------------------------------------------------------------ inside: Use (chests, levers, keys, doors, walls, the way out)
  const grid = () => built.plan.grid;
  function openFeature(fid) {
    const B = built;
    if (B.st.open[fid]) return;
    B.st.open[fid] = true;
    B.Dg.walk.setOpen(fid, true);
    B.Dg.state.open = { ...(B.Dg.state.open || {}), [fid]: true };
    const M = B.S3.movers || {};
    for (const g of M.gates || []) if (g.f.id === fid) B.anim.push({ mesh: g.mesh, to: g.y0 + g.lift });
    for (const b of M.bars || []) if (b.f.id === fid) B.anim.push({ mesh: b.mesh, to: b.y0 + 3.2 });
    for (const s of M.secrets || []) if (s.f.id === fid) B.anim.push({ mesh: s.mesh, to: s.y0 - s.drop });
    app.sfx('ui.click');
  }
  function insideReach() {
    const B = built, h = P.hero, R = D.dungeons.useMetres;
    let best = null;
    const offer = (d, label, run) => { if (!best || d < best.d) best = { kind: 'dungeon', label, d, run }; };
    for (const f of grid().features) {
      if (!f.at) continue;
      const d = Math.hypot(f.at[0] - h.x, f.at[1] - h.z);
      if (f.kind === 'lever' && d < R && !B.st.open[f.gate]) offer(d, f.mechanism === 'bar' ? 'Lift the bar' : 'Pull the lever', () => { openFeature(f.gate); for (const l of B.S3.movers?.levers || []) if (l.f.id === f.id) B.anim.push({ mesh: l.mesh, rot: true, to: -0.9 }); app.toast('Somewhere a gate grinds open.', 'good', 2200); });
      else if (f.kind === 'key' && d < R && !B.keys.has(f.gate) && !B.st.open[f.gate]) offer(d, 'Take the key', () => { B.keys.add(f.gate); app.toast('You take the key.', 'good', 2000); });
      else if (f.kind === 'gate' && !B.st.open[f.id] && d < R + 2) {
        if (f.opens === 'key' && B.keys.has(f.id)) offer(d, 'Unlock the door', () => openFeature(f.id));
        else if (f.opens === 'key') offer(d + 2, 'Locked: the key is elsewhere', () => app.toast('Locked. Its key lies somewhere in here.', '', 2200));
        else if (f.opens === 'lever') offer(d + 2, 'Shut: a lever opens it', () => app.toast('A lever somewhere opens this gate.', '', 2200));
        else if (f.opens === 'bar') offer(d + 2, 'Barred from the far side', () => app.toast('Barred from the other side. Find another way round.', '', 2400));
      } else if (f.kind === 'secret' && !B.st.open[f.id] && d < R + 1) offer(d, 'Search the wall', () => { openFeature(f.id); app.toast('A hidden door slides away!', 'good', 2400); });
    }
    for (const L of built.plan.loot) {
      if (B.opened.has(L.id)) continue;
      const d = Math.hypot(L.at[0] - h.x, L.at[2] - h.z);
      if (d > R) continue;
      const guard = L.guardedBy && B.awake.get(L.guardedBy);
      const guarded = guard && [...guard.ids].some(i => P.world.units.get(i)?.alive);
      offer(d, guarded ? `Guarded: ${word(L)}` : `Open: ${word(L)}`, guarded ? () => app.toast('Deal with its guards first.', 'bad', 2000) : () => openLoot(L));
    }
    const ways = [...(grid().entrances || []), ...(grid().exits || [])];
    for (const e of ways) { const d = Math.hypot(e.at[0] - h.x, e.at[1] - h.z); if (d < R + 3) offer(d, 'Leave: back to the wilds', () => leave()); }
    return best;
  }
  const word = L => `${TIER_WORD[L.tier] || ''}${LOOT_WORD[L.kind] || 'chest'}`;
  // F4: an opened chest LOOKS opened. Its painted piece is one instance among the level's chests: that instance is hidden
  // and an open copy stands in (the same geometry with its lid cut off at the rim and swung back on its hinge; the same
  // material and baked light: nothing new to compile). Kept per piece kind, made the first time one opens.
  const LIDDED = /^(chest|chest-iron|chest-gold|chest-hoard|reliquary|sarcophagus)$/;
  const openGeo = new Map();
  function openGeometry(geo) {
    if (openGeo.has(geo.uuid)) return openGeo.get(geo.uuid);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.computeBoundingBox();
    const bb = g.boundingBox, lidY = bb.min.y + (bb.max.y - bb.min.y) * 0.64, hz = bb.min.z;
    const pos = g.attributes.position, n = pos.count, M = new THREE.Matrix4().makeTranslation(0, lidY, hz).multiply(new THREE.Matrix4().makeRotationX(-1.85)).multiply(new THREE.Matrix4().makeTranslation(0, -lidY, -hz));
    const v = new THREE.Vector3(), nrm = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(M);
    for (let t = 0; t < n; t += 3) {
      if (pos.getY(t) < lidY || pos.getY(t + 1) < lidY || pos.getY(t + 2) < lidY) continue;
      for (let k = t; k < t + 3; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(M); pos.setXYZ(k, v.x, v.y, v.z); if (nrm) { v.fromBufferAttribute(nrm, k).applyMatrix3(nm).normalize(); nrm.setXYZ(k, v.x, v.y, v.z); } }
    }
    g.computeBoundingSphere();
    openGeo.set(geo.uuid, g);
    return g;
  }
  function showOpened(B, L) {
    if (!B?.group) return;
    B.group.traverse(o => {
      if (!o.isInstancedMesh || !LIDDED.test(o.userData.piece || '') || !o.userData.items) return;
      const i = o.userData.items.findIndex(it => Math.abs(it.at[0] - L.at[0]) < 0.3 && Math.abs(it.at[2] - L.at[2]) < 0.3);
      if (i < 0) return;
      const m = new THREE.Matrix4(); o.getMatrixAt(i, m);
      const g = openGeometry(o.geometry).clone();
      const one = new THREE.InstancedMesh(g, o.material, 1);
      one.setMatrixAt(0, m); one.instanceMatrix.needsUpdate = true;
      const bake = o.geometry.attributes.iBake; if (bake) g.setAttribute('iBake', new THREE.InstancedBufferAttribute(new Float32Array([bake.getX(i), bake.getY(i), bake.getZ(i)]), 3));
      one.name = 'opened ' + o.userData.piece; one.userData.opened = L.id; one.computeBoundingSphere();
      o.parent.add(one);
      o.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); o.instanceMatrix.needsUpdate = true;
      B.openedShown = (B.openedShown || 0) + 1;
    });
  }
  function openLoot(L) {
    const B = built;
    B.opened.add(L.id);
    const C = chestOf(D, L.tier);
    const lv = Math.max(1, B.site.level + (L.tier || 0));
    P.rollInto({ x: L.at[0], z: L.at[2] }, { level: lv, table: TABLE[L.tier] || 'chest_common', family: null, monster: null, name: word(L) }, C.rolls, C.better, C.gold, { kind: 'chest', tier: L.tier || 0, ring: B.site.ring });
    P.fx.impact([L.at[0], P.heightAt(L.at[0], L.at[2]) + 0.8, L.at[2]], null, 'holy', 0.8 + 0.2 * (L.tier || 0));
    showOpened(B, L);
    app.sfx(`pickup.${L.tier >= 3 ? 'unique' : L.tier >= 2 ? 'rare' : 'magic'}`);
    app.onChestOpened?.(L.tier);
  }

  // ------------------------------------------------------------------ inside: each sim step (traps, waking) and each frame
  let wakeT = 0;
  function step(dt) {
    const B = built; if (!B) return;
    const h = P.hero;
    if ((wakeT -= dt) <= 0) {
      wakeT = 0.5; wake();
      // packs far behind you (not fighting) go back to sleep
      for (const [id, A] of B.awake) {
        if (Math.hypot(A.pk.home[0] - h.x, A.pk.home[1] - h.z) < SLEEP) continue;
        if ([...A.ids].some(i => P.world.units.get(i)?.threat?.size)) continue;
        if (A.pk.kind === 'boss') continue;
        for (const i of A.ids) P.world.units.delete(i);
        B.awake.delete(id); P.S.packs.delete(`dg-${id}`);
      }
    }
    // traps: step on one and its mark fills under you; still on it when it fills = it goes off
    for (const t of B.traps) {
      if (!t.armed) { if (P.world.t >= t.t) t.armed = true; continue; }
      const on = h.alive && !h.downed && inTrap(t.hz, h.x, h.z);
      if (on && !t.h) {
        const R = trapOf(D, t.hz.kind);
        t.fireAt = P.world.t + R.delay;
        const [w, d2] = t.hz.size || [2, 2];
        t.h = P.fx.indicator('circle', { at: { x: t.hz.at[0], z: t.hz.at[2] }, radius: Math.max(w, d2) / 2 + 0.4, kind: 'danger', fill: 0 });
        app.sfx('ui.click');
      }
      if (t.h) {
        const R = trapOf(D, t.hz.kind);
        const k = 1 - (t.fireAt - P.world.t) / Math.max(0.05, R.delay);
        t.h.set?.({ fill: Math.min(1, k) });
        if (P.world.t >= t.fireAt) {
          t.h.flash?.(0.3) ?? t.h.stop?.(); t.h = null; t.armed = false; t.t = P.world.t + R.rearm;
          P.fx.impact([t.hz.at[0], P.heightAt(t.hz.at[0], t.hz.at[2]) + 0.6, t.hz.at[2]], null, R.element === 'poison' ? 'poison' : R.element, 1.2);
          if (inTrap(t.hz, h.x, h.z)) {
            trapHit(R);
            if (R.status === 'root') applyAura(app.rules, h, 'root', { over: { seconds: 1.2 } });
            const p = P.S.units.get('hero'); if (p) app.hud.number(p.x, p.y + 2.2, p.z, t.hz.tell ? 'Trap!' : 'Trap!', 'hurt');
          }
          app.sfx('melee.crit');
        }
      }
    }
  }
  let ghost = null;
  function trapHit(R) {
    // the trap's blow is a monster's blow of the dungeon's level (a stand-in, never in the world: it cannot be hit back)
    if (!ghost || ghost.level !== built.site.level) {
      const g = spawnScaled(P.world, T, 'skeleton_warrior', built.site.level, [P.hero.x + 500, P.hero.z + 500], {});
      if (!g) return;
      P.world.units.delete(g.id);
      ghost = g; ghost.name = 'A trap';
    }
    hit(P.world, ghost, P.hero, { mult: R.share, element: R.element || 'physical', applies: [] }, { basic: true, special: true });
  }

  const tmp = new THREE.Vector3();
  let poolT = 0, fluidT = 0;
  function render(dt) {
    const B = built, r = W.view.renderer, cam = W.view.camera;
    r.info.reset();
    fluidT += dt; B?.S3 && kit.tickFluids?.(fluidT);
    if (B) {
      for (const a of B.anim) {
        if (a.rot) a.mesh.rotation.x += (a.to - a.mesh.rotation.x) * Math.min(1, dt * 4);
        else a.mesh.position.y += (a.to - a.mesh.position.y) * Math.min(1, dt * 2.5);
      }
      // the nearest torches get the real lights (a fixed pool; the rest is baked into the stone)
      if ((poolT -= dt) <= 0) {
        poolT = 0.25;
        const h = P.hero;
        const near = (B.S3.lights || B.plan.lights || []).map(l => ({ l, d: Math.hypot(l.at[0] - h.x, l.at[2] - h.z) })).sort((a, b) => a.d - b.d).slice(0, B.lights.length);
        B.lights.forEach((pl, i) => {
          const n = near[i];
          if (!n || n.d > 34) { pl.intensity = 0; return; }
          pl.position.set(n.l.at[0], n.l.at[1] + 1.2, n.l.at[2]);
          pl.color.set(n.l.color || '#ffb36b'); pl.distance = Math.min(18, (n.l.radius || 10) * 1.1); pl.intensity = (n.l.intensity || 1) * 2.2;
        });
      }
      const h = P.S.units.get('hero');
      if (h && B.heroLight) B.heroLight.position.set(h.x, (h.y ?? 0) + 2.3, h.z);
      const why = P.S.dead ? null : insideReach();
      B.reach = why;
      app.controls.setUse(why ? why.label : null);
    }
    void tmp; void cam;
    r.render(scene, W.view.camera);
  }

  function frame(dt) {
    if (inside) return;
    if ((slowT -= dt) <= 0) { slowT = 0.5; showEntrances(P.hero.x, P.hero.z); }
    // the beam over an entrance is for finding it from afar: gone when you are near (it would tint the doorway)
    const h = P.hero;
    for (const [id, m] of marks) if (m.visible && m.userData.beam) { const s = sites.find(o => o.id === id); m.userData.beam.visible = Math.hypot(s.x - h.x, s.z - h.z) > 45; }
    beamM.opacity = 0.14 + 0.05 * Math.sin(performance.now() / 700);
  }
  function use() {
    if (!inside || !built?.reach) return false;
    built.reach.run(); return true;
  }

  showEntrances(P.hero.x, P.hero.z);
  return {
    sites, reach, use, frame, enter, leave, packCleared,
    /** Where a save made inside puts you: the door you went in by. */
    returnAt: () => (inside ? doorOf(inside.site) : null),
    get inside() { return inside; },
    /** Warm the entrance shaders behind the loading screen. */
    async warm() { if (!art) return; const s = sites[0]; if (!s) return; const g = entranceMesh({ ...s, id: 'warm', x: P.hero.x, z: P.hero.z }); try { await W.ov.warm(g, { hidden: true }); } catch { /* a warm-up only */ } marks.set('warm', g); dropMark('warm'); },
    /** F4: this dungeon's packs (id, kind, home, patrol route, ambush trigger) — the look and the map read them */
    packs: () => (built ? built.Dg.encounters.packs.map(p => ({ id: p.id, kind: p.kind, home: p.home, patrol: p.patrol || null, ambush: p.ambush || null })) : []),
    state: () => ({ sites: sites.map(s => ({ id: s.id, name: s.name, ring: s.ring, theme: s.theme, entrance: s.entrance, level: s.level, x: Math.round(s.x), z: Math.round(s.z) })), inside: inside ? { ...inside, site: undefined } : null,
      awake: built ? built.awake.size : 0, awakeIds: built ? [...built.awake.keys()] : [], patrols: built ? [...built.awake.values()].filter(a => a.pk.patrol).length : 0, patrolling: [...P.world.units.values()].filter(u => u.patrol).length, ambushes: built?.ambushes || 0, openedShown: built?.openedShown || 0, boss: built?.bossId || null, opened: built ? built.opened.size : 0, open: built ? Object.keys(built.st.open).length : 0, reach: built?.reach?.label || null, traps: built ? built.traps.length : 0,
      features: built ? built.plan.grid.features.filter(f => ['lever', 'key', 'gate', 'secret'].includes(f.kind)).map(f => ({ id: f.id, kind: f.kind, at: f.at, gate: f.gate || null, opens: f.opens || null })) : [],
      loot: built ? built.plan.loot.map(l => ({ id: l.id, kind: l.kind, at: [l.at[0], l.at[2]], tier: l.tier, guardedBy: l.guardedBy || null, opened: built.opened.has(l.id) })) : [],
      hazards: built ? built.traps.map(t => ({ kind: t.hz.kind, at: [t.hz.at[0], t.hz.at[2]], tell: t.hz.tell })) : [],
      bossAt: built ? (built.plan.encounters.find(e => e.kind === 'boss')?.home || null) : null }),
  };
}

/** A small painted texture made in code (no files): 'stone' = ashlar blocks with mortar and moss, 'turf' = grass on a mound. */
function paintedTexture(kind) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
  let seed = kind === 'stone' ? 7 : 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (kind === 'stone') {
    g.fillStyle = '#4a4640'; g.fillRect(0, 0, 256, 256);
    const rows = 8, h = 256 / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -24 : 0;
      while (x < 256) {
        const w = 40 + rnd() * 36, v = 118 + rnd() * 40, warm = rnd() * 12;
        g.fillStyle = `rgb(${v + warm},${v + warm * 0.6},${v - 6})`;
        g.fillRect(x + 2, r * h + 2, w - 4, h - 4);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 2, r * h + 2, w - 4, 4);
        g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 2, r * h + h - 7, w - 4, 5);
        x += w;
      }
    }
    for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(70,104,52,${0.25 + rnd() * 0.35})`; const y = 170 + rnd() * 86; g.beginPath(); g.arc(rnd() * 256, y, 3 + rnd() * 8, 0, 6.3); g.fill(); }
  } else {
    g.fillStyle = '#4f6a3c'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 900; k++) { const v = rnd(); g.strokeStyle = v > 0.5 ? `rgba(120,160,80,${0.35 + rnd() * 0.4})` : `rgba(40,60,30,${0.3 + rnd() * 0.3})`; const x = rnd() * 256, y = rnd() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y - 4 - rnd() * 7); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(kind === 'stone' ? 2 : 4, kind === 'stone' ? 2 : 2); t.anisotropy = 4;
  return t;
}
