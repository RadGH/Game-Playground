// Far Wilds — the towns, waystones and set pieces in play (F1): who stands where, what Use does near them, and the
// moments they give.
//   * every town of the realm (Hearthstead + the outer towns Realm Kit placed and flattened): its House Kit plan made
//     once behind the loading screen (housekit settlement.js planSettlement, the same seed Realm Kit draws it with), the
//     posts on its anchors (js/rules/towns.js: three trainers, smith, innkeeper, bounty keeper) as Oathwild actors
//     (Tabard people dressed by their job), and townsfolk going about their day (Schedule Kit) in the town you are in;
//   * waystones (js/rules/waystones.js): a standing stone with a crystal that lights when you touch it;
//   * the young dragon at its roost (data/wilds.json) and each taken bounty's named elite, woken when you come near;
//   * the Use button: what is in reach (talk, the board, rest, sell, the waystone) and what it opens (townwin.js);
//   * the map: towns, waystones (Travel from a lit one), bounty spots and the dragon as Realm Kit map layers.
//
//   const TS = await createTownSystem(app, { W, P })   TS.update(dt)   TS.use()   TS.place()   TS.travel(id)   TS.state()
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planSettlement } from '../../../../housekit/js/settlement.js';
import { HK_PRESETS } from '../../../../realmkit/js/network.js';
import { createTown, townFromSettlement, makeRoster, createTownLife } from '../../../../shared/schedule.js';
import SCHEDULE from '../../../../shared/schedule-data.js';
import { townPosts, townAt, placeOf, toWorld } from '../rules/towns.js';
import { waystonesOf, dragonRoost, lightNear, nearestStone, travelRefusal } from '../rules/waystones.js';
import { dragonsOf } from '../rules/bosses.js';
import { boardJobs, boardOf } from '../rules/bounties.js';
import { distanceOf, ringAt } from '../rules/bands.js';
import { personName, folkPlate, folkLine, plateOf } from '../rules/talk.js';
import { repOf, rankOf } from '../rules/rep.js';

const townSeed = (seed, t) => ((seed * 7919 + Number(String(t.id).replace(/\D/g, '')) * 104729) % 99991) + 1;   // = realmkit townbuild.js townSeed
const STYLES_URL = new URL('../../../../housekit/data/styles.json', import.meta.url);
// the posts' people within this of you (a town is ~180 m across), its townsfolk within FOLK_NEAR, waystones drawn within STONE_SEEN
const NEAR_TOWN = 150, FOLK_NEAR = 170, STONE_SEEN = 520;

/** A waystone, built once and shared: a stepped plinth, a leaning standing stone with a rune band, small stones round
 *  it, all ONE mesh coloured per vertex (painted low-poly, flat shading), and a crystal on top that glows when lit: two
 *  draws a stone (lessons: one draw per kind where it can be). */
function stoneKit() {
  const bodyM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const runeM = new THREE.MeshStandardMaterial({ color: '#3a4650', roughness: 0.6, flatShading: true, emissive: new THREE.Color('#1a2a34'), emissiveIntensity: 0.4 });
  const litM = new THREE.MeshStandardMaterial({ color: '#bff4ff', roughness: 0.3, flatShading: true, emissive: new THREE.Color('#62d8ff'), emissiveIntensity: 2.4 });
  const part = (geo, colour, y, o = {}) => {
    const g = geo.toNonIndexed();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, y, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]))), new THREE.Vector3().setScalar(o.s || 1));
    g.applyMatrix4(m);
    const c = new THREE.Color(colour), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.9 + 0.1 * ((i * 7) % 3) / 2; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const parts = [
    part(new THREE.CylinderGeometry(1.5, 1.8, 0.45, 7), '#6f6a60', 0.2),
    part(new THREE.CylinderGeometry(1.05, 1.25, 0.3, 7), '#9a9284', 0.55, { r: [0, 0.4, 0] }),
    part(new THREE.CylinderGeometry(0.32, 0.55, 2.9, 5), '#9a9284', 2.1, { r: [0.05, 0.3, -0.04] }),
    part(new THREE.TorusGeometry(0.47, 0.07, 4, 7), '#4a6270', 1.55, { r: [Math.PI / 2, 0, 0.05] }),
    ...[0, 1, 2, 3].map(k => part(new THREE.DodecahedronGeometry(0.32, 0), '#76705f', 0.18, { x: Math.cos(k * 1.7) * 2.1, z: Math.sin(k * 1.7) * 2.1, s: 0.7 + 0.25 * (k % 2), r: [k, k * 2, 0] })),
  ];
  const body = mergeGeometries(parts);
  const crystalG = new THREE.OctahedronGeometry(0.42, 0);
  function make() {
    const g = new THREE.Group(); g.name = 'waystone';
    const m = new THREE.Mesh(body, bodyM); m.castShadow = true; g.add(m);
    const crystal = new THREE.Mesh(crystalG, runeM); crystal.position.y = 3.95; crystal.scale.set(0.8, 1.35, 0.8); g.add(crystal);
    g.userData.crystal = crystal;
    return g;
  }
  return { make, litM, runeM, all: [bodyM, runeM, litM] };
}

export async function createTownSystem(app, { W, P }) {
  const { rules, D, T } = app;
  const realm = W.realm, seed = app.seed, char = P.char, fw = char.fw;
  const start = P.start;
  const ground = (x, z) => W.ground(x, z), water = (x, z) => W.water(x, z);
  const names = new Map((realm.features || []).filter(f => f.kind === 'town').map(f => [f.id, f.name]));
  // the towns that have people (farmsteads are just farms)
  const towns = (realm.net?.towns || []).filter(t => t.preset !== 'farmstead').map(t => ({ ...t, name: t.start ? (t.name || 'Hearthstead') : (names.get(t.id) || t.name || 'A town') }))
    .sort((a, b) => (b.start ? 1 : 0) - (a.start ? 1 : 0) || distanceOf(a.x, a.z, start) - distanceOf(b.x, b.z, start));
  const STYLES = await fetch(STYLES_URL).then(r => r.json());
  // F5: Hearthstead is planned at the tier the hero's projects have raised it to (js/client/homestead.js)
  const tierOf = t => (t.start ? (fw.homestead?.tier || t.tier || 1) : fw.outer?.[t.id]?.tier ?? t.tier ?? null);   // C1: outer towns grow too
  const plans = new Map(), posts = [];
  for (const t of towns) {
    let plan = null;
    try { plan = planSettlement(t.preset, STYLES, HK_PRESETS, { seed: townSeed(realm.seed ?? seed, t), quality: 'low', groundAt: () => t.level, tier: tierOf(t), ...(t.look ? { culture: t.look } : {}) }); } catch (e) { console.warn('[farwilds] town plan', t.id, e?.message || e); }
    plans.set(t.id, plan);
    for (const p of townPosts(D, t, plan)) posts.push({ ...p, town: t.id });
  }
  const stones = waystonesOf(D, seed, { towns, start, ground, water });
  const roost = dragonRoost(D, T, seed, { start, ground, water, towns });
  // F3: the young dragon and the older ones farther out (js/rules/bosses.js)
  const dragons = dragonsOf(D, T, seed, { start, ground, water, towns, roost });
  fw.lit ||= [];
  const home = towns.find(t => t.start);
  if (home && !fw.lit.includes(`ws-${home.id}`)) fw.lit.push(`ws-${home.id}`);
  fw.visited ||= [];
  const monsterName = id => rules.data.monsters.monsters[id]?.name || id;
  const jobsOf = t => boardJobs(D, T, seed, t, boardOf(fw, t.id).round, { start, monsterName });

  // ------------------------------------------------------------------ waystones on the ground
  const kit = stoneKit();
  const stoneGroup = new THREE.Group(); stoneGroup.name = 'far wilds waystones';
  W.ov.scene.add(stoneGroup);
  const stoneMesh = new Map();
  for (const s of stones) {
    const g = kit.make(); g.position.set(s.x, ground(s.x, s.z) - 0.05, s.z); g.visible = false;
    stoneGroup.add(g); stoneMesh.set(s.id, g);
  }
  function paintStone(id) { const g = stoneMesh.get(id); if (g) g.userData.crystal.material = fw.lit.includes(id) ? kit.litM : kit.runeM; }
  stones.forEach(s => paintStone(s.id));

  // ------------------------------------------------------------------ the posts' people
  const npcOf = p => ({ id: p.id.replace(':', '-'), name: p.name, villager: false, body: { kind: 'tabard', ...(p.body || { job: 'clerk', sex: 'female', age: 'middle' }) } });
  const shown = new Map();                 // post id → actor
  function showPosts(x, z) {
    for (const p of posts) {
      const d = Math.hypot(p.x - x, p.z - z), a = shown.get(p.id);
      if (d < NEAR_TOWN && !a) { const act = P.actors.npc(npcOf(p)); if (act) { shown.set(p.id, act); act.place(p.x, ground(p.x, p.z), p.z, p.facing); P.actors.moveClip(act, 0); } }
      else if (d > NEAR_TOWN + 80 && a) { P.actors.drop(`npc:${npcOf(p).id}`); shown.delete(p.id); }
      // (a post's person stands still: placed once, when made)
    }
  }

  // ------------------------------------------------------------------ townsfolk (Schedule Kit) in the town you are near
  let folk = null;      // { town, life, actors: Map }
  const DAY_SPAN = [8 * 60, 18 * 60];
  let clockT = 60 / D.towns.townsfolk.rate;      // (starts at 09:00)
  function folkFor(t) {
    const plan = plans.get(t.id); if (!plan) return null;
    try {
      const town = createTown(townFromSettlement(plan));
      // F5: the home town gains townsfolk as its cottages are built
      const n = (D.towns.townsfolk.count[W.quality] ?? 4) + (t.start ? (app.homeFolk?.() || 0) : 0);
      const roster = makeRoster(town, SCHEDULE, { seed: townSeed(seed, t), count: Math.max(n * 3, 12) })
        .filter(p => p.role !== 'worker' || !SCHEDULE.jobs?.find?.(j => j.id === p.job)?.inside).slice(0, n);
      const life = createTownLife({ town, data: SCHEDULE, roster, rate: D.towns.townsfolk.rate, near: 40, slices: 4, seed: townSeed(seed, t) });
      return { town: t, life, shown: new Map(), list: [], who: new Map() };
    } catch (e) { console.warn('[farwilds] townsfolk', e?.message || e); return null; }
  }
  function dropFolk() { if (!folk) return; for (const id of folk.shown.keys()) P.actors.drop(`npc:${id}`); folk.life.dispose?.(); folk = null; }
  function updateFolk(dt, x, z) {
    const t = towns.find(o => Math.hypot(o.x - x, o.z - z) < FOLK_NEAR);
    if (!t) { dropFolk(); return; }
    if (!folk || folk.town.id !== t.id) { dropFolk(); folk = folkFor(t); if (!folk) return; }
    clockT += dt;
    // C5 (always day for now): the townsfolk's clock runs through the day shifts only (08:00-18:00), then the next day
    // starts at 08:00 again — work, errands, chats and walks, never the evening when everyone goes home
    const run = clockT * D.towns.townsfolk.rate, span = DAY_SPAN[1] - DAY_SPAN[0], day = Math.floor(run / span), minute = DAY_SPAN[0] + (run % span);
    const c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0), dx = x - t.x, dz = z - t.z;
    const local = [dx * c - dz * s, dx * s + dz * c];
    folk.life.update(Math.min(dt, 0.1), { day, minute, focus: local, hero: { x: local[0], z: local[1], r: 0.45 } });
    folk.list.length = 0;
    for (const p of folk.life.people) {
      const id = `folk-${t.id}-${p.npc.id}`;
      let a = folk.shown.get(id);
      if (p.inside) { if (a) { P.actors.drop(`npc:${id}`); folk.shown.delete(id); } continue; }
      if (!a) { a = P.actors.npc({ id, name: p.npc.label || 'Townsfolk', villager: true, body: { kind: 'tabard', job: p.npc.job || 'vagabond', sex: (p.npc.seed >>> 3) % 2 ? 'female' : 'male', age: p.npc.role === 'elder' ? 'old' : 'middle' } }); if (!a) continue; folk.shown.set(id, a); }
      const [wx, wz] = toWorld(t, p.x, p.z);
      // heading: Schedule Kit looks along (sin h, cos h) in the town's frame → the world
      const hx = Math.sin(p.heading), hz = Math.cos(p.heading);
      a.place(wx, ground(wx, wz), wz, Math.atan2(hx * c + hz * s, -hx * s + hz * c));
      // C5: who they are (a first name, what they do) for their plate and Use
      // (worked out once a person: a name and a hash every frame showed in the town's phone frame)
      let who = folk.who.get(id);
      if (!who) { const sex = (p.npc.seed >>> 3) % 2 ? 'female' : 'male', fp = folkPlate(D, p.npc.job, String(p.npc.label || '').replace(/\s*\(.*\)\s*$/, '')); folk.who.set(id, who = { name: personName(D, seed, t.id, p.npc.id, sex), title: fp.title, icon: fp.icon }); }
      folk.list.push({ id, x: wx, z: wz, y: 0, name: who.name, title: who.title, icon: who.icon, act: p.act || 'any', moving: !!p.moving, town: t });
      P.actors.moveClip(a, p.moving ? (p.speedNow || 1.3) : 0);
    }
  }

  // ------------------------------------------------------------------ the dragon and the bounties' elites
  const special = new Map();               // key → { unit id, respawnAt }
  function wakeSpecials(x, z) {
    const now = Date.now();
    const want = [];
    for (const g of dragons) want.push({ key: g.key, monster: g.monster, name: g.name, at: [g.x, g.z], level: g.level, hp: g.hp, dmg: g.dmg, xp: g.xp, scale: g.scale, recolour: g.recolour, kind: 'dragon' });
    for (const t of towns) {
      const B = fw.boards?.[t.id]; if (!B) continue;
      for (const j of jobsOf(t)) if (j.kind === 'elite' && B.taken[j.id] && !B.taken[j.id].done) want.push({ key: j.id, monster: j.monster, name: j.name, at: j.at, level: j.level, hp: D.wilds.elite.hp, dmg: D.wilds.elite.dmg, xp: D.wilds.elite.xp, kind: 'elite', job: j.id, town: t.id });
    }
    for (const w of want) {
      const s = special.get(w.key);
      const d = Math.hypot(w.at[0] - x, w.at[1] - z);
      if (s?.id && P.world.units.has(s.id)) { if (d > T.despawnRadius * 1.5 && !P.world.units.get(s.id).threat?.size) { P.world.units.delete(s.id); s.id = null; } continue; }
      if (d > T.spawnRadius || (s?.respawnAt && now < s.respawnAt)) continue;
      const id = P.spawnSpecial(w);
      if (id) special.set(w.key, { id, spec: w, respawnAt: 0 });
    }
  }
  /** A unit died: was it one of ours? → the spec (and it comes back after the packs' respawn wait). */
  function specialDown(unitId) {
    for (const [k, s] of special) if (s.id === unitId) { s.id = null; s.respawnAt = Date.now() + T.respawnSeconds * 1000; return s.spec; }
    return null;
  }

  // ------------------------------------------------------------------ what is in reach, and the Use button
  let reach = null, litSaid = 0;
  const near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  function findReach(x, z) {
    let best = null, bd = D.towns.useMetres;
    for (const p of posts) { const d = near(p, x, z); if (d < bd) { bd = d; best = { kind: p.kind, post: p, label: p.kind === 'trainer' ? `Talk: ${p.name}` : p.kind === 'board' ? 'Bounty board' : p.kind === 'inn' ? 'Rest at the inn' : p.kind === 'smith' ? 'The smith: forge, sell' : p.kind === 'store' ? 'The general store' : p.kind === 'stable' ? 'The stable' : `Talk: ${p.name}` }; } }
    const n = nearestStone(stones, x, z);
    if (n && n.d < D.wilds.waystones.useMetres && (!best || n.d < bd)) { best = { kind: 'waystone', stone: n.stone, label: fw.lit.includes(n.stone.id) ? 'Waystone' : 'Light the waystone' }; bd = n.d; }
    // F2: feeding, riding, boats, artifacts (js/client/travel.js); riding or sailing, its own word wins
    const tr = P.travel?.reach(x, z, Math.max(bd, 4.5));
    if (tr && (tr.d <= 0 || !best || tr.d < bd)) { best = tr; bd = tr.d; }
    // F3: a dungeon's way in (js/client/dungeon.js)
    const dr = app.dungeons?.reach(x, z);
    if (dr && (!best || dr.d < bd)) { best = dr; bd = dr.d; }
    // C5: a townsperson close by: a word with them (the corner feed)
    if (folk) for (const f of folk.list) { const d = Math.hypot(f.x - x, f.z - z); if (d < D.talk.talkMetres && (!best || d < bd - 0.4)) { best = { kind: 'folk', folk: f, d, label: `Talk: ${f.name}`, run: () => talkFolk(f) }; bd = d; } }
    // C4: a fallen star's stone (js/client/events.js)
    const er = app.events?.reach(x, z);
    if (er && (!best || er.d < bd)) { best = er; bd = er.d; }
    // #362: your own base: its beacon, stations, pens, bed and portal (js/client/base.js)
    const br = app.base?.reach(x, z);
    if (br && (!best || br.d < bd)) best = br;
    return best;
  }

  let talkK = 0;
  function talkFolk(f) {
    const ring = ringAt(D, distanceOf(f.x, f.z, start));
    app.say?.(f.name, f.title, folkLine(D, f.act, talkK++ + f.id.length, { town: f.town.name, ring: ring.name.replace(/^The /, 'the ') }), f.icon);
    const a = folk?.shown.get(f.id); if (a && app.play) app.play.cam.frameTalk?.({ x: f.x, z: f.z }, app.play.hero, 4);
    return true;
  }
  function update(dt) {
    const h = P.hero, x = h.x, z = h.z;
    slowT -= dt;
    const slow = slowT <= 0; if (slow) slowT = 0.2;
    if (slow) showPosts(x, z);
    updateFolk(dt, x, z);
    // waystones: shown near, lit by a touch
    for (const s of stones) { const g = stoneMesh.get(s.id); if (slow) g.visible = near(s, x, z) < STONE_SEEN; if (g.visible) { g.userData.crystal.rotation.y += dt * (fw.lit.includes(s.id) ? 1.2 : 0.2); g.userData.crystal.position.y = 3.95 + (fw.lit.includes(s.id) ? Math.sin(performance.now() / 600) * 0.08 : 0); } }
    const lit = lightNear(stones, fw.lit, x, z, D.wilds.waystones.lightMetres);
    if (lit) { paintStone(lit.id); app.onWaystoneLit?.(lit, fw.lit.length); litSaid = performance.now(); refreshMap(); }
    // a town visited (achievements)
    const t = townAt(towns, x, z, 0);
    if (t && !fw.visited.includes(t.id)) { fw.visited.push(t.id); app.onTownVisited?.(t, fw.visited.length); }
    if (t && t.id !== app.lastTown) { app.lastTown = t.id; app.onTownEntered?.(t); }
    if (!t && app.lastTown) app.lastTown = null;
    if ((wakeT -= dt) <= 0) { wakeT = 0.5; wakeSpecials(x, z); }
    reach = P.S.dead ? null : findReach(x, z);
    app.controls.setUse(reach ? reach.label : null);
  }
  let wakeT = 0, slowT = 0;

  // ------------------------------------------------------------------ the map: layers of our own
  const maps = W.view.maps;
  function refreshMap() { try { maps?.layers?.refresh?.(); } catch { /* the map is optional */ } }
  function jobPins() {
    const out = [];
    for (const t of towns) {
      const B = fw.boards?.[t.id]; if (!B) continue;
      for (const j of jobsOf(t)) if (j.at && B.taken[j.id] && !B.taken[j.id].done) out.push({ id: j.id, x: j.at[0], z: j.at[1], label: j.kind === 'elite' ? j.name : 'Camp', sub: `Level ${j.level}`, card: { title: j.title, lines: [j.text, `From the board in ${t.name}.`] } });
    }
    return out;
  }
  if (maps?.layers?.add) {
    try {
      maps.layers.add({ id: 'fw-towns', label: 'Towns', colour: '#e2b25a', shape: 'hex', group: 'Far Wilds', order: 1, always: true, mini: true, edge: true,
        items: () => towns.map(t => ({ id: t.id, x: t.x, z: t.z, label: t.name, sub: t.start ? 'Home' : `${ringAt(D, distanceOf(t.x, t.z, start)).name}`, card: { title: t.name, lines: ['Three trainers (Combat, Magic, Faith), a smith, an inn and a bounty board.', fw.visited.includes(t.id) ? `You have been here. Your standing: ${rankOf(D, repOf(fw, t.id), t).name}.` : 'Not visited yet.'] } })) });
      maps.layers.add({ id: 'fw-waystones', label: 'Waystones', colour: '#62d8ff', shape: 'diamond', group: 'Far Wilds', order: 2, labelMpp: 7, mini: true,
        items: () => stones.map(s => { const on = fw.lit.includes(s.id); return { id: s.id, x: s.x, z: s.z, label: s.name, sub: on ? 'Lit' : 'Not lit', card: { title: s.name, lines: [on ? 'Lit: you can travel here from any lit waystone.' : 'Not lit yet: touch it once to light it.'], actions: on ? [{ id: 'travel', label: 'Travel here', primary: true }] : [] } }; }),
        onAction: (act, item) => { if (act === 'travel') travel(item.id); } });
      maps.layers.add({ id: 'fw-bounties', label: 'Bounties', colour: '#ff9a5a', shape: 'flag', group: 'Far Wilds', order: 3, always: true, mini: true, items: jobPins });
      maps.layers.add({ id: 'fw-dragon', label: 'Dragons', colour: '#ff5a4a', shape: 'star', group: 'Far Wilds', order: 4, always: true,
        items: () => dragons.map(g => ({ id: g.key, x: g.x, z: g.z, label: g.young ? 'Dragon roost' : g.name.split(',')[0], sub: `Level ${g.level}`, card: { title: g.name, lines: g.young ? [`A young dragon, level ${g.level}. Slay it to open the Dragon Knight class.`, 'It takes to the air and breathes fire down lanes on the ground: step out of them.'] : [`An older dragon, level ${g.level}. Bigger, harder, richer than the young one.`] } })) });
    } catch (e) { console.warn('[farwilds] map layers', e?.message || e); }
  }

  function travel(id) {
    const h = P.hero;
    const why = P.S.dead ? 'Not now.' : inFight() ? 'Not while you are fighting.' : travelRefusal(stones, fw.lit, [h.x, h.z], id, D.wilds.waystones.useMetres);
    if (why) { app.toast(why, 'bad', 2600); return false; }
    const s = stones.find(o => o.id === id);
    app.closeMap?.();
    P.travelTo(s.x + 2.5, s.z + 2.5);
    app.toast(`You step out at ${s.name}.`, '', 2200);
    app.cue('blink');
    app.save?.();
    return true;
  }
  const inFight = () => [...P.world.units.values()].some(u => u.kind === 'monster' && u.alive && u.threat?.has?.('hero'));

  /** Use: whatever is in reach. */
  function use() {
    if (!reach) return false;
    const r = reach;
    if (r.run) { r.run(); return true; }
    if (r.kind === 'waystone') { if (!fw.lit.includes(r.stone.id)) { fw.lit.push(r.stone.id); paintStone(r.stone.id); app.onWaystoneLit?.(r.stone, fw.lit.length); refreshMap(); } app.openWaystone?.(r.stone); return true; }
    const t = towns.find(o => o.id === r.post.town);
    app.openPost?.(r.post, t);
    return true;
  }

  return {
    towns, posts, stones, roost, dragons, plans, update, use, travel, specialDown, refreshMap, jobsOf, STYLES,
    /** F5: Hearthstead planned again at its new tier (the townsfolk come back with their new homes) */
    replan(t) { try { plans.set(t.id, planSettlement(t.preset, STYLES, HK_PRESETS, { seed: townSeed(realm.seed ?? seed, t), quality: 'low', groundAt: () => t.level, tier: tierOf(t), ...(t.look ? { culture: t.look } : {}) })); } catch (e) { console.warn('[farwilds] town plan', t.id, e?.message || e); } dropFolk(); },
    refreshFolk() { dropFolk(); },
    seedOf: t => townSeed(realm.seed ?? seed, t),
    get reach() { return reach; },
    /** C5: the townsfolk in the town you are in (world spots, names, what they do) */
    folkNear(x, z, r) { return folk ? folk.list.filter(f => Math.hypot(f.x - x, f.z - z) < r).map(f => ({ ...f, y: ground(f.x, f.z) })) : []; },
    talkFolk,
    plateOf: p => plateOf(D, seed, p, towns.find(t => t.id === p.town)),
    place() { const h = P.hero; return placeOf({ towns, stones, lit: fw.lit }, h.x, h.z, D.wilds.waystones.useMetres); },
    townOf: id => towns.find(t => t.id === id) || null,
    /** C1: a lit waystone within r m (its light eases the outer rings' troubles) · the town you stand in */
    litStoneNear: (x, z, r) => stones.some(s => fw.lit.includes(s.id) && Math.hypot(s.x - x, s.z - z) < r),
    townHere: (x, z) => townAt(towns, x, z, 0),
    homeTown() { return towns.find(t => t.id === fw.home) || home || null; },
    /** Where a fallen hero gets back up: the inn of the town they last rested in, else Hearthstead's. */
    respawnPoint() {
      const t = towns.find(o => o.id === fw.home) || home;
      const inn = t && posts.find(p => p.town === t.id && p.kind === 'inn');
      return inn ? [inn.x - Math.sin(inn.facing) * 2.5, inn.z - Math.cos(inn.facing) * 2.5] : null;
    },
    async warm() { const g = new THREE.Group(); kit.all.forEach((m, i) => { const s = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); s.position.set(i * 2, 0, 0); g.add(s); }); g.position.set(P.hero.x, -50, P.hero.z); W.ov.scene.add(g); try { await W.ov.warm(g, { hidden: true }); } catch { /* a warm-up only */ } g.removeFromParent(); },
    state() { return { towns: towns.map(t => ({ id: t.id, name: t.name, x: Math.round(t.x), z: Math.round(t.z), preset: t.preset, start: !!t.start })), stones: stones.length, lit: fw.lit.length, reach: reach?.label || null, folk: folk ? folk.life.people.length : 0, roost, specials: [...special.entries()].filter(([, s]) => s.id).map(([k]) => k) }; },
    dispose() { dropFolk(); for (const id of shown.keys()) P.actors.drop(`npc:${id.replace(':', '-')}`); stoneGroup.removeFromParent(); },
  };
}
