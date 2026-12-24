// Deepmark — one descent: a generated dungeon, the hero, the monsters and the world sim, drawn from above.
// The sim is Oathwild's own (js/rules/combat.js: createWorld / addPlayer / spawnMonster / step), run here in the page
// at its 20 Hz step (single player in round 0; co-op later moves the same calls onto Oathwild's server code). Walls are
// the Dungeon Kit grid through Oathwild's walk (js/world/dungeon/walk.js: settle every body that moved, like the
// server does); monsters see and path round walls through Oathwild's dungeonAI. Bodies, spells and hits are drawn by
// Oathwild's own render modules (actors, fx, spell-look, moves, swings) fed with the sim's events; the dungeon by
// Oathwild's dungeon view with the kit's cutaway walls (roof off) and Deepmark's see-through circle.
//
//   const P = await startDescent(app, { char, zone, n, seed, progress })
//   P.frame(dt)   P.input   P.state()   P.dispose()
import { stepGates, applyGate, barred, GATE_WORDS } from '../rules/gates.js';
import * as THREE from 'three';
import { createWorld, addPlayer, step as simStep, refreshPlayer, respawnPlayer } from '../../../oathwild/js/rules/combat.js';
import { castRow, barFor } from '../../../oathwild/js/rules/classes.js';
import { spellRow, targetKind } from '../../../oathwild/js/rules/spells.js';
import { sheetOf } from '../../../oathwild/js/rules/sheet.js';
import { telegraphFill } from '../../../oathwild/js/rules/telegraphs.js';
import { createDungeonView } from '../../../oathwild/js/client/render/dungeon-draw.js';
import { createActors } from '../../../oathwild/js/client/render/actors.js';
import { createFx } from '../../../oathwild/js/client/render/fx.js';
import { createSpellLook } from '../../../oathwild/js/client/render/spell-look.js';
import { createMoves } from '../../../oathwild/js/client/render/moves.js';
import { createSwings } from '../../../oathwild/js/client/render/swings.js';
import { simDungeon, populateDungeon, placeAdds } from '../rules/sim-place.js';
import { rollDrops } from '../rules/loot.js';
import { gainXp } from '../rules/hero.js';
import { autoSpend, skillName } from '../rules/ranks.js';
import { createTopCamera, seeThrough, SEE } from './camera.js';
import { createDrops } from './drops.js';
import { createFoeLook } from './foes.js';
import { createBossFight } from './bossfight.js';
import { createRemote } from './netplay.js';
import { bossLoot, fightOf } from '../rules/bosses.js';
import { noteSlain } from '../rules/zones.js';
import { recolourOf, recolourBody } from './recolour.js';
import { wantsItem, wantsCaptive, noteFound, noteFreed } from '../rules/quests.js';
import { createDeepRun, spawnGuardian, addSpawner, deepDrops, deepReward, noteDepth, crownOf } from '../rules/deep.js';

const STEP = 0.05;                     // Oathwild's sim step (js/net/protocol.js STEP: 20 a second)
const HERO = 'hero';
const lerpAngle = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
const POOL_COLOUR = { poison: ['#a6e85a', '#2c5a0e'], shadow: ['#c08ae8', '#3a1660'], nature: ['#9ce07a', '#245a1a'], ice: ['#9adfff', '#1a4a7a'], fire: ['#ffa050', '#7a2a08'] };

let purposesP = null;
const purposes = () => purposesP ??= fetch(new URL('../../../../dungeonkit/data/purposes.json', import.meta.url)).then(r => r.json());

/** The render pieces made once per page (Oathwild's: one body per actor, the spell kit's pooled effects). */
async function renderKit(app) {
  if (app.rk) return app.rk;
  const view = app.view, rules = app.rules;
  const heightAt = (x, z) => app.walk ? app.walk.y(x, z) : 0;
  const actors = createActors(view, { rules, art: app.art, quality: app.quality, maxTabards: app.quality === 'low' ? 10 : 16 });   // (round D2: Millbridge's people all keep a body: hero + 3 named + the townsfolk)
  const fx = await createFx(view, { heightAt, quality: app.quality });
  fx.looks = rules.data.casters?.look || {};
  const moves = createMoves(actors);
  app.rk = { actors, fx, moves, heightAt };
  return app.rk;
}

/**
 * A dungeon as a place (round 0's descent): the generated cellar (Dungeon Kit → Oathwild's kit grid as the walk), its
 * view with the cutaway walls, monsters by planSpawns, the scout at the door.
 */
async function dungeonPlace(app, { char, zone = 'mill-fields', n = 0, seed = 1, depth = null, progress = () => {} }) {
  const { D, view, T } = app;
  // the plan, the walk, the way in: js/rules/sim-place.js (the co-op room server builds the same one from the same seed)
  const S0 = simDungeon(D, await purposes(), { zone, n, seed, depth });
  const { made, row, Z, Dg, walk } = S0;
  progress(depth ? `Lighting a lamp at depth ${depth}` : { barrow: 'Opening the barrow', caverns: 'Finding the way into the caves', rootcaves: 'Finding the way into the caves', mirehold: 'Draining the drowned hold', cragdeep: 'Lighting the old galleries', brokenkeep: 'Climbing down under the keep', sunkenchapel: 'Wading into the sunken chapel', rothollow: 'Crawling under the roots', drownedabbey: 'Going down into the drowned abbey', saltcaves: "Wading into the wreckers' caves", wyrmdeep: 'Going down under the cathedral', dusttombs: 'Opening the tombs', rimehalls: 'Climbing down into the ice', glassvault: 'Going down into the vault', stoneroot: 'Climbing down under the stone roots', crownfire: 'Going down under the burned hall' }[row.template] || 'Digging the cellars', 0.15);   // (round D8: a depth says its number)
  app.walk = walk;
  const W = { dungeon: Dg };
  progress('Lighting the torches', 0.35);
  await renderKit(app);
  // the dungeon, seen from above
  const dv = createDungeonView(view, { W, quality: app.quality === 'low' ? 'low' : 'medium', roof: false });
  view.afterWeather = () => dv.afterWeather();
  await dv.ready();
  // the upper half of every wall (the kit's cutaway keeps 3.2 m) is left out of the picture: low walls, like the classic view
  dv.root.traverse(o => { if (o.userData?.kind === 'upper') o.layers.set(1); });
  seeThrough(dv.root);
  // a top-down dungeon needs to be seen further than Oathwild's indoor fog
  const fogKeep = () => { view.scene.fog.near = 34; view.scene.fog.far = 95; };
  fogKeep();
  const baseAfter = view.afterWeather;
  // a template's own air (round D4: the barrow's grey-green over Oathwild's cold blue cellar light)
  const air = made.brief.air;
  view.afterWeather = () => { baseAfter(); fogKeep(); if (air) { if (air.fog) { view.scene.fog.color.set(air.fog); if (view.scene.background?.isColor) view.scene.background.set(air.fog); } if (air.fill) view.hemi.color.set(air.fill); if (air.fillGround) view.hemi.groundColor.set(air.fillGround); } view.hemi.intensity *= T.lookFill; view.renderer.toneMappingExposure = app.phone ? T.lookExposurePhone : T.lookExposure; };
  progress('Waking the monsters', 0.6);
  const main = S0.main, sees = S0.sees, deep = S0.deep;
  // the scout at the door (the talk window, with both portraits)
  // a captive a quest asks you to free (round D5, data/quests.json `free`): bound beside the strongest pack below the
  // first floor (never by the boss), freed by walking up to her (E / a tap)
  function captiveOf() {
    const want = !deep && app.TOWN ? wantsCaptive(D, app.TOWN, char, zone) : null; if (!want) return [];
    const packs = Dg.encounters.packs.filter(p => p.kind !== 'boss' && p.home);
    const pk = packs.sort((a, b) => (b.members?.[0]?.level || 0) - (a.members?.[0]?.level || 0) || b.home[0] - a.home[0])[0];
    if (!pk) return [];
    const st = walk.standAt(pk.home[0] + 2.4, pk.home[1] + 1.2), C = want.captive;
    return [{ id: C.id, name: C.name, job: 'captive', captive: want.quest.id, words: C.words, x: st.x, z: st.z, face: 0, body: { kind: 'tabard', ...C.body } }];
  }
  const scoutAt = walk.standAt(main.at[0] + Math.sin(main.facing || 0) * 3 + Math.cos(main.facing || 0) * 2.5, main.at[1] + Math.cos(main.facing || 0) * 3 - Math.sin(main.facing || 0) * 2.5);
  return {
    kind: 'dungeon', name: made.plan.name, zone: Z, owner: deep ? null : zone, template: row.template, seed: made.seed, plan: made.plan, brief: made.brief, D: Dg, deep, mods: S0.mods,
    walk, sees, safe: false, start: { x: S0.arrive.x, z: S0.arrive.z }, sim: S0,
    towards: S0.towards,
    // (a depth of the Endless Deep has nobody at its door: the scout knows the cellars and the act's dungeons, not the deep)
    npcs: deep ? [] : [{ id: 'scout', talk: 'scout', name: 'Tess the scout', x: scoutAt.x, z: scoutAt.z, face: (main.facing || 0) + Math.PI, body: { kind: 'tabard', job: 'hunter', sex: 'female', age: 'middle', outfit: 'leather' } }, ...captiveOf()],
    /** Who stands where (js/rules/spawns.js): nobody at the way in or in sight of it, elites never far over a new hero in
     *  the first zone, packScale shares; the sim does not run until the loading screen is gone (begin()). */
    populate(world, { party = 1 } = {}) { return populateDungeon(world, D, S0, { heroLevel: char.level || 1, party }); },
    // (round D16) levers, bars and hidden doors are worked by walking up to them (js/rules/gates.js): alone the page
    // steps them, in a party the room does and says so (gateNet). `gateSeen`: the hero has stood before the shut gate.
    gates: { seen: false },
    barred() { const b = barred(Dg); return b ? { ...b, seen: this.gates.seen } : null; },
    gateOpened(ev) { app.cue(ev.k === 'secret' ? 'waystone.found' : 'quest.done', { gain: 0.6 }); app.toast(GATE_WORDS[ev.k] || GATE_WORDS.lever, 'good', 4200); },
    gateNet(ev) { if (applyGate(Dg, ev)) this.gateOpened(ev); },
    update(dt, me, more) {
      dv.update(dt, me ? { x: me.x, z: me.z } : null);
      if (!me) return;
      if (!more?.remote) for (const ev of stepGates(Dg, [me])) this.gateOpened(ev);
      if (!this.gates.seen) { const b = barred(Dg); if (b && Math.hypot(me.x - b.gate.x, me.z - b.gate.z) < 11) this.gates.seen = true; }
    },
    dispose() { dv.dispose(); dv.root.removeFromParent(); view.afterWeather = null; app.walk = null; },
  };
}

export async function startDescent(app, opts) {
  const place = await dungeonPlace(app, opts);
  return startPlace(app, { char: opts.char, place, progress: opts.progress || (() => {}) });
}

/**
 * One place with the hero in it — a dungeon or a town (round D2). The place gives the ground (walk: y, walkable, settle,
 * standAt), sight and paths (sees, towards), where the hero starts, its people (npcs: talk to them), its monsters
 * (populate) and its spots (a cellar door: walk up and use it); everything else — the sim, the hero's input, the bodies,
 * the spells, loot, the camera — is the same code everywhere.
 */
export async function startPlace(app, { char, place, progress = () => {} }) {
  const { rules, D, view, T } = app;
  const walk = place.walk;
  app.walk = walk;
  const heightAt = (x, z) => walk.y(x, z);
  const rk = await renderKit(app);
  const { actors, fx, moves } = rk;
  // co-op (round D6): in a party the room server runs the place; the page keeps a mirror of its world (js/client/netplay.js)
  // in the same shape, so everything below draws, aims and targets the same way solo and online
  const NET = app.netPlace || null;
  const remote = NET ? createRemote({ net: NET.net, walk, place: NET.msg, rules, char }) : null;
  if (NET?.msg.gates && place.sim?.Dg) for (const ev of NET.msg.gates) applyGate(place.sim.Dg, ev);   // (round D16: what the party opened before this page came in)
  if (remote) await remote.first();
  const world = remote ? remote.world : createWorld(rules, { seed: ((place.seed || 1) * 7919) >>> 0 });
  if (place.safe && !remote) world.walkable = (x, z) => walk.walkable(x, z);
  const start = remote?.hero ? [remote.hero.x, remote.hero.z] : [place.start.x, place.start.z];
  char.id = HERO;
  const hero = remote ? remote.hero : addPlayer(world, char, { at: start, shrine: start });
  if (place.start.facing != null) hero.facing = place.start.facing;
  // the flask (round D2): the sips it held when you last stood somewhere
  if (!remote && hero.potion && char.dm?.trip?.flask != null) hero.potion.left = Math.max(0, Math.min(hero.potion.max, char.dm.trip.flask));
  if (remote) place.named = remote.named;
  const { bossId = null, monsters = 0 } = remote ? { bossId: NET.msg.bossId || null, monsters: [...world.units.values()].filter(u => u.kind === 'monster').length } : place.populate?.(world, hero) || {};
  // a designed boss fight (round D5: phases, adds, the boss bar) when the boss has one (data/bosses.json) — in a party the
  // room server runs it and sends its moments (main.js → bossLook)
  let fight = bossId && !remote ? createBossFight({ app, world, rules, D, walk, bossId, hero, scale: D.world.packScale.normal, spawnAdd: placeAdds(world, D, place.sim?.Z, D.world.packScale.normal) }) : null;
  // a depth of the Endless Deep (round D8, js/rules/deep.js): kills fill the bar, then its guardian rises by the hero; in a
  // party the room runs the same run and sends its moments (deepNet)
  const deepRun = place.deep && !remote ? createDeepRun({ D, world, S: place.sim, heroes: () => [hero],
    spawn: near => spawnGuardian(world, D, place.sim, { x: near.x, z: near.z, facing: near.facing }, { seed: place.seed }) }) : null;
  /** Arrival grace: nobody notices the hero, and nothing lands on him, for spawnSafety.graceSeconds (the server's in a party). */
  let graceUntil = -1;
  function grace() {
    if (remote) return;
    graceUntil = world.t + D.world.spawnSafety.graceSeconds;
    hero.safeUntil = Math.max(hero.safeUntil || 0, graceUntil);
    for (const u of world.units.values()) if (u.kind === 'monster') { if (u.dmAggro == null) u.dmAggro = u.aggroRange; u.aggroRange = 0; }
  }
  function graceTick() {
    if (graceUntil < 0 || world.t < graceUntil) return;
    graceUntil = -1;
    for (const u of world.units.values()) if (u.kind === 'monster' && u.dmAggro != null) { u.aggroRange = u.dmAggro; u.dmAggro = null; }
  }
  const npcs = place.npcs || [];
  for (const n of npcs) actors.npc(n);
  const npc = npcs[0] || null;

  // ------------------------------------------------------------------ what is drawn
  const S = {
    units: new Map(), target: null, hover: null, cooldowns: {}, dead: null, alpha: 0, boss: bossId, bossName: null, killed: 0, monsters,
    plan: place.plan || null, brief: place.brief || null, name: place.name, zone: place.zone, seed: place.seed, cleared: false, dying: new Set(), shown: 0,
    kind: place.kind, safe: !!place.safe, owner: place.owner || null, template: place.template || null,
    // (round D7) the boss's own unit, kept: Oathwild's sim takes a dead monster out of world.units in the step it dies, so
    // by the time its death is read the quest item and the boss's own loot had nowhere to fall (none fell since D5)
    bossUnit: bossId != null ? world.units.get(bossId) || null : null,
    deep: place.deep || null, deepState: deepRun ? deepRun.state() : (NET?.msg.deep || null), deepDone: null,
  };
  const drops = createDrops(view.scene, { art: app.art, heightAt, T });
  const unitOf = id => S.units.get(id) || null;
  const rowOf = (spell, who) => { try { return (who === HERO && castRow(rules, char, spell)) || spellRow(rules, spell, { rank: 1 }); } catch { return null; } };
  const handsOf = id => { const b = actors.get(id)?.body?.bones; return b?.hand_l && b?.hand_r && actors.shown?.(id) !== false ? [b.hand_l, b.hand_r] : null; };
  const swings = fx.swingData ? createSwings({ fx, actors, moves, data: fx.swingData, unitOf, meId: () => HERO }) : null;
  if (swings) actors.swingHook = swings.hook;
  const look = createSpellLook({ fx, actors, moves, heightAt, rowOf, unitOf, handsOf, meId: () => HERO, shakeOn: () => app.settings.shake !== false, swings,
    unitsNear: (at, r) => [...S.units].filter(([, u]) => u.hostile && Math.hypot(u.x - at.x, u.z - at.z) < r).map(([id]) => id) });
  const cam = createTopCamera(view, { tuning: T, phone: app.phone, outdoor: place.kind !== 'dungeon' });
  // a soft warm ring on the floor under the hero (lead review: never lost against the floor from above)
  const ring = heroRing(app.phone ? T.heroRingPhone ?? 1.35 : 1); view.scene.add(ring);
  // every hostile reads against the floor: a light rim on its body, a red ring under it, its shots glowing (foes.js)
  const foes = createFoeLook(view, { T, outdoor: place.kind === 'fields' || place.kind === 'town', outline: place.plan?.air?.outline || null, lift: place.plan?.air?.foeLift ?? null, phone: app.phone });   // (round D4: a wood's dark floor takes a pale outline)
  // (again every half second: a body can swap in a part or a material after it arrived; patched ones are skipped)
  let markT = 0;
  // (round D11) a monster row's own colours on a shared body (recolour.js: Morrowmaw sea-green on the Cinder Wyrm's body) —
  // checked every frame so a body never shows its old colours, then the rim patch on the fresh materials at once
  const recolour = () => { for (const u of S.units.values()) { if (!u.hostile) continue; const a = actors.get(u.id); if (!a?.body || a.dmRecol === a.body) continue; a.dmRecol = a.body; const spec = recolourOf(rules, u.info?.def); if (spec && recolourBody(a.body.group, spec)) foes.mark(a.root || a.body.group); } };
  const markFoes = (dt = 1) => { recolour(); if ((markT -= dt) > 0) return; markT = 0.5; for (const u of S.units.values()) { const a = u.hostile && actors.get(u.id); if (a?.body) { foes.mark(a.root || a.body.group); foes.grow(a, rules.data.monsters.monsters[u.info?.def]?.size); foes.outline(a.body.group, a); } } const me = actors.get('hero'); if (me?.body) foes.heroOutline(me.root || me.body.group, me); };
  cam.snap({ x: start[0], y: heightAt(start[0], start[1]), z: start[1] });

  const gearLook = c => { const o = {}; for (const [s, it] of Object.entries(c.gear || {})) if (it) o[s] = { b: it.baseKey, s: it.subtype || null, r: it.rarity || null, two: !!it.twoHanded, c: it.weaponCategory || null, sh: !!it.isShield }; return o; };
  function infoOf(u) {
    if (u.kind === 'player') return { id: u.id, k: 'player', n: u.name, lv: u.level, side: u.side, mh: u.maxHp, mm: u.maxMp, ms: u.maxStamina, look: char.look, gear: gearLook(char) };
    return { id: u.id, k: u.kind, n: u.name, lv: u.level, side: u.side, mh: u.maxHp, def: u.defId, art: u.art, rank: u.rank || 'normal', ...(u.affixes?.length ? { ax: u.affixes } : {}) };
  }
  function syncUnits(first = false) {
    for (const u of world.units.values()) {
      let s = S.units.get(u.id);
      if (!s) {
        s = { id: u.id, info: remote && u.id !== HERO ? u.info : infoOf(u), x: u.x, z: u.z, y: heightAt(u.x, u.z), ox: u.x, oz: u.z, sx: u.x, sz: u.z, facing: u.facing || 0, hostile: u.side === 'monsters', speed: 0, actedAt: -9, mh: u.maxHp, hp: u.hp, rank: u.rank };
        S.units.set(u.id, s);
        actors.unit(u.id, s.info, { me: u.id === HERO });
      }
      s.ox = first ? u.x : s.sx; s.oz = first ? u.z : s.sz; s.sx = u.x; s.sz = u.z;
      s.hp = u.hp; s.mh = u.maxHp; s.mp = u.mp; s.mm = u.maxMp; s.downed = !!u.downed; s.fl = u.casting || u.channel ? 1 : 0; s.u = u;
    }
    for (const id of [...S.units.keys()]) if (!world.units.has(id)) { S.units.delete(id); actors.drop(id, { corpse: S.dying.has(id) }); S.dying.delete(id); }
  }
  syncUnits(true);
  /** Gear or look changed: the sheet again, the body's worn pieces again (actors.refresh), the portrait again. */
  let charSent = 0, charT = 0;
  function gearChanged() {
    if (remote) {
      // the room's copy of the hero follows (its sheet decides the blows): at most every 0.4 s, the last change always sent
      clearTimeout(charT);
      const send = () => { charSent = performance.now(); NET.net.send({ t: 'char', char }); };
      if (performance.now() - charSent > 400) send(); else charT = setTimeout(send, 420);
    } else refreshPlayer(world, HERO);
    const s = S.units.get(HERO); if (s) { s.info = infoOf(hero); actors.unit(HERO, s.info, { me: true }); }
    app.hud?.gearChanged?.();
  }

  // ------------------------------------------------------------------ marks on the ground (a monster's strong blow) and pools
  const tells = new Map(), pools = new Map(), rings = new Map();
  function tell(e) {
    const u = S.units.get(e.who);
    if (u) { actors.get(e.who)?.windup(e.seconds); u.actedAt = performance.now() / 1000 + e.seconds; }
    if (e.special === false || (!u && !e.tg) || !e.tg) return;
    endTell(e.who);
    const g = e.tg, o = { at: { x: g.at[0], z: g.at[1] }, dir: { x: g.dir[0], z: g.dir[1] }, kind: 'danger', fill: 0 };
    if (g.shape === 'cone') Object.assign(o, { length: g.length, angle: g.angle, radius: g.length });
    else if (g.shape === 'line') Object.assign(o, { length: g.length, width: g.width });
    else if (g.shape === 'ring') Object.assign(o, { radius: g.radius, inner: g.inner });
    else Object.assign(o, { radius: g.radius });
    tells.set(e.who, { h: fx.indicator(g.shape === 'pool' ? 'circle' : g.shape, o), t0: e.at ?? world.t, seconds: e.seconds, fixed: true });
  }
  function endTell(id) { const t = tells.get(id); if (t) { t.h?.stop(); tells.delete(id); } }
  function pool(e) {
    const [c, edge] = POOL_COLOUR[e.element] || ['#ff7a50', '#7a1a08'];
    pools.set(e.id, { h: fx.indicator('circle', { at: { x: e.at[0], z: e.at[1] }, radius: e.radius, color: c, edge, fill: 0 }), t0: e.t0 ?? world.t, tick: e.tick || 1, until: (e.t0 ?? world.t) + (e.seconds || 5) });
  }
  function updateMarks() {
    for (const [id, t] of tells) { const f = telegraphFill(t.t0, t.seconds, world.t); if (f >= 1) { t.h?.flash?.(0.32) ?? t.h?.stop(); tells.delete(id); } else t.h?.set({ fill: f }); }
    for (const [id, p] of pools) { if (world.t >= p.until) { p.h?.stop(); pools.delete(id); } else p.h?.set({ fill: Math.max(0, world.t - p.t0) % p.tick / p.tick }); }
    const R = rules.data.foes?.affixes?.fire?.aura?.radius ?? 2.5;
    for (const [id, u] of S.units) {
      if (!u.info.ax?.includes('fire') || u.downed) continue;
      let h = rings.get(id);
      if (!h) { h = fx.indicator('circle', { at: { x: u.x, z: u.z }, radius: R, color: '#ff8a3a', edge: '#7a2a08', fill: 0.35 }); rings.set(id, h); }
      h?.set({ at: { x: u.x, z: u.z }, fill: 0.3 + 0.1 * Math.sin(performance.now() / 180) });
    }
    for (const [id, h] of rings) if (!S.units.has(id)) { h?.stop(); rings.delete(id); }
  }

  // ------------------------------------------------------------------ the sim's events, drawn
  const later = (s, f) => (s > 0 ? setTimeout(f, s * 1000) : f());
  const posOf = id => { const u = S.units.get(id); return u ? [u.x, u.y ?? heightAt(u.x, u.z), u.z] : null; };
  const sfx = id => app.sfx(id);
  const refusedAt = new Map();
  function onEvent(e) {
    swings?.event(e);
    switch (e.t) {
      case 'hit': {
        const p = posOf(e.to);
        if (p) app.hud.number(p[0], p[1], p[2], `${Math.round(e.amount)}${e.crit ? '!' : ''}`, e.to === HERO ? 'hurt' : e.from === HERO ? (e.crit ? 'crit' : 'mine') : 'other');
        if (p && e.blocked > 0 && e.to === HERO) app.hud.number(p[0], p[1] + 0.5, p[2], `Blocked ${Math.round(e.blocked)}`, 'block');
        if (p && e.shield && e.from === HERO) app.hud.number(p[0], p[1] + 0.5, p[2], 'Blocked', 'block');
        actors.get(e.to)?.act('hit');
        const from = S.units.get(e.from);
        if (from) actors.get(e.to)?.flinch(from.x, from.z, !!e.crit || e.amount >= (S.units.get(e.to)?.mh || 1e9) * 0.18);
        if (from && !e.spell && !e.vis && performance.now() / 1000 - (from.swungAt || 0) > 0.35) { from.swungAt = from.actedAt = performance.now() / 1000; actors.get(e.from)?.act('attack'); }
        const lk = look.hit(e) || { scale: 1 };
        if (p && e.spell) { const at = [p[0], p[1] + 1.1, p[2]]; fx.impact(at, e.spell, e.element, 1.2, lk); fx.noteHit(at, e.spell); }
        else if (p && e.vis) fx.impact([p[0], p[1] + 1.1, p[2]], fx.kit ? fx.kit.visualFor(null, { kind: 'bolt', element: e.element }) : null, e.element, 0.7);
        // (round D15, found by playing: one tap on the guide's arrow walked a hero 150 m down the causeway through four packs
        // to his death) a walk ordered by the arrow ends at the first blow: the hero stops and turns to who struck
        if (e.to === HERO && IN.moveTo?.guide && S.units.get(e.from)?.hostile) { IN.moveTo = null; if (!S.safe) IN.followTarget = e.from; if (performance.now() - (S.guideStopT || 0) > 20000) { S.guideStopT = performance.now(); app.toast('You are under attack — the walk stops here.', 'bad', 2600); } }
        if (e.to === HERO) { app.hud.hurtBy(e.from, e.amount, hero.maxHp); app.hud.flinch('me'); sfx(e.crit ? 'melee.crit' : 'melee.hit'); }
        else if (e.from === HERO) { sfx(e.crit ? 'melee.crit' : e.spell ? `spell.${e.element === 'ice' ? 'ice' : e.element || 'physical'}.impact` : 'melee.hit'); if (S.units.get(e.to)?.hostile) { S.target = S.target || e.to; app.hud.flinch('target'); } }
        break;
      }
      case 'tick': { const p = posOf(e.to); if (p && (e.to === HERO || S.units.get(e.to)?.hostile)) app.hud.number(p[0], p[1], p[2], String(Math.round(e.amount)), 'tick'); break; }
      case 'heal': { const p = posOf(e.to); if (p && e.amount > 0) app.hud.number(p[0], p[1], p[2], `+${Math.round(e.amount)}`, 'heal'); if (e.to === HERO) sfx('heal'); break; }
      case 'attack': if (!e.off) look.attack(e); if (e.who === HERO) sfx('wand.bolt'); break;
      case 'miss': { const p = posOf(e.to || e.who); if (p && e.to && (e.who === HERO || e.to === HERO)) app.hud.number(p[0], p[1], p[2], e.dodged ? 'Dodged' : 'Miss', 'miss'); if (e.who === HERO) sfx('melee.swing'); break; }
      case 'swing': { const u = S.units.get(e.who), a = actors.get(e.who), t = performance.now() / 1000; if (!u) break; if (a) { a.swingContact = e.hitIn || null; a.swingHand = e.hand || null; } if (t - (u.swungAt || 0) > 0.2) { u.swungAt = u.actedAt = t; a?.act('attack'); } break; }
      case 'cast': look.cast(e); if (e.who === HERO) sfx('cast.start'); break;
      case 'projectile': { const u = S.units.get(e.who); if (u) { u.actedAt = performance.now() / 1000; if (!e.spell) actors.get(e.who)?.act(e.cast ? 'cast' : 'attack'); } break; }
      case 'zone': if (e.hostile) pool(e); else fx.ground([e.at[0], heightAt(e.at[0], e.at[1]), e.at[1]], e.spell, rowOf(e.spell, e.who)?.element, e.radius, e.seconds); break;
      case 'zoneEnd': { const p = pools.get(e.id); if (p) { p.h?.stop(); pools.delete(e.id); } break; }
      case 'death': {
        S.dying.add(e.who); endTell(e.who); const u = S.units.get(e.who);
        if (u) { u.hp = 0; sfx(/rat|bat|troll|wolf|bear|boar|lion|bristle/.test(u.info.def || '') ? 'death.beast' : 'death.humanoid'); if (u.info.rank === 'champion' || u.info.rank === 'boss') app.cue('kill.elite'); }
        if (S.target === e.who) S.target = null;
        S.killed++;
        if (deepRun) deepDeath(e.who);
        if (e.who === S.boss) bossDown(u);
        // a zone's named elite (round D5): noted on the hero — it opens the next zone and counts for a quest
        const nm = place.named?.get(e.who);
        if (nm && place.zoneId) { noteSlain(char, place.zoneId, nm); app.save?.(); app.onSlain?.(place.zoneId, nm); }
        break;
      }
      case 'loot': if (!remote) lootFrom(e); break;
      case 'downed': if (e.who === HERO) { actors.get(HERO)?.act('death'); S.dead = { at: performance.now() / 1000 }; app.hud.dead(true); } break;
      case 'respawned': if (e.who === HERO) { actors.get(HERO)?.revive(); S.dead = null; app.hud.dead(false); cam.snap({ x: e.at[0], y: heightAt(e.at[0], e.at[1]), z: e.at[1] }); sfx('revive'); } break;
      case 'xp': if (e.who === HERO) { const r = gainXp(rules, D, char, remote ? e.amount || 0 : 0); app.hud.xp(e.amount); for (const L of r.levels) levelGained(L); } break;
      case 'dodge': if (e.who === HERO) actors.get(HERO)?.roll(e.seconds || 0.3); else actors.get(e.who)?.roll(e.seconds || 0.3); break;
      case 'knock': actors.get(e.who)?.knock(e, 0); look.knock(e); break;
      case 'leap': actors.get(e.who)?.leap({ air: e.air, len: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]), delay: 0 }); look.leap(e); break;
      case 'rush': actors.get(e.who)?.lunge({ seconds: e.seconds, delay: 0 }); look.rush(e); break;
      case 'blink': look.blink(e); break;
      case 'land': look.land(e); if (e.who === HERO) sfx('melee.crit'); break;
      case 'burst': look.burst(e); sfx('melee.crit'); break;
      case 'windup': tell(e); break;
      case 'windupEnd': endTell(e.who); break;
      case 'meteor': look.meteor(e); break;
      case 'channelEnd': look.channelEnd(e); break;
      case 'interrupt': { const p = posOf(e.who); if (p) app.hud.number(p[0], p[1] + 0.4, p[2], 'Interrupted', 'block'); endTell(e.who); break; }
      case 'potion': if (e.who === HERO) { sfx('heal'); app.hud.flashPotion(); } break;
      case 'refused': {
        if (e.who !== HERO || !e.why || !(e.potion || e.spell)) break;
        // (round D14) "Cleave is not ready (1s)." on every early press, and a fresh "Healing Draught is not ready (26s)" …
        // "(25s)" … each second a low hero hammers Q: a wait of a second or so says nothing (the button's own sweep shows
        // it), and a longer wait is said once, not again until it is over
        const wait = /not ready \((\d+)s\)/.exec(e.why), k = e.potion ? 'potion' : e.spell, now = performance.now();
        if (wait && Number(wait[1]) <= 2) break;
        if (wait && now < (refusedAt.get(k) || 0)) break;
        refusedAt.set(k, now + (wait ? Math.max(3, Number(wait[1]) - 2) * 1000 : 0));   // once a wait: it speaks again when that wait is over
        app.toast(e.why, 'bad', 1400); break;
      }
      default: break;
    }
  }
  function lootFrom(e) {
    const c = world.containers.get(e.container);
    world.containers.delete(e.container);       // Deepmark drops on the ground instead (the corpse window is Oathwild's)
    if (!c) return;
    const args = { table: c.table, level: c.level, char, rng: world.rng, family: c.family, monster: c.monster, name: c.name };
    const share = place.deep ? deepDrops(rules, D, place.sim, args) : rollDrops(rules, D, args);   // (a depth: its item level, round D8)
    const at = { x: e.at[0], z: e.at[1] };
    if (share.gold > 0) drops.add({ gold: share.gold }, at, walk, T.dropSpread);
    for (const it of share.items) drops.add({ item: it }, at, walk, T.dropSpread);
  }
  /** Free a quest's captive (round D5): she thanks you and is gone (up the way you came). */
  function freeCaptive(n) {
    noteFreed(char, n.id);
    app.toast(`${n.name}: "${n.words}"`, 'good', 5200); app.cue('quest.accept');
    actors.drop('npc:' + n.id); const i = npcs.indexOf(n); if (i >= 0) npcs.splice(i, 1);
    app.onQuestEvent?.(); app.save?.();
  }
  /** A depth's kill: its worth on the bar; the bar full → the guardian rises by the hero (round D8). */
  function deepDeath(id) {
    const r = deepRun.onDeath(id, hero);
    S.deepState = deepRun.state();
    if (!r?.guardian) return;
    const g = r.guardian;
    S.boss = g.id; S.bossUnit = g;
    fight = createBossFight({ app, world, rules, D, walk, bossId: g.id, hero, scale: D.world.packScale.normal, spawnAdd: addSpawner(world, D, place.sim) });
    syncUnits();
    app.cue('kill.elite', { gain: 0.8 });
    app.toast(crownOf(D, place.deep.depth) ? `The crowned depth wakes. ${g.name} rises!` : `The deep stirs. ${g.name} rises!`, 'bad', 4200);
  }
  /** The depth's guardian fell (solo): its reward, the record, the next depth's sigil (round D8). */
  function deepDown(wb) {
    const done = deepRun.guardianDown() || { seconds: 0, swift: false };
    S.deepState = deepRun.state();
    S.deepDone = done;
    const bl = deepReward(rules, D, char, place.deep, { swift: done.swift, mods: place.mods, rng: world.rng });
    const at = { x: wb.x, z: wb.z };
    if (bl.gold > 0) drops.add({ gold: bl.gold }, at, walk, T.dropSpread);
    for (const it of bl.items) drops.add({ item: it }, at, walk, T.dropSpread * 1.4);
    if (bl.guaranteed) app.toast(`${wb.name} dropped ${bl.guaranteed.name}.`, `r-${bl.guaranteed.rarity || 'rare'}`, 4600);
    deepNoted(done);
  }
  /** The hero's record and the words (solo and in a party, from the room's 'done'). */
  function deepNoted(done) {
    const crown = crownOf(D, place.deep.depth);                 // (round D13: a crowned depth's guardian goes on the hero's record)
    const rec = noteDepth(char, place.deep.depth, done.seconds, done.swift, crown);
    S.cleared = true; S.deepDone = done;
    app.save?.();
    app.cue('quest.done');
    app.hud.boss(null);
    const t = `${Math.floor(done.seconds / 60)}:${String(done.seconds % 60).padStart(2, '0')}`;
    app.toast(`${crown ? `${crown.name} is beaten${rec.firstCrown ? ' for the first time' : ''}: crowned depth ${place.deep.depth}` : `Depth ${place.deep.depth} beaten`} in ${t}${done.swift ? ', swift!' : '.'} ${rec.newBest ? `A deep sigil glows: depth ${rec.opens} is open.` : 'Go deeper, or climb back up.'}`, 'good', crown ? 7000 : 5600);
  }
  function bossDown(u) {
    if (place.deep) { const wb = world.units.get(S.boss) || S.bossUnit; if (!remote && wb) deepDown(wb); return; }
    S.cleared = true;
    // a quest item its keeper carries (round D5, data/quests.json `item`): it falls where the boss does
    const qi = place.kind === 'dungeon' && app.TOWN ? wantsItem(D, app.TOWN, char, S.owner) : null;
    const wq = world.units.get(S.boss) || S.bossUnit;
    if (qi && wq) drops.add({ item: { id: `quest-${qi.item.id}`, type: 'quest', quest: true, questItem: qi.item.id, name: qi.item.name, words: qi.item.words, rarity: 'unique', isUnique: true, baseKey: 'quest' } }, { x: wq.x, z: wq.z }, walk, T.dropSpread);
    // a boss with its own loot table (round D5, the act boss): a guaranteed piece for the hero's class + extra rolls + gold
    const wb = world.units.get(S.boss) || S.bossUnit;
    if (wb && !remote && fightOf(D, wb.defId)) {
      const bl = bossLoot(rules, D, char, wb.defId, wb.level, world.rng);
      const at = { x: wb.x, z: wb.z };
      if (bl.gold > 0) drops.add({ gold: bl.gold }, at, walk, T.dropSpread);
      for (const it of bl.items) drops.add({ item: it }, at, walk, T.dropSpread * 1.4);
      if (bl.guaranteed) app.toast(`${wb.name} dropped ${bl.guaranteed.name}.`, `r-${bl.guaranteed.rarity || 'rare'}`, 4600);
    }
    if (S.owner) { const tr = (char.dm.trip ||= {}); (tr.cleared ||= {})[S.owner] = true; app.save?.(); }
    app.toast(`${u?.info.n || 'The boss'} is beaten. The way out is open.`, 'good', 4000);
    app.onQuestEvent?.();
    app.cue('quest.done');
    app.hud.boss(null);
  }
  function levelGained(L) {
    app.cue('levelup');
    // (round D15) points a new hero has never touched: the older ones go into a skill by themselves, the newest waits —
    // said on the level card itself (a toast lay over the card)
    const put = autoSpend(rules, D, char), last = put[put.length - 1];
    app.hud.levelCard(L.level, L.slots, last ? { name: skillName(rules, D, char.dm.cls, last.id), rank: last.rank, n: put.length } : null);
    if (put.length) app.save?.();
    gearChanged();
  }

  // ------------------------------------------------------------------ input → the sim's input for the hero
  const IN = {
    keys: { x: 0, z: 0 }, stick: null, aimStick: null, cursor: null, mouseHeld: false, moveTo: null, followTarget: null, attackHeld: false,
    stand: false, casts: [], held: new Set(), dodge: false, potion: false, pickup: false, rightSlot: 0, device: 'keys',
  };
  /** Where the hero aims: the right stick, else the cursor, else the nearest foe ahead (pad / touch aim help). */
  function aimDir(hx, hz) {
    if (IN.aimStick) return IN.aimStick;
    if (IN.cursor && IN.device === 'keys') { const dx = IN.cursor.x - hx, dz = IN.cursor.z - hz, l = Math.hypot(dx, dz); if (l > 0.2) return { x: dx / l, z: dz / l }; }
    const f = nearestFoe(hx, hz, 14, Math.sin(hero.facing), Math.cos(hero.facing), 1.2);
    if (f) { const l = Math.hypot(f.x - hx, f.z - hz) || 1; return { x: (f.x - hx) / l, z: (f.z - hz) / l }; }
    return { x: Math.sin(hero.facing), z: Math.cos(hero.facing) };
  }
  function nearestFoe(x, z, range, fx0 = 0, fz0 = 0, cone = Math.PI) {
    let best = null, bd = range;
    for (const u of world.units.values()) {
      if (u.kind !== 'monster' || !u.alive) continue;
      const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz);
      if (d > bd) continue;
      if (cone < Math.PI && (fx0 || fz0) && Math.acos(Math.max(-1, Math.min(1, (dx * fx0 + dz * fz0) / (d || 1)))) > cone) continue;
      if (!place.sees({ x, z }, { x: u.x, z: u.z })) continue;
      best = u; bd = d;
    }
    return best;
  }
  const reachOf = () => { const w = char.gear?.weapon; const ranged = w?.ranged || w?.weaponCategory === 'magic'; return ranged ? T.rangedReach : T.meleeReach; };
  /** The next point toward `p` round walls (the tile path when the straight line is blocked). */
  const towards = (u, p) => place.towards(u, p);
  function buildInput() {
    const inp = {};
    const hx = hero.x, hz = hero.z;
    let mv = null;
    const dirs = cam.screenDirs();
    const keyMove = IN.keys.x || IN.keys.z ? IN.keys : IN.stick;
    if (keyMove && (keyMove.x || keyMove.z)) {
      // W is up the screen: the input turns by the camera's yaw
      mv = { x: dirs.right.x * keyMove.x + dirs.up.x * keyMove.z, z: dirs.right.z * keyMove.x + dirs.up.z * keyMove.z };
      IN.moveTo = null; IN.followTarget = null;
    }
    const a = aimDir(hx, hz);
    inp.aim = { origin: [hx, heightAt(hx, hz) + 1.4, hz], dir: [a.x, 0, a.z] };
    // a clicked foe: walk into reach, then swing at it for as long as it lives
    const tgt = IN.followTarget && world.units.get(IN.followTarget);
    if (IN.followTarget && !tgt?.alive) IN.followTarget = null;
    if (!mv && tgt) {
      const d = Math.hypot(tgt.x - hx, tgt.z - hz);
      const dx = (tgt.x - hx) / (d || 1), dz = (tgt.z - hz) / (d || 1);
      inp.aim.dir = [dx, 0, dz];
      if (d > reachOf() || !place.sees(hero, tgt)) { const p = towards(hero, { x: tgt.x, z: tgt.z }); mv = { x: p.x - hx, z: p.z - hz }; }
      else inp.attack = true;
    } else if (!mv && IN.moveTo) {
      const d = Math.hypot(IN.moveTo.x - hx, IN.moveTo.z - hz);
      if (d < 0.35) IN.moveTo = null;
      else { const p = towards(hero, IN.moveTo); mv = { x: p.x - hx, z: p.z - hz }; if (IN.moveTo.pickup && d < T.pickupMetres) { IN.pickup = IN.moveTo.pickup; IN.moveTo = null; mv = null; }
        else if (IN.moveTo?.talk && d < 2.6) { const n = npcs.find(q => q.id === IN.moveTo.talk); IN.moveTo = null; mv = null; if (n) later(0.01, () => (n.captive ? freeCaptive(n) : app.talk(n))); }
        else if (IN.moveTo?.spot && d < IN.moveTo.spot.r + 0.6) { const sp = IN.moveTo.spot; IN.moveTo = null; mv = null; later(0.01, () => sp.use()); } }
    }
    // a safe place (Millbridge): weapons stay sheathed
    if (S.safe && (IN.attackHeld || IN.casts.length)) { if (IN.casts.length && performance.now() - (S.sheathT || 0) > 2500) { S.sheathT = performance.now(); app.toast(`Weapons stay sheathed in ${S.name}.`, '', 1800); } IN.casts.length = 0; IN.attackHeld = false; }
    if (IN.attackHeld) {
      inp.attack = true;
      // sure strike: a foe in reach a little off the aim is turned to
      const f = nearestFoe(hx, hz, reachOf() + 1, a.x, a.z, 1.1);
      if (f) { const l = Math.hypot(f.x - hx, f.z - hz) || 1; inp.aim.dir = [(f.x - hx) / l, 0, (f.z - hz) / l]; }
      if (IN.stand || IN.device !== 'keys') { /* attack in place */ } else if (IN.mouseHeld && !mv && !tgt) mv = null;
    }
    if (mv && (mv.x || mv.z)) { const l = Math.hypot(mv.x, mv.z); inp.move = { x: mv.x / l, z: mv.z / l }; }
    if (IN.stand && inp.attack) inp.move = null;
    const c = IN.casts.shift();
    if (c != null) {
      const spell = barFor(rules, char)[c];
      const row = spell && castRow(rules, char, spell);
      let at = null;
      if (IN.device === 'keys' && IN.cursor) at = [IN.cursor.x, heightAt(IN.cursor.x, IN.cursor.z), IN.cursor.z];
      else {
        const f = nearestFoe(hx, hz, row?.range || 14, inp.aim.dir[0], inp.aim.dir[2], 0.9);
        if (f) at = [f.x, heightAt(f.x, f.z), f.z];
        else { const r = Math.min(row?.range || 8, 8); at = [hx + inp.aim.dir[0] * r, 0, hz + inp.aim.dir[2] * r]; at[1] = heightAt(at[0], at[2]); }
      }
      if (at && (IN.device !== 'keys' || targetKind(row) !== 'ground')) { const dx = at[0] - hx, dz = at[2] - hz, l = Math.hypot(dx, dz); if (l > 0.3) inp.aim.dir = [dx / l, 0, dz / l]; }
      inp.cast = { slot: c, at, held: false };
      if (row) look.press(spell, row);
    }
    for (const slot of IN.held) {                     // a channelled skill keeps going while its key is held
      const spell = barFor(rules, char)[slot];
      if (spell && hero.channel?.spell === spell) inp.cast = { slot, held: true, at: IN.cursor ? [IN.cursor.x, 0, IN.cursor.z] : null };
    }
    if (IN.dodge) { inp.dodge = true; IN.dodge = false; }
    if (IN.potion) { inp.potion = true; IN.potion = false; }
    if (inp.attack && !S.dead && performance.now() / 1000 - (S.units.get(HERO)?.swungAt || -9) > 0.45) look.pressAttack(char.gear?.weapon?.weaponCategory === 'magic' ? 'wand' : 'swing');
    return inp;
  }

  // ------------------------------------------------------------------ one sim step
  let started = false;
  /** A step in a party: this step's input to the server, my hero moved ahead, the room's next snapshot and events in. */
  function stepRemote() {
    const input = S.dead || app.paused ? {} : buildInput();
    const events = remote.step(input);
    if (events.bossBar && !S.cleared) app.hud.boss(events.bossBar);
    syncUnits();
    for (const e of events) { try { onEvent(e); } catch (err) { console.warn('[deepmark] event', e.t, err); } }
    const got = drops.collect(hero.x, hero.z, T.goldMetres);
    if (got > 0) { char.gold = (char.gold || 0) + got; app.hud.gold(got); app.cue('gold'); }
    if (IN.pickup) { pickUp(IN.pickup === true ? null : IN.pickup); IN.pickup = false; }
    S.cooldowns = Object.fromEntries(Object.entries(hero.cooldowns || {}).map(([k, v]) => [k, Math.max(0, v - world.t)]));
  }
  function stepOnce() {
    if (remote) return stepRemote();
    graceTick();
    const before = new Map();
    for (const u of world.units.values()) before.set(u.id, { x: u.x, z: u.z });
    const input = S.dead || app.paused ? {} : buildInput();
    const sips = hero.potion?.left ?? 0;
    const events = simStep(world, STEP, { [HERO]: input });
    for (const u of world.units.values()) {
      const b = before.get(u.id);
      if (!b || (b.x === u.x && b.z === u.z)) continue;
      const s = walk.settle(b, { x: u.x, z: u.z }, { solid: u.kind !== 'monster' || !u.returning });
      u.x = s.x; u.z = s.z;
    }
    // the flask (round D2): out of a fight a sip comes back only from a spare draught you carry
    if (hero.potion && hero.potion.left > sips) {
      const trip = char.dm?.trip;
      if (trip && trip.draughts > 0) { trip.draughts -= hero.potion.left - sips; app.hud.flashPotion(); }
      else { hero.potion.left = sips; hero.potion.refillAt = world.t + 5; }
    }
    if (trip0()) char.dm.trip.flask = hero.potion?.left ?? null;
    fight?.tick();
    syncUnits();
    for (const e of events) { try { onEvent(e); } catch (err) { console.warn('[deepmark] event', e.t, err); } }
    // gold underfoot is picked up; a pressed pick-up takes the nearest item in reach
    const got = drops.collect(hero.x, hero.z, T.goldMetres);
    if (got > 0) { char.gold = (char.gold || 0) + got; app.hud.gold(got); app.cue('gold'); }
    if (IN.pickup) { pickUp(IN.pickup === true ? null : IN.pickup); IN.pickup = false; }
    S.cooldowns = Object.fromEntries(Object.entries(hero.cooldowns || {}).map(([k, v]) => [k, Math.max(0, v - world.t)]));
  }
  function trip0() { return !!(char.dm?.trip && hero.potion); }
  /** The nearest person who talks, within r metres of the hero. */
  function npcNear(r = 3.2) { let best = null, bd = r; for (const n of npcs) { const d = Math.hypot(n.x - hero.x, n.z - hero.z); if (d < bd) { bd = d; best = n; } } return best; }
  /** A spot (the cellar door) the hero stands at. */
  function spotNear() { return (place.spots || []).find(sp => Math.hypot(sp.x - hero.x, sp.z - hero.z) < sp.r + 0.6) || null; }
  function pickUp(id = null) {
    if (S.dead) return;
    // (round D13) a person and a spot both in reach (the warden stands by Highmere's notice board): the nearer one is meant
    if (!id) { const n = npcNear(3.2), sp = spotNear(), spFirst = n && sp && Math.hypot(sp.x - hero.x, sp.z - hero.z) < Math.hypot(n.x - hero.x, n.z - hero.z);
      if (n && !spFirst) { if (n.captive) freeCaptive(n); else app.talk(n); return; } if (sp) { sp.use(); return; } }
    const d = id ? drops.get(id) : drops.nearest(hero.x, hero.z, T.pickupMetres);
    if (!d) return;
    // (round D14, found by playing with real clicks) a click on a pile of gold's label: gold has no item — it threw here and the
    // pile was gone with nothing gained. Gold is picked up by walking over it, so a click on it walks there.
    if (!d.item) { IN.moveTo = { x: d.x, z: d.z }; IN.followTarget = null; return; }
    if (Math.hypot(d.x - hero.x, d.z - hero.z) > T.pickupMetres + 0.3) { IN.moveTo = { x: d.x, z: d.z, pickup: d.id }; return; }
    drops.take(d.id);
    // a quest item (round D5): noted on the hero, not carried
    if (d.item.questItem) { noteFound(char, d.item.questItem); app.cue('quest.accept'); app.toast(`Found: ${d.item.name}. ${d.item.words || ''}`, 'r-unique', 4200); app.onQuestEvent?.(); app.save?.(); return; }
    char.bag = char.bag || [];
    char.bag.push(d.item);
    app.hud.picked(d.item);
    app.cue(`pickup.${d.item.setId ? 'set' : d.item.isUnique ? 'unique' : d.item.rarity || 'normal'}`);   // (round D4: a sound per rarity)
    app.onBagChange?.();
  }

  // ------------------------------------------------------------------ the frame
  let acc = 0, t = 0;
  const heroV = new THREE.Vector3();
  function frame(dt) {
    t += dt;
    if (!app.paused && started) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 4) { acc -= STEP; stepOnce(); n++; }
      if (acc > STEP) acc = 0;
    }
    const k = app.paused ? 1 : acc / STEP;            // draw between the last two sim steps (lessons 28, H3)
    const nowS = performance.now() / 1000;
    for (const u of S.units.values()) {
      u.x = u.ox + (u.sx - u.ox) * k; u.z = u.oz + (u.sz - u.oz) * k; u.y = heightAt(u.x, u.z);
      const sp = Math.hypot(u.sx - u.ox, u.sz - u.oz) / STEP; u.speed += (sp - u.speed) * Math.min(1, dt * 10);
      const a = actors.get(u.id); if (!a) continue;
      let face = u.u?.facing ?? u.facing;
      if (u.id === HERO) {
        const fighting = nowS - (u.swungAt || -9) < 0.8 || hero.casting || hero.channel || nowS - (S.castAt || -9) < 0.8;
        if (!fighting && u.speed > 0.6) face = Math.atan2(u.sx - u.ox, u.sz - u.oz);
        else if (fighting) face = hero.facing;
        else face = u.drawFacing ?? face;
      } else if (u.speed > 0.6 && nowS - (u.actedAt || -9) > 1.2) face = Math.atan2(u.sx - u.ox, u.sz - u.oz);
      u.drawFacing = lerpAngle(u.drawFacing ?? face, face, Math.min(1, dt * 12));
      a.place(u.x, u.y, u.z, u.drawFacing);
      a.channeling = !!u.fl;
      if (u.downed && !a.dead) a.act('death'); else if (!u.downed && a.dead && !S.dying.has(u.id) && u.id === HERO) a.revive();
      actors.moveClip(a, u.speed);
    }
    // the scout: turns to the hero when near
    // the people who talk: each turns to the hero when near
    for (const n of npcs) {
      const na = actors.get('npc:' + n.id); if (!na) continue;
      const me = S.units.get(HERO); const close = me && Math.hypot(me.x - n.x, me.z - n.z) < 5; const f = close ? Math.atan2(me.x - n.x, me.z - n.z) : n.face;
      n.drawF = lerpAngle(n.drawF ?? f, f, Math.min(1, dt * 4)); na.place(n.x, heightAt(n.x, n.z), n.z, n.drawF); actors.moveClip(na, 0);
    }
    updateMarks();
    markFoes(dt);
    foes.update(dt, S.units, { heightAt, heightOf: id => { const a = actors.get(id); return a ? (a.height || 1.6) * (a.baseScale || 1) : 0; }, dying: S.dying, projectiles: world.projectiles, hostileId: id => !!S.units.get(id)?.hostile, ahead: acc });
    const me = S.units.get(HERO);
    footsteps(dt, me);
    if (me) {
      cam.update(dt, { x: me.x, y: me.y, z: me.z }, IN.device === 'keys' ? IN.cursor : null);
      view.follow(me.x, me.y, me.z);
      ring.position.set(me.x, me.y + 0.05, me.z); ring.userData.show(S.dead ? 0 : T.heroRing); ring.userData.glow.rotation.z += dt * 0.4;
      SEE.uHero.value.set(me.x, me.y, me.z); SEE.uCam.value.copy(view.camera.position); SEE.uViewInv.value = view.camera.matrixWorld;
      heroV.set(me.x, me.y + 1, me.z).project(view.camera); SEE.uScr.value.set(heroV.x, heroV.y);
      view.camera.getWorldDirection(SEE.uFwd.value); SEE.uHeroDepth.value = SEE.uFwd.value.dot(heroV.set(me.x - view.camera.position.x, me.y - view.camera.position.y, me.z - view.camera.position.z)); SEE.uViewProj.value.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse); SEE.uBand.value = T.canopyBand ?? 6; SEE.uR.value = T.fadeRadius;
    }
    if ((S.budgetT = (S.budgetT || 0) - dt) <= 0) { S.budgetT = 0.25; if (me) actors.budget(me.x, me.z); }
    const wdt = look.update(dt);
    actors.update(wdt); moves.update(wdt);
    if (fx.kit) { fx.kit.shakeOn = app.settings.shake !== false; view.shakeOffset = fx.kit.shakeOffset; }
    fx.update(wdt);
    place.update?.(dt, me, { actors, heightAt, S, remote: !!remote });
    drops.update(dt, me, { project: cam.project, showAll: IN.showAll });
    if (S.target && !S.units.has(S.target)) S.target = null;
    S.shown++;
    view.render();
    void heroV;
  }

  // ------------------------------------------------------------------ footsteps (round D4 sound pass): the ground under the hero
  // decides the sound (place.groundKind: stone in a dungeon; the road, grass, a bridge's planks or the brook outdoors)
  let stepT = 0;
  function footsteps(dt, me) {
    if (!me || S.dead || !started || app.paused) { stepT = 0; return; }
    const v = me.speed || 0;
    if (v < 0.8) { stepT = Math.min(stepT, 0.6); return; }
    stepT += dt * Math.min(1.6, v / 4.2);
    const every = app.SOUNDS?.footsteps?.every || 0.42;
    if (stepT < every) return;
    stepT -= every;
    app.step(place.groundKind?.(me.x, me.z) || (place.kind === 'dungeon' ? 'stone' : 'grass'), { gain: undefined });
  }

  // ------------------------------------------------------------------ behind the loading screen (reports #277 / #278)
  // "Took about 45 seconds to stop lagging": every body, shader and picture was built in the first seconds of play. Now all
  // of it is built here, while the loading screen is up and the sim is not running: every body of this dungeon (the hero
  // first, monsters a few at a time — actors.js builds them off to the side and swaps them in once their shaders are
  // ready), the loot sack and its glows, the spell kit, the portraits the frames and the talk window will ask for, and
  // finally every material in the scene in the form the real frame draws it (view.warm: shared/shader-warm.js).
  async function prepare(say = () => {}) {
    const t0 = performance.now(), lag = app.lag;
    const tick = () => new Promise(r => requestAnimationFrame(() => r()));
    const ids = [HERO, ...[...S.units.keys()].filter(id => id !== HERO), ...npcs.map(n => 'npc:' + n.id), ...(place.bodyIds?.() || [])];
    const until = performance.now() + 40000;
    for (;;) {
      actors.budget(hero.x, hero.z);
      actors.update(1 / 60);
      const ready = ids.filter(id => actors.get(id)?.body).length;
      say(`Raising the dead and the living (${ready} of ${ids.length})`, 0.62 + 0.18 * ready / ids.length);
      if (ready >= ids.length || performance.now() > until) break;
      await tick();
    }
    lag?.note?.(`bodies ready ${Math.round(performance.now() - t0)} ms`);
    markFoes();                                       // (the monsters' rim shader is built by the warm-up below, not in play)
    say('Lighting the torches', 0.82);
    await drops.warm(app.view);
    if (fx.kit?.root) { try { await view.warm(fx.kit.root); } catch { /* a warm-up only */ } }
    say('Painting the portraits', 0.88);
    for (let i = 0; i < 4; i++) { actors.update(1 / 30); await tick(); }   // posed at idle before the pictures
    const P0 = performance.now();
    const heroA = actors.get(HERO);
    if (heroA?.body) {
      app.portraits.of('hero', heroA.body, { preset: 'party', expression: 'neutral' }, `${heroA.gearKey || ''}|true`);
      for (const mood of ['neutral', 'smile']) for (const open of [0, 0.4, 0.8]) app.portraits.of(`talk:hero:${mood}:${open}`, heroA.body, { preset: 'dialog', expression: mood, mouthOpen: open }, heroA.gearKey || '');
    }
    // the party's faces (round D6): each friend's frame portrait before the curtain lifts
    for (const u of S.units.values()) {
      if (u.id === HERO || u.info.k !== 'player') continue;
      const a = actors.get(u.id); if (a?.body) app.portraits.of(`party:${u.id}`, a.body, { preset: 'party', expression: 'neutral' }, `${a.gearKey || ''}|true`);
    }
    for (const n of npcs) {
      const npcA = actors.get('npc:' + n.id); if (!npcA?.body) continue;
      const moods = [...new Set(Object.values(app.talkData?.[n.talk]?.nodes || {}).flatMap(q => q.lines.map(l => l.mood || 'neutral')).concat('neutral'))];
      for (const mood of moods) for (const open of [0, 0.4, 0.8]) app.portraits.of(`talk:${n.id}:${mood}:${open}`, npcA.body, { preset: 'dialog', expression: mood, mouthOpen: open }, 'v1');
    }
    if (place.prepare) await place.prepare(say, { actors, tick });
    const kinds = new Map();
    for (const u of S.units.values()) if (u.hostile && !kinds.has(u.info.def) && actors.get(u.id)?.body?.group) kinds.set(u.info.def, actors.get(u.id).body.group);
    for (const [def, group] of kinds) app.portraits.of(`m:${def}`, { group }, { preset: 'party', background: ['#4a2a26', '#170d0c'] }, 'v1');
    lag?.note?.(`portraits ${Math.round(performance.now() - P0)} ms`);
    say('Opening the door', 0.94);
    // every body in the shadow pass for the warm-up (actors.js lets only the near ones cast; a body walking into that
    // circle would otherwise build its shadow shader in play)
    // and every level of detail of every body shown for it too (a nearer level switched in later is a new shader)
    const hidden = [];
    for (const a of actors.actors.values()) a.root.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.isMesh) o.castShadow = true; });
    // round D5: a person's far body (Tabard's P3b far mesh + its atlas) is built the first time they are far — a camp's
    // giver left behind on the road cost one 880 ms frame. Build each one now, behind the curtain, then back to near.
    const lods = place.kind === 'town' ? [] : [...actors.actors.values()].map(a => a.body?.lod).filter(L => L?.update);   // (the town's people walk near and far all day: its first walk measured fine, 117-150 ms, and building ~16 far bodies cost 30 s of loading)
    for (let i = 0; i < 90 && lods.some(L => L.level !== 'far'); i++) { for (const L of lods) if (L.level !== 'far') L.update(0.05, 1e4); await tick(); }
    try { await view.warm(); } catch { /* a warm-up only */ }
    for (let i = 0; i < 90 && lods.some(L => L.level !== 'near'); i++) { for (const L of lods) if (L.level !== 'near') L.update(0.05, 0); await tick(); }
    for (const o of hidden) o.visible = false;
    if (place.afterWarm) await place.afterWarm({ tick, say });
    // every picture in the scene up on the graphics card now, hidden things too (a townsperson far away, a body not yet
    // in view): an upload in play is a 100+ ms frame (round D2's first walk through Millbridge measured it)
    const texs = new Set();
    view.scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v?.isTexture) texs.add(v); });
    let up = 0;
    for (const t of texs) { try { view.renderer.initTexture(t); } catch { /* not ready */ } if (++up % 24 === 0) await tick(); }
    lag?.note?.(`textures up ${texs.size}`);
    // real frames, the sim still asleep, until the graphics card has caught up: ten smooth frames in a row (at most 4 s) —
    // shaders still finishing on the card and pictures still uploading make their stall here, not in play (round D2)
    { let calm = 0, last = performance.now(); const until = last + 4000;
      for (let i = 0; calm < 10 && performance.now() < until; i++) { frame(1 / 60); await tick(); const n = performance.now(); calm = n - last < 40 && i > 5 ? calm + 1 : 0; last = n; } }
    S.prepareMs = Math.round(performance.now() - t0);
    lag?.note?.(`ready behind the curtain ${S.prepareMs} ms`);
    return S.prepareMs;
  }

  // ------------------------------------------------------------------ the page's handles
  const P = {
    S, world, hero, char, npc, npcs, place, drops, cam, walk, input: IN, D: place.D || null, look, actors, fx, foes,
    npcNear, spotNear,
    /** The person under a screen point (their body, chest height), or null. */
    npcAt(px, py) {
      let best = null, bd = 46;
      for (const n of npcs) { const p = cam.project(n.x, heightAt(n.x, n.z) + 1.1, n.z); if (!p.on) continue; const d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = n; } }
      return best;
    },
    /** A spot (the cellar door) under a ground point, or null. */
    spotAt(g) { return g ? (place.spots || []).find(sp => Math.hypot(sp.x - g.x, sp.z - g.z) < sp.r + 0.5) || null : null; },
    frame, gearChanged, pickUp, rowOf,
    unitAt(px, py) {                                // the foe under a screen point (its body, chest height), or null
      let best = null, bd = 46;
      for (const u of S.units.values()) {
        if (!u.hostile || u.downed || S.dying.has(u.id)) continue;
        const A = actors.get(u.id), h = (A?.height || 1.8) * (A?.baseScale || 1);
        const p = cam.project(u.x, u.y + h * 0.55, u.z); if (!p.on) continue;
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bd) { bd = d; best = u; }
      }
      return best;
    },
    groundAt: (px, py) => cam.groundAt(px, py, heightAt),
    respawn() { if (!S.dead) return; if (remote) { NET.net.send({ t: 'respawn' }); return; } respawnPlayer(world, HERO, start); grace(); },
    remote, net: NET?.net || null, placeNo: NET?.msg.no ?? null,
    /** YOUR drops from the room (personal loot, round D6): gold and items on the floor where the monster fell. */
    netDrops(m) {
      const at = { x: m.at[0], z: m.at[1] };
      if (m.gold > 0) drops.add({ gold: m.gold }, at, walk, T.dropSpread);
      for (const it of m.items || []) drops.add({ item: it }, at, walk, T.dropSpread * (m.spread || 1));
      if (m.guaranteed) app.toast(`${m.from || 'The boss'} dropped ${m.guaranteed.name}.`, `r-${m.guaranteed.rarity || 'rare'}`, 4600);
    },
    /** The curtain is up: everything that builds a shader or a model, now (reports #277 / #278). */
    prepare,
    /** The curtain is down: the sim starts, with the arrival grace. */
    begin() { started = true; grace(); acc = 0; deepRun?.begin(world.t); if (remote) NET.net.send({ t: 'ready', no: NET.msg.no }); },
    /** The depth's bar now (round D8): the page's own run, or the room's last word. */
    deepNow() { return deepRun ? deepRun.state() : S.deepState; },
    /** The room's word that a lever was pulled / a hidden door found (round D16). */
    gateNet(m) { if (m.no === NET?.msg.no) place.gateNet?.(m); },
    /** The room's depth moments (round D8): the bar, the guardian rising, the guardian beaten. */
    deepNet(m) {
      if (!place.deep || m.no !== NET?.msg.no) return;
      if (m.st) S.deepState = m.st;
      if (m.k === 'guardian') { app.cue('kill.elite', { gain: 0.8 }); app.toast(crownOf(D, place.deep.depth) ? `The crowned depth wakes. ${m.name} rises!` : `The deep stirs. ${m.name} rises!`, 'bad', 4200); }
      if (m.k === 'done' && !S.deepDone) deepNoted({ seconds: m.seconds, swift: !!m.swift });
    },
    started: () => started,
    canRespawn: () => !!S.dead && performance.now() / 1000 - S.dead.at >= T.respawnSeconds,
    drink() { IN.potion = true; },
    state() {
      return {
        kind: S.kind, name: S.name, zone: S.zone?.name, owner: S.owner, template: S.template, seed: S.seed, level: char.level, hp: Math.round(hero.hp), maxHp: hero.maxHp, mp: Math.round(hero.mp), at: [Math.round(hero.x * 10) / 10, Math.round(hero.z * 10) / 10],
        monsters: [...world.units.values()].filter(u => u.kind === 'monster' && u.alive).length, killed: S.killed, cleared: S.cleared, drops: drops.count(), dead: !!S.dead,
        target: S.target, bar: barFor(rules, char), cam: { ...cam.state }, deep: S.deepState ? { ...S.deepState, done: S.deepDone } : null,
      };
    },
    sheet: () => sheetOf(rules, char),
    dispose() {
      fight?.dispose(); remote?.dispose();
      for (const id of [...S.units.keys()]) actors.drop(id);
      for (const n of npcs) actors.drop('npc:' + n.id);
      for (const t of tells.values()) t.h?.stop(); for (const p of pools.values()) p.h?.stop(); for (const h of rings.values()) h?.stop();
      drops.dispose(); ring.removeFromParent(); foes.dispose();
      if (hero.potion && char.dm?.trip) char.dm.trip.flask = hero.potion.left;
      place.dispose();
      app.walk = null;
    },
  };
  progress('Raising the dead and the living', 0.6);
  // the first frames: build the hero's body before the curtain lifts
  return P;
}

/** The hero's floor ring: a soft gold glow with a brighter rim (one additive quad; its material is made once). Round D15
 *  (feel-log D14 #11: faint on a sunlit street): under it a dark soft band with a solid gold line, drawn the plain way, so
 *  the ring reads on bright ground as well; `k` = its size (a phone draws it bigger). */
let ringMat = null, ringBaseMat = null;
function heroRing(k = 1) {
  if (!ringBaseMat) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 26, 64, 64, 63);
    gr.addColorStop(0, 'rgba(20,12,4,0)'); gr.addColorStop(0.55, 'rgba(20,12,4,0.42)'); gr.addColorStop(0.8, 'rgba(20,12,4,0.5)'); gr.addColorStop(1, 'rgba(20,12,4,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,205,96,0.95)'; g.lineWidth = 3.2; g.beginPath(); g.arc(64, 64, 51, 0, Math.PI * 2); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    ringBaseMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  const G = new THREE.Group(); G.name = 'hero ring';
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1.9 * k, 1.9 * k), ringBaseMat);
  base.rotation.x = -Math.PI / 2; base.renderOrder = 2; base.name = 'hero ring base';
  const glow = heroGlow(k);
  G.add(base, glow);
  G.userData.glow = glow;
  G.userData.show = v => { glow.material.opacity = v; base.material.opacity = Math.min(1, v * 1.6); G.visible = v > 0; };
  return G;
}
function heroGlow(k = 1) {
  if (!ringMat) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 20, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,214,140,0.10)'); gr.addColorStop(0.72, 'rgba(255,214,140,0.30)'); gr.addColorStop(0.86, 'rgba(255,232,180,0.95)'); gr.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    ringMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.55 });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7 * k, 1.7 * k), ringMat);
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.name = 'hero ring glow';
  return m;
}
