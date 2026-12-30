// Everyone in the world, drawn: heroes and people as Tabard characters (avatar-3d/tabard — their worn gear painted and
// attached, their face and hair from the look), monsters, companions and summons as fal bodies (avatar-3d/fal; a
// "placeholder" monster in data/art.json is its fallback body at its own height, tinted), druid shapes as the real
// animal's body, the horse under a mounted rider (the stand-in horse body, rider on its seat).
//
//   const A = createActors(view, { rules, art, T, ground, quality })
//   A.unit(id, info)  → actor (made the first time; info = the server's unit info)   A.drop(id, { die })
//   actor.place(x, y, z, facing, dt, speed)   actor.act('attack'|'cast'|'hit'|'block'|'death'|'channel')   A.update(dt)
//   combat feel (motion.js-style poses laid over the clips; see "combat motion" below): actor.knock(e, delay) thrown in
//   an arc, flat on the ground, up again · actor.leap({ air, len, delay }) jump arc · actor.lunge({ seconds }) a charge
//   lean · actor.flinch(fromX, fromZ, heavy) push + puff on every hit · actor.roll(seconds) the dodge roll ·
//   actor.windup(seconds) a monster's tell (leans back, then strikes)
//   A.npc(npc) — a person from data/npcs.json (drawn while near)
// Bodies load in the background; until then a simple 3D figure of the right size stands in (no 2D anything).
import * as THREE from 'three';
import { createTabard, CLIPS, loadTabardData } from '../../../../../avatar-3d/tabard/js/tabard.js';
import { loadTrades } from '../../../../../avatar-3d/tabard/js/trades.js';
import { npcClothes, heroItems, npcHair } from '../../game/npc-dress.js';   // O14: named people by their job, heroes' town clothes
import { LOD_TIERS, forgetWarmed } from '../../../../../avatar-3d/tabard/js/lod.js';
import { nearBudgetOf, pickNear } from './near-budget.js';   // P3b: only the nearest few people in full detail   // P2: far-away people as two meshes (Low 25 m, Medium 30 m, High 35 m)
import { createFalCharacter, loadCatalog } from '../../../../../avatar-3d/fal/js/fal.js';
import { createCritter } from './critters.js';
import { libraryMob, createLibraryBody } from './library-mobs.js';
import { tabardItems } from '../../game/gear.js';
import { bannerOf, displayOfLook } from '../../game/tabard-look.js';
/** A look's key for a repaint: everything but the display toggles (those switch live: setDisplay). */
const lookKeyOf = look => { if (!look) return 'null'; const { showHelm, showCape, faceOpen, town, townOn, ...rest } = look; return JSON.stringify(rest); };   // (town clothes change the worn items, not the painting)
import { attachRider } from '../../../../../faunakit/js/rider.js';
import { FACE_OPTIONS } from '../../../../../avatar-3d/tabard/js/face.js';
import { EXTRA } from '../../../../../avatar-3d/tabard/js/anims-catalog.js';
import { giveExtras, rewarm, setDual, hitClip, blockClip, rideClip, runRate, walkRate, gaitFor, strokeOf, BOW_FROM } from './hero-anims.js';
import { shareSkeletons } from './share-skeletons.js';
import { loadGuestModels, guestFor, heldOnly, dressAsGuest } from './guest-model.js';   // owner 2026-12-10: a friend's own hero model (data/guest-models.json)
import { freeBody } from './free-body.js';   // (2026-12-28, Far Wilds C4) a monster's / mount's / form's clone freed

const HAIRS = ['short', 'side_part', 'bangs', 'bob', 'long', 'wavy', 'ponytail', 'bun', 'braids', 'spiky', 'curly', 'afro', 'mohawk', 'undercut', 'topknot', 'high_ponytail', 'twin_tails', 'messy', 'locs', 'long_braid', 'wolf_cut', 'curly_bob', 'warrior_braids', 'buzz', 'bald'];
const hashStr = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** A body, an art row and a size for any monster / companion / summon art id (data/art.json). */
export function bodyFor(art, id) {
  if (!id) return null;
  const cr = art.critters?.[id];                     // a Quaternius animal (data/critters.json)
  if (cr) return { body: id, critter: cr, height: cr.height, tint: null };
  for (const r of Object.values(art.regions || {})) for (const list of Object.values(r.enemies || {})) for (const e of list) {
    if (e.id !== id) continue;
    if (e.status === 'ready') return { body: e.id, height: e.height || 1.8, tint: null };
    if (e.fallback) return { body: e.fallback.body, height: e.fallback.height || 1.8, tint: e.fallback.tint || null };
  }
  const s = (art.summons || []).find(x => x.id === id);
  if (s) return s.body ? { body: s.body, height: s.height || 1, tint: null } : s.fallback ? { body: s.fallback.body, height: s.fallback.height, tint: s.fallback.tint, opacity: s.fallback.opacity } : { shape: s.placeholder };
  return { body: id, height: 1.8, tint: null };
}
// druid shapes match the monsters' sizes (owner 2026-11-27: generated models at least a person's size or bulk)
const FORM_BODY = { wolf: { body: 'wolf', height: 1.3 }, bear: { body: 'brown-bear', height: 1.9 }, cat: { body: 'mountain-lion', height: 1.25 }, 'brown-bear': { body: 'brown-bear', height: 1.9 }, 'mountain-lion': { body: 'mountain-lion', height: 1.25 } };

/** NPC outfit → Tabard items (data/npcs.json body.outfit). */
const OUTFIT = {
  robe: ['robe_mossgrove', 'wraps_mossgrove', 'leggings_mossgrove', 'sandals_mossgrove'],
  cloth: ['tunic_wanderer', 'leggings_wanderer', 'shoes_wanderer'],
  leather: ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'],
  mail: ['hauberk_ironlink', 'mitts_ironlink', 'chausses_ironlink', 'boots_ironlink', 'sword_arming'],
  plate: ['cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'pauldrons_bulwark', 'sword_arming', 'shield_heater'],
};
/** A look for a person nobody designed: picked from the creator's own options by their id (same person, same face). */
export function npcLook(npc) {
  const h = hashStr(npc.id || npc.name);
  const pick = (list, s) => list[(h >>> s) % list.length];
  const female = npc.body?.sex === 'female';
  return {
    body: female ? 'female' : 'male',
    skin: { color: pick(FACE_OPTIONS.skin, 2)[0] },
    hair: { id: pick(female ? ['long', 'bun', 'braids', 'ponytail', 'wavy', 'bob', 'curly', 'long_braid'] : ['short', 'side_part', 'messy', 'buzz', 'undercut', 'curly', 'wolf_cut', 'bald'], 5), color: npcHair(npc, h) },   // #301: natural colours; grey / white only for an elder (js/game/npc-dress.js)
    eyes: { id: pick(FACE_OPTIONS.eyes, 11)[0], color: pick(FACE_OPTIONS.eyeColor, 13)[0] },
    brows: { id: pick(FACE_OPTIONS.brows, 15)[0] },
    extras: { id: (h >>> 17) % 4 === 0 ? pick(FACE_OPTIONS.extras, 19)[0] : 'none' },
    facialHair: { id: female ? 'none' : pick(FACE_OPTIONS.facialHair, 21)[0] },
  };
}

// a stand-in figure while a body loads (or when too many Tabards are on screen for this device)
// (2026-12-28, Far Wilds C4 long-session leak: every actor made two new geometries for its stand-in and none was ever
// freed — ~120 left behind after four dungeons. Shared per height now, like the material.)
const standinMat = new Map(), standinGeo = new Map();
function standin(height = 1.8, colour = '#8a7a64') {
  if (!standinMat.has(colour)) standinMat.set(colour, new THREE.MeshLambertMaterial({ color: colour }));
  if (!standinGeo.has(height)) standinGeo.set(height, [new THREE.CapsuleGeometry(height * 0.16, height * 0.45, 3, 8), new THREE.SphereGeometry(height * 0.11, 10, 8)]);
  const g = new THREE.Group();
  const m = standinMat.get(colour), [cap, ball] = standinGeo.get(height);
  const body = new THREE.Mesh(cap, m); body.position.y = height * 0.42; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(ball, m); head.position.y = height * 0.86; head.castShadow = true; g.add(head);
  g.userData.standin = true;
  return g;
}

export function createActors(view, { rules, art, quality = 'medium', maxTabards = 16 }) {
  // Tabard's town & trades table + the item table (O14): named people dress by their job, heroes may wear town clothes
  let DRESS = null;
  const dressReady = Promise.all([loadTrades(), loadTabardData()]).then(([W, D]) => (DRESS = { W, I: D.items })).catch(e => { console.warn('town clothes', e?.message || e); return null; });
  /** What a person shows: a named person's job clothes (or their old outfit), a hero's armour or their town clothes. */
  // a hero drawn with his own hand-made model (guest-model.js) shows only what his hands hold
  const wornOf = (a, info, look) => a.npc ? (a.npc.body?.items || npcClothes(a.npc, DRESS?.W, DRESS?.I) || OUTFIT[a.npc.body?.outfit] || OUTFIT.cloth)
    : guestFor(info.n) ? heldOnly(tabardItems(rules, { gear: pseudoGear(info.gear) }), DRESS?.I)
    : heroItems(tabardItems(rules, { gear: pseudoGear(info.gear) }), look, DRESS?.W, DRESS?.I);
  loadGuestModels();                  // the name table (tiny); a guest's model itself loads only when he is near (giveTabard)
  /** The Tabard build a person gets: a guest model rides the man's skeleton. */
  const kindOf = (info, look) => (info?.k === 'player' && guestFor(info.n)) ? 'male' : look?.body === 'female' ? 'female' : 'male';
  const scene = view.scene;
  const actors = new Map();
  const falCache = new Map();         // body -> native height (measured once)
  const statics = [];                 // standing animals (quest objects): drawn and animated, not units
  let tabardsLive = 0, loading = 0;
  const queue = [];
  // P3b: the near-detail budget (near-budget.js) and how far people cast shadows (share of the sun's shadow box);
  // live numbers so tests/ui/perf-desktop.mjs can measure other values in the same moment
  const lodFar = (LOD_TIERS[quality] || LOD_TIERS.medium).far;
  const tune = { ...nearBudgetOf(quality), shadowShare: quality === 'medium' ? 0.4 : 0.6 };
  const nearList = [];
  let nearTick = 0;
  const pump = () => { while (loading < 3 && queue.length) { const job = queue.shift(); loading++; job().finally(() => { loading--; pump(); }); } };
  const later = job => { queue.push(job); pump(); };
  // Tabard bodies are built one at a time, each starting on a fresh frame and yielding a frame between its heavy steps
  // (createTabard pace): a crowd coming into view costs a few ms a frame instead of 100-230 ms frames, up to three at
  // once (lag report #261). My own body skips the line (and is sliced over frames too since #290, 2026-12-10: built in one go it froze the first second for ~0.65 s).
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  let buildChain = Promise.resolve();
  const oneAtATime = fn => { const p = buildChain.then(nextFrame).then(fn); buildChain = p.catch(() => {}); return p; };

  async function falBody(spec) {
    const c = spec.critter ? await createCritter(spec.critter) : await createFalCharacter(spec.body);
    if (!falCache.has(spec.body)) {
      c.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(c.group);
      falCache.set(spec.body, Math.max(0.2, box.max.y - box.min.y));
    }
    const k = (spec.height || 1.8) / falCache.get(spec.body);
    c.group.scale.setScalar(k);
    if (spec.critter?.lift) c.group.children[0].position.y = spec.critter.lift / k;   // a bat flies (after the size is measured)
    if (spec.tint || spec.opacity) {
      const tint = spec.tint ? new THREE.Color(spec.tint) : null;
      c.ownMaterials = [];
      c.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); c.ownMaterials.push(o.material); if (tint) o.material.color.lerp(tint, 0.55); if (spec.opacity) { o.material.transparent = true; o.material.opacity = spec.opacity; } } });
    }
    return c;
  }

  // a monster holds its own weapon + offhand (the fal catalog's body row: the chief's axe and shield, a cultist's knife).
  // Nothing equipped them before owner report #150 (2026-11-27: "bandit chief had no weapon, looks sad"): every armed
  // monster fought empty-handed. A tinted stand-in body (a placeholder monster drawn as another) holds that body's weapon.
  function armBody(c, spec) {
    if (spec.critter || !c.equip) return Promise.resolve();
    return loadCatalog().then(cat => {
      const row = cat.bodies.find(b => b.id === spec.body);
      const jobs = [];
      for (const id of [row?.weapon, row?.offhand]) {
        const it = id && cat.items.find(i => i.id === id);
        if (it) jobs.push(c.equip(it.slot, it.id).catch(e => console.warn('monster weapon', spec.body, id, e)));
      }
      return Promise.all(jobs);
    }).catch(() => {});
  }
  // Lag reports #197/#206/#207 (2026-12-01): a monster's body (and its weapon) used to be shown the moment it loaded, so
  // its shaders were compiled inside the next frame — 1.3-9.8 s frozen on a Windows graphics driver, just as a fight
  // started. Now the shaders are built off to the side (KHR_parallel_shader_compile) while the stand-in still shows,
  // and the body swaps in only once they are ready. (Capped at 4 s: a driver that never says "ready" still gets a body.)
  // Report #292 (2026-12-10): compileAsync built the SCREEN form, but on Medium / High the frame draws into the after-
  // effects' target (another program) and the shadow pass needs a depth one — so every new body still built 2-6 programs
  // as it first showed. view.warm builds the forms the frame really uses (shared/shader-warm.js), off to the side.
  function warmed(group) {
    const r = view.renderer;
    if (view.warm) return view.warm(group, { timeout: 4000 }).catch(() => {});
    if (!r?.compileAsync) return Promise.resolve();
    return Promise.race([r.compileAsync(group, view.camera, scene).catch(() => {}), new Promise(res => setTimeout(res, 4000))]);
  }

  function makeActor(id, info, { npc = null, me = false } = {}) {
    const root = new THREE.Group(); root.name = 'actor ' + id;
    scene.add(root);
    const a = {
      id, info, root, body: null, kind: info.k, height: 1.8, standin: null, clip: null, once: null, onceUntil: 0, dead: false, fade: 0,
      mountBody: null, formBody: null, formKey: null, speed: 0, lookKey: null, gearKey: null, npc,
      place(x, y, z, facing) { root.position.set(x, y, z); root.rotation.y = facing; combatPose(a, x, y, z, facing); },
      knock(e, delay = 0) { startKnock(a, e, delay); },
      leap(o) { startLeap(a, o); },
      lunge(o) { startLunge(a, o); },
      flinch(fromX, fromZ, heavy = false) { startFlinch(a, fromX, fromZ, heavy); },
      roll(seconds) { startRoll(a, seconds); },
      windup(seconds) { startWindup(a, seconds); },
      act(kind, { spell = false } = {}) {
        const b = a.formBody || a.body;
        if (!b) return;
        const map = { attack: 'attack', cast: 'cast', hit: 'hit', death: 'death', channel: 'channel', dodge: 'roll', block: 'ready' };   // a shield block: a snap into guard
        let clip = map[kind] || kind, speed = 1;
        // a basic attack (not a spell's swing): render/swings.js picks the weapon kind's clip + speed and draws its trail
        if (kind === 'attack' && !spell && !a.dead && A.swingHook) { const s = A.swingHook(a); if (s?.clip) clip = s.clip; if (s?.speed) speed = s.speed; }
        // a downed hero falls (Tabard 'fall') and gets back up when revived (revive: 'standUp'); others die as before
        if (kind === 'death') { const fall = b.isTabard && a.info?.k === 'player' && b._extra?.clipFor('fall') ? 'fall' : 'death'; a.dead = true; a.once = 'death'; b.play(fall, 0.15); a.clip = fall; a.motion = null; return; }
        if (a.dead) return;
        if (kind === 'dodge') { startRoll(a, a.rollSeconds || 0.3); return; }   // the roll: its clip sped up to the real roll time
        if (a.motion?.knock && kind === 'hit') return;                           // thrown / lying: no flinch clip over it
        if ((kind === 'hit' || kind === 'block') && a.once && a.once !== 'emote' && performance.now() < a.onceUntil) return;   // a hit never cuts off a swing
        // a hero's extra clips (render/hero-anims.js): two staggers taking turns, a shield block; a spell's clip by what
        // is held arrives here by name (moves.js) and is sped so its blow comes by 0.3 s, as the library cast's does
        const x = b.isTabard ? b._extra : null;
        if (x && kind === 'hit') clip = hitClip(b);
        if (x && kind === 'block') clip = blockClip(b);
        if (x && EXTRA[kind] && kind !== 'attack') { const s = strokeOf(clip); speed = s ? Math.max(1, Math.min(2.5, s.contact / 0.3)) : 1.3; }
        b.play(clip, 0.12); a.clip = clip; a.once = clip; a.onceKind = spell ? 'cast' : kind; a.emoting = null;
        const ext = x && x.current === clip;
        // an extra clip holds for its own length at its speed (a long two-hander finishes its stroke), at most 1.2 s
        a.onceUntil = performance.now() + (kind === 'hit' || kind === 'block' ? 350 : ext ? Math.min(1200, 1000 * (clip === 'bow' ? 0.5 : (x.duration(clip) || 0.65) / Math.max(0.3, speed))) : 650 / Math.min(1, speed));   // a slow heavy swing keeps its clip to the end of its stroke
        // a clip's speed sticks to its action: every swing sets it (a dagger's fast swing must not speed up Cleave)
        if (ext) { x.setCurrentRate(speed); if (clip === 'bow') x.seek(BOW_FROM); }
        else if (kind === 'attack' && b.isTabard) speedClip(b, CLIPS[clip] || clip, speed);
      },
      /** An emote (js/game/emotes.js): plays once, or holds until the hero moves; a fight or a hit ends it. */
      emote(e) {
        const b = a.body;
        if (!b?.isTabard || a.formBody || a.dead || a.mounted || !e) return;
        b._extra?.preload([e.clip]).then(() => {
          if (a.dead || a.body !== b) return;
          b.play(e.clip, 0.25); a.clip = e.clip; a.once = 'emote'; a.emoting = e;
          a.onceUntil = performance.now() + (e.hold ? 3600e3 : 1000 * (b._extra?.duration(e.clip) || 2));
        }).catch(err => console.warn('emote', e.id, err?.message || err));
      },
      revive() {
        a.dead = false; a.once = null; a.clip = null;
        const b = a.body, x = b?.isTabard && !a.formBody ? b._extra : null;
        if (x?.clipFor('standUp') && b.clip === 'fall') { b.play('standUp', 0.12); x.setCurrentRate(1.4); a.clip = 'standUp'; a.once = 'standUp'; a.onceUntil = performance.now() + 1000 * x.duration('standUp') / 1.4; }
      },
      dispose() {
        scene.remove(root);
        if (a.body?.isTabard) { tabardsLive--; a.body.guestModel?.dispose(); a.body.dispose?.(); } else freeBody(a.body);
        freeBody(a.mountBody); freeBody(a.formBody);   // (C4: monsters', mounts' and forms' clones were never freed)
        a.disposed = true;
      },
    };
    a.isMe = me; a.bornAt = performance.now();
    a.swingTell = s => A.swingHook?.(a, { tell: s });     // a monster's tell: its slash falls as the tell ends
    // a person (hero or townsfolk) is never a grey stand-in: they are simply not drawn until their own body is ready,
    // and the nearest ones get bodies first (budget). A monster gets a stand-in only if its model is slow (> 2 s), so
    // nothing you fight is ever invisible.
    if (!(info.k === 'player' || npc)) { a.standin = standin(info.k === 'monster' ? 1.6 : 1.8, '#7a5a4a'); a.standin.visible = false; root.add(a.standin); }
    actors.set(id, a);
    loadBody(a);
    return a;
  }

  function loadBody(a) {
    const info = a.info;
    if (info.k === 'player' || a.npc) {
      if (a.isMe) giveTabard(a);                             // everyone else waits for budget() — nearest first
      return;
    }
    const spec = bodyFor(art, info.art || info.def);
    if (!spec?.body) return;
    a.height = spec.height || 1.8;
    later(async () => {
      try {
        // a Model Library model when data/library-mobs.json maps this monster; any failure keeps the old body
        let c = null, lib = null;
        if (info.k === 'monster' || info.kind === 'monster') {
          lib = await libraryMob(info.def).catch(() => null);
          if (lib) { c = await createLibraryBody(lib).catch(e => { console.warn('library body', lib.model, e); return null; }); if (c) a.height = lib.height; }
        }
        if (!c) c = await falBody(spec);
        if (!actors.has(a.id) || a.disposed) { freeBody(c); return; }
        if (!c.isLibrary) await Promise.race([armBody(c, spec), new Promise(res => setTimeout(res, 3000))]);
        await warmed(c.group);
        if (!actors.has(a.id) || a.disposed) { freeBody(c); return; }
        a.body = c;
        if (a.standin) { a.root.remove(a.standin); a.standin = null; }
        a.root.add(c.group);
        if (a.dead) c.play('death', 0);
      } catch (e) { console.warn('fal body', info.art, e); }
    });
  }

  /** A person's Tabard body (looks + worn gear). Called for me at once, for everyone else by budget(). */
  function giveTabard(a) {
    if (a.body || a.tabardPending) return;
    const info = a.info;
    a.tabardPending = true;
    const look = a.npc ? npcLook(a.npc) : (info.look || { body: 'male' });
    a.lookKey = lookKeyOf(look); a.dispKey = JSON.stringify(displayOfLook(look)); a.bodyKind = kindOf(info, look);
    later(async () => {
      try {
        if (!DRESS) await dressReady;                        // (once: the town & trades table is small and loads with the first body)
        if (!a.npc) await loadGuestModels();
        const guest = a.npc ? null : guestFor(a.info.n);      // his own model over a hidden Tabard man (no far LOD: one body)
        a.bodyKind = kindOf(a.info, look);
        // body.items: townsfolk dressed by job (Tabard js/trades.js); named people by npcs.json body.job; heroes: armour or town clothes
        const items = wornOf(a, a.info, a.npc ? null : (a.info.look || look));
        a.gearKey = JSON.stringify(items);
        // my own cape on the fine cloth grid; everyone else's on the crowd grid (Tabard cloth v2)
        const make = () => createTabard({ body: a.bodyKind, items, look: guest ? { ...look, body: 'male' } : look, clip: 'idle', clothDetail: a.isMe ? 'high' : 'low', pace: nextFrame, lod: a.isMe || guest ? null : (quality in LOD_TIERS ? quality : 'medium'), ...(a.npc ? {} : { ...bannerOf(look), ...displayOfLook(look) }) });
        const t = await (a.isMe ? make() : oneAtATime(make));   // a hero's banner + helmet / cape / face cover (saved look preset)
        t.isTabard = true;
        if (!a.npc) { await giveExtras(t).catch(e => console.warn('hero clips', e?.message || e)); setDual(t, dualOf(info)); }   // heroes: Tabard's extra clips (render/hero-anims.js)
        if (guest) { try { t.guestModel = await dressAsGuest(t, guest); } catch (e) { console.warn('guest model', guest.id, e?.message || e); } }
        await warmed(t.group);                              // (see warmed(): townsfolk, other heroes and my own body never freeze a frame)
        if (!actors.has(a.id) || !a.tabardPending) { t.dispose?.(); return; }   // gone, or handed back while it loaded
        tabardsLive++;
        a.body = t; a.height = 1.8; a.clip = null;
        t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
        a.root.add(t.group);
        if (a.formBody) t.group.visible = false;
        if (a.mounted && a.mountSeat) setMounted(a, true);
      } catch (e) { console.warn('tabard body', e); }
      finally { a.tabardPending = false; }
    });
  }
  /** Hand a far townsperson's body back so a nearer one can have it. */
  function takeTabard(a) {
    a.tabardPending = false;
    if (!a.body?.isTabard) return;
    a.body.guestModel?.dispose();
    a.root.remove(a.body.group); a.body.dispose?.(); a.body = null; tabardsLive--;
  }
  /**
   * Bodies by distance: the nearest `maxTabards` people (me always first) get a Tabard; a townsperson who falls well
   * outside that list (4 places of slack, so walking about doesn't swap bodies back and forth) gives theirs back.
   * Other heroes keep theirs once they have one (≤ 10 per world).
   */
  function budget(x, z) {
    const people = [];
    // (villagers give way: a townsperson or hero 18 m further off still gets a body before a passing villager; a quest
    // giver goes 40 m ahead, so their ! / ? shows across town — #188)
    for (const a of actors.values()) if (a.info.k === 'player' || a.npc) people.push({ a, d: a.isMe ? -1 : Math.hypot(a.root.position.x - x, a.root.position.z - z) + (a.villager || a.npc?.villager ? 18 : 0) - (a.questGiver ? 40 : 0) });
    people.sort((p, q) => p.d - q.d);
    people.forEach(({ a }, i) => {
      if (i < maxTabards) giveTabard(a);
      else if (i >= maxTabards + 4 && a.npc) takeTabard(a);
    });
  }

  /** A weapon (not a shield, not magic) in the off hand: two blades (the hero's own off-hand weapon; hero-anims setDual). */
  const dualOf = info => { const o = info?.gear?.offhand; return !!(o && !o.sh && o.c && o.c !== 'magic'); };
  /** The server sends gear as { slot: { b, s, c, sh, two } } — enough for the worn look. */
  function pseudoGear(g = {}) {
    const out = {};
    for (const [slot, x] of Object.entries(g || {})) out[slot] = { baseKey: x.b, subtype: x.s, twoHanded: !!x.two, weaponCategory: x.c || null, isShield: !!x.sh, type: slot === 'weapon' ? 'weapon' : 'armor' };
    return out;
  }

  /** The look, gear, druid shape or horse changed: rebuild what needs it. */
  function refresh(a, info) {
    const old = a.info; a.info = info;
    if (info.k !== 'player') return;
    const items = wornOf(a, info, info.look);
    const gk = JSON.stringify(items), lk = lookKeyOf(info.look || null), dk = JSON.stringify(displayOfLook(info.look));
    // the wardrobe (P2a) changed the body itself: a new Tabard body built with the new look and the same gear
    if (a.body?.isTabard && info.look && kindOf(info, info.look) !== a.bodyKind) { takeTabard(a); giveTabard(a); }
    if (a.body?.guestModel) { a.lookKey = lookKeyOf(info.look || null); a.dispKey = JSON.stringify(displayOfLook(info.look)); }   // his own model: no face, hair, banner or helmet to redraw
    if (a.body?.isTabard && gk !== a.gearKey) {
      a.gearKey = gk;
      const want = new Set(items);
      const D = a.body.worn;
      for (const [slot, id] of Object.entries(D)) if (!want.has(id) && slot !== 'hair') a.body.equip(slot, null);
      // equip by the Tabard slot each item names
      import('../../../../../avatar-3d/tabard/js/tabard.js').then(async T => { const data = await T.loadTabardData(); const jobs = []; for (const id of items) { const it = data.items.items[id]; if (it && a.body.worn[it.slot] !== id) jobs.push(a.body.equip(it.slot, id)); } await Promise.all(jobs); setDual(a.body, dualOf(a.info)); rewarm(a.body); });   // the new weapon's attack clips built ahead
    }
    if (a.body?.isTabard && lk !== a.lookKey && info.look) { a.lookKey = lk; a.body.setLook(info.look); const b = bannerOf(info.look); a.body.setBanner?.(b.banner, b.bannerOn || undefined); }
    if (a.body?.isTabard && dk !== a.dispKey) { a.dispKey = dk; a.body.setDisplay?.(displayOfLook(info.look)); }   // F12: no repaint, the helmet / cape / visor only
    // druid shape: the animal's own body
    const fk = info.body || null;
    if (fk !== a.formKey) {
      a.formKey = fk;
      if (a.formBody) { a.root.remove(a.formBody.group); freeBody(a.formBody); a.formBody = null; }
      if (a.body?.group) a.body.group.visible = !fk;
      if (fk) {
        const spec = FORM_BODY[fk] || bodyFor(art, fk);
        later(async () => { try { const c = await falBody(spec); if (a.formKey !== fk || !actors.has(a.id)) return; a.formBody = c; a.root.add(c.group); if (a.body?.group) a.body.group.visible = false; } catch (e) { console.warn('form body', fk, e); } });
      }
    }
    if (!!old?.horse !== !!info.horse) a.mountWanted = null;
  }

  function setMounted(a, on) {
    if (on && !a.mountBody && !a.mountLoading) {
      a.mountLoading = true;
      const m = (art.mounts || [])[0] || {};
      const spec = m.status === 'ready' ? { body: m.id, height: m.height || 1.75 } : { body: m.fallback?.body || 'wolf', height: m.fallback?.height || 1.75, tint: m.fallback?.tint || '#8a4a22' };
      later(async () => { try { const c = await falBody(spec); a.mountLoading = false; if (!actors.has(a.id)) return; a.mountBody = c; a.mountSeat = m.mount?.seat || m.fallback?.seat || [0, 0.875, 0.5]; a.mountRider = m.mount?.rider || null; a.mountBone = m.mount?.bone || m.fallback?.bone || 'spine_2'; a.root.add(c.group); c.group.visible = !!a.mounted; if (a.mounted) setMounted(a, true); } catch (e) { a.mountLoading = false; console.warn('horse', e); } });
    }
    a.mounted = on;
    if (a.mountBody) a.mountBody.group.visible = on;
    const rider = a.body?.group;
    // The rider sits ON the saddle bone (Fauna Kit attachRider, 2026-12-03): its pelvis rides the mount's spine_2 bone —
    // bobbing with the stride, tipping on slopes. The old fixed spot (art.json seat × 0.98 / × 0.4) put the sitting
    // rider's pelvis ~0.7 m above the saddle. The seat is the dip in the back measured from the mesh (art.json's seat was
    // measured on the stand-in wolf); it is taken with the rider already in its sitting pose, so the pelvis is the sitting one.
    if (rider && on && a.mountBody) {
      if (!a.seat || a.seat.rider !== rider || a.seat.mount !== a.mountBody.group) {
        a.seat?.detach();
        rider.position.set(0, 0, 0); rider.quaternion.identity();
        // the seat is measured in the riding pose the rider will hold (hero clip 'ride' once built, else the chair pose)
        if (a.body?.isTabard) { const c = rideClip(a.body, 0); a.body.play(c, 0); a.clip = c; a.body.update(0); }
        try { a.seat = attachRider(a.mountBody.group, rider, { saddle: { bone: a.mountBone || 'spine_2' } }); a.seat.rider = rider; a.seat.mount = a.mountBody.group; }
        catch (e) { console.warn('rider seat', e); a.seat = null; }
      }
      if (a.seat) a.seat.update();
      else { const R = a.mountRider; if (R) rider.position.set(R[0], R[1], R[2]); else rider.position.set(a.mountSeat?.[0] || 0, (a.mountSeat?.[1] || 0.875) * 0.98, (a.mountSeat?.[2] || 0.5) * 0.4); }
    } else if (rider && !on) { a.seat?.detach(); a.seat = null; rider.position.set(0, 0, 0); rider.quaternion.identity(); }
  }

  /** Pick the moving clip from how fast the DRAWN body moves. */
  function moveClip(a, speed) {
    if (a.dead) return;
    const b = a.formBody || a.body;
    if (!b) return;
    // a swing or a cast while walking gives the legs back after 0.3 s (no gliding with the legs still: owner 2026-11-26
    // "attack while moving, no sticking in place")
    // (an extra clip's once is its own name: onceKind says it was a swing / cast; an emote ends when the hero moves)
    const swingish = a.once === 'attack' || a.once === 'cast' || a.onceKind === 'attack' || a.onceKind === 'cast';
    if (a.once && performance.now() < a.onceUntil && !(speed > 1.5 && swingish && performance.now() > a.onceUntil - 350) && !(a.once === 'emote' && speed >= 0.35)) return;
    if (a.motion?.knock || a.motion?.leap) return;                  // thrown, lying, getting up or in the air: no walk clip
    if (a.once === 'emote' && a.emoting && speed < 0.35 && performance.now() < a.onceUntil) return;   // an emote holds while standing still
    a.once = null; a.emoting = null;
    let want = speed < 0.35 ? 'idle' : speed < 3.6 ? 'walk' : speed < 7.2 ? 'run' : 'sprint';
    if (a.channeling) want = 'channel';
    if (a.mounted && a.body?.isTabard && !a.formBody) {
      want = rideClip(a.body, speed);   // ride / rideGallop (hero clips), the chair pose until they are built
      const h = a.mountBody; if (h) { const hw = speed < 0.35 ? 'idle' : speed < 5 ? 'walk' : 'run'; if (h.clip !== hw) h.play(hw, 0.2); }
    }
    if (want === 'sprint' && !b.isTabard) want = 'run';
    if (!a.mounted && !a.swimming && !a.formBody) want = gaitFor(b, speed, want);   // a brisk walk is a jog (the new walk keeps its feet planted up to ~2.5 m/s)
    if (a.swimming && b.isTabard && !a.formBody) want = speed < 0.35 ? 'Swim_Idle_Loop' : 'Swim_Fwd_Loop';   // the animation library's own swim clips
    if (a.clip !== want) { b.play(want, 0.22); a.clip = want; }
    // the new run at the ground speed it is drawn moving (feet planted: Tabard plans it at x.runSpeed)
    if (want === 'run' && b._extra?.current === 'run') b._extra.setCurrentRate(runRate(b, speed));
    if (want === 'walk' && b._extra?.current === 'walk') b._extra.setCurrentRate(walkRate(b, speed));   // the new walk too (Tabard P1b)
  }

  /** Hold a looping clip (a townsperson's work routine, a villager chatting at a stall); one-shot reactions still win. */
  function playLoop(a, clip) {
    if (a.dead) return;
    const b = a.formBody || a.body;
    if (!b || (a.once && performance.now() < a.onceUntil)) return;
    a.once = null;
    if (a.clip !== clip) { b.play(clip, 0.3); a.clip = clip; }
  }

  const A = {
    actors,
    playLoop,
    /** (a) → { clip, speed } | null: asked before every basic-attack clip (render/swings.js sets it) */
    swingHook: null,
    get(id) { return actors.get(id) || null; },
    unit(id, info, opts = {}) {
      let a = actors.get(id);
      if (!a) a = makeActor(id, info, opts);
      else if (info !== a.info) refresh(a, info);
      return a;
    },
    /** opts.quest: this person has a ! / ? for you — their body comes before nearer townsfolk (budget), so the mark
     *  over their head shows from across town (owner #188: marks to 60 m) instead of waiting for a free body. */
    npc(npc, { quest = false } = {}) {
      const id = 'npc:' + npc.id;
      const a = actors.get(id) || makeActor(id, { k: 'npc', n: npc.name }, { npc });
      if (a) a.questGiver = !!quest;
      return a;
    },
    /** Reports #295 / #298 / #300 (2026-12-10, arena lag): the monsters of the wave coming next get their bodies built and
     *  their shaders warmed during the breather (server/arena.js sends the kinds), each as a hidden actor far under the
     *  ground — never drawn (past the fog), kept until the match ends so its programs stay built for the real ones. */
    prewarm(defs = []) {
      for (const def of defs) {
        const id = 'warm:' + def;
        if (actors.has(id)) continue;
        const m = rules.data.monsters.monsters[def];
        if (!m) continue;
        const a = makeActor(id, { id, k: 'monster', def, art: m.art || def, n: m.name || def, side: 'monsters' });
        a.place(0, -5000, 0, 0); a.warmOnly = true;   // (past the fog from anywhere: never posed or drawn)
      }
    },
    /** The match is over: the hidden warm-up bodies go. */
    unwarm() { for (const id of [...actors.keys()]) if (id.startsWith('warm:')) A.drop(id); },
    drop(id, { corpse = false } = {}) {
      const a = actors.get(id);
      if (!a) return;
      if (corpse) { a.act('death'); a.fade = CORPSE_SECONDS; a.corpse = true; actors.delete(id); corpses.push(a); return; }
      actors.delete(id);
      a.dispose();
    },
    setMounted,
    moveClip,
    /** Report #292: the drawing form changed (a new quality): each body draws its fade-warm copies again and the caller
     *  warms the scene. → how many bodies were asked */
    rewarmBodies() { forgetWarmed(); let n = 0; for (const a of actors.values()) if (a.body?.lod?.warm) { a.body.lod.warm(); n++; } return n; },
    budget,
    /**
     * A standing animal for a quest object whose art is the horse (Chestnut the mare): the mount's own body — the
     * real horse once its model is ready, until then the same stand-in the riders use — idling where it was placed.
     */
    async standingHorse(x, y, z, facing = 0) {
      const m = (art.mounts || [])[0] || {};
      const spec = m.status === 'ready' ? { body: m.id, height: m.height || 1.75 } : { body: m.fallback?.body || 'wolf', height: m.fallback?.height || 1.75, tint: m.fallback?.tint || '#8a4a22' };
      const c = await falBody(spec);
      c.group.position.set(x, y, z); c.group.rotation.y = facing;
      c.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
      scene.add(c.group); c.play?.('idle', 0);
      statics.push(c);
      return c;
    },
    /** Has this actor a body on screen (a person waiting for theirs is not drawn, and neither is their name tag)? */
    shown: id => { const a = actors.get(id); return !!(a && (a.body || a.formBody || a.standin?.visible)); },
    update(dt) {
      for (const c of statics) c.update?.(dt);
      const now = performance.now();
      const cam = view.camera?.position;
      // P1 2026-12-05 (measured, the Catacombs on Low: 6.8 of 7.4 ms GPU): each body's parts share one skeleton (a few
      // bodies a frame; new parts after a gear change join too), and nobody past the fog is drawn, posed or shadowed
      const fogFar = (scene.fog?.far || 900) + 4;
      // people cast shadows only near the camera (a 11-part body is 11 shadow draws; at 25+ m on Medium the shadow is a
      // few pixels): 60 % of the sun's shadow box (Medium ~25 m, High ~48 m). castShadow only picks who goes in the shadow
      // pass — no shader changes (rule 29)
      // P3b: Medium 40 % (~17 m: a person's shadow past that is a smudge a few pixels long), Low / High 60 %
      const shadowNear = view.sun?.castShadow ? Math.max(12, (view.sun.shadow.camera.right || 40) * tune.shadowShare) : 0;
      // P3b: who keeps full detail — the nearest tune.max people (and anyone within tune.always m); the rest are told a
      // distance past the LOD line, so Tabard draws them as the far mesh (with its short fade). Re-sorted 4 times a second.
      if (cam && (nearTick++ % 15) === 0) {
        nearList.length = 0;
        for (const a of actors.values()) if (a.body?.isTabard && !a.isMe) { a.nearPick ||= { a, d: 0, near: true }; a.nearPick.d = Math.hypot(a.root.position.x - cam.x, a.root.position.z - cam.z); nearList.push(a.nearPick); }
        pickNear(nearList, tune);
      }
      skelTick++;
      let k = 0;
      for (const a of actors.values()) {
        const d = cam ? Math.hypot(a.root.position.x - cam.x, a.root.position.z - cam.z) : 0;
        if (((k++ + skelTick) % 20) === 0) {
          shareSkeletons(a.root);
          const cast = a.isMe || d < shadowNear;
          a.root.traverse(o => { if (!o.isMesh) return; if (o.userData.owCast == null) o.userData.owCast = o.castShadow; o.castShadow = cast && o.userData.owCast; });
        }
        if (cam && !a.isMe) a.root.visible = d < fogFar;
        if (!a.root.visible) continue;
        (a.formBody || null)?.update(dt);
        if (a.body?.isTabard && !a.isMe) a.body.setLodDistance?.(a.nearPick && !a.nearPick.near && d < lodFar + 1 ? lodFar + 1 : d);   // P2: Tabard's far LOD (the camera distance); P3b: past the near budget = far
        if (a.body?.isLibrary && cam) libraryTick(a, dt, cam); else a.body?.update(dt);
        if (a.mounted) { a.mountBody?.update(dt); a.seat?.update(); }   // the rider after the horse's stride (Fauna Kit attachRider)
        if (a.standin && !a.standin.visible && now - a.bornAt > 2000) a.standin.visible = true;   // a slow monster model
      }
      for (let i = corpses.length - 1; i >= 0; i--) {
        const a = corpses[i];
        a.body?.update(dt);
        a.fade -= dt;
        if (a.fade < 1) a.root.position.y -= dt * 0.6;              // sinks away after the fall
        if (a.fade <= 0) { a.dispose(); corpses.splice(i, 1); }
      }
    },
    /** People whose body is still being dressed (a loading screen waits for this to reach 0). */
    get dressing() { let n = 0; for (const a of actors.values()) if (a.tabardPending) n++; return n; },
    stats: () => { let near = 0, far = 0; for (const a of actors.values()) if (a.body?.isTabard && !a.isMe) { if (a.body.lodLevel === 'near') near++; else far++; } return { actors: actors.size, tabards: tabardsLive, loading, queued: queue.length, near, far }; },
    tune,   // P3b: live near budget + shadow share (perf tests)
  };
  return A;
}
const corpses = [];
let skelTick = 0;
// a Model Library monster far from the camera poses less often (every 2nd frame past 22 m, every 4th past 40 m), with
// the time it skipped, so it keeps the same pace; close ones every frame
function libraryTick(a, dt, cam) {
  const p = a.root.position, d = Math.hypot(p.x - cam.x, p.z - cam.z);
  const every = d > 40 ? 4 : d > 22 ? 2 : 1;
  a.animDt = (a.animDt || 0) + dt; a.animN = ((a.animN || 0) + 1) % every;
  if (a.animN === 0 || every === 1) { a.body.update(a.animDt); a.animDt = 0; }
}
// how long a dead body stays: the death animation, a moment lying there, then 1 s sinking away (report #163: they vanished
// before the fall played). A body that still holds loot leaves a loot sack behind (render/loot-bags.js, report #161).
export const CORPSE_SECONDS = 7;

// ---------------------------------------------------------------- combat motion (2026-11-26, owner: "I want things to get
// blown apart by fireball explosions and smack things in a circle knocking down enemies around me")
// Poses laid over whatever clip plays, on the actor's root, every frame in place(): a THROW (an arc away from the blow,
// the whole body tipping flat — fal / Meshy monster rigs have no knockdown clip — lying there, then rising), a LEAP arc,
// a charge LUNGE, a hit FLINCH (pushed 0.28 m and puffed 12% for a moment: CASE-PALADIN target reaction), the dodge
// ROLL (Tabard's Roll clip sped up to the real roll time), and a monster's WIND-UP tell (leans back, then snaps in).
// Times are performance.now() seconds; a remote unit's arc starts `delay` later (it is drawn on the server's clock).
const nowS = () => performance.now() / 1000;
const ease = k => k * k * (3 - 2 * k);
const FLAT = 85 * Math.PI / 180;

function startKnock(a, e, delay = 0) {
  if (a.dead) return;
  const dx = e.to[0] - e.from[0], dz = e.to[1] - e.from[1], push = Math.hypot(dx, dz);
  const dir = push > 0.01 ? Math.atan2(dx, dz) : a.root.rotation.y + Math.PI;     // no push: falls backward
  a.motion = a.motion || {};
  a.motion.knock = { t0: nowS() + delay, air: Math.max(0.12, e.air || 0), down: e.down || 0, up: e.up || 0, dir, facing: a.root.rotation.y, h: Math.min(1.5, 0.3 + push * 0.16), flat: (e.down || 0) > 0 };
  const b = a.formBody || a.body;
  if (b && !a.dead) { b.play('hit', 0.08); a.clip = 'hit'; }
}
function startLeap(a, { air = 0.45, len = 6, delay = 0 } = {}) {
  a.motion = a.motion || {};
  a.motion.leap = { t0: nowS() + delay, air, h: Math.min(2.8, 0.9 + len * 0.14) };
  const b = a.formBody || a.body;
  if (b?.isTabard) { b.play('Jump_Start', 0.08); speedClip(b, 'Jump_Start', 1.38 / Math.max(0.2, air)); a.clip = 'Jump_Start'; a.once = 'leap'; a.onceUntil = performance.now() + (air + delay) * 1000; }
}
function startLunge(a, { seconds = 0.3, delay = 0 } = {}) {
  a.motion = a.motion || {};
  a.motion.lunge = { t0: nowS() + delay, s: seconds };
  const b = a.formBody || a.body;
  if (b) { b.play(b.isTabard ? 'sprint' : 'run', 0.08); a.clip = 'lunge'; a.once = 'lunge'; a.onceUntil = performance.now() + (seconds + delay) * 1000; }
}
function startFlinch(a, fromX, fromZ, heavy) {
  if (a.dead) return;
  const dx = a.root.position.x - fromX, dz = a.root.position.z - fromZ, l = Math.hypot(dx, dz) || 1;
  a.motion = a.motion || {};
  a.motion.flinch = { t0: nowS(), x: dx / l, z: dz / l, m: heavy ? 0.45 : 0.28, puff: heavy ? 0.16 : 0.12 };
}
function startRoll(a, seconds = 0.3) {
  const b = a.formBody || a.body;
  a.motion = a.motion || {};
  a.motion.roll = { t0: nowS(), s: seconds };
  if (!b) return;
  if (b.isTabard) { b.play('roll', 0.06); speedClip(b, 'Roll', 1.5 / Math.max(0.2, seconds + 0.2)); }
  a.clip = 'roll'; a.once = 'roll'; a.onceUntil = performance.now() + (seconds + 0.2) * 1000;
}
function startWindup(a, seconds) {
  if (a.dead) return;
  const b = a.formBody || a.body;
  a.motion = a.motion || {};
  a.motion.windup = { t0: nowS(), s: Math.max(0.2, seconds) };
  // the swing clip starts with the tell, so its blow falls as the tell ends (its slash: render/swings.js, at the end)
  if (b) { b.play('attack', 0.1); a.clip = 'attack'; a.once = 'attack'; a.onceUntil = performance.now() + (seconds + 0.35) * 1000; }
  a.swingTell?.(seconds);
}
/** Speed up a Tabard clip that just started (the library's roll / jump are 1.4-1.5 s; ours last 0.3-0.45 s). */
function speedClip(b, name, k) {
  try { const act = b._mixer?._actions?.find(x => x.getClip().name === name); if (act) act.setEffectiveTimeScale(Math.max(0.5, Math.min(6, k))); } catch { /* a body without a mixer */ }
}

/** Lay the current combat poses over the placed root (called from actor.place every frame). */
function combatPose(a, x, y, z, facing) {
  const M = a.motion;
  const root = a.root;
  root.rotation.x = 0; root.rotation.z = 0;
  if (root.scale.x !== a.baseScale) root.scale.setScalar(a.baseScale ?? 1);
  if (!M) return;
  const t = nowS();
  let lift = 0, tilt = 0, tiltDir = 0, px = 0, pz = 0, puff = 1;
  const k = M.knock;
  if (k) {
    const e = t - k.t0;
    if (e < 0) { /* waiting for the drawn body to reach the blow */ }
    else if (e < k.air) {
      const q = e / k.air;
      lift = 4 * k.h * q * (1 - q);
      tilt = (k.flat ? FLAT : 0.45) * Math.min(1, q * 1.3); tiltDir = k.dir;
    } else if (k.flat && e < k.air + k.down) { tilt = FLAT; tiltDir = k.dir; lift = 0.05; }
    else if (k.flat && e < k.air + k.down + k.up) {
      const q = (e - k.air - k.down) / Math.max(0.05, k.up);
      tilt = FLAT * (1 - ease(q)); tiltDir = k.dir;
    } else if (!k.flat && e < k.air + 0.2) { tilt = 0.45 * (1 - (e - k.air) / 0.2); tiltDir = k.dir; }
    else M.knock = null;
    if (M.knock && e >= 0) root.rotation.y = k.facing;           // it keeps facing where it faced (not the way it flies)
  }
  const L = M.leap;
  if (L) {
    const e = t - L.t0;
    if (e >= 0 && e < L.air) { const q = e / L.air; lift = Math.max(lift, 4 * L.h * q * (1 - q)); tilt = Math.max(tilt, -0.25 * Math.sin(q * Math.PI)); tiltDir = facing; }
    else if (e >= L.air) {
      M.leap = null;
      const b = a.formBody || a.body;
      if (b?.isTabard) { b.play('Jump_Land', 0.06); speedClip(b, 'Jump_Land', 1.29 / 0.4); a.clip = 'Jump_Land'; a.once = 'land'; a.onceUntil = performance.now() + 400; }
    }
  }
  const G = M.lunge;
  if (G) { const e = t - G.t0; if (e >= 0 && e < G.s) { tilt = Math.max(tilt, 0.3 * Math.sin(Math.PI * e / G.s)); tiltDir = facing; } else if (e >= G.s) M.lunge = null; }
  const R = M.roll;
  if (R) {
    const e = t - R.t0;
    // Tabard rolls in its clip; anything else (a druid's wolf, a monster) tucks and dips forward on its own
    if (e < R.s) { if (!(a.formBody || a.body)?.isTabard || a.formBody) { lift -= 0.25 * Math.sin(Math.PI * e / R.s); tilt = Math.max(tilt, 0.6 * Math.sin(Math.PI * e / R.s)); tiltDir = facing; } }
    else M.roll = null;
  }
  const F = M.flinch;
  if (F) {
    const e = t - F.t0;
    if (e < 0.32) { const q = e < 0.08 ? e / 0.08 : 1 - (e - 0.08) / 0.24; px = F.x * F.m * q; pz = F.z * F.m * q; puff = 1 + F.puff * q; if (!k) { tilt = Math.max(tilt, 0.18 * q); tiltDir = Math.atan2(F.x, F.z); } }
    else M.flinch = null;
  }
  const W = M.windup;
  if (W) {
    const e = t - W.t0;
    // leans back through the tell, then snaps forward as the blow falls
    if (e < W.s) { const q = e / W.s; tilt = Math.max(tilt, 0.22 * ease(q)); tiltDir = facing + Math.PI; puff = Math.max(puff, 1 + 0.06 * q); }
    else if (e < W.s + 0.15) { const q = (e - W.s) / 0.15; tilt = Math.max(tilt, 0.25 * (1 - q)); tiltDir = facing; }
    else M.windup = null;
  }
  if (lift) root.position.y = y + lift;
  if (px || pz) { root.position.x = x + px; root.position.z = z + pz; }
  if (puff !== 1) root.scale.setScalar((a.baseScale ?? 1) * puff);
  if (tilt) {
    // tip the body toward world direction `tiltDir` (Euler YXZ: yaw first, then the tip in the body's own frame)
    root.rotation.order = 'YXZ';
    const r = tiltDir - root.rotation.y;
    root.rotation.x = tilt * Math.cos(r);
    root.rotation.z = -tilt * Math.sin(r);
  }
  if (!M.knock && !M.leap && !M.lunge && !M.roll && !M.flinch && !M.windup) a.motion = null;
}
