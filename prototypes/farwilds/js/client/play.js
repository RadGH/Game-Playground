// Far Wilds — the hero in the wilds: Oathwild's world sim (js/rules/combat.js) run in the page at its 20 Hz step, on
// the realm's ground (every body that moved is settled against the drawn world: js/client/world.js settle), the packs
// that wake and sleep round the hero (js/rules/packs.js), the three buttons + Ultimate turned into the sim's input
// (js/rules/combo.js), and Oathwild's own render modules drawing it: actors (Tabard heroes, Model Library / fal
// monsters), fx + spell-look (the Spell Kit's looks for every spell through Oathwild's spell-visuals mapping), moves,
// swings. Deepmark (prototypes/deepmark/js/client/play.js) does the same in its dungeons; this is its open-world twin.
//
//   const P = await startPlay(app, { W, char, at, cleared, progress })
//   P.frame(dt)   P.act(name, phase, extra)   P.prepare(say)   P.begin()   P.state()   P.gearChanged()   P.dispose()
//   F3: P.setPlace(place | null) — a dungeon (js/client/dungeon.js) is the ground instead of the realm; P.elites (auras,
//   Far Wilds' own properties), P.bosses (boss fights: js/client/boss.js), P.adopt(units, packId, home), P.spotNear(x, z)
import { createWorld as createSim, addPlayer, step as simStep, refreshPlayer, respawnPlayer, castRefusal, hit as simHit } from '../../../oathwild/js/rules/combat.js';
import { castRow } from '../../../oathwild/js/rules/classes.js';
import { spellRow, targetKind } from '../../../oathwild/js/rules/spells.js';
import { applyAura } from '../../../oathwild/js/rules/auras.js';
import { telegraphFill } from '../../../oathwild/js/rules/telegraphs.js';
import { createActors } from '../../../oathwild/js/client/render/actors.js';
import { createFx } from '../../../oathwild/js/client/render/fx.js';
import { createSpellLook } from '../../../oathwild/js/client/render/spell-look.js';
import { createMoves } from '../../../oathwild/js/client/render/moves.js';
import { createSwings } from '../../../oathwild/js/client/render/swings.js';
import { packsNear } from '../rules/packs.js';
import { spawnScaled } from '../rules/scale.js';
import { rollLoot } from '../rules/loot.js';
import { gainXp } from '../rules/hero.js';
import { effectiveLoadout } from '../rules/trainers.js';
import { ringAt, distanceOf, levelSpread, walkerYaw } from '../rules/bands.js';
import { stableRefusal } from '../rules/travel.js';
import { letWalk, manaBack, castState } from '../rules/casting.js';
import { createAttack, createSkill, createCharge } from '../rules/combo.js';
import { createCamera } from './camera.js';
import { createDrops } from './drops.js';
import { createTravel } from './travel.js';
import { createEliteFx } from './elites.js';
import { createBossFights } from './boss.js';
import { createBehaviours } from './behave.js';
import { createBlobs } from './blobs.js';
import { makeElite, eliteLoot } from '../rules/elites.js';
import { nightBoost } from '../rules/sky.js';
import * as THREE from 'three';
import { installParts, loadPartsLib, PARTS_VARIANTS_URL } from '../../../../avatar-3d/spellkit/js/spellparts.js';
import { createImpacts } from './impact.js';
import { setDrop } from '../rules/sets.js';
import { blessed } from '../rules/homestead.js';

const STEP = 0.05;
const HERO = 'hero', SPELL_LIGHT = 7, GROUND_GLOW = 0.4;
const lerpAngle = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
const POOL_COLOUR = { poison: ['#a6e85a', '#2c5a0e'], shadow: ['#c08ae8', '#3a1660'], nature: ['#9ce07a', '#245a1a'], ice: ['#9adfff', '#1a4a7a'], fire: ['#ffa050', '#7a2a08'] };
const DODGE_COLOUR = { physical: '#e8dcc0', fire: '#ff8a3a', lightning: '#b8b0ff', arcane: '#c58aff', shadow: '#8a5ab0', holy: '#ffe48a', nature: '#8fe07a', poison: '#a8e05a', ice: '#8fd8ff' };

/**
 * The realm's grass stands up to a metre tall, and a mark draped on the ground under it was hidden (the aim of a held
 * Skill, a monster's strong-blow warning: lessons 92 "the mark must stay readable where people fight"). Marks (the Spell
 * Kit's indicators) are drawn over everything near them instead; the kit's other ground pieces (scorch, frost) keep
 * the depth test. depthTest is a draw state, not a shader change: nothing recompiles (lessons 29).
 */
function marksOnTop(kit) {
  if (!kit?.grounds?.get || !kit.indicator) return;
  const pool = kit.grounds, get0 = pool.get.bind(pool), ind0 = kit.indicator.bind(kit);
  let onTop = false;
  pool.get = (...a) => { const it = get0(...a); if (it?.obj?.material) { it.obj.material.depthTest = !onTop; it.obj.renderOrder = onTop ? 40 : 0; } return it; };
  kit.indicator = (shape, opts) => { onTop = true; try { return ind0(shape, opts); } finally { onTop = false; } };
}

export async function startPlay(app, { W, char, at = null, cleared = {}, progress = () => {} }) {
  const { rules, D, T } = app;
  let L = effectiveLoadout(rules, D, char);
  // F3: the ground is the realm's, or a dungeon's walk grid while you are in one (js/client/dungeon.js)
  let G = null;
  const heightAt = (x, z) => (G ? G.y(x, z) : W.standY(x, z) + (app.base?.floorAt(x, z) || 0));     // (#362: the floor of your own house)
  const ov = W.ov;

  // ------------------------------------------------------------------ Oathwild's render pieces on the realm's scene
  progress('Waking the spell book', 0.72);
  const actors = createActors(ov, { rules, art: app.art, quality: W.quality === 'low' ? 'low' : 'medium', maxTabards: W.quality === 'low' ? 6 : 10 });
  // C3: on Low shadows (phones) bodies cast within ~30 m of the camera (Oathwild's 60 % of the box was 54 m: a monster
  // there throws a few pixels of shadow for a whole body's draws)
  if (app.shadowLevel === 'low' && actors.tune) actors.tune.shadowShare = 0.34;
  W.view.dropStandLights?.();       // the Spell Kit's own lights take their places (#350: the count never changes)
  const fx = await createFx(ov, { heightAt, quality: W.quality === 'low' ? 'low' : 'medium' });
  // R1: the spells' own lights (three.js point lights made with the Spell Kit): capped below, a storm of bolts lit the
  // ground round you pure white
  const spellLights = []; W.view.scene.traverse(o => { if (o.isPointLight) spellLights.push(o); });
  fx.looks = rules.data.casters?.look || {};
  marksOnTop(fx.kit);
  // F4: every spell's look is built from its parts (Spell Kit js/spellparts.js) — read from the row you really cast (your
  // talents and gear change it, so the look changes with them); ?looks=old keeps Oathwild's own mapping (before / after)
  let parts = null;
  const VARS = {};          // F5: the Spell Kit look variants by spell id (Oathwild's own + a shaped spell's flourish)
  if (fx.kit && new URLSearchParams(location.search).get('looks') !== 'old') {
    try {
      const [lib, vars] = await Promise.all([loadPartsLib(), fetch(PARTS_VARIANTS_URL).then(r => (r.ok ? r.json() : null)).catch(() => null)]);
      Object.assign(VARS, vars?.variants || {}, app.craftedVariants?.() || {});
      parts = installParts(fx.kit, { lib, variants: VARS, ultimate: id => id === L.ult, lite: W.quality === 'low',
        rowFor: id => { if (!rules.spells[id]) return null; try { return castRow(rules, char, id) || spellRow(rules, id, { rank: 1 }); } catch { return null; } } });
    } catch (err) { console.info('[farwilds] spell parts not used:', err.message); }
  }
  const moves = createMoves(actors);

  // ------------------------------------------------------------------ the sim and the hero
  const world = createSim(rules, { seed: ((app.seed || 1) * 7919) >>> 0 });
  world.walkable = (x, z) => { if (G) return G.walkable(x, z); const w = W.water(x, z); return w === null || w - W.ground(x, z) < 0.9; };
  const start = W.start;
  const here = at || start;
  char.id = HERO;
  const hero = addPlayer(world, char, { at: [here[0], here[1]], shrine: [start[0], start[1]] });
  const charge = createCharge(T, char.fw.ult || 0);
  const atk = createAttack(T), sk = createSkill(T);

  // ------------------------------------------------------------------ what is drawn
  const S = { units: new Map(), dying: new Set(), dead: null, killed: 0, cooldowns: {}, target: null, packs: new Map(), cleared: { ...cleared }, started: false, last: null, ring: null, bonusAt: new Map(), nightXp: new Set() };
  const drops = createDrops(ov.scene, { art: app.art, heightAt, T });
  const unitOf = id => S.units.get(id) || null;
  const rowOf = (spell, who) => { try { return (who === HERO && castRow(rules, char, spell)) || spellRow(rules, spell, { rank: 1 }); } catch { return null; } };
  const handsOf = id => { const b = actors.get(id)?.body?.bones; return b?.hand_l && b?.hand_r && actors.shown?.(id) !== false ? [b.hand_l, b.hand_r] : null; };
  const swings = fx.swingData ? createSwings({ fx, actors, moves, data: fx.swingData, unitOf, meId: () => HERO }) : null;
  if (swings) actors.swingHook = swings.hook;
  const look = createSpellLook({ fx, actors, moves, heightAt, rowOf, unitOf, handsOf, meId: () => HERO, shakeOn: () => app.settings.shake !== false && app.settings.gfx?.shake !== false, swings,
    unitsNear: (p, r) => [...S.units].filter(([, u]) => u.hostile && Math.hypot(u.x - p.x, u.z - p.z) < r).map(([id]) => id) });
  const cam = createCamera(W.view.camera, { T, phone: app.phone, groundAt: (x, z) => (G ? G.y(x, z) : Math.max(W.ground(x, z), W.water(x, z) ?? -1e9)), shake: ov.shakeOffset,
    solidsNear: (x, z, r) => ({ boxes: [...W.view.towns.colliders(x, z, r), ...(app.base?.boomBoxes(x, z, r) || [])], trunks: W.view.trees.colliders(x, z, r) }) });

  const gearLook = c => { const o = {}; for (const [s, it] of Object.entries(c.gear || {})) if (it) o[s] = { b: it.baseKey, s: it.subtype || null, r: it.rarity || null, two: !!it.twoHanded, c: it.weaponCategory || null, sh: !!it.isShield }; return o; };
  function infoOf(u) {
    if (u.kind === 'player') return { id: u.id, k: 'player', n: u.name, lv: u.level, side: u.side, mh: u.maxHp, mm: u.maxMp, ms: u.maxStamina, look: char.look, gear: gearLook(char) };
    return { id: u.id, k: u.kind, n: u.name, lv: u.level, side: u.side, mh: u.maxHp, def: u.defId, art: u.art, rank: u.rank || 'normal', ...(u.affixes?.length ? { ax: u.affixes } : {}), ...(u.fwProps?.length ? { fp: u.fwProps } : {}), ...(u.fwBoss ? { boss: true } : {}) };
  }
  function syncUnits(first = false, prune = true) {
    for (const u of world.units.values()) {
      let s = S.units.get(u.id);
      if (!s) {
        s = { id: u.id, info: infoOf(u), x: u.x, z: u.z, y: heightAt(u.x, u.z), ox: u.x, oz: u.z, sx: u.x, sz: u.z, facing: u.facing || 0, hostile: u.side === 'monsters', speed: 0, actedAt: -9, mh: u.maxHp, hp: u.hp };
        S.units.set(u.id, s);
        actors.unit(u.id, s.info, { me: u.id === HERO });
      }
      s.ox = first ? u.x : s.sx; s.oz = first ? u.z : s.sz; s.sx = u.x; s.sz = u.z;
      s.hp = u.hp; s.mh = u.maxHp; s.mp = u.mp; s.mm = u.maxMp; s.downed = !!u.downed; s.fl = u.casting || u.channel ? 1 : 0; s.u = u; s.lv = u.level;
    }
    if (prune) pruneUnits();
  }
  /** Bodies whose unit left the sim go (after the step's events are drawn: a death is read while its body is still known). */
  function pruneUnits() { for (const id of [...S.units.keys()]) if (!world.units.has(id)) { S.units.delete(id); actors.drop(id, { corpse: S.dying.has(id) }); S.dying.delete(id); } }
  syncUnits(true);
  function gearChanged() {
    parts?.refresh();
    refreshPlayer(world, HERO);
    const s = S.units.get(HERO); if (s) { s.info = infoOf(hero); actors.unit(HERO, s.info, { me: true }); }
    app.hud?.gearChanged?.();
  }

  // ------------------------------------------------------------------ packs: wake near the hero, sleep far away
  const town = W.town;
  const nearTown = (x, z) => !!app.base?.near(x, z) || (app.townList?.() || (town ? [town] : [])).some(t => Math.hypot(x - t.x, z - t.z) < (t.R || 60) + 40);
  /** A pack member's spot on open, dry, walkable ground near where the plan put it (or null). */
  function spotFor(x, z) {
    for (let k = 0; k < 6; k++) {
      const a = k * 2.1, r = k * 2.5, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (nearTown(px, pz)) return null;
      const w = W.water(px, pz); if (w !== null && w - W.ground(px, pz) > 0.4) continue;
      const g0 = W.ground(px, pz), g1 = W.ground(px + 1.5, pz), g2 = W.ground(px, pz + 1.5);
      if (Math.abs(g1 - g0) > 1.3 || Math.abs(g2 - g0) > 1.3) continue;
      if (W.view.trees.colliders(px, pz, 1.2).length) continue;
      return [px, pz];
    }
    return null;
  }
  /** F3: a pack member spawned as it is meant to be: an elite with its properties, a weather kind with its own name and
   *  colours, stronger at night, seeing less far in fog, dust or snow. */
  function spawnMember(m, spot, p, sky) {
    const u = spawnScaled(world, T, m.monster, m.level, spot, { camp: p.id, home: p.home, ...(m.elite ? { rank: D.elites.rank || 'champion' } : {}) });
    if (!u) return null;
    if (m.name) { u.name = m.name; u.baseName = m.name; }      // (C1: an elite of a named variant keeps the variant's name)
    if (m.recolour) u.fwRecolour = m.recolour;
    // C2: a monster that fights its own way (data/behave.json: charger, burrower, flier, caster, swarmer)
    if (m.kind) BH.add(u, m.kind);
    // C2: inside a corruption front every member is blighted (stronger, more XP; js/rules/corruption.js)
    if (m.blight && D.corruption) { const Bl = D.corruption.blight; u.maxHp = u.hp = Math.round(u.maxHp * Bl.hp); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * Bl.dmg))); if (u.xp) u.xp = Math.round(u.xp * Bl.xp); u.fwBlight = true; if (!m.name) { u.name = `${Bl.prefix} ${u.name}`; u.baseName = u.name; } }
    if (m.elite) makeElite(world, D, u, m.elite);
    if (u.xp && app.seasons) u.xp = Math.round(u.xp * app.seasons.mod('xp'));      // C2: the season's XP
    if (p.night) { const NB = nightBoost(D, true); u.maxHp = u.hp = Math.round(u.maxHp * NB.hp); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * NB.dmg))); u.fwNight = true; }
    const w = sky?.weatherOf?.(p.ring);
    const sight = (w?.sight ?? 1) * (p.night ? nightBoost(D, true).sight : 1);
    if (sight < 1 && u.aggroRange) u.aggroRange *= sight;
    return u;
  }
  function wakePacks() {
    if (G) return;                     // in a dungeon: its own monsters (js/client/dungeon.js)
    const now = Date.now();
    let awake = 0; for (const u of world.units.values()) if (u.kind === 'monster') awake++;
    // (C2: the corruption fronts: a pack inside one is blighted — js/client/corruption.js)
    const sky = { ...(app.sky?.packSky() || {}), frontAt: app.fronts?.at || null, season: app.seasons?.theme || null, packBonus: app.seasons?.mod('packs') || 0 };
    for (const p of packsNear(D, T, app.seed, hero.x, hero.z, T.spawnRadius, start, sky)) {
      if (S.packs.has(p.id)) continue;
      if (S.cleared[p.id] && now - S.cleared[p.id] < T.respawnSeconds * 1000) continue;
      if (awake + p.members.length > T.maxMonsters) break;
      // never in sight-line distance of where the hero arrives or stands up again (lessons 39)
      if (Math.hypot(p.home[0] - start[0], p.home[1] - start[1]) < T.safeRadius) continue;
      if (nearTown(p.home[0], p.home[1])) continue;
      const units = new Set();
      for (const m of p.members) {
        const spot = spotFor(m.at[0], m.at[1]); if (!spot) continue;
        const u = spawnMember(m, spot, p, sky);
        if (!u) continue;
        u.fwFlees = m.flees; u.fwPack = p.id; u.facing = Math.random() * 6.28;
        units.add(u.id); awake++;
      }
      if (units.size) S.packs.set(p.id, { pack: p, units });
    }
  }
  function sleepPacks() {
    if (G) return;
    for (const [id, P] of S.packs) {
      const d = Math.hypot(P.pack.home[0] - hero.x, P.pack.home[1] - hero.z);
      if (d < T.despawnRadius) continue;
      const fighting = [...P.units].some(uid => { const u = world.units.get(uid); return u && u.threat?.size; });
      if (fighting) continue;
      for (const uid of P.units) { world.units.delete(uid); }
      S.packs.delete(id);
    }
  }
  function packLost(uid) {
    for (const [id, P] of S.packs) {
      if (!P.units.delete(uid)) continue;
      if (!P.units.size) { S.packs.delete(id); S.cleared[id] = Date.now(); app.onCleared?.(S.cleared); app.onPackCleared?.(id); }
      return;
    }
  }
  /** Some kinds run off when badly hurt (data/bands.json `flees`): Oathwild's own fear makes them run. */
  function stepFlee() {
    for (const u of world.units.values()) {
      if (u.kind !== 'monster' || !u.fwFlees || u.fwFled || !u.alive) continue;
      if (u.hp > 0 && u.hp / u.maxHp < T.fleeShare) {
        u.fwFled = true;
        applyAura(rules, u, 'fear', { over: { seconds: T.fleeSeconds } });
        const s = S.units.get(u.id); if (s) app.hud.number(s.x, s.y + 2.2, s.z, 'Flees!', 'block', u.id);
      }
    }
  }

  // ------------------------------------------------------------------ marks on the ground (a monster's strong blow) and pools
  const tells = new Map(), pools = new Map();
  function tell(e) {
    const u = S.units.get(e.who);
    if (u) { actors.get(e.who)?.windup(e.seconds); u.actedAt = performance.now() / 1000 + e.seconds; }
    if (e.special === false || !e.tg) return;
    endTell(e.who);
    const g = e.tg, o = { at: { x: g.at[0], z: g.at[1] }, dir: { x: g.dir[0], z: g.dir[1] }, kind: 'danger', fill: 0 };
    if (g.shape === 'cone') Object.assign(o, { length: g.length, angle: g.angle, radius: g.length });
    else if (g.shape === 'line') Object.assign(o, { length: g.length, width: g.width });
    else if (g.shape === 'ring') Object.assign(o, { radius: g.radius, inner: g.inner });
    else Object.assign(o, { radius: g.radius });
    tells.set(e.who, { h: fx.indicator(g.shape === 'pool' ? 'circle' : g.shape, o), t0: e.at ?? world.t, seconds: e.seconds });
  }
  function endTell(id) { const t = tells.get(id); if (t) { t.h?.stop(); tells.delete(id); } }
  function pool(e) {
    const [c, edge] = POOL_COLOUR[e.element] || ['#ff7a50', '#7a1a08'];
    pools.set(e.id, { h: fx.indicator('circle', { at: { x: e.at[0], z: e.at[1] }, radius: e.radius, color: c, edge, fill: 0 }), t0: e.t0 ?? world.t, tick: e.tick || 1, until: (e.t0 ?? world.t) + (e.seconds || 5) });
  }
  function updateMarks() {
    for (const [id, t] of tells) { const f = telegraphFill(t.t0, t.seconds, world.t); if (f >= 1) { t.h?.flash?.(0.32) ?? t.h?.stop(); tells.delete(id); } else t.h?.set({ fill: f }); }
    for (const [id, p] of pools) { if (world.t >= p.until) { p.h?.stop(); pools.delete(id); } else p.h?.set({ fill: Math.max(0, world.t - p.t0) % p.tick / p.tick }); }
  }

  // ------------------------------------------------------------------ the sim's events, drawn
  const posOf = id => { const u = S.units.get(id); return u ? [u.x, u.y ?? heightAt(u.x, u.z), u.z] : null; };
  const sfx = (id, o) => app.sfx(id, o);
  const refusedAt = new Map();
  function onEvent(e) {
    swings?.event(e);
    switch (e.t) {
      case 'hit': {
        const p = posOf(e.to);
        const target = S.units.get(e.to);
        // F3: a dragon up on its perch cannot be touched (its health is held: js/client/boss.js)
        if (untouch(e.to)) { if (p && e.from === HERO && performance.now() - (S.reachSaid || 0) > 900) { S.reachSaid = performance.now(); app.hud.number(p[0], p[1] + 2 + aloftOf(e.to), p[2], 'Out of reach', 'block', e.to); } break; }
        EF.hit(e);
        IM.hit(e, e.spell ? rowOf(e.spell, e.from) : null);
        chainLook(e);
        if (p) app.hud.number(p[0], p[1] + 1.6, p[2], `${Math.round(e.amount)}${e.crit ? '!' : ''}`, e.to === HERO ? 'hurt' : e.from === HERO ? (e.crit ? 'crit' : 'mine') : 'other', e.to);
        actors.get(e.to)?.act('hit');
        const from = S.units.get(e.from);
        if (from) actors.get(e.to)?.flinch(from.x, from.z, !!e.crit || e.amount >= (target?.mh || 1e9) * 0.18);
        if (from && !e.spell && !e.vis && performance.now() / 1000 - (from.swungAt || 0) > 0.35) { from.swungAt = from.actedAt = performance.now() / 1000; actors.get(e.from)?.act('attack'); }
        const lk = look.hit(e) || { scale: 1 };
        if (p && e.spell) { const a = [p[0], p[1] + 1.1, p[2]]; fx.impact(a, e.spell, e.element, 1.2, lk); fx.noteHit(a, e.spell); }
        else if (p && e.vis) fx.impact([p[0], p[1] + 1.1, p[2]], fx.kit ? fx.kit.visualFor(null, { kind: 'bolt', element: e.element }) : null, e.element, 0.7);
        // (C2, owner 12-28 "no effects": a weapon blow had no flash of its own) a weapon hit sparks where it lands, bigger on a crit
        else if (p && (e.from === HERO || e.to === HERO)) fx.impact([p[0], p[1] + 1.1, p[2]], null, e.element || 'physical', e.crit ? 1.15 : 0.75);
        if (e.to === HERO) { S.hurtAt = world.t; charge.hurt(); app.hud.hurt(); sfx(e.crit ? 'melee.crit' : 'melee.hit'); }
        else if (e.from === HERO) { charge.hit(); if (target?.hostile) S.target = e.to; sfx(e.crit ? 'melee.crit' : e.spell ? `spell.${e.element === 'ice' ? 'ice' : e.element || 'physical'}.impact` : 'melee.hit'); }
        break;
      }
      case 'tick': { const p = posOf(e.to); if (p && (e.to === HERO || S.units.get(e.to)?.hostile)) app.hud.number(p[0], p[1] + 1.4, p[2], String(Math.round(e.amount)), 'tick', e.to); break; }
      case 'heal': {
        const p = posOf(e.to); if (p && e.amount > 0 && e.to === HERO) { app.hud.number(p[0], p[1] + 1.6, p[2], `+${Math.round(e.amount)}`, 'heal', e.to); sfx('heal'); }
        // (C2, owner 12-28 "no effects": a heal showed only its number) a spell's heal glows on the body it mends (at most
        // one a body every 0.7 s: a heal over time does not flicker)
        const tH = performance.now(), hk = `h${e.to}`;
        if (p && e.amount > 0 && e.spell && tH - (refusedAt.get(hk) || 0) > 700 && !S.units.get(e.to)?.hostile) { refusedAt.set(hk, tH); const el = rowOf(e.spell, e.from)?.element || 'holy'; fx.impact([p[0], p[1] + 1, p[2]], e.spell, el, 1.15); fx.ground([p[0], p[1], p[2]], e.spell, el, 1.8, 1.2); }
        break;
      }
      case 'attack': if (!e.off) look.attack(e); if (e.who === HERO) sfx('wand.bolt'); break;
      case 'miss': { const p = posOf(e.to || e.who); if (p && e.to && (e.who === HERO || e.to === HERO)) app.hud.number(p[0], p[1] + 1.6, p[2], e.dodged ? 'Dodged' : 'Miss', 'miss', e.to); if (e.who === HERO) sfx('melee.swing'); break; }
      case 'swing': { const u = S.units.get(e.who), a = actors.get(e.who), t = performance.now() / 1000; if (!u) break; if (a) { a.swingContact = e.hitIn || null; a.swingHand = e.hand || null; } if (t - (u.swungAt || 0) > 0.2) { u.swungAt = u.actedAt = t; a?.act('attack'); } break; }
      case 'cast': look.cast(e); if (e.who === HERO) { S.castAt = performance.now() / 1000; sfx('cast.start'); if (e.spell === L.ult) ultLands(e); } break;
      case 'projectile': { const u = S.units.get(e.who); if (u) { u.actedAt = performance.now() / 1000; if (!e.spell) actors.get(e.who)?.act(e.cast ? 'cast' : 'attack'); } break; }
      case 'zone': if (e.hostile) pool(e); else fx.ground([e.at[0], heightAt(e.at[0], e.at[1]), e.at[1]], e.spell, rowOf(e.spell, e.who)?.element, e.radius, e.seconds); break;
      case 'zoneEnd': { const p = pools.get(e.id); if (p) { p.h?.stop(); pools.delete(e.id); } break; }
      case 'death': {
        S.dying.add(e.who); endTell(e.who); IM.death(e);
        const u = S.units.get(e.who);
        if (u && u.hostile) { app.onKill?.({ def: u.info.def, id: e.who, unit: u.u || null, level: u.lv }); }
        // F3: what this one earns on top (an elite's properties, the night) — read when its corpse's loot comes (same spot)
        if (u?.u && (u.u.fwProps || u.u.fwNight || u.u.fwBoss)) S.bonusAt.set(`${Math.round(e.at[0] * 10)},${Math.round(e.at[1] * 10)}`, { props: u.u.fwProps || [], night: !!u.u.fwNight, boss: !!u.u.fwBoss, dragon: u.u.fwSpecial === 'dragon' });
        if (u?.u?.fwNight) S.nightXp.add(e.who);
        if (u?.u?.fwProps) EF.death(u.u, v => adoptOne(v, u.u.fwPack));
        if (u && u.hostile) { u.hp = 0; sfx(/rat|bat|troll|wolf|bear|boar|lion|bristle|drake/.test(u.info.def || '') ? 'death.beast' : 'death.humanoid'); S.killed++; charge.kill(); }
        if (S.target === e.who) S.target = null;
        packLost(e.who);
        break;
      }
      case 'loot': lootFrom(e); break;
      case 'downed': if (e.who === HERO) { TR?.reset(); actors.get(HERO)?.act('death'); S.dead = { at: performance.now() / 1000 }; app.hud.dead(true); sfx('death.humanoid'); } break;
      case 'respawned': if (e.who === HERO) { actors.get(HERO)?.revive(); S.dead = null; app.hud.dead(false); sfx('revive'); } break;
      case 'xp': if (e.who === HERO) { if (e.from && S.nightXp?.has(e.from)) { const k = nightBoost(D, true).xp - 1, add = Math.round((e.amount || 0) * k); if (add > 0) { char.xp = (char.xp || 0) + add; e.amount += add; } S.nightXp.delete(e.from); } const bk = D.homestead ? blessed(D, char.fw) : 0; if (bk > 0 && e.amount > 0) { const add = Math.round(e.amount * bk); char.xp = (char.xp || 0) + add; e.amount += add; } const r = gainXp(rules, char, 0); if (e.amount) app.hud.xp(e.amount); for (const lv of r.levels) levelGained(lv); } break;
      case 'dodge': actors.get(e.who)?.roll(e.seconds || 0.3); if (e.who === HERO) dodgeLook(e); break;
      case 'knock': IM.knock(e); actors.get(e.who)?.knock(e, 0); look.knock(e); break;
      case 'leap': actors.get(e.who)?.leap({ air: e.air, len: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]), delay: 0 }); look.leap(e); break;
      case 'rush': actors.get(e.who)?.lunge({ seconds: e.seconds, delay: 0 }); look.rush(e); break;
      case 'blink': look.blink(e); break;
      case 'land': look.land(e); if (e.who === HERO) sfx('melee.crit'); break;
      case 'burst': look.burst(e); sfx('melee.crit'); break;
      case 'windup': tell(e); break;
      case 'windupEnd': endTell(e.who); break;
      case 'meteor': look.meteor(e); break;
      case 'castEnd':
        if (e.who !== HERO) break;
        // #355: an Ultimate that never went off gives its charge back, and says so
        if (e.spell === L.ult) { charge.set(1); IN.ultWinding = false; app.toast(e.why === 'dodge' ? 'You dodged out of your Ultimate. Its charge is back.' : 'Your Ultimate was broken off. Its charge is back.', '', 2400); }
        break;
      case 'channelEnd': look.channelEnd(e); break;
      case 'interrupt': { const p = posOf(e.who); if (p) app.hud.number(p[0], p[1] + 2, p[2], 'Interrupted', 'block', e.who); endTell(e.who); break; }
      case 'refused': {
        if (e.who !== HERO || !e.why || !e.spell) break;
        const wait = /not ready \((\d+)s\)/.exec(e.why), k = e.spell, now = performance.now();
        if (wait && Number(wait[1]) <= 2) break;
        if (now < (refusedAt.get(k) || 0)) break;
        refusedAt.set(k, now + (wait ? Math.max(3, Number(wait[1]) - 2) * 1000 : 2500));
        app.toast(e.why, 'bad', 1600); break;
      }
      default: break;
    }
  }
  function lootFrom(e) {
    const c = world.containers.get(e.container);
    world.containers.delete(e.container);
    if (!c) return;
    const p = { x: e.at[0], z: e.at[1] };
    // F3: an elite's properties and the night earn more rolls, and a chance to roll a plain piece again for a better one
    const key = `${Math.round(e.at[0] * 10)},${Math.round(e.at[1] * 10)}`, bonus = S.bonusAt.get(key); S.bonusAt.delete(key);
    const EL = bonus?.props?.length ? eliteLoot(D, bonus.props) : { rolls: 0, upgrade: 0, goldK: 1 };
    const extra = EL.rolls + (bonus?.night ? nightBoost(D, true).lootRolls : 0) + (bonus?.boss ? 2 : 0);
    const rolls = 1 + Math.floor(extra) + (world.rng() < extra % 1 ? 1 : 0);
    rollInto(p, { level: c.level, table: c.table, family: c.family, monster: c.monster, name: c.name }, rolls, EL.upgrade + (bonus?.boss ? 0.5 : 0), EL.goldK,
      { kind: bonus?.dragon ? 'dragon' : bonus?.boss ? (G ? 'dungeonBoss' : 'boss') : bonus?.props?.length ? 'elite' : 'normal' });
  }
  /** n loot rolls at a spot (F3: shared by corpses, elites, the night and dungeon chests); `better` = the chance a plain
   *  piece is rolled again; gold × goldK. */
  function rollInto(p, o, n = 1, better = 0, goldK = 1, set = { kind: 'normal' }) {
    let gold = 0;
    // F5: a piece of one of this ring's biome sets, by the kind of kill (or the chest's tier); in a dungeon, its ring
    if (set && D.sets) {
      const ring = set.ring || (G && app.dungeons?.inside?.site?.ring) || ringAt(D, distanceOf(p.x, p.z, start)).id;
      const piece = setDrop(rules, D, { ring, kind: set.kind || 'normal', tier: set.tier || 0, level: o.level, rng: world.rng });
      if (piece) { drops.add({ item: piece }, { x: p.x + (world.rng() - 0.5) * 1.2, z: p.z + (world.rng() - 0.5) * 1.2 }); app.onSetDrop?.(piece); }
    }
    // C2: the season's extra loot (a share of a roll) and gold
    const sl = app.seasons?.mod('loot') || 0; if (sl > 0) n += Math.floor(sl) + (world.rng() < sl % 1 ? 1 : 0);
    goldK *= app.seasons?.mod('gold') || 1;
    for (let k = 0; k < n; k++) {
      const r = rollLoot(rules, char, { ...o, rng: world.rng });
      gold += r.gold;
      for (let it of r.items) {
        if (better > 0 && (!it.rarity || it.rarity === 'normal') && world.rng() < better) { const again = rollLoot(rules, char, { ...o, rng: world.rng }).items.find(x => x.rarity && x.rarity !== 'normal'); if (again) it = again; }
        drops.add({ item: it }, { x: p.x + (k ? (world.rng() - 0.5) * 1.6 : 0), z: p.z + (k ? (world.rng() - 0.5) * 1.6 : 0) });
      }
    }
    gold = Math.round(gold * goldK);
    if (gold > 0) drops.add({ gold }, p);
  }
  /** The class's own dodge (data/loadouts.json dodge): the roll is Oathwild's; how it looks is the class's. */
  function dodgeLook(e) {
    const st = L.dodge.style, el = L.dodge.element || 'physical';
    const from = [hero.x, heightAt(hero.x, hero.z) + 1, hero.z];
    const to = [hero.x + e.dir[0] * (rules.data.combat.stamina.dodgeMetres || 4), 0, hero.z + e.dir[1] * (rules.data.combat.stamina.dodgeMetres || 4)];
    to[1] = heightAt(to[0], to[2]) + 1;
    const vis = L.dodge.look && fx.kit ? L.dodge.look : null;
    const a = actors.get(HERO);
    if (st === 'blink' || st === 'shadowstep') {
      // (owner 12-28: "dodging character goes invisible for a sec") the body never hides: a flash where you were, one
      // where you land, and the body dashes across between them (the roll's own move) — the blink reads by its flashes
      fx.impact(from, vis, el, 1.1);
      a?.lunge?.({ seconds: e.seconds || 0.25, delay: 0 });
      setTimeout(() => fx.impact([hero.x, heightAt(hero.x, hero.z) + 1, hero.z], vis, el, 1.1), (e.seconds || 0.25) * 900);
    } else if (st === 'charge') {
      a?.lunge?.({ seconds: e.seconds || 0.3, delay: 0 });
      fx.impact(to, vis, el, 0.9);
    } else if (st === 'leap') {
      a?.leap?.({ air: e.seconds || 0.3, len: Math.hypot(to[0] - from[0], to[2] - from[2]), delay: 0 });
      setTimeout(() => fx.impact([hero.x, heightAt(hero.x, hero.z) + 0.2, hero.z], vis, el, 0.8), (e.seconds || 0.3) * 1000);
    } else if (st === 'dash') {
      fx.impact(from, vis, el, 0.7);
    }
    app.hud.dodged(DODGE_COLOUR[el]);
    sfx('melee.swing');
  }
  function levelGained(lv) {
    refreshPlayer(world, HERO, { full: true });
    const p = [hero.x, heightAt(hero.x, hero.z), hero.z];
    fx.impact([p[0], p[1] + 1, p[2]], null, 'holy', 2.2);
    fx.ground(p, null, 'holy', 4, 1.6);
    app.cue('levelup');
    app.hud.levelCard(lv);
    if (lv === D.travel.stable.level && !stableRefusal(D, char.fw, { level: lv, gold: Infinity })) setTimeout(() => app.toast('You are ready to ride. The stable master in any town will sell you a horse.', 'good', 5200), 3500);
    gearChanged();
    app.save?.();
  }

  // ------------------------------------------------------------------ the buttons → the sim's input
  let TR = null;
  const IN = { attackUntil: -1, power: false, casts: [], dodge: false, swungAt: hero.swingAt, aiming: null, aimH: null };
  const now = () => performance.now() / 1000;
  /** The nearest living foe within r metres, preferring ones ahead (dir) — what a phone's tap is aimed at. */
  function nearestFoe(r, dir = null) {
    let best = null, bd = Infinity;
    for (const u of world.units.values()) {
      if (u.kind !== 'monster' || !u.alive || u.temper === 'skittish' || untouch(u.id)) continue;
      const dx = u.x - hero.x, dz = u.z - hero.z, d = Math.hypot(dx, dz);
      if (d > r) continue;
      const ahead = dir ? (dx * dir.x + dz * dir.z) / (d || 1) : 0;
      const score = d - ahead * 4;
      if (score < bd) { bd = score; best = u; }
    }
    return best;
  }
  function moveDir() {
    const st = app.controls.state, km = app.controls.keyMove();
    const m = km || st.move;
    if (!m || (!m.x && !m.y)) return null;
    const { fwd, right } = cam.dirs();
    const x = right.x * m.x + fwd.x * m.y, z = right.z * m.x + fwd.z * m.y, l = Math.hypot(x, z) || 1;
    return { x: x / l, z: z / l, k: Math.min(1, Math.hypot(m.x, m.y)) };
  }
  function cursorGround() {
    const c = app.controls.state.cursor;
    if (!c || app.controls.state.device !== 'keys' || performance.now() - c.at > 4000) return null;
    const p = W.view.ctl.pick(c.nx, c.ny);
    if (p) return { x: p[0], z: p[2] };
    // the mouse on the sky (#358: you can look up now): far off that way
    const { fwd, right } = cam.dirs(), V = W.view.camera, s = c.nx * Math.tan(V.fov * Math.PI / 360) * V.aspect;
    return { x: hero.x + (fwd.x + right.x * s) * 60, z: hero.z + (fwd.z + right.z * s) * 60 };
  }
  function faceDir() { return { x: Math.sin(hero.facing), z: Math.cos(hero.facing) }; }
  /** Where the big spell would land while Skill is held: the drag (touch), the right stick (pad) or the cursor (mouse). */
  function aimPoint(row) {
    const range = Math.min(row?.range || 12, 30);
    const st = app.controls.state;
    if (st.device === 'keys') { const g = cursorGround(); if (g) { const dx = g.x - hero.x, dz = g.z - hero.z, d = Math.hypot(dx, dz); const k = d > range ? range / d : 1; return { x: hero.x + dx * k, z: hero.z + dz * k }; } }
    let v = null;
    if (st.device === 'touch' && st.aim && Math.hypot(st.aim.dx, st.aim.dy) > 12) { const { fwd, right } = cam.dirs(); const sx = st.aim.dx, sy = -st.aim.dy; const len = Math.min(range, Math.hypot(sx, sy) * T.aimMetresPerPx); const l = Math.hypot(sx, sy); v = { x: (right.x * sx + fwd.x * sy) / l * len, z: (right.z * sx + fwd.z * sy) / l * len }; }
    else if (st.device === 'pad' && st.padAim && Math.hypot(st.padAim.x, st.padAim.y) > 0.2) { const { fwd, right } = cam.dirs(); const m = st.padAim; const len = Math.min(1, Math.hypot(m.x, m.y)) * range; const l = Math.hypot(m.x, m.y); v = { x: (right.x * m.x + fwd.x * m.y) / l * len, z: (right.z * m.x + fwd.z * m.y) / l * len }; }
    if (v) return { x: hero.x + v.x, z: hero.z + v.z };
    const f = nearestFoe(range, faceDir());
    if (f) return { x: f.x, z: f.z };
    const d = faceDir(); return { x: hero.x + d.x * range * 0.6, z: hero.z + d.z * range * 0.6 };
  }
  function queueCast(spell, at, { foe = null, big = false } = {}) {
    const row = castRow(rules, char, spell); if (!row) return false;
    // #359: a spell goes where it was aimed. The sim turns a wound-up spell to wherever the input aims as it goes off, so
    // the spot is kept here and buildInput aims at it until the spell is away (a quick spell at a foe follows that foe)
    IN.lock = { spell, at: { x: at.x, z: at.z }, foe, big, t: world.t };
    IN.casts.push({ spell, at: [at.x, heightAt(at.x, at.z), at.z] });
    look.press(spell, row);
    return true;
  }
  /** #354: mana is what limits a spell now, so a press without enough says so (and does nothing else). */
  function noMana(row) {
    if (!row || (hero.mp || 0) >= (row.mp || 0)) return false;
    if (now() - (IN.manaSaid || -9) > 1.2) { IN.manaSaid = now(); app.toast(`Not enough mana for ${row.name}: hit something to get some back.`, 'bad', 1800); app.hud.noMana?.(); }
    return true;
  }
  /** The big spell at once, where it would be aimed now (the action bar's own slot, clicked). */
  function castHold() { if (!S.started || S.dead || TR?.holdsMove()) return; TR?.fightPressed(); const row = rowOf(L.hold, HERO); if (row && !noMana(row)) queueCast(L.hold, aimPoint(row), { big: true }); }
  /** One of the buttons, from any device. */
  function act(name, phase, extra = {}) {
    if (!S.started || S.dead) { if (phase === 'up') { atk.cancel(); sk.cancel(); stopAim(); } return; }
    // F2: no fighting in the air, on a wall or in a boat; a fight button gets you off a mount first
    // #360: Jump is its own button (js/client/travel.js jump: a hop, off a ledge, the glider, a climb, a leap)
    if (name === 'jump') { if (phase === 'down') { if (TR) TR.jump(moveDir()); else actors.get(HERO)?.leap?.({ air: 0.6, len: 4, delay: 0 }); } return; }
    if (name === 'dodge' && TR?.holdsMove()) return;
    if (name !== 'dodge' && TR) {
      if (TR.holdsMove() && !TR.hopping) { if (phase === 'up') { atk.cancel(); sk.cancel(); stopAim(); app.controls.state.skillHeld = false; } return; }
      if (phase === 'down') TR.fightPressed();
    }
    const t = now();
    if (name === 'attack') {
      // F5: Attack on a node, a tree or a beaten beast gathers it (js/client/gather.js) when no foe is near
      if (phase === 'down' && !G && GA?.tryGather()) { IN.gathered = true; return; }
      if (phase === 'up' && IN.gathered) { IN.gathered = false; atk.cancel(); return; }
      if (phase === 'down') { atk.down(t); return; }
      const what = atk.up(t);
      if (what === 'finisher') {
        const f = nearestFoe(T.autoAimMetres, faceDir());
        const p = f ? { x: f.x, z: f.z } : (() => { const d = faceDir(); return { x: hero.x + d.x * 3, z: hero.z + d.z * 3 }; })();
        if (!castRefusal(world, hero, L.finisher) && queueCast(L.finisher, p)) { atk.finished(); app.hud.finisher(); return; }
        atk.finished();
      }
      IN.attackUntil = world.t + 0.5; IN.power = what === 'heavy';
      if (what === 'heavy') app.hud.heavy();
      look.pressAttack(char.gear?.weapon?.weaponCategory === 'magic' ? 'wand' : 'swing');
    } else if (name === 'skill') {
      if (phase === 'down') { sk.down(t); app.controls.state.skillHeld = true; return; }
      app.controls.state.skillHeld = false;
      const what = sk.up(t);
      const spell = what === 'big' ? L.hold : L.tap;
      const row = rowOf(spell, HERO);
      let p, foe = null;
      if (what === 'big') p = aimPoint(row);
      else { const g = cursorGround(); const f = nearestFoe(Math.min(row?.range || T.autoAimMetres, T.autoAimMetres), faceDir()); foe = f?.id || null; p = f ? { x: f.x, z: f.z } : g || (() => { const d = faceDir(); return { x: hero.x + d.x * 8, z: hero.z + d.z * 8 }; })(); }
      stopAim();
      if (noMana(row)) return;
      queueCast(spell, p, { foe, big: what === 'big' });
    } else if (name === 'dodge') {
      if (phase !== 'down') return;
      if (TR?.riding) TR.dismount(false);
      IN.dodge = true;
    } else if (name === 'ult') {
      if (phase !== 'down' || !charge.full) return;
      const row = castRow(rules, char, L.ult); if (!row) return;
      // the charge pays for it: the wait and the mana are set aside for this one cast
      hero.cooldowns[L.ult] = 0;
      const mp0 = hero.mp; hero.mp = Math.max(hero.mp, (row.mp || 0) * 2 + 5);
      const why = castRefusal(world, hero, L.ult);
      hero.mp = mp0;
      if (why) { app.toast(why, 'bad', 1800); return; }        // (#355: it said nothing and nothing happened)
      IN.ultFree = true;
      charge.use();
      const f = nearestFoe(Math.min(row.range || 14, 20), faceDir());
      const p = f ? { x: f.x, z: f.z } : (() => { const d = faceDir(); return { x: hero.x + d.x * 6, z: hero.z + d.z * 6 }; })();
      queueCast(L.ult, p, { big: true });
      app.hud.ultimate(row.name);
      sfx('kill.elite');
    }
  }
  function stopAim() { if (IN.aimH) { IN.aimH.stop(); IN.aimH = null; } }
  /** A spell's true shape on the ground, aimed at p (the aiming mark, and the mark that stays while it winds up). */
  function markOf(row, p) {
    const k = targetKind(row), me = S.units.get(HERO) || hero;
    const dx = p.x - hero.x, dz = p.z - hero.z, l = Math.hypot(dx, dz) || 1, dir = { x: dx / l, z: dz / l }, from = { x: me.x, z: me.z };
    const o = k === 'line' ? { at: from, dir, length: Math.max(4, row.range || row.reach || 10), width: row.width || 2, kind: 'valid' }
      : k === 'cone' ? { at: from, dir, radius: row.reach || 6, length: row.reach || 6, angle: row.arc || 1.2, kind: 'valid' }
      : k === 'self' ? { at: from, radius: row.radius || 5, kind: 'valid' }
      : { at: p, radius: row.radius || row.explode?.radius || 3, kind: 'valid' };
    return { shape: k === 'line' ? 'line' : k === 'cone' ? 'cone' : 'circle', o };
  }
  /** #359: the big spell's mark stays where you put it, filling, until the spell goes off. */
  function updateCastMark() {
    const c = castState(hero), lk = IN.lock;
    if (!c || !lk?.big || lk.spell !== c.spell || S.dead) { if (IN.castH) { IN.castH.stop(); IN.castH = null; } return; }
    const row = rowOf(c.spell, HERO); if (!row) return;
    const { shape, o } = markOf(row, lk.at); o.fill = c.k;
    if (!IN.castH) IN.castH = fx.indicator(shape, o); else IN.castH.set(o);
  }
  /** While Skill is held long enough: the big spell's true shape on the ground where it would go. */
  function updateAim() {
    if (!sk.aiming(now()) || S.dead) { stopAim(); return; }
    const row = rowOf(L.hold, HERO); if (!row) return;
    const { shape, o } = markOf(row, aimPoint(row));
    if (!IN.aimH || IN.aimShape !== shape) { stopAim(); IN.aimH = fx.indicator(shape, o); IN.aimShape = shape; } else IN.aimH.set(o);
  }

  function buildInput() {
    const inp = {};
    const mv = moveDir();
    if (mv) inp.move = { x: mv.x, z: mv.z };
    // aim: the cursor (mouse), else the nearest foe ahead, else the way you go
    let a = null;
    const g = cursorGround();
    if (g) { const dx = g.x - hero.x, dz = g.z - hero.z, l = Math.hypot(dx, dz); if (l > 0.3) a = { x: dx / l, z: dz / l }; }
    const fighting = world.t < IN.attackUntil || IN.casts.length;
    if (!a && fighting) { const f = nearestFoe(Math.max(6, T.autoAimMetres * 0.6), mv || faceDir()); if (f) { const l = Math.hypot(f.x - hero.x, f.z - hero.z) || 1; a = { x: (f.x - hero.x) / l, z: (f.z - hero.z) / l }; } }
    if (!a && mv) a = mv;
    if (!a) a = faceDir();
    inp.aim = { origin: [hero.x, heightAt(hero.x, hero.z) + 1.4, hero.z], dir: [a.x, 0, a.z] };
    if (world.t < IN.attackUntil) { inp.attack = true; if (IN.power) inp.power = true; }
    const c = IN.casts.shift();
    if (c) {
      const dx = c.at[0] - hero.x, dz = c.at[2] - hero.z, l = Math.hypot(dx, dz);
      if (l > 0.3) inp.aim.dir = [dx / l, 0, dz / l];
      inp.cast = { spell: c.spell, at: c.at, held: false };
    }
    // #359: the spell in hand goes where it was put, whatever the mouse does and whoever hits you
    const lk = IN.lock;
    if (lk && !c && (hero.casting?.spell === lk.spell || hero.queued?.spell === lk.spell)) {
      const f = lk.foe && world.units.get(lk.foe); if (f?.alive) { lk.at.x = f.x; lk.at.z = f.z; }
      const dx = lk.at.x - hero.x, dz = lk.at.z - hero.z, l = Math.hypot(dx, dz); if (l > 0.3) inp.aim.dir = [dx / l, 0, dz / l];
    }
    if (IN.dodge) { inp.dodge = true; IN.dodge = false; }
    if (TR?.holdsMove()) { delete inp.move; delete inp.dodge; }
    return inp;
  }

  // ------------------------------------------------------------------ F4: the Ultimate's punch, chains and beams, bolts in flight
  const ults = [];
  function ultLands(e) {
    const row = rowOf(e.spell, HERO); if (!row) return;
    const at = e.at ? [e.at[0], e.at[1]] : [hero.x, hero.z];
    const far = Math.hypot(at[0] - hero.x, at[1] - hero.z);
    const wait = (row.delay || 0) + (row.shape === 'bolt' ? far / 32 : row.shape === 'leap' ? 0.5 : 0.15);
    ults.push({ t: world.t + wait, at, row });
  }
  /** a chain or a beam spell of yours: its arc from your hand to each body it hits (the sim's hits; Oathwild draws none) */
  function chainLook(e) {
    if (!fx.kit || !e.spell || e.from !== HERO) return;
    const row = rowOf(e.spell, HERO); if (!row || row.shape !== 'beam' || !row.channel) return;
    const t = actors.get(e.to)?.root, h = handsOf(HERO)?.[1]; if (!t || !h) return;
    const from = new THREE.Vector3(); h.getWorldPosition(from);
    const to = t.position.clone(); to.y += 1.1;
    try { fx.kit.beam(from, [to], fx.kit.visualFor(e.spell), { seconds: Math.min(0.45, row.repeatEvery || 0.35) }); } catch { /* a look only */ }
  }
  const handAt = (x, z) => { for (const [id, u] of S.units) if (Math.abs(u.x - x) < 1.3 && Math.abs(u.z - z) < 1.3) { const h = handsOf(id)?.[1]; if (h) { const v = new THREE.Vector3(); h.getWorldPosition(v); return [v.x, v.y, v.z]; } } return null; };
  function syncBolts() {
    if (!fx.bolts) return;
    const list = [];
    for (const p of world.projectiles) { if (p.ghost && !p.ctx?.spell) continue; list.push([p.id, p.x, p.z, p.dx, p.dz, p.speed, p.ctx?.spell || null]); }
    if (list.length) S.boltsSeen = (S.boltsSeen || 0) + 1;
    fx.bolts(list, spell => rowOf(spell, HERO)?.element || 'physical', { handNear: handAt, rowOf: spell => rowOf(spell, HERO) });
  }

  // ------------------------------------------------------------------ one sim step
  let wakeT = 0;
  function stepOnce() {
    const before = new Map();
    for (const u of world.units.values()) before.set(u.id, { x: u.x, z: u.z });
    const input = S.dead || app.paused ? {} : buildInput();
    const swingBefore = hero.swingAt;
    // the Ultimate is paid by its charge: for its one step the mana it costs is there (and given back after)
    // (a spell with a wind-up is paid when it goes off: the mana stays there until then)
    const starts = input.cast && IN.ultFree && input.cast.spell === L.ult;
    if (starts) { IN.ultFree = false; IN.ultWinding = true; }
    const free = IN.ultWinding, mm = hero.maxMp, mp1 = hero.mp;
    if (free) { hero.maxMp = Math.max(mm, 9999); hero.mp = hero.maxMp; }
    letWalk(D, hero);                                  // #354: nobody is rooted while casting
    const events = simStep(world, STEP, { [HERO]: input });
    if (free) { hero.maxMp = mm; hero.mp = Math.min(mm, mp1); if (hero.casting?.spell !== L.ult) IN.ultWinding = false; }
    manaBack(D, hero, events);
    if (hero.swingAt !== swingBefore && hero.swingAt > world.t) { atk.swung(now()); IN.attackUntil = -1; IN.power = false; }
    for (const u of world.units.values()) {
      const b = before.get(u.id);
      if (!b || (b.x === u.x && b.z === u.z)) continue;
      const me = u.kind === 'player';
      if (me && TR?.holdsMove()) continue;                             // in the air, on a wall, in a boat: travel.js moves it
      if (me && TR) { const k = TR.speedK() * (world.t < (S.swift?.until || 0) ? 1 + S.swift.k : 1) * (app.hazard?.speedK() ?? 1); if (k !== 1) { u.x = b.x + (u.x - b.x) * k; u.z = b.z + (u.z - b.z) * k; } }
      if (G) { const s = G.settle(b, { x: u.x, z: u.z }, { body: me ? 0.4 : Math.min(0.9, (u.size || 1) * 0.45) }); u.x = s.x; u.z = s.z; if (me) u.swimming = false; continue; }
      const s = W.settle(b, { x: u.x, z: u.z }, { r: me ? 0.4 : Math.min(1.2, (u.size || 1) * 0.5), monster: !me, maxSlope: me && TR ? TR.maxSlope() : null });
      u.x = s.x; u.z = s.z;
      if (me) { u.swimming = !!s.swim; if (s.blocked) S.wallAt = world.t; TR?.afterGround(b, s); }
    }
    TR?.step(STEP);
    BF.step(); BH.step(); EF.step(); G?.step?.(STEP);
    stepFlee();
    syncUnits(false, false);
    for (const e of events) { try { onEvent(e); } catch (err) { console.warn('[farwilds] event', e.t, err); } }
    pruneUnits(); IM.pruned();
    // F4: the Ultimate's ring of force where it lands; bolts drawn in flight (the sim's projectiles)
    for (let i = ults.length - 1; i >= 0; i--) if (world.t >= ults[i].t) { const u = ults.splice(i, 1)[0]; IM.ultimate(u.at, u.row); }
    syncBolts();
    if ((wakeT -= STEP) <= 0) { wakeT = 0.5; sleepPacks(); wakePacks(); }
    // loot underfoot: gold and gear are picked up by walking over them
    const got = drops.collect(hero.x, hero.z, T.pickupMetres, it => (char.bag || []).length < T.bagSize);
    if (got.gold > 0) { char.gold = (char.gold || 0) + got.gold; app.hud.gold(got.gold); sfx('pickup.normal'); }
    for (const it of got.items) { (char.bag ||= []).push(it); app.hud.picked(it); app.onPickup?.(it); sfx(`pickup.${it.setId ? 'set' : it.isUnique ? 'unique' : it.rarity || 'normal'}`); app.onBag?.(); }
    if (got.full && performance.now() - (S.fullT || 0) > 6000) { S.fullT = performance.now(); app.toast('Your bag is full. Open it and drop something.', 'bad', 3000); }
    S.cooldowns = Object.fromEntries(Object.entries(hero.cooldowns || {}).map(([k, v]) => [k, Math.max(0, v - world.t)]));
    char.fw.ult = charge.value;
    // the ring you are in: said once when it changes
    const ring = ringAt(D, distanceOf(hero.x, hero.z, start));
    if (!G && ring.id !== S.ring) { const first = S.ring == null; S.ring = ring.id; if (!first) app.hud.ringCard(ring, levelSpread(T, distanceOf(hero.x, hero.z, start))); }
  }

  // ------------------------------------------------------------------ the frame
  let acc = 0;
  function frame(dt) {
    const slowK = IM.frame(dt);
    if (!app.paused && S.started) {
      acc += dt * slowK; let n = 0;
      while (acc >= STEP && n < 4) { acc -= STEP; stepOnce(); n++; }
      if (acc > STEP) acc = 0;
      if (S.dead && now() - S.dead.at > T.respawnWait && !S.respawning) { S.respawning = true; setTimeout(() => { const rp = app.respawnPoint?.() || start; respawnPlayer(world, HERO, [rp[0], rp[1]]); hero.x = rp[0]; hero.z = rp[1]; S.respawning = false; S.dead = null; app.hud.dead(false); actors.get(HERO)?.revive(); app.toast(`Back on your feet in ${app.homeName || 'the start'}.`, '', 2600); syncUnits(true); }, 400); }
    }
    const k = app.paused ? 1 : acc / STEP;
    const nowS = now();
    for (const u of S.units.values()) {
      u.x = u.ox + (u.sx - u.ox) * k; u.z = u.oz + (u.sz - u.oz) * k; u.y = heightAt(u.x, u.z) + aloftOf(u.id);
      if (u.id === HERO && TR) { const ty = TR.drawY(k); if (ty != null) u.y = ty; }
      const sp = Math.hypot(u.sx - u.ox, u.sz - u.oz) / STEP; u.speed += (sp - u.speed) * Math.min(1, dt * 10);
      const a = actors.get(u.id); if (!a) continue;
      let face = u.u?.facing ?? u.facing;
      if (u.id === HERO) {
        const fighting = nowS - (u.swungAt || -9) < 0.8 || hero.casting || hero.channel || nowS - (S.castAt || -9) < 0.8;
        if (TR?.holdsMove()) face = hero.facing;
        else if (!fighting && u.speed > 0.6) face = Math.atan2(u.sx - u.ox, u.sz - u.oz);
        else if (fighting) face = hero.facing;
        else face = u.drawFacing ?? face;
        a.swimming = !!hero.swimming;
      } else if (u.speed > 0.6 && nowS - (u.actedAt || -9) > 1.2) face = Math.atan2(u.sx - u.ox, u.sz - u.oz);
      u.drawFacing = lerpAngle(u.drawFacing ?? face, face, Math.min(1, dt * 12));
      a.place(u.x, u.y, u.z, u.drawFacing);
      a.channeling = !!u.fl;
      if (u.downed && !a.dead) a.act('death'); else if (!u.downed && a.dead && !S.dying.has(u.id) && u.id === HERO) a.revive();
      if (u.id === HERO && TR?.holdsMove()) TR.pose(a, dt);
      else { actors.moveClip(a, u.speed); if (u.id === HERO) TR?.pose(a, dt); }
    }
    // C2: a soft contact shadow under every body (js/client/blobs.js)
    blobList.length = 0;
    for (const u of S.units.values()) { const a = actors.get(u.id); if (!a?.root?.visible && u.id !== HERO) continue; const lift = aloftOf(u.id); blobList.push({ x: u.x, z: u.z, y: u.y - lift, r: Math.max(0.35, (a?.height || 1.8) * (a?.baseScale || 1) * 0.26), lift }); }
    blobs.update(blobList);
    updateMarks();
    updateAim(); updateCastMark();
    if (!G) pushGrass();
    EF.frame(dt); BF.frame(dt);
    if (!G) GA?.frame?.(dt);
    const me = S.units.get(HERO);
    if (me) {
      const look2 = app.controls.takeLook();
      if (look2[0] || look2[1]) cam.turn(look2[0], look2[1]);
      const z = app.controls.takeZoom(); if (z !== 1) cam.zoom(z);
      const mv = moveDir();
      const gl = TR?.mode === 'glide' || TR?.mode === 'air', sailing = TR?.mode === 'sail';
      cam.update(dt, { x: me.x, y: me.y, z: me.z }, { moving: sailing || gl ? (TR.mode === 'glide' || sailing ? { x: Math.sin(hero.facing), z: Math.cos(hero.facing) } : null) : mv && me.speed > 2 ? mv : null, far: (gl ? 1.35 : sailing ? 1.2 : TR?.riding ? 1.12 : 1) * BF.focusFar() });
      if (!G) W.follow(me.x, me.z, walkerYaw(me.drawFacing));   // (C4: was -facing — the map arrow turned the wrong way)
    }
    if ((S.budgetT = (S.budgetT || 0) - dt) <= 0) { S.budgetT = 0.25; if (me) actors.budget(me.x, me.z); castBodies(); }
    // (Graphics → Hit pause off: Oathwild's freeze on your big hits is skipped too)
    const wdt0 = look.update(dt), wdt = (app.settings.gfx?.hitStop === false ? dt : wdt0) * slowK;
    actors.update(wdt); moves.update(wdt);
    BF.post(dt);      // F4: a dragon in the air beats its wings (after its clip is posed)
    BH.post(dt);      // C2: burrowers hidden underground, fliers bobbing
    if (fx.kit) { fx.kit.shakeOn = app.settings.shake !== false && app.settings.gfx?.shake !== false; if (fx.kit.shakeOffset) ov.shakeOffset.copy(fx.kit.shakeOffset); }
    fx.update(wdt);
    for (const l of spellLights) if (l.intensity > SPELL_LIGHT) l.intensity = SPELL_LIGHT;
    // (a spell's glowing ground pictures ADD to the ground: two over a sunny meadow made it pure white. By day they share
    // one ceiling, at night they keep their full glow; aiming rings and warnings, uShape > 0, are left alone)
    const glows = []; let glowSum = 0;
    fx.kit?.grounds?.each(it => { const u = it.obj.material.uniforms; if (it.busy && u.uShape.value < 0.5 && it.obj.material.blending === THREE.AdditiveBlending) { glows.push(u); glowSum += u.uOpacity.value; } });
    const glowMax = GROUND_GLOW + (app.dungeons?.inside ? 1 : app.sky?.dark || 0) * 1.6;
    if (glowSum > glowMax) for (const u of glows) u.uOpacity.value *= glowMax / glowSum;
    drops.update(dt, me, cam.project);
    TR?.frame(dt, k, cam.project);
    app.hud.plates(S, { project: cam.project, actors, hero: me, lift: aloftOf });
    if (G) G.render(dt); else W.frame(dt);
  }

  /**
   * F1 (owner's F0 note: monsters were hard to see in tall grass): the grass parts round the awake monsters near you and
   * is pressed down under them (Biome Kit ground cover setPushes: up to 8 bodies, nearest first; the hero's own push is
   * the realm's). Uniforms only: nothing recompiles.
   */
  const pushes = [];
  function pushGrass() {
    const cover = W.view.detail?.cover; if (!cover?.setPushes) return;
    const me = S.units.get(HERO); if (!me) return;
    pushes.length = 0;
    // #353 (owner: "the grass shrinking around me is immersion breaking"): the grass keeps one height wherever you walk
    // (a little shorter everywhere, grassHeight, so the hero is not buried: C3) and only bends away from the feet; just
    // the plants right at the lens thin out, so none fills the screen
    W.view.detail.setCoverHeight?.(T.grassHeight ?? 1);
    pushes.push([me.x, me.z, 0.85, 1, -1]);
    cover.setNear?.(T.grassNearCam > 0 ? { from: 1.5, to: T.grassNearCam, scale: T.grassNearScale, keep: T.grassNearKeep } : null,
      T.grassHeroRadius > 0 ? { x: me.x, z: me.z, r: T.grassHeroRadius, scale: T.grassHeroScale } : null);
    for (const u of S.units.values()) {
      if (u.id === HERO || u.downed) continue;
      if (!u.hostile) { const d = Math.hypot(u.x - me.x, u.z - me.z); if (d < 30) pushes.push([u.x, u.z, 0.9, 1, d]); continue; }
      const d = Math.hypot(u.x - me.x, u.z - me.z); if (d > 60) continue;
      const A = actors.get(u.id), r = Math.max(2, (A?.height || 1.8) * (A?.baseScale || 1) * 1.3);
      pushes.push([u.x, u.z, r, 2.8, d]);
    }
    for (const q of GA?.pushes?.(me.x, me.z) || []) pushes.push(q);       // F5: gathering nodes stand clear of the grass
    for (const q of app.events?.pushes?.(me.x, me.z) || []) pushes.push(q);   // C4: a fallen star's crater is burnt bare
    pushes.sort((a, b) => a[4] - b[4]);
    cover.setPushes(pushes.slice(0, 8));
  }

  /**
   * C3 (owner: "no shadows"): monsters and companions cast real sun shadows too — Oathwild's actors only put a body in the
   * sun's map when its meshes were made casting (Tabard heroes and fal bodies are; Model Library monsters were not).
   * Marked once a body has loaded; Oathwild's actors still pick who casts by distance (render/actors.js shadowNear).
   */
  function castBodies() {
    if (!W.view.shadows?.on) return;
    for (const u of S.units.values()) {
      const a = actors.get(u.id); if (!a?.body || a.fwCast === a.body) continue;
      a.fwCast = a.body;
      a.root.traverse(o => { if (!o.isMesh || o.material?.transparent || o.material?.isMeshBasicMaterial) return; o.userData.owCast = true; });
    }
  }

  /** F1: the dragon and the bounties' named elites — an Oathwild monster at its level, grown by the spec's numbers. */
  function spawnSpecial(w) {
    const u = spawnScaled(world, T, w.monster, w.level, [w.at[0], w.at[1]], { home: [w.at[0], w.at[1]] });
    if (!u) return null;
    u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * (w.hp || 1)));
    u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * (w.dmg || 1))));
    if (u.xp) u.xp = Math.round(u.xp * (w.xp || 1));
    u.name = w.name; u.rank = 'elite'; u.fwSpecial = w.kind; u.fwKey = w.key; u.facing = Math.random() * 6.28;
    // F3: its own colours and size (the older dragons), and every dragon fights the dragon fight (js/client/boss.js)
    if (w.recolour) u.fwRecolour = w.recolour;
    if (w.scale && w.scale !== 1) u.fwScale = w.scale;
    if (w.kind === 'dragon') { u.fwBoss = true; BF.add(u.id, 'dragon', { name: w.name }); }
    return u.id;
  }
  /** F1: fast travel — the hero (and the camera, the streaming ground) stands somewhere else at once. */
  function travelTo(x, z) {
    TR?.reset();
    for (const [id, Pk] of S.packs) { for (const uid of Pk.units) world.units.delete(uid); S.packs.delete(id); }
    hero.x = x; hero.z = z; hero.threat?.clear?.();
    for (const s of S.units.values()) if (s.id === HERO) { s.ox = s.sx = s.x = x; s.oz = s.sz = s.z = z; }
    W.placeAt(x, z); W.follow(x, z, 0);
    cam.snap({ x, y: heightAt(x, z), z }, null);
    syncUnits(true); wakeT = 0;
  }
  /** F1: the class or its loadout changed at a trainer / a waystone. */
  function classChanged() {
    L = effectiveLoadout(rules, D, char);
    parts?.refresh();
    charge.set(char.fw.ult || 0);
    gearChanged();
    refreshPlayer(world, HERO, { full: true });
  }

  // ------------------------------------------------------------------ F3: elites, boss fights, places
  const PX = { get S() { return S; }, world, hero, actors, fx, STEP, heightAt, spotNear, adopt, get place() { return G; }, get loadout() { return L; },
    /** C2: a move checked against the ground (the realm's, or a dungeon's grid) — for the monsters that charge and burrow */
    settle: (b, n, r = 0.5) => (G ? G.settle(b, n, { body: r }) : W.settle(b, n, { r, monster: true })) };
  const EF = createEliteFx({ app, P: PX, scene: ov.scene });
  const IM = createImpacts({ app, P: PX, THREE, scene: ov.scene, heightAt });
  const BF = createBossFights({ app, P: PX, ground: (x, z) => heightAt(x, z), water: (x, z) => (G ? null : W.water(x, z)) });
  const BH = createBehaviours({ app, P: PX });
  const blobs = createBlobs({ THREE, scene: ov.scene }), blobList = [];
  /** C2: drawn height and out-of-reach, for a dragon on its perch and for the fliers and burrowers */
  function aloftOf(id) { return BF.aloft(id) + BH.aloft(id); }
  function untouch(id) { return BF.untouchable(id) || BH.untouchable(id); }
  /** Monsters that belong to a fight (a boss's adds, a split elite's halves) join a pack: they sleep and count with it. */
  function adoptOne(u, packId) {
    if (!u) return;
    let Pk = packId && S.packs.get(packId);
    if (!Pk) { Pk = { pack: { id: packId || `x${u.id}`, home: [u.x, u.z], members: [] }, units: new Set() }; S.packs.set(Pk.pack.id, Pk); }
    Pk.units.add(u.id);
  }
  function adopt(list, packId, home) { for (const u of list) adoptOne(u, packId); const Pk = S.packs.get(packId); if (Pk && home) Pk.pack.home = home; syncUnits(); }
  /** A standing spot near (x, z): the dungeon's grid, or open dry ground in the realm (null when none). */
  function spotNear(x, z) { if (G) { const s = G.standAt(x, z); return [s.x, s.z]; } return spotFor(x, z) || [x, z]; }
  let TRsaved = null;
  /**
   * F3: a place instead of the realm (a dungeon) — its ground, its own drawing; null = back to the realm. Everything awake
   * goes (packs, specials, drops on the ground); getting around (glide, climb, boats, mounts) waits outside.
   */
  function setPlace(place, at) {
    for (const u of [...world.units.values()]) if (u.kind === 'monster') world.units.delete(u.id);
    S.packs.clear(); BF.clear(); BH.clear(); IM.clear();
    // loot left lying in a dungeon stays there (it is far from the land's spots; the land's waits for you outside)
    if (!place && G) for (const d of drops.list()) if (Math.hypot(d.x - at[0], d.z - at[1]) > 1500) drops.take(d.id);
    for (const t of tells.values()) t.h?.stop(); tells.clear(); for (const p of pools.values()) p.h?.stop(); pools.clear();
    world.zones = []; world.projectiles = []; world.pending = [];
    if (place) { if (TR) { TR.reset(); TRsaved = TR; TR = null; } app.controls.setMount(null); app.controls.setJump('Jump'); }
    else if (TRsaved) { TR = TRsaved; TRsaved = null; }
    G = place;
    cam.setBoom(place ? place.boom : null);
    hero.x = at[0]; hero.z = at[1]; hero.threat?.clear?.(); hero.safeUntil = world.t + 2;
    // a companion comes along (it stands up beside you)
    for (const u of world.units.values()) if (u.kind === 'pet') { const s = spotNear(at[0] + 1.5, at[1] + 1.5); u.x = s[0]; u.z = s[1]; u.threat?.clear?.(); }
    for (const s of S.units.values()) if (s.id === HERO) { s.ox = s.sx = s.x = at[0]; s.oz = s.sz = s.z = at[1]; }
    syncUnits(true); wakeT = 0;
  }

  // ------------------------------------------------------------------ F2: getting around (js/client/travel.js)
  TR = createTravel({ app, W, world, hero, actors, fx, cam, S, HERO, heightAt, moveDir, STEP, loadout: () => L, nearTown,
    prevX: () => S.units.get(HERO)?.ox ?? hero.x, prevZ: () => S.units.get(HERO)?.oz ?? hero.z,
    teleported: () => { const s = S.units.get(HERO); if (s) { s.ox = s.sx = s.x = hero.x; s.oz = s.sz = s.z = hero.z; } } });

  // ------------------------------------------------------------------ F5: gathering (nodes, trees, skinning: js/client/gather.js)
  let GA = null;

  // ------------------------------------------------------------------ behind the loading screen: bodies, effects, shaders
  async function prepare(say = () => {}) {
    const tick = () => new Promise(r => requestAnimationFrame(() => r()));
    wakePacks(); syncUnits();
    const t0 = performance.now();
    for (;;) {
      actors.budget(hero.x, hero.z); actors.update(1 / 60);
      const ids = [...S.units.keys()], ready = ids.filter(id => actors.get(id)?.body).length;
      say(`Raising the hero and the beasts (${ready} of ${ids.length})`, 0.82 + 0.1 * ready / Math.max(1, ids.length));
      if (ready >= ids.length || performance.now() - t0 > 30000) break;
      await tick();
    }
    say('Lighting the spells', 0.94);
    await drops.warm(ov);
    await EF.prepare();
    await IM.warm(ov);
    await GA?.prepare?.();
    if (fx.kit?.root) { try { await ov.warm(fx.kit.root, { hidden: true }); } catch { /* a warm-up only */ } }
    try { await ov.warm(); } catch { /* a warm-up only */ }
    const me = S.units.get(HERO);
    cam.snap({ x: hero.x, y: heightAt(hero.x, hero.z), z: hero.z }, town ? Math.atan2(hero.x - town.x, hero.z - town.z) + Math.PI : 0);
    for (let i = 0; i < 6; i++) { frame(1 / 60); await tick(); }
    void me;
  }

  /** #350: the people of the town you wake in are dressed behind the loading screen (one at a time in play they made
   *  25 frames over 50 ms in the first seconds). `step` = the town's own update; at most `most` ms. */
  async function dressTown(step, say = () => {}, most = 15000) {
    const t0 = performance.now(); let quiet = 0, top = 0;
    while (performance.now() - t0 < most && quiet < 8) {
      step(1 / 60); actors.budget(hero.x, hero.z); actors.update(1 / 60);
      const n = actors.dressing; top = Math.max(top, n); quiet = n ? 0 : quiet + 1;
      if (top) say(`Waking the townsfolk (${top - n} of ${top})`, 0.94 + 0.04 * (top - n) / top);
      await new Promise(r => requestAnimationFrame(() => r()));
    }
  }

  return {
    S, world, hero, char, charge, cam, dressTown, castHold, aimNow: () => aimPoint(rowOf(L.hold, HERO)),
    get casting() { const c = castState(hero); return c && { ...c, name: rowOf(c.spell, HERO)?.name || '' }; }, get travel() { return TR; }, actors, fx, look, drops, start, frame, act, prepare, gearChanged, rowOf,
    begin() { S.started = true; acc = 0; hero.safeUntil = world.t + 3; },
    get loadout() { return L; },
    /** F5: the combo count for the HUD (state() builds a whole report: too much for every frame) */
    get combo() { return atk.count; },
    /** F5: a shaped spell's flourish (its Spell Kit look variant); the looks are made again */
    setVariants(map) { Object.assign(VARS, map); parts?.refresh(); },
    spawnSpecial, travelTo, classChanged,
    // F3
    elites: EF, bosses: BF, impacts: IM, behave: BH,
    /** F5: the gathering system (js/client/gather.js sets it) and the swiftness draught */
    get gather() { return GA; }, set gather(g) { GA = g; }, swift(k, seconds) { S.swift = { k, until: world.t + seconds }; }, get parts() { return parts; }, setPlace, adopt, adoptOne, spotNear, rollInto, spawnMember, heightAt, STEP, get place() { return G; },
    /** XP from outside a fight (a bounty): every level it earns is taken at once, with its moment. */
    giveXp(n) { n = Math.max(0, Math.round(n)); char.xp = (char.xp || 0) + n; const r = gainXp(rules, char, 0); if (n) app.hud.xp(n); for (const lv of r.levels) levelGained(lv); },
    state() {
      const d = distanceOf(hero.x, hero.z, start);
      return {
        level: char.level, xp: char.xp, hp: Math.round(hero.hp), maxHp: hero.maxHp, mp: Math.round(hero.mp), at: [Math.round(hero.x), Math.round(hero.z)], distance: Math.round(d),
        ring: ringAt(D, d).id, monsters: [...world.units.values()].filter(u => u.kind === 'monster' && u.alive).length, killed: S.killed,
        dead: !!S.dead, ult: Math.round(charge.value * 100) / 100, combo: atk.count, drops: drops.count(), bag: (char.bag || []).length, packs: S.packs.size, started: S.started,
        impact: IM.state(), boltSteps: S.boltsSeen || 0, parts: parts ? parts.stats() : null,
        elites: [...world.units.values()].filter(u => u.fwProps).map(u => ({ id: u.id, name: u.name, props: u.fwProps, level: u.level })), bosses: BF.state(), inside: !!G,
      };
    },
    /** C2, tests and the game eye: cast a spell the hero knows at a spot (as the Skill button would) */
    castNow(spell, x, z) { IN.casts.push({ spell, at: [x, heightAt(x, z), z] }); },
    /** C2, tests and the game eye: a blow from the hero big enough to finish a monster (its death goes through the sim);
     *  keep: a huge blow on its health as it is (a shield's padding holds). */
    smite(id, { keep = false } = {}) { const u = world.units.get(id); if (!u || !u.alive) return false; if (!keep) u.hp = Math.min(u.hp, 1); simHit(world, hero, u, { mult: 1e4, element: 'physical', applies: [] }, { basic: true }); return true; },
    /** For tests and the game eye: stand the hero somewhere (and the camera with it). */
    teleport(x, z) { hero.x = x; hero.z = z; for (const s of S.units.values()) if (s.id === HERO) { s.ox = s.sx = x; s.oz = s.sz = z; } W.follow(x, z, 0); },
    dispose() {
      for (const id of [...S.units.keys()]) actors.drop(id);
      for (const t of tells.values()) t.h?.stop(); for (const p of pools.values()) p.h?.stop();
      stopAim(); drops.dispose();
    },
  };
}
