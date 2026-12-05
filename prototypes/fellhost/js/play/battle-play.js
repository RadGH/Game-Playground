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
import { tabardGear } from '../sim/gear.js';
import { createArmyRenderer } from '../render/army.js';
import { createFx } from '../render/fx.js';
import { heroCharacter } from '../render/hero-look.js';
import { createSpellLooks } from '../render/spell-looks.js';
import { createAbilityFx } from '../render/ability-fx.js';
import { createBattleSounds } from './battle-sounds.js';
import { planBiome, buildBiome } from '../../../../biomekit/js/kit.js';
import { createDragon } from '../sim/dragon.js';
import { createDragonView } from '../render/dragon-view.js';
import { createNetHero } from './net-hero.js';
import { trackTextureFilter } from '../../../../shared/texfilter.js';   // O9: Settings → Textures, crisp or smooth, live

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
export const LIVERY_ALLY = { faction: 'ashford', team: '#3f8f4a' };    // bot captains online

export async function createBattlePlay(app, { band, partyId = null, terrain = 'meadow', seed = 1, progress = () => {}, dragon: dragonSpec = null, net = null }) {
  const { R, T, renderer, quality } = app;
  const company = app.company;
  const cap = quality === 'phone' ? T.sideCapPhone : T.sideCapDesktop;
  const hs = { ...heroStats(company, T), mount: company.hero.mount !== false };
  // ONLINE (docs/NETCODE.md): the battle is the server's, copied on this page (net.battle.b); your hero is predicted
  // here and sent; other captains' heroes are drawn on the server's clock. Solo: the page runs the battle itself.
  let F, battle, hero, mySlot = null;
  const netEvents = [];
  if (net) {
    const setup = net.battle.setup; battle = net.battle.b; mySlot = net.battle.me;
    const field = {};
    for (const gid of mySlot?.groups || []) { const g = setup.groups[gid]; field[g.troop] = (field[g.troop] || 0) + g.count; }
    const kinds = [], seen = new Set();
    for (const g of setup.groups) { const key = `${g.troop}|${g.livery || ''}`; if (seen.has(key)) continue; seen.add(key); kinds.push({ key, troop: g.troop, side: g.side, livery: g.side === SIDE_FOE ? 'foe' : g.livery === 'bot' ? 'bot' : 'player', count: setup.groups.filter(q => q.troop === g.troop && (q.livery || '') === (g.livery || '')).reduce((a, q) => a + q.count, 0) }); }
    F = { field, kinds, opts: { field: setup.field }, foes: {} };
    for (const g of setup.groups) if (g.side === SIDE_FOE) F.foes[g.troop] = (F.foes[g.troop] || 0) + g.count;
    hero = mySlot ? createNetHero(net, { cls: R.byClass[company.cls], stats: hs, T }) : null;
    net.offBattleEvents = net.onEvents(ev => { for (const e of ev) netEvents.push(e); });
  } else {
    F = fieldBattle({ company, band, troops: R.troops, T, cap, seed, hero: hs });
    battle = createBattle({ ...F.opts, tuning: {} });
    hero = createHero(battle, { cls: R.byClass[company.cls], stats: hs, T, overlay: R.overlay });
  }

  // ------------------------------------------------------------------ scene
  const scene = new THREE.Scene();
  const texKeep = trackTextureFilter(scene);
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
  const kinds = F.kinds.map(k => ({ key: k.key, troop: R.troops[k.troop], faction: k.livery === 'player' ? company.banner : k.livery === 'bot' ? LIVERY_ALLY.faction : LIVERY_FOE.faction, side: k.side, team: k.livery === 'player' ? bannerColor : k.livery === 'bot' ? LIVERY_ALLY.team : LIVERY_FOE.team, capacity: k.count + 8 }));
  // spell looks + their two pooled lights exist BEFORE the shader warm-up, so nothing compiles mid-battle (lessons 29)
  const fx = createFx(scene, camera);
  const spells = createSpellLooks(scene, camera, { quality });
  // every hero ability through the Spell Lab with Oathwild's own recipe looks (F1.2); null = the kit failed, the simple looks stay
  const abil = await createAbilityFx({ THREE, scene, camera, renderer, quality });
  const army = createArmyRenderer({ renderer, scene, camera, kinds, quality });
  await army.prepare((t, p) => progress(t, 0.1 + p * 0.75));
  progress('Your captain mounts up', 0.88);
  const look = await heroCharacter({ cls: R.byClass[company.cls], banner: company.banner, mount: hs.mount, texSize: quality === 'phone' ? 512 : 1024, gear: tabardGear(R.rules, company) });
  scene.add(look.group);
  // F1.7: if the horse ever goes, the captain fights on foot (the sim body too: smaller, running speed, dodge back)
  look.onDismount = () => { hs.mount = false; if (me.def) { me.def.mount = false; me.def.speed = T.heroRunSpeed; me.r = 0.45; } app.toast?.('Your horse is gone. You fight on foot.', 'bad', 2500); };
  // online: the other captains' heroes (their class and banner travel with their company; a bot gets a warrior)
  const others = [];
  if (net) {
    const caps = new Map((net.battle.setup.slots || []).filter(s => s.hero != null).map(s => [s.hero, s]));
    for (const h of battle.heroes || [battle.hero]) {
      if (!h || (hero && h === hero.me)) continue;
      const slot = caps.get(h.g), info = net.battle.setup.heroes[h.g - net.battle.setup.groups.length] || {};
      const oc = R.byClass[info.cls] || R.byClass.warrior;
      const ol = await heroCharacter({ cls: oc, banner: info.banner || (slot?.bot ? LIVERY_ALLY.faction : 'brightwater'), mount: !!h.def.mount, texSize: 512 });
      scene.add(ol.group); others.push({ h, look: ol, name: slot?.name || 'Captain' });
    }
  }
  renderer.compile(scene, camera);
  // a dragon (M2): the boss flies over the field, warns and breathes fire down your formations, lands at half health
  let dragon = null, dragonView = null, volley = 0;
  if (dragonSpec) {
    progress(`${dragonSpec.name} stirs`, 0.94);
    dragonView = await createDragonView(scene, fx);
    dragon = createDragon(battle, { seed: seed + 11, x: 0, z: 150, hp: dragonSpec.hp, name: dragonSpec.name });
  }
  progress('Ready', 1);
  // bows, arrows landing, spell cues: pooled and throttled so 100 archers never blast (F1.5)
  const snd = createBattleSounds(app, camera);

  // ------------------------------------------------------------------ the loop
  const input = { fwd: 0, strafe: 0, attack: false, cast: null, dodge: false, camYaw: 0, camPitch: 0.32, zoom: 1, aim: null, look: 0 };
  let acc = 0, ended = false, endAt = 0, endCb = null, who = 'all', shake = 0, slowmo = 0;
  const me = hero ? hero.me : battle.hero;
  let px = me.x, pz = me.z, drawX = me.x, drawZ = me.z;
  const frames = [];
  const markers = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);
  function marker(x, z, r = 4, color = '#ffd27a', life = 1.2) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.set(x, 0.12, z); m.scale.setScalar(r); scene.add(m); markers.push({ m, age: 0, life, r });
  }
  const roleOf = g => { const t = g.def; return t.range ? 'bows' : (t.mount || t.speed > 6.5) ? 'riders' : 'foot'; };
  const myGroups = mySlot ? new Set(mySlot.groups) : null;
  const mine = () => battle.groups.filter(g => g.side === SIDE_PLAYER && !g.hero && (!myGroups || myGroups.has(g.id)) && (who === 'all' || roleOf(g) === who) && g.members.some(i => battle.soldiers[i].alive && !battle.soldiers[i].fled));
  const give = (gid, what, at) => (net ? net.sendOrder(gid, what, at || {}) : battle.order(gid, what, at || {}));
  function centreOf(g) { let x = 0, z = 0, n = 0; for (const i of g.members) { const s = battle.soldiers[i]; if (s.alive && !s.fled) { x += s.x; z += s.z; n++; } } return n ? { x: x / n, z: z / n } : { x: g.x, z: g.z }; }
  /** An order: obeyed at once, answered with a ring where they go and a sound (genres: RTS staples). */
  function order(what) {
    const gs = mine(); if (!gs.length) return 0;
    const yaw = me.yaw, fx2 = Math.sin(yaw), fz2 = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    if (what === 'line') {
      // side by side across the hero's facing, 10 m ahead of the hero, archers a step behind
      const widths = gs.map(g => Math.max(6, Math.ceil(g.members.filter(i => battle.soldiers[i].alive).length / 3) * (g.def.spacing || (g.def.mount ? 2.4 : 1.25)) + 3));
      let off = -widths.reduce((a, b) => a + b, 0) / 2;
      gs.forEach((g, k) => { const s = off + widths[k] / 2, back = g.def.range ? -9 : 0; const x = me.x + fx2 * (10 + back) + rx * s, z = me.z + fz2 * (10 + back) + rz * s; give(g.id, 'line', { x, z, facing: yaw }); marker(x, z, Math.min(14, widths[k] / 2)); off += widths[k]; });
    } else if (what === 'hold') {
      for (const g of gs) { const c = centreOf(g); give(g.id, 'hold', { x: c.x, z: c.z, facing: g.facing }); marker(c.x, c.z, 5); }
    } else {
      for (const g of gs) give(g.id, what);
      if (what === 'follow') marker(me.x - fx2 * 7, me.z - fz2 * 7, 6, '#9be29b');
      else { const c = foeCentre(); marker(c.x, c.z, 10, '#e7776b'); }
    }
    app.sound('hvf.horn');
    return gs.length;
  }
  function foeCentre() { let x = 0, z = 0, n = 0; for (const s of battle.soldiers) if (s.side === SIDE_FOE && s.alive && !s.fled) { x += s.x; z += s.z; n++; } return n ? { x: x / n, z: z / n } : { x: 0, z: 0 }; }
  function setWho(id) { who = id; }

  const cls = R.byClass[company.cls];
  const abDmg = slot => { const a = cls.abilities[slot]; return a ? a.mult * a.repeats * hs.power : 0; };
  /** Can the hero's spell reach the dragon? Close enough on the ground, or low enough over the field. */
  function reachDragon(range, x = me.x, z = me.z) { return dragon && dragon.state !== 'dead' && dragon.y < 18 && Math.hypot(dragon.x - x, dragon.z - z) <= range + 6; }
  /** The hero's areas hurt the dragon too when its body is inside them (it is big: 5 m of slack). */
  function hitDragon(l, slot) {
    if (!dragon || dragon.state === 'dead') return;
    const dmg = slot != null ? abDmg(slot) : T.basicMult * hs.power;
    if (l.k === 'chain') { if (reachDragon(cls.abilities[slot]?.range || 22)) { dragon.hurt(dmg, 'lightning'); fx.chain({ x: me.x, z: me.z }, [{ a: [me.x, me.z], b: [dragon.x, dragon.z], gen: 0 }]); } return; }
    if (dragon.y > 16) return;
    const dx = dragon.x - l.x, dz = dragon.z - l.z, d = Math.hypot(dx, dz);
    let inside = false;
    if (l.shape === 'ring') inside = d <= l.radius + 5;
    else if (l.shape === 'arc') inside = d <= l.reach + 5;
    else if (l.shape === 'line') { const fx2 = Math.sin(l.yaw), fz2 = Math.cos(l.yaw), along = dx * fx2 + dz * fz2, aside = Math.abs(dx * fz2 - dz * fx2); inside = along > -2 && along < l.length + 5 && aside < l.width / 2 + 5; }
    else if (l.k === 'swing') inside = d <= T.basicReach + 6;
    if (inside) dragon.hurt(dmg * (l.k === 'impact' && cls.abilities[slot]?.repeats > 1 ? 1 / cls.abilities[slot].repeats : 1), l.element || 'melee');
  }
  let lastSlot = null, lastId = null;
  let actPending = null;
  /** Camera-relative movement: W = away from the camera (the way you look). */
  function moveInput() {
    const cy = input.camYaw, fwdX = Math.sin(cy), fwdZ = Math.cos(cy), rX = -Math.cos(cy), rZ = Math.sin(cy);
    const mx = fwdX * input.fwd + rX * input.strafe, mz = fwdZ * input.fwd + rZ * input.strafe;
    const yawWanted = input.attack || input.cast != null ? input.camYaw : null;
    return { mx, mz, yaw: yawWanted ?? (Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : null) };
  }
  function stepOnce() {
    const yawWanted = input.attack || input.cast != null ? input.camYaw : null;
    const { mx, mz } = moveInput();
    px = me.x; pz = me.z;
    if (dragon && input.cast != null && dragon.state !== 'dead') { const a = cls.abilities[input.cast]; if (a && (a.kind === 'chain' || a.kind === 'bolt' || a.kind === 'ground') && reachDragon(a.range || 24)) input.aim = { x: dragon.x, z: dragon.z }; }
    hero.step({ mx, mz, yaw: yawWanted ?? (Math.hypot(mx, mz) > 0.1 ? Math.atan2(mx, mz) : null), attack: input.attack, cast: input.cast, dodge: input.dodge, aim: input.aim });
    input.cast = null; input.dodge = false;
    battle.step();
    if (dragon) {
      dragon.step();
      // your archers loose at it once a second when it is in reach (most glance off while it flies)
      if ((volley += STEP) >= 1) { volley = 0; for (const s of battle.soldiers) if (s.alive && !s.fled && s.side === SIDE_PLAYER && s.def.range && dragon.inBowRange(s.x, s.z, s.def.range)) dragon.hurt(s.def.atk, 'arrow'); }
    }
  }
  function handleLooks() {
    for (const e of net ? netEvents.splice(0, netEvents.length) : battle.drain()) {
      if (e.k === 'heroSnap') { net.battle.onSnap?.(e.x, e.z); continue; }
      if (net && e.k === 'chain' && e.list) { fx.chain(e.from || { x: e.list[0].a[0], z: e.list[0].a[1] }, e.list, e.stagger || 0.06); app.sound('spell.lightning.impact'); }
      fx.event(e, battle);
      snd.event(e, battle);
      if (e.k === 'hit' && e.i === me.i) { look.act('hit'); shake = Math.max(shake, 0.35); app.hudFlash?.('hurt'); }
      if (e.k === 'die' && e.i === me.i) { look.act('die'); app.toast('You are down. Your company fights on.', 'bad', 4000); }
      if (e.k === 'rout') { const g = battle.groups[e.g]; app.toast(g.side === SIDE_FOE ? `${R.troops[g.troop]?.name || 'Foes'} break and run` : `Your ${(R.troops[g.troop]?.name || 'troops').toLowerCase()} break and run`, g.side === SIDE_FOE ? 'good' : 'bad'); }
    }
    for (const l of hero ? hero.drain() : []) {
      if (l.k === 'swing') { hitDragon(l, null); look.act('attack'); if (l.hits) { app.sound('melee.hit'); shake = Math.max(shake, 0.18); } else app.sound('melee.swing'); }
      else if (l.k === 'cast') {
        // the cast animation (a real Tabard clip per ability; upper body only in the saddle) + the Spell Lab wind-up at the
        // hands, then Oathwild's own cast cue when the spell is released (F1.2)
        lastSlot = l.slot; lastId = l.id; look.act('cast', { id: l.id, kind: l.kind, wind: l.wind });
        const cue = abil?.sounds(l.id);
        app.sound(cue?.windup || 'cast.start'); snd.later(Math.max(0, l.wind || 0), cue?.cast || `spell.${l.element}.launch`);
        spells.cast(l, me); abil?.cast(l, look);
      }
      else if (l.k === 'chain') { hitDragon(l, lastSlot); fx.chain({ x: l.from.x, z: l.from.z }, l.arcs, l.stagger); spells.chain(l); abil?.chain(l, look); snd.chain(l); shake = Math.max(shake, 0.45); slowmo = 0.055; }
      else if (l.k === 'impact') { hitDragon(l, lastSlot); spells.impact(l); abil?.impact(l); const cue = abil?.sounds(lastId); if (!l.linger || l.explode) app.sound(l.explode && !cue ? 'explosion.small' : cue?.impact || `spell.${l.element}.impact`); shake = Math.max(shake, l.explode || l.shape === 'ring' ? 0.4 : 0.28); if (l.hits >= 6) slowmo = 0.055; }
      else if (l.k === 'shot') {
        if (l.basic && reachDragon(T.basicRange)) { dragon.hurt((T.basicShotMult ?? T.basicMult * 0.8) * hs.power, 'spell'); }
        spells.shot(l); abil?.shot(l, look);
        if (!l.basic) app.sound(abil?.sounds(lastId)?.travel || `spell.${l.element}.travel`);
        else { look.act('attack'); snd.heroShot(l, l.element === 'physical'); }     // a bow twangs; a staff / wand zaps (F1.5)
      }
      else if (l.k === 'mark') { spells.mark(l); abil?.mark(l); }
      else if (l.k === 'heal') { spells.heal(l); abil?.heal(l, look); app.sound('heal'); }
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
    if (net) {
      // online: the server's clock steps the battle (it never pauses for a menu); your hero moves now
      net.update(dtRaw);
      if (hero) { const m = moveInput(); hero.step({ ...m, attack: !app.paused && input.attack, cast: app.paused ? null : input.cast, dodge: !app.paused && input.dodge, aim: input.aim }, dt); input.cast = null; input.dodge = false; }
      handleLooks();
    } else if (!app.paused) {
      acc += dt;
      let steps = 0; while (acc >= STEP && steps < 4) { stepOnce(); acc -= STEP; steps++; }
      if (steps === 4) acc = 0;
      handleLooks();
    }
    const alpha = net ? net.battle?.alpha ?? 1 : acc / STEP;
    // the drawn hero (between the last two steps), and the camera follows the DRAWN hero (lessons 28, 51)
    if (net && hero) { const p = hero.pos; drawX = p.x; drawZ = p.z; } else { drawX = px + (me.x - px) * alpha; drawZ = pz + (me.z - pz) * alpha; }
    if (posed) { drawX = posed.x; drawZ = posed.z; input.camYaw = posed.camYaw; input.camPitch = posed.camPitch ?? input.camPitch; }
    look.group.position.set(drawX, 0, drawZ); look.group.visible = !posed?.hideHero;
    for (const o of others) { const p = net.battle?.heroPose(o.h.g) || o.h; o.look.group.position.set(p.x, 0, p.z); let oy = (p.yaw ?? o.h.yaw) - o.look.group.rotation.y; oy = Math.atan2(Math.sin(oy), Math.cos(oy)); o.look.group.rotation.y += oy * Math.min(1, dt * 10); o.look.setMoving(Math.hypot(o.h.vx || 0, o.h.vz || 0)); o.look.update(dt); }
    let dy = (net && hero ? hero.pos.yaw : me.yaw) - look.group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); look.group.rotation.y += dy * Math.min(1, dt * 14);
    look.setMoving(net && hero ? Math.hypot(hero.pos.vx, hero.pos.vz) : Math.hypot(me.vx || 0, me.vz || 0));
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
    if (dragon) {
      const dev = dragon.drain();
      dragonView.update(dragon, dt, dev);
      for (const e of dev) {
        if (e.k === 'warn') { app.toast(`${dragon.name} turns to breathe fire. Get clear of the mark!`, 'bad', 2200); app.sound('dragon.roar'); }
        else if (e.k === 'breath') { app.sound('fire.whoosh'); shake = Math.max(shake, 0.5); }
        else if (e.k === 'land') { app.toast(`${dragon.name} lands. Strike now!`, 'good', 2600); app.sound('quake.rumble'); shake = Math.max(shake, 0.6); }
        else if (e.k === 'roar') app.sound('dragon.roar');
        else if (e.k === 'swipe') { app.sound('blade.whirl'); shake = Math.max(shake, 0.3); }
        else if (e.k === 'dragon-down') { app.toast(`${dragon.name} falls!`, 'good', 4000); app.sound('explosion.large'); shake = 0.8; slowmo = 0.3; }
      }
    }
    fx.update(dt); spells.update(dt); abil?.update(app.paused && !net ? 0 : dt); snd.update(dtRaw);
    // F1.7: the horse is gone (or never drew): the rider gets down instead of sitting on air
    if (look.horse && !look.horseOk()) look.dismount();
    for (let k = markers.length - 1; k >= 0; k--) { const m = markers[k]; m.age += dt; const f = m.age / m.life; m.m.material.opacity = 0.9 * (1 - f); m.m.scale.setScalar(m.r * (0.85 + 0.15 * f)); if (f >= 1) { scene.remove(m.m); m.m.material.dispose(); markers.splice(k, 1); } }
    texKeep.tick();
    renderer.render(scene, camera);
    frames.push({ dt: dtRaw * 1000, cpu: performance.now() - c0 }); if (frames.length > 1200) frames.splice(0, 600);
    // the end
    if (!ended && !net) {
      const res = battle.result();
      const dragonUp = dragon && dragon.state !== 'dead';
      if (res && res.winner === SIDE_PLAYER && dragonUp) { /* the brood is beaten; the dragon is not: fight on */ }
      else if (res || (dragon && !dragonUp && !battle.soldiers.some(s => s.side === SIDE_FOE && s.alive && !s.fled))) { const won = res ? res.winner === SIDE_PLAYER : true; ended = true; endAt = performance.now(); setTimeout(() => finish(won, false), 1800); }
    }
  }
  function finish(won, retreated) {
    if (endCb == null) return;
    const cb = endCb; endCb = null;
    cb({ won, retreated, battle, tally: tally(battle, F.field), F, partyId, band, dragon: dragon ? { name: dragon.name, down: dragon.state === 'dead', hp: dragon.hp, max: dragon.max } : null });
  }
  function leave() { ended = true; finish(false, true); }

  function stats() {
    const f = frames.slice(-600); if (!f.length) return null;
    const dts = f.map(x => x.dt).sort((a, b) => a - b), cpus = f.map(x => x.cpu).sort((a, b) => a - b);
    const avg = a => a.reduce((p, q) => p + q, 0) / a.length, pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    const s = army.stats();
    return { fps: 1000 / avg(dts), frameMs: avg(dts), p95Ms: pct(dts, 0.95), cpuMs: avg(cpus), cpuP95: pct(cpus, 0.95), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, near: s.near, mid: s.mid, far: s.far };
  }
  // ---- checks (tools/check-tiers.mjs, F1.3): stand the camera anywhere; measure how much of the screen an army covers
  let posed = null;
  function pose(p) { posed = p ? { ...p } : null; camReady = false; }
  /** The army alone, drawn on black: the share of covered pixels as drawn now, and with every soldier forced into the
   *  solid mid tier. ratio ≈ 1 = the tier hand-over draws soldiers as solid as the baked ones (no see-through band). */
  function armyCoverage({ side = null } = {}) {
    const W = 320, H = Math.round(320 * camera.aspect ** -1), rt = new THREE.WebGLRenderTarget(W, H);
    const off = []; for (const o of scene.children) if (o !== army.root && o.visible) { off.push(o); o.visible = false; }
    const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
    const buf = new Uint8Array(W * H * 4), prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearAlpha();
    const count = () => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); let n = 0; for (let k = 3; k < buf.length; k += 4) if (buf[k] > 0) n++; return n / (W * H); };
    army.setOnlySide(side);
    army.update(battle, 1, 0);
    const drawn = count();
    army.setForce('mid'); army.update(battle, 1, 0);
    const mid = count();
    army.setForce(null); army.update(battle, 1, 0); army.setOnlySide(null);
    renderer.setRenderTarget(prevRT); renderer.setClearColor(scene.background || 0x000000, prevClear);
    for (const o of off) o.visible = true; scene.background = bg; scene.fog = fog; rt.dispose();
    const st = army.stats();
    return { drawn: Math.round(drawn * 1e4) / 1e4, mid: Math.round(mid * 1e4) / 1e4, ratio: mid ? Math.round(drawn / mid * 1000) / 1000 : 1, near: st.near, midN: st.mid, far: st.far, blend: st.blend };
  }
  function resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function dispose() {
    scene.traverse(o => { if (o.geometry) o.geometry.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose?.(); } });
    look.dispose?.(); dragonView?.dispose(); for (const o of others) o.look.dispose?.(); net?.offBattleEvents?.();
  }
  return {
    battle, hero, F, input, order, net, pose, armyCoverage, look, abil, army, get dragon() { return dragon; }, setWho, get who() { return who; }, frame, resize, dispose, leave, stats, scene, camera,
    onEnd(fn) { endCb = fn; },
    resetFrames() { frames.length = 0; },
    state() {
      const h = hero ? hero.state() : { x: 0, z: 0, yaw: 0, hp: 1, max: 1, alive: true, mana: 0, maxMana: 1, cds: [0, 0, 0], maxCds: [1, 1, 1], costs: [0, 0, 0], basicCd: 0, dodgeCd: 0, casting: 0, watching: true };
      let mine2 = 0, foes = 0; for (const s of battle.soldiers) { if (s.hero || !s.alive || s.fled) continue; if (s.side === SIDE_PLAYER) mine2++; else foes++; }
      return { hero: h, yours: mine2, foes, soldiers: battle.soldiers.length, time: battle.time, ended, who, frames: stats(), dragon: dragon ? { name: dragon.name, state: dragon.state, hp: Math.round(dragon.hp), max: dragon.max, x: Math.round(dragon.x), y: Math.round(dragon.y), z: Math.round(dragon.z) } : null };
    },
  };
}
