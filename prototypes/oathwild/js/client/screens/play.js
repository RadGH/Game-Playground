// The world: the 3D view of the shared world, your predicted hero, everyone else on the server's clock, the camera
// and the crosshair, spells with their ground indicators, interaction (talk, loot, open, use, shrines, revive), the HUD
// and the windows the server opens. Entered from the world list with the server's 'enter' message.
import { createLagMeter } from '../lagmeter.js';
import { reachAt } from '../play/reach.js';
import { createSpellSounds } from '../play/spell-sounds.js';
import { shotSound, casterAttackSound, arrowHitSound } from '../play/attack-sounds.js';
import * as THREE from 'three';
import { createAmbient } from '../render/ambient.js';
import { dungeonAmbient } from '../render/dungeon-draw.js';
import { createView } from '../render/view.js';
import { createPacer, createTierWatch, ladderDown, upCostFrom } from '../render/frame-pace.js';
import { createGpuTimer } from '../render/pace-live.js';
import { makeWorldView, dropWorldView } from '../live-edits.js';
import { createZones } from '../render/zones.js';
import { createWeatherView } from '../render/weather.js';
import { createLook } from '../render/look.js';
import { createActors } from '../render/actors.js';
import { createLootBags } from '../render/loot-bags.js';
import { createFx } from '../render/fx.js';
import { createCasterFx } from '../render/caster-fx.js';
import { createSpellLook } from '../render/spell-look.js';
import { createSwings } from '../render/swings.js';
import { createMoves } from '../render/moves.js';
import { attackPlan } from '../../rules/casters.js';
import { createCamera } from '../play/camera.js';
import { createPredictor } from '../play/predict.js';
import { chapterLocks } from '../../world/chapters.js';
import { createChapterVeil } from '../render/chapter-veil.js';
import { createQuestMarks } from '../render/quest-marks.js';
import { showChapter } from '../ui/chapter-card.js';
import { createHud } from '../play/hud.js';
import { createTouch } from '../play/touch.js';
import { createVillagers } from '../play/villagers.js';
import { createInput } from '../input/input.js';
import { castRow, barFor, spellSources } from '../../rules/classes.js';
import { preloadSpellPictures, loadIconKit } from '../ui/icons.js';
import { targetKind, spellRow, chargeLength } from '../../rules/spells.js';
import { telegraphFill } from '../../rules/telegraphs.js';
import { castSteps, channelSteps, castMoveShare } from '../../rules/casting.js';
import { sheetOf } from '../../rules/sheet.js';
import { npcAt, npcPresent, liveObjects, looseObjects, questStatus, npcCall, offersQuest, takesQuest } from '../../world/quests.js';
import { STEP, BTN, UF, packButtons, VIEW_METRES } from '../../net/protocol.js';
import { chestsGone } from '../../rules/loot.js';
import { windowsOpen, closeAll, findWin, ask } from '../ui/kit.js';
import { fmt } from '../../../../../shared/format.js';
import { usePlace, placeOf, preparePlace } from '../place.js';
import { nearArena } from '../arena-ui.js';
import { revivable } from '../play/revive.js';
import { pickTap, steerAround } from '../play/tap-pick.js';
import { EMOTE } from '../../game/emotes.js';

const WIN_OF = { loot: 'loot', talk: 'talk', shop: 'shop', repair: 'repair', stable: 'stable', respec: 'respec', travel: 'travel', wardrobe: 'wardrobe', clothier: 'clothier' };   // clothier: the Weaver's clothes (O21)   // wardrobe: the inn's mirror (P2a)
const AIMED = new Set(['ground', 'cone', 'line']);

export async function show(app, { enter = null } = {}) {
  if (!enter) { app.go(app.world ? 'worlds' : 'title'); return { close() {} }; }
  await usePlace(app, enter.world?.place || enter.world?.kind);   // the arena and every region are their own place (js/client/place.js): swap it in, behind the loading screen, before anything reads app.W
  const W = app.W, T = W.terrain, book = W.book, placements = W.data.placements;
  const heightAt = (x, z) => app.ground.y(x, z);
  // ---------------------------------------------------------------- the 3D view (made once per page)
  if (!app.view) {
    app.view = createView(document.getElementById('view'), { quality: app.settings.quality, renderScale: app.settings.renderScale ?? 'auto', autoScale: app.settings.autoScale ?? 1 });
    app.worldView = makeWorldView(app);                // (live-edits.js: the dev map editor can swap it for a new one)
    app.actors = createActors(app.view, { rules: app.rules, art: app.art, quality: app.settings.quality, maxTabards: app.settings.quality === 'low' ? 6 : 16 });
    app.fx = await createFx(app.view, { heightAt, quality: app.settings.quality });
    app.lootBags = createLootBags(app.view.scene, { art: app.art, heightAt: (x, z) => app.ground.y(x, z) });   // report #161
    // the weather (render/weather.js): made with the view, before the first frame (its lightning light is made once)
    app.weather = createWeatherView(app.view, { heightAt, T: () => app.W.terrain, quality: app.settings.quality, sound: () => (app.settings.sfxOn ? app.sound : null), seed: 7 });
    app.view.afterWeather = () => (app.worldView?.afterWeather ? app.worldView.afterWeather() : app.weather.apply());   // a dungeon has its own air (render/dungeon-draw.js)
    // the Look setting (render/look.js; ☰ Settings → Graphics): its colour factors ride on the Look tuning numbers
    app.lookStyle = createLook(app);   // (app.look is the spell look, render/spell-look.js)
    app.lookStyle.applyFx();
    app.view.afterQuality = q => { app.weather?.setQuality(q); app.lookStyle?.applyFx(); };

    // a quest object that is an animal (Chestnut the mare): a real body instead of the world's fallback box
    const mountIds = new Set((app.art.mounts || []).map(m => m.id));
    for (const o of placements.objects || []) {
      if (!mountIds.has(o.art)) continue;
      const box = app.worldView.objectMeshes.get(o.id); if (box) box.visible = false;
      app.actors.standingHorse(o.at[0], o.y ?? heightAt(o.at[0], o.at[1]), o.at[1], o.facing || 0).catch(e => { console.warn('standing horse', e); if (box) box.visible = true; });
    }
  }
  const view = app.view, actors = app.actors, fx = app.fx;
  // an automatic step UP waits for a loading screen (P1 2026-12-05): the new tier's shaders are built behind it (preparePlace)
  if (view.quality !== app.settings.quality) view.setQuality(app.settings.quality);
  app.lootBags.clear();     // a new place: the last place's sacks go
  const IDLES = W.data.towns?.idles || {};                 // townspeople's work routines (data/towns.json)
  // villagers live a day on the Schedule Kit (js/world/townsfolk.js); heavy rain or a storm sends them indoors
  const villagers = W.town ? createVillagers({ plan: W.town, actors: app.actors, heightAt, quality: app.settings.quality, weather: () => { const n = app.weather?.numbers; return !n ? 'clear' : n.lightning > 0.5 ? 'storm' : n.rain > 0.55 ? 'rain' : 'clear'; } }) : null;
  view.tuning = app.lookStyle ? app.lookStyle.tuning(app.tuning) : app.tuning;   // the Look numbers (lighting, grade, bloom, mist, clouds) live from the ?tune panel, with the player's Look preset on top
  // ambient life round the camera (motes, leaves, chimney smoke, birds, butterflies) and the ambience bed for where you stand
  // effect zones and region looks from data/edits.json (render/zones.js — the same module the map editor draws with)
  app.zones = createZones(view, { T, edits: W.data.edits, quality: app.settings.quality });
  const ambient = W.dungeon ? dungeonAmbient({ sound: () => (app.settings.sfxOn ? app.sound : null) }) : createAmbient(view, { T, trees: app.scattered.trees, chimneys: app.worldView.chimneys || [], quality: app.settings.quality, sound: () => (app.settings.sfxOn ? app.sound : null) });
  // rain and storms bring their own sound bed (render/weather.js numbers; ambient checks it every 2 s)
  // the arena's crowd murmurs under everything there (owner 2026-11-28: the arena's sounds replaced); rain still wins
  ambient.bedOverride = () => { const n = app.weather?.numbers; if (!n || n.rain < 0.15) return nearArena(app) ? 'ambience.arena' : null; return n.lightning > 0.5 ? 'ambience.storm' : n.rain > 0.55 ? 'ambience.rain.heavy' : 'ambience.rain.light'; };
  // a wand / tome / staff / sceptre's own attack: how each style looks (data/casters.json look)
  fx.looks = app.rules.data.casters?.look || {};
  const handV = new THREE.Vector3();
  const cfx = createCasterFx(fx, {
    heightAt, looks: fx.looks,
    handOf: (id, off = false) => {
      const a = actors.get(id), bone = a?.body?.bones?.[off ? 'hand_l' : 'hand_r'];
      if (bone && actors.shown?.(id) !== false) { bone.getWorldPosition(handV); return [handV.x, handV.y, handV.z]; }
      const u = S.units.get(id);
      return u ? [u.x, (u.y || heightAt(u.x, u.z)) + 1.3, u.z] : null;
    },
    bodyOf: id => actors.get(id)?.root || null,
  });
  // how every spell and attack looks and moves (render/spell-look.js + render/moves.js; docs/CASE-PALADIN.md recipe)
  const moves = createMoves(actors);
  const rowFor = (spell, who) => { try { return (who === S.meId && castRow(app.rules, app.me.char, spell)) || spellRow(app.rules, spell, { rank: 1 }); } catch { try { return spellRow(app.rules, spell, { rank: 1 }); } catch { return null; } } };
  const handsOf = id => { const b = actors.get(id)?.body?.bones; return b?.hand_l && b?.hand_r && actors.shown?.(id) !== false ? [b.hand_l, b.hand_r] : null; };
  // basic-attack swings: the weapon kind's clip and a trail along its real stroke (render/swings.js, owner report #138)
  const swings = fx.swingData ? createSwings({ fx, actors, moves, data: fx.swingData, unitOf: id => S.units.get(id), meId: () => S.meId }) : null;
  if (swings) actors.swingHook = swings.hook;
  // the kit's materials were compiled before the world's lights and fog were set: compile them again once the world is
  // up, so the first swing or spell of a fight builds no shader (lessons rule 29; swing-shots counts them)
  // (view.warm, 2026-12-04: the kit's own warm() compiled the WHOLE scene for the screen — the wrong form, since the frame
  // draws into the post effects' target — in one long frame; lag reports #245 / #261)
  setTimeout(() => { try { if (alive && fx.kit?.root) view.warm(fx.kit.root, { hidden: true }); } catch { /* decoration */ } }, 3000);
  // #293: my spells' pictures decoded ahead (the spellbook's first opening only shows them)
  setTimeout(() => { if (!alive) return; loadIconKit().then(() => { const c = app.me?.char; if (alive && c) preloadSpellPictures(Object.entries(spellSources(app.rules, c)).map(([id, x]) => [id, x.cls])); }).catch(() => {}); }, 5000);
  // Report #292 (2026-12-10): picking another quality mid-play (Settings → Graphics, or the automatic step down) changes
  // the form every shader is drawn in — after-effects draw into a target, shadows need depth programs — and the frames
  // after the click built them one by one: 5-23 s frozen on the owner's Windows driver, then more at every fade and
  // first spell. Now the whole scene, every body's fade copies and every pooled effect are built at once behind a short
  // notice (the last picture stays on screen; nothing is drawn until they are ready).
  let warming = null;
  view.afterQualityWarm = q => {
    if (!alive || warming) return warming;
    const veil = document.createElement('div');
    veil.className = 'ow-gfxwarm'; veil.setAttribute('role', 'status');
    veil.innerHTML = '<b>Applying the new graphics</b><small>Preparing the world for this setting: a few seconds, once.</small>';
    document.body.append(veil);
    const t0 = performance.now();
    warming = (async () => {
      try {
        const bodies = actors.rewarmBodies?.() || 0;
        await new Promise(r => requestAnimationFrame(() => r()));     // the notice shows before the work starts
        await fx.rewarm?.({ timeout: 45000 });
        await view.post?.warm?.({ timeout: 45000 });              // the after-effects' own passes (bloom, grade, edges…)
        // what the new setting shows appears over the next frames (ground cover, weather, the Look's passes switch on in
        // the update): warm, let two frames update (not draw), warm again — until a pass builds nothing new (at most 4)
        const progs = () => view.renderer.info.programs?.length ?? 0;
        let w = null;
        for (let pass = 0; pass < 4; pass++) {
          const n0 = progs();
          w = await view.warm(view.scene, { timeout: 45000 });
          if (pass > 0 && progs() === n0) break;
          for (let k = 0; k < 2; k++) await new Promise(r => requestAnimationFrame(() => r()));
        }
        app.lag?.note?.(`graphics ${q}: ${w?.materials ?? 0} materials, ${w?.depth ?? 0} shadow, ${bodies} bodies, ${Math.round(performance.now() - t0)} ms`);
      } catch (e) { console.warn('graphics warm-up', e?.message || e); }
      finally { app.lastWarmKeys = view.renderer.info.programs.map(p => p.cacheKey); veil.remove(); warming = null; }   // (lastWarmKeys: tests/ui/lag-1210.mjs)
    })();
    return warming;
  };
  const look = createSpellLook({ fx, actors, moves, heightAt, rowOf: rowFor, unitOf: id => S.units.get(id), handsOf, meId: () => S.meId, shakeOn: () => app.settings.shake !== false, swings,
    unitsNear: (at, r) => [...S.units].filter(([, u]) => u.hostile && Math.hypot(u.x - at.x, u.z - at.z) < r).map(([id]) => id) });
  // K10: every spell's own sounds (wind-up, cast, travel, impact, linger) from the Spell Kit's Oathwild catalogue
  const snd = createSpellSounds(); snd.load();
  app.look = look; app.swings = swings;
  /** the hand of whoever stands where a bolt starts (the bolt is drawn from it) */
  const handNear = (x, z) => {
    let best = null, bd = 2.2;
    for (const u of S.units.values()) { const d = Math.hypot(u.x - x, u.z - z); if (d < bd) { bd = d; best = u; } }
    const h = best && handsOf(best.id)?.[1];
    if (!h) return null;
    h.getWorldPosition(handV); return [handV.x, handV.y, handV.z];
  };
  const canvas = view.renderer.domElement;
  canvas.style.visibility = 'visible';
  if (!app.input) {
    app.input = createInput({ canvas, bindings: app.bindings, blocked: () => windowsOpen() > 0 || app.screenName !== 'play' });
    app.input.onDevice = d => { app.device = d; app.emit('device', d); };
  }
  const input = app.input;
  const cam = createCamera(view, { heightAt, tuning: app.tuning || {}, settings: app.settings, solidsNear: (x, z, r) => app.ground.solidsNear(x, z, r), dungeonWalk: () => app.W.dungeon?.walk || null });
  // chapters (data/chapters.json): the browser stops at a closed chapter's edge exactly where the server does, so the
  // hero never rubber-bands; the edge is drawn as a misty veil (render/chapter-veil.js)
  const locks = chapterLocks(app.W.data.chapters, app.W.data.map);
  const predGround = locks.has ? Object.assign(Object.create(app.ground), {
    settle(a, b, o) {
      const p = app.ground.settle(a, b, o);
      const open = locks.openSet(app.ws);
      return locks.lockedAt(open, p.x, p.z) && !locks.lockedAt(open, a.x, a.z) ? { ...p, x: a.x, z: a.z } : p;
    },
  }) : app.ground;
  // report #299 (2026-12-10): the input count goes on from the page's last play screen (never back to 0) — after a place
  // change the old screen's last inputs reach the new room before this one's; a count that started again sat below the
  // room's ack for minutes and every snapshot snapped the hero back (the drawn hero turned left and right as it walked)
  const pred = createPredictor({ ground: predGround, combat: app.rules.data.combat, q0: app.inputQ || 0 });
  const veil = locks.has && !app.W.dungeon ? createChapterVeil(app.view, { T: app.W.terrain, locks }) : null;
  // the ! and ? over quest givers, drawn IN the scene so houses and trees hide them (#203-#205; main story on a seal, #200)
  const qMarks = app.questMarks = createQuestMarks(app.view);
  // a chapter title card: the chapter you are in when you arrive, and every new one as it opens (like a book's chapters)
  let openSeen = null;
  const chapterCheck = () => {
    if (!locks.has || !app.ws?.quests) return;
    const open = locks.openSet(app.ws);
    if (openSeen) { for (const ch of locks.chapters) if (open.has(ch.id) && !openSeen.has(ch.id)) { showChapter(app, ch, { opened: true }); app.sfx?.('quest.complete'); } }
    else { const cur = locks.current(app.ws); if (cur) setTimeout(() => showChapter(app, cur, { opened: false }), 1800); }
    openSeen = open;
  };

  // ---------------------------------------------------------------- state
  const S = {
    meId: enter.you, units: new Map(), auras: new Map(), target: null, cooldowns: {}, interact: null, tags: [], npcs: [], questMarkers: [],
    drawnMe: null, meFacing: 0, goTo: null, autoRevive: null, placeName: '', downLeft: 0, barrier: 0, aimingSlot: null, lootBoxes: [], zones: new Map(), lastSnap: 0,
  };
  app.world = enter.world;
  app.me = { ...(app.me || {}), char: enter.char };
  let clockOff = null, lastAck = 0;
  let acc = 0, lastT = performance.now(), raf = 0, alive = true;
  let sneakOn = false, aim = null, aimFx = null, windFx = null, placeSlot = null, pending = null, channelSlot = null, mountPress = false, dodgePress = false, powerPress = false, respawnPress = false, potionPress = false;
  let lastAttackAt = -9, lastCastAt = -9, softTarget = null, attackWas = false;
  const meUnit = () => S.units.get(S.meId);

  function unitFrom(info) {
    return { id: info.id, info, buf: [], x: 0, y: 0, z: 0, facing: 0, hp: info.mh, mp: 0, st: 0, ba: 0, fl: 0, downed: false, hostile: info.side === 'monsters', lastX: null, lastZ: null, speed: 0, actedAt: -9, height: 1.8, mh: info.mh, mm: info.mm, ms: info.ms };
  }

  // ---------------------------------------------------------------- server messages
  const offs = [];
  // the world clock for the weather (strike times, a change rolling in between world-state messages)
  let wxClock = { t: app.ws?.time ?? 0, at: performance.now() }, wxSent = app.ws?.time ?? null;
  offs.push(app.on('s', m => { if (m.wt0 != null) wxClock = { t: m.wt0, at: performance.now() }; }));
  offs.push(app.on('wstate', m => { if (m.dg && W.dungeon?.kit) dungeonSync(m.dg); }));
  /** The server's dungeon state into this page's copy: gates and hidden doors (walk grid + drawing), the boss room's seal. */
  function dungeonSync(dg) {
    const D = W.dungeon, sealed = new Set(dg.sealed || []);
    for (const [id, v] of Object.entries(dg.open || {})) {
      const want = !!v && !sealed.has(id);
      if (D.state.open[id] !== want || D.sealedNow?.has(id) !== sealed.has(id)) { D.state.open[id] = want; D.walk.setOpen(id, want); }
    }
    D.sealedNow = sealed;
  }
  if (app.ws?.dg && W.dungeon?.kit) dungeonSync(app.ws.dg);
  offs.push(app.on('wstate', m => { wxSent = m.time ?? null; if (m.time != null) wxClock = { t: m.time, at: performance.now() }; chapterCheck(); }));
  // the world state that came with the join (before this screen listened): the chapter you arrive in, so the next one
  // to open is told as a NEW chapter, not taken for where you arrived (#264 check)
  if (app.ws?.quests) chapterCheck();
  const onSnap = m => {
    const now = performance.now() / 1000;
    const off = m.wt - now;
    clockOff = clockOff == null ? off : Math.max(clockOff + (off - clockOff) * 0.08, Math.min(clockOff, off));
    S.lastSnap = performance.now();
    if (m.sp != null && app.me) app.me.speed = m.sp;        // my walking speed changed (a slow, a buff): predict with it
    for (const info of m.add || []) {
      let u = S.units.get(info.id);
      if (!u) { u = unitFrom(info); S.units.set(info.id, u); } else { u.info = info; u.mh = info.mh; u.mm = info.mm; u.ms = info.ms; }
      actors.unit(info.id, info, { me: info.id === S.meId });
      if (info.id === S.meId) app.play?.hud?.drawBar();     // a shape taken or left: its abilities on the bar
    }
    for (const [id, x, z, f, hp, mp, st, ba, fl] of m.u) {
      const u = S.units.get(id);
      if (!u) continue;
      u.buf.push({ t: m.wt, x, z, f });
      if (u.buf.length > 12) u.buf.shift();
      u.hp = hp; u.mp = mp; u.st = st; u.ba = ba; u.fl = fl; u.downed = !!(fl & UF.downed);
      if (id === S.meId) {
        if (m.tp || u.buf.length === 1) { pred.reset(x, z); cam.update(0, { x, y: heightAt(x, z), z }, { snap: true }); }
        else { if (m.sw != null) pred.syncAct(m.ack, m.sw, m.sl, m.se, { cs: m.cs || 0, cc: m.cc || 0, cn: m.cn || 0 }); if (m.stm) pred.syncStamina(m.ack, m.stm); pred.reconcile(m.ack, x, z); }
        lastAck = m.ack;
      }
    }
    // a death and its unit leaving come in the same update: mark the dying BEFORE the gone list, or the body vanishes on
    // the spot instead of falling (owner report #163, 2026-11-27)
    for (const e of m.ev || []) if (e.t === 'death') dying.add(e.who);
    goneAt.clear();
    for (const id of m.gone || []) { if (!S.units.has(id)) continue; keepSpot(id); S.units.delete(id); actors.drop(id, { corpse: dying.has(id) }); dying.delete(id); }
    // #196 (a killed sheep's frame stayed up reading 8 hp): every snapshot lists EVERY unit in view, so one missing from
    // it has left — even if a 'gone' was lost to an error earlier in some message; and a death clears my target at once
    const listed = new Set(m.u.map(r => r[0]));
    for (const id of [...S.units.keys()]) if (!listed.has(id) && id !== S.meId) { keepSpot(id); S.units.delete(id); actors.drop(id, { corpse: dying.has(id) }); dying.delete(id); }
    for (const e of m.ev || []) if (e.t === 'death') { const u = S.units.get(e.who); if (u) u.hp = 0; if (S.target === e.who) S.target = null; }
    if (m.au) { for (const [id, list] of Object.entries(m.au)) if (id !== 'b') S.auras.set(id, list); S.barrier = m.au.b || 0; }
    if (m.cd) S.cooldowns = m.cd;
    if (m.pt) S.potion = { left: m.pt[0], ready: m.pt[1], max: m.pt[2], at: performance.now() };   // D9: my healing draught
    if (m.pj) fx.bolts(m.pj, spell => elementOf(spell), { handNear, rowOf: spell => rowFor(spell, null) });
    if (m.lb) { S.lootBoxes = m.lb.map(([id, x, z, kind, name, best]) => ({ id, x, z, kind, name, best: best || null })); app.lootBags?.sync(S.lootBoxes); }
    // chests that hold something for me, glowing in the colour of the best thing inside (report #172)
    if (m.cb) {
      S.chestBest = new Map(m.cb);
      // an emptied chest is not drawn (and offers nothing) until it fills again (#253; js/rules/loot.js chestsGone)
      const me = S.units.get(S.meId);
      if (me) {
        const gone = chestsGone(S.chestGone, placements.chests, S.chestBest, me, VIEW_METRES);
        for (const c of placements.chests || []) { const h = app.worldView?.chestMeshes?.get(c.id); if (h) h.visible = !gone.has(c.id); }
        S.chestGone = gone;
      }
      app.lootBags?.syncChests((placements.chests || []).filter(c => S.chestBest.has(c.id)).map(c => ({ id: c.id, x: c.at[0], z: c.at[1], best: S.chestBest.get(c.id) || null })));
    }
    S.downLeft = m.dn?.left ?? S.downLeft;
    S.revive = m.rv || null;
    for (const e of m.ev || []) onEvent(e);
  };
  const dying = new Set();
  const later = (s, f) => (s > 0.01 ? setTimeout(f, s * 1000) : f());
  const elementOf = spell => { try { return spell ? castRow(app.rules, app.me.char, spell)?.element || app.rules.spells?.[spell]?.element : null; } catch { return app.rules.spells?.[spell]?.element || null; } };
  // report #209 (the killing blow showed no number): a unit that dies leaves this same update BEFORE its events are read,
  // so the spot it stood on is kept for that update's events (its last hit's number, its death)
  const goneAt = new Map();
  // report #214 (owner 2026-12-01: 'separate in combat and not-in-combat stances so that the character puts their
  // weapons at their waist or on their back when not in use, and take them out when entering combat. Press Z to
  // manually toggle it (desktop only, no mobile button)'): a hero's weapons are drawn while the server says they are in
  // combat (UF.fight) or they attacked / cast in the last few seconds, and put away otherwise (Tabard api.sheathe).
  // Z sets my own choice until the next fight starts.
  let zSheath = null, wasFight = false;
  function sheathFor(u, a) {
    const b = a.body; if (!b?.sheathe || u.info.k !== 'player') return;
    const fight = !!(u.fl & UF.fight) || performance.now() / 1000 - (u.actedAt || -9) < 4;
    let want = !fight || !!(u.fl & UF.mounted);
    if (u.id === S.meId) { if (fight && !wasFight) zSheath = null; wasFight = fight; if (zSheath != null && !(fight && performance.now() / 1000 - (u.actedAt || -9) < 4)) want = zSheath; }
    if (b.sheathed !== want) b.sheathe(want);
  }
  function sheathToggle() { const a = actors.get(S.meId); zSheath = !(a?.body?.sheathed); }
  const elWords = new Map();   // #201: foe|element -> until when its Weak / Resisted word stays quiet
  const keepSpot = id => { const u = S.units.get(id); if (u) goneAt.set(id, [u.x, u.y, u.z]); };
  const posOf = id => { const u = S.units.get(id); return u ? [u.x, u.y, u.z] : goneAt.get(id) || null; };
  /** Seconds until a server event's moment is drawn (others are drawn interpDelay behind the server's clock). */
  const drawDelay = e => (clockOff == null || e.at == null || Array.isArray(e.at) ? (app.tuning?.interpDelay ?? 0.1) : Math.max(0, Math.min(0.5, e.at - (performance.now() / 1000 + clockOff - (app.tuning?.interpDelay ?? 0.1)))));
  // ---------------------------------------------------------------- monster tells (lessons rule 39: every blow can be seen and dodged)
  // A monster winding up leans back into its swing. Only a SPECIAL shows a mark on the ground (owner report #137; D5
  // 2026-11-29: "reduce those indicators to only what is significantly strong"): its own shape from the server (`tg`:
  // a cone, a charge's line, a circle on you, a ring safe in the middle, a pool), filling from the inside out on the
  // SERVER's clock — js/rules/telegraphs.js telegraphFill(at, seconds, now), the same two numbers the server lands the
  // blow by — and flashing when the fill reaches the edge, the moment it lands. A champion's tell (no `tg`) keeps its line,
  // circle or cone, filled the same way. A pool stays after, ticking (its fill beats with each tick).
  const tells = new Map();
  const serverNow = () => (clockOff == null ? null : performance.now() / 1000 + clockOff);
  const POOL_COLOUR = { poison: ['#a6e85a', '#2c5a0e'], shadow: ['#c08ae8', '#3a1660'], nature: ['#9ce07a', '#245a1a'], ice: ['#9adfff', '#1a4a7a'], fire: ['#ffa050', '#7a2a08'] };
  function tell(e) {
    // (the unit may not be in my snapshot yet — a monster that just appeared or came into view mid-windup; a special's
    // mark carries its own place, so it is drawn anyway: the ring and pool shots of 2026-11-29 showed nothing)
    const u = S.units.get(e.who);
    if (u) {
      actors.get(e.who)?.windup(e.seconds);
      u.swungAt = u.actedAt = performance.now() / 1000 + e.seconds;     // its 'hit' event will not start a second swing
    }
    // an ordinary blow's windup leaves a special's mark alone (it used to end it: the ring vanished mid-fill whenever the
    // same monster also swung, 2026-11-29); only a new special or a champion's tell replaces the old mark
    if (e.special === false || (!u && !e.tg)) return;
    endTell(e.who);
    const t0 = e.at ?? serverNow() ?? 0;
    if (e.tg) {
      const g = e.tg, at = { x: g.at[0], z: g.at[1] }, dir = { x: g.dir[0], z: g.dir[1] };
      const o = { at, dir, kind: 'danger', fill: 0 };
      if (g.shape === 'cone') Object.assign(o, { length: g.length, angle: g.angle, radius: g.length });
      else if (g.shape === 'line') Object.assign(o, { length: g.length, width: g.width });
      else if (g.shape === 'ring') Object.assign(o, { radius: g.radius, inner: g.inner });
      else Object.assign(o, { radius: g.radius });
      const h = fx.indicator(g.shape === 'pool' ? 'circle' : g.shape, o);
      // the ground it covers, as one circle: crops lie flat there so the mark shows in a wheat field (ground.trample)
      const reach = g.shape === 'cone' || g.shape === 'line' ? g.length / 2 : 0;
      const zone = { x: at.x + dir.x * reach, z: at.z + dir.z * reach, r: reach ? Math.max(reach, (g.width || 0) / 2) : g.radius };
      tells.set(e.who, { h, t0, seconds: e.seconds, fixed: true, zone });
      return;
    }
    // a champion's tell (js/rules/hero-ai.js championInput): the old shapes, filled by the same clock
    const t = S.units.get(e.to);
    const dir = e.facing != null ? { x: Math.sin(e.facing), z: Math.cos(e.facing) } : t ? { x: t.x - u.x, z: t.z - u.z } : { x: Math.sin(u.facing), z: Math.cos(u.facing) };
    const l = Math.hypot(dir.x, dir.z) || 1; dir.x /= l; dir.z /= l;
    const h = e.ranged
      ? fx.indicator('line', { at: { x: u.x, z: u.z }, dir, length: e.reach || 20, width: 1.2, kind: 'danger', fill: 0 })
      : e.ring ? fx.indicator('circle', { at: { x: e.ring.at[0], z: e.ring.at[1] }, radius: e.ring.radius, kind: 'danger', fill: 0 })     // a champion's ability placed on the ground: the mark is where it lands
      : fx.indicator('cone', { at: { x: u.x, z: u.z }, dir, length: e.reach || 3, angle: e.arc || 1.9, radius: e.reach || 3, kind: 'danger', fill: 0 });
    tells.set(e.who, { h, t0, seconds: e.seconds, dir, fixed: !!e.ring });
  }
  /** D9: a shield bearer's shield sparks on its front where the blow landed. No ground shape: auto attacks draw no ground indicator (owner 2026-12-03). */
  function shieldFlash(id) {
    const u = S.units.get(id); if (!u) return;
    const f = u.facing || 0, at = { x: u.x + Math.sin(f) * 0.7, z: u.z + Math.cos(f) * 0.7 };
    fx.impact([at.x, (u.y || heightAt(u.x, u.z)) + 1.1, at.z], null, 'holy', 0.8);
  }
  /** D9: a Fire Enchanted elite's burning ring — its true radius on the ground, following it (data/foes.json affixes.fire.aura). */
  const rings = new Map();
  function updateFoeRings() {
    const R = app.rules.data.foes?.affixes?.fire?.aura?.radius ?? 2.5;
    for (const [id, u] of S.units) {
      if (!u.info.ax?.includes('fire') || u.downed) continue;
      let h = rings.get(id);
      if (!h) { h = fx.indicator('circle', { at: { x: u.x, z: u.z }, radius: R, color: '#ff8a3a', edge: '#7a2a08', fill: 0.35 }); rings.set(id, h); }
      h?.set({ at: { x: u.x, z: u.z }, fill: 0.3 + 0.1 * Math.sin(performance.now() / 180) });
    }
    for (const [id, h] of rings) if (!S.units.has(id)) { h?.stop(); rings.delete(id); }
  }
  function endTell(id) { const T = tells.get(id); if (T) { T.h?.stop(); tells.delete(id); } }
  /** A monster's pool on the ground (a void zone): its element's colour, the fill beating with each tick, until it ends. */
  const pools = new Map();
  function pool(e) {
    const [c, edge] = POOL_COLOUR[e.element] || ['#ff7a50', '#7a1a08'];
    const h = fx.indicator('circle', { at: { x: e.at[0], z: e.at[1] }, radius: e.radius, color: c, edge, fill: 0 });
    const t0 = e.t0 ?? serverNow() ?? 0;                     // (a zone event's `at` is its place; `t0` its moment)
    pools.set(e.id, { h, t0, tick: e.tick || 1, until: t0 + (e.seconds || 5), zone: { x: e.at[0], z: e.at[1], r: e.radius } });
  }
  function endPool(id) { const P = pools.get(id); if (P) { P.h?.stop(); pools.delete(id); } }
  function updateTells() {
    const now = serverNow();
    for (const [id, T] of tells) {
      const u = S.units.get(id);
      if (now == null) continue;
      const f = telegraphFill(T.t0, T.seconds, now);
      if (f >= 1) { T.h?.flash?.(0.32) ?? T.h?.stop(); tells.delete(id); continue; }      // the blow lands: a bright flash
      if (T.zone) T.zone.k = Math.min(1, f * 5);                 // the stalks bend down over the first fifth of the wind-up
      if (!T.fixed && u) T.h?.set({ at: { x: u.x, z: u.z }, dir: T.dir, fill: f });
      else T.h?.set({ fill: f });
    }
    for (const [id, P] of pools) {
      if (now == null) continue;
      if (now >= P.until) { endPool(id); continue; }
      P.h?.set({ fill: Math.max(0, now - P.t0) % P.tick / P.tick });
    }
    // crops lie flat under the nearest four marks and pools (render/ground.js trample)
    const flat = [...[...tells.values()].map(T => T.zone), ...[...pools.values()].map(P => P.zone)].filter(Boolean);
    if (flat.length > 4) flat.sort((a, b) => Math.hypot(a.x - pred.state.x, a.z - pred.state.z) - Math.hypot(b.x - pred.state.x, b.z - pred.state.z));
    if (flat.length || S.trampled) { app.worldView?.ground?.trample?.(flat.slice(0, 4)); S.trampled = flat.length > 0; }
  }
  function onEvent(e) {
    const me = S.meId;
    swings?.event(e);                    // swing looks: a special blow marked, a plain hit's sparks on the blade's moment
    switch (e.t) {
      case 'hit': {
        const p = posOf(e.to);
        if (p) app.play.hud.number(p[0], p[1], p[2], `${e.crit ? '' : ''}${fmt(e.amount)}${e.crit ? '!' : ''}`, e.to === me ? 'hurt' : e.from === me ? (e.crit ? 'crit' : 'mine') : 'other');
        // report #201: my blow on a weakness / a resistance — the word over the first one on each foe and element (6 s)
        if (p && e.ek && e.from === me) { const k = `${e.to}|${e.element}`, t = performance.now(); if (!(elWords.get(k) > t)) { if (elWords.size > 200) elWords.clear(); elWords.set(k, t + 6000); app.play.hud.number(p[0], p[1] + 0.5, p[2], e.ek > 1 ? `Weak to ${e.element === 'physical' ? 'weapons' : e.element}` : 'Resisted', e.ek > 1 ? 'crit' : 'block'); } }
        // a shield took part of it (blocks by itself: js/rules/combat.js blockRoll): a "Blocked" word over the hero
        if (p && e.blocked > 0 && e.to === me) { app.play.hud.number(p[0], p[1] + 0.5, p[2], `Blocked ${fmt(e.blocked)}`, 'block'); app.sfx('status.block.apply'); }
        // D9: a shield bearer took my blow on its shield (hit it from the side): the word, a bright flash on the shield, the clang
        if (p && e.shield && e.from === me) { app.play.hud.number(p[0], p[1] + 0.5, p[2], 'Blocked', 'block'); app.sfx('status.block.apply'); shieldFlash(e.to); }
        actors.get(e.to)?.act(e.blocked > 0 && S.units.get(e.to)?.info.k === 'player' ? 'block' : 'hit');
        const from = S.units.get(e.from);
        // every hit lands with weight: pushed back and puffed for a moment (heavier on a crit or a big share of health)
        if (from) actors.get(e.to)?.flinch(from.x, from.z, !!e.crit || e.amount >= (S.units.get(e.to)?.mh || 1e9) * 0.18);
        if (from && !e.spell && !e.vis && performance.now() / 1000 - (from.swingEvAt || -9) > 1 && performance.now() / 1000 - (from.swungAt || 0) > 0.35) { from.swungAt = performance.now() / 1000; from.actedAt = from.swungAt; actors.get(e.from)?.act('attack'); }
        const lk = look.hit(e) || { scale: 1 };
        if (p && e.spell) { const at = p.map((v, i) => (i === 1 ? v + 1.1 : v)); fx.impact(at, e.spell, e.element, 1.2, lk); fx.noteHit(at, e.spell); }
        else if (p && e.vis) fx.impact(p.map((v, i) => (i === 1 ? v + 1.1 : v)), fx.kit ? fx.kit.visualFor(null, { kind: 'bolt', element: e.element }) : null, e.element, 0.7);   // a magic weapon's hit lands in its element
        if (e.from === me || e.to === me) app.sfx(arrowHitSound(e) || (e.crit ? 'melee.crit' : e.spell ? snd.cue(e.spell, 'impact', e.element) : e.vis ? `spell.${e.element === 'ice' ? 'ice' : e.element || 'physical'}.impact` : 'melee.hit'));   // an arrow lands with its own thud (attack-sounds.js)
        if (e.from === me && S.units.get(e.to)?.hostile) softTarget = { id: e.to, until: performance.now() + 6000 };
        break;
      }
      case 'tick': { const p = posOf(e.to); if (p && e.to === me) app.play.hud.number(p[0], p[1], p[2], fmt(e.amount), 'tick'); break; }
      case 'heal': { const p = posOf(e.to); if (p && e.amount > 0) app.play.hud.number(p[0], p[1], p[2], `+${fmt(e.amount)}`, 'heal'); if (e.to === me) app.sfx('heal'); break; }
      case 'barrier': { const p = posOf(e.who); if (p) app.play.hud.number(p[0], p[1], p[2], `+${fmt(e.amount)} shield`, 'heal'); if (e.ward) cfx.ward(e); break; }
      case 'attack': {      // a wand / tome / staff / sceptre's basic attack in its own style (js/rules/caster-attack.js)
        const u = S.units.get(e.who);
        if (!e.off) look.attack(e);      // its own clip: a point-and-fire, a sceptre's swing, a placed style's push down (an off-hand wand's shot rides the same move)
        cfx.attack(e);
        if (e.who === me) { const id = casterAttackSound(e); if (id) app.sfx(id); }   // a bolt sounds on its projectile (wand.bolt, never the bow's)
        break;
      }
      case 'hop': cfx.hop(e); break;
      case 'rider': if (e.who === me && e.rider === 'siphon' && e.amt > 0) { const p = posOf(e.who); if (p) app.play.hud.number(p[0], p[1], p[2], `+${fmt(e.amt)} mana`, 'heal'); } break;
      // owner report #136 (2026-11-26): "Miss" only when a blow went at someone; a swing at the air just swings
      case 'miss': { const p = posOf(e.to || e.who); if (p && e.to && (e.who === me || e.to === me)) app.play.hud.number(p[0], p[1], p[2], e.dodged ? 'Dodged' : e.evade ? 'Evaded' : 'Miss', 'miss'); if (e.who && !e.to) { const u = S.units.get(e.who); if (u && performance.now() / 1000 - (u.swingEvAt || -9) > 1 && performance.now() / 1000 - (u.swungAt || 0) > 0.35) { u.swungAt = u.actedAt = performance.now() / 1000; actors.get(e.who)?.act('attack'); } } if (e.who === me) app.sfx('melee.swing'); break; }
      // report #215: a weapon swing starts now and lands `hitIn` s later (js/rules/combat.js basicAttack): its clip starts
      // here, played so the blade meets the body then (render/swings.js swingContact); its hit / miss will not swing again.
      // My own first swing already started on the key press (spell-look pressAttack)
      case 'swing': {
        const u = S.units.get(e.who), a = actors.get(e.who), t = performance.now() / 1000;
        if (!u) break;
        u.swingEvAt = t;
        if (a) { a.swingContact = e.hitIn || null; a.swingHand = e.hand || null; }   // report #270: two blades take turns, each blow its hand's clip
        if (t - (u.swungAt || 0) > 0.2) { u.swungAt = u.actedAt = t; a?.act('attack'); }
        break;
      }
      case 'cast': {
        look.cast(e);                    // body, wind-up, release and the spell at its true shape and size
        if (e.who === me) { lastCastAt = performance.now() / 1000; app.sfx(snd.cue(e.spell, 'cast', rowFor(e.spell, me)?.element)); }
        break;
      }
      case 'projectile': { const u = S.units.get(e.who); if (u) { u.actedAt = performance.now() / 1000; if (!e.spell) actors.get(e.who)?.act(e.cast ? 'cast' : 'attack'); } if (e.who === me) app.sfx(e.spell ? snd.cue(e.spell, 'travel', rowFor(e.spell, me)?.element) : shotSound(e)); break; }   // e.cast: a caster monster's bolt (report #180)
      case 'zone': if (e.hostile) { pool(e); break; } { const r = fx.ground([e.at[0], heightAt(e.at[0], e.at[1]), e.at[1]], e.spell, elementOf(e.spell), e.radius, e.seconds); S.zones.set(e.at.join(','), r); const lg = snd.cue(e.spell, 'linger'); if (lg && posOf(me) && Math.hypot(posOf(me)[0] - e.at[0], posOf(me)[2] - e.at[1]) < 25) app.sfx(lg); break; }
      case 'death': { dying.add(e.who); endTell(e.who); const u = S.units.get(e.who); if (u?.info.k === 'monster') app.sfx(/wolf|bear|boar|lion|bristle/.test(u.info.def || '') ? 'death.beast' : 'death.humanoid'); break; }
      case 'downed': actors.get(e.who)?.act('death'); if (e.who === me) { app.toast('You have fallen.', 'bad'); input.unlock(); } break;
      case 'revived': case 'respawned': actors.get(e.who)?.revive(); if (e.who === me) app.sfx('revive'); break;
      case 'xp': if (e.who === me) app.play.hud.log(`+${fmt(e.amount)} experience`, 'xp'); break;
      case 'loot': if (e.players?.includes(app.me?.char?.id)) { app.play.hud.log(`Loot waiting: ${e.name || 'remains'}`, 'loot'); app.sfx('loot.common'); } break;
      case 'skill': if (e.who === me) app.toast(`${app.rules.data.skillsUse.skills[e.skill]?.name || 'Skill'} is now ${fmt(e.to)}`, 'good'); break;
      case 'dodge': if (e.who !== me) actors.get(e.who)?.roll(e.seconds || 0.3); break;   // my own roll starts when I press (step)
      // combat motion (js/rules/combat.js knockUnit / startRush / monster wind-ups): drawn on the server's clock
      // (bodies: actors.js; the dust, shockwaves and blasts: render/spell-look.js, on the same clock)
      case 'knock': actors.get(e.who)?.knock(e, drawDelay(e)); later(drawDelay(e), () => look.knock(e)); if (e.down > 0 && posOf(e.who)) app.sfx('melee.crit'); break;
      case 'leap': if (e.who !== me) actors.get(e.who)?.leap({ air: e.air, len: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]), delay: drawDelay(e) }); later(e.who === me ? 0 : drawDelay(e), () => look.leap(e)); break;
      case 'rush': if (e.who !== me) actors.get(e.who)?.lunge({ seconds: e.seconds, delay: drawDelay(e) }); later(e.who === me ? 0 : drawDelay(e), () => look.rush(e)); break;
      case 'blink': if (e.who !== me) later(drawDelay(e), () => look.blink(e)); if (e.foe && posOf(me) && Math.hypot(posOf(me)[0] - e.to[0], posOf(me)[2] - e.to[1]) < 30) app.sfx('cast.start'); break;   // my own is drawn when I press (predictRush); e.foe: a Teleporting elite (D9)
      // D9 enemy depth (js/rules/foes.js): a caster's spell stopped, an elite's ward back, my healing draught
      case 'interrupt': { const p = posOf(e.who); if (p) app.play.hud.number(p[0], p[1] + 0.4, p[2], 'Interrupted', 'block'); endTell(e.who); if (e.by === me) app.sfx('status.stun.apply'); break; }
      case 'ward': { const p = posOf(e.who); if (p) app.play.hud.number(p[0], p[1], p[2], `Ward ${fmt(e.amount)}`, 'block'); break; }
      case 'potion': if (e.who === me) { app.sfx('heal'); app.play.hud.flashPotion?.(); } break;
      case 'refused': if (e.who === me && e.potion) app.toast(e.why, 'bad', 1600); break;
      case 'land': later(e.who === me ? 0 : drawDelay(e), () => look.land(e)); if (e.who === me) app.sfx('melee.crit'); break;
      case 'windup': tell(e); break;
      case 'burst': { later(drawDelay(e), () => look.burst(e)); if (e.who === me || Math.hypot((posOf(me)?.[0] ?? 1e9) - e.at[0], (posOf(me)?.[2] ?? 1e9) - e.at[1]) < 25) app.sfx('melee.crit'); break; }   // an exploding ball (the fireball) bursts
      case 'windupEnd': endTell(e.who); break;
      case 'zoneEnd': endPool(e.id); break;
      case 'mount': { const a = actors.get(e.who); if (a) actors.setMounted(a, !!e.on); if (e.who === me && e.thrown) app.toast('Thrown from your horse.', 'bad'); break; }
      case 'leash': { const p = posOf(e.who); if (p) app.play.hud.number(p[0], p[1], p[2], 'Evade', 'miss'); break; }
      case 'channelEnd': if (e.who === me) channelSlot = null; look.channelEnd(e); break;
      // a Meteor Storm stone (js/rules/combat.js 'meteor'): its mark + the stone falling into it, the thud as it lands
      case 'meteor': look.meteor(e); if (posOf(me) && Math.hypot(posOf(me)[0] - e.at[0], posOf(me)[2] - e.at[1]) < 30) { app.sfx(snd.cue(e.spell, 'travel', 'fire')); later(e.land ?? 0.7, () => app.sfx(snd.cue(e.spell, 'impact', 'fire'))); } break;
      // D3: the server's wind-up / channel for me names the spell on the cast bar (the timing comes from the prediction)
      case 'castStart': case 'channel': if (e.who === me && !pred.state.cspell) pred.state.cspell = e.spell; break;
      default: break;
    }
  }
  const early = app.snapBuf || []; app.snapBuf = null;
  // the first snapshots arrived while the world was being built: replay their units (not their old events)
  for (const m of early) onSnap({ ...m, ev: [] });
  offs.push(app.on('s', onSnap));
  // the Foliage setting changed: redraw the world in place with the new density (as a map edit does; not in a dungeon)
  offs.push(app.on('foliage', () => { if (!app.view || !app.worldView || app.W.dungeon) return; const old = app.worldView; app.worldView = makeWorldView(app); dropWorldView(app, old); }));
  offs.push(app.on('win', m => {
    if (m.kind === 'close') { findWin(m.which === 'shop' ? 'shop' : 'talk')?.close(); return; }   // which: 'shop' = walked away from the shop (#175)
    if (m.kind === 'loot') app.lastLoot = m;
    if (m.kind === 'shop') app.lastShop = m;
    const name = WIN_OF[m.kind];
    if (name) { input.unlock(); app.openWindow(name, m); }
  }));
  offs.push(app.on('emote', m => actors.get(m.who)?.emote(EMOTE[m.e])));   // a hero's wave, bow, sit… (win-emotes.js)
  offs.push(app.on('say', m => { app.play.hud.log(m.text, m.kind); if (['quest', 'found', 'level', 'good', 'gold', 'bad'].includes(m.kind) && m.kind !== 'gold') app.toast(m.text, m.kind); if (m.kind === 'quest' && /complete/i.test(m.text)) app.sfx('quest.complete'); if (m.kind === 'gold') app.sfx('coin'); }));
  offs.push(app.on('err', m => { if (m.code === 'version') return; app.toast(m.msg, 'bad', m.quiet ? 1600 : 2600); }));
  offs.push(app.on('leveled', m => { app.sfx('levelup'); app.toast(`Level ${m.level}!`, 'level'); }));
  S.points = enter.points || [];
  offs.push(app.on('enter', m => {
    // travelled to another region (or back): the play screen starts again on that place, behind the loading screen
    if ((m.world?.place || 'world') !== placeOf(app) && m.world?.kind !== 'arena') { app.go('play', { enter: m }); return; }
    S.meId = m.you; app.world = m.world; app.me = { ...(app.me || {}), char: m.char }; S.points = m.points || S.points;
  }));   // back after a drop
  offs.push(app.on('me', () => { app.play?.hud?.drawBar(); }));
  offs.push(app.on('windows', n => { if (n) input.unlock(); }));
  offs.push(app.on('device', () => app.play?.hud?.drawWins()));

  // ---------------------------------------------------------------- spells and aiming
  // in a shape, its own abilities sit on the bar's first buttons (report #162; js/rules/classes.js barFor — the server
  // reads the same bar)
  const myForm = () => S.units.get(S.meId)?.info?.form || null;
  function slotSpell(slot) { const c = app.me?.char; return c ? barFor(app.rules, c, myForm())[slot] || null : null; }
  function rowOf(spell) { try { return castRow(app.rules, app.me.char, spell); } catch { return null; } }
  function slotDown(slot, src = 'keys') {
    const spell = slotSpell(slot);
    if (!spell || meUnit()?.downed) return;
    // report #155: another spell (or the same one again) while one waits to be placed / is being aimed cancels that one
    if (placeSlot != null) { const was = placeSlot; cancelPlace(); if (was === slot) return; }
    else if (S.aimingSlot != null && S.aimingSlot !== slot) slotUp(S.aimingSlot, { cancel: true });
    const row = rowOf(spell); if (!row) return;
    const kind = targetKind(row);
    const aimed = AIMED.has(kind) || (kind === 'self' && (row.radius || 0) >= 3 && row.mult);
    if (aimed && src === 'touch' && kind === 'ground') { placeSlot = slot; app.play.touch?.placing(`Touch the ground to place ${row.name} (drag to move it)`); startAim(slot, row, kind); return; }
    if (aimed && !app.settings.quickCast && src !== 'touch') { startAim(slot, row, kind); return; }
    cast(slot);
  }
  function slotUp(slot, { cancel = false } = {}) {
    if (channelSlot === slot) { channelSlot = null; return; }
    if (S.aimingSlot !== slot || placeSlot === slot) return;
    stopAim();
    if (!cancel) cast(slot);
  }
  function startAim(slot, row, kind) {
    stopAim();
    S.aimingSlot = slot;
    const shape = kind === 'ground' || kind === 'self' ? 'circle' : kind === 'cone' ? 'cone' : 'line';
    const heal = row.heal || row.healPower || row.target === 'ally';
    aimFx = { shape, row, kind, h: fx.indicator(shape, { at: { x: 0, z: 0 }, radius: row.radius || row.place?.radius || 3, length: kind === 'cone' ? Math.max(row.reach || 3, 2) : (row.dash?.range || row.range || 20), width: row.width || (row.splash ? row.splash * 2 : 1.6), angle: row.arc || 1.6, kind: heal ? 'friendly' : 'hostile' }) };
    const a = actors.get(S.meId);
    // report #219 (owner: 'Pre-cast Spell FX shouldn't appear if a spell is still on CD or OOM'): the hands light up
    // only for a spell that is ready and paid for (the same test as predictCast)
    windFx = a && readyToCast(slotSpell(slot), row) ? fx.windup(a.body?.bones?.hand_r || a.root, slotSpell(slot), row.element, a.body?.bones ? [a.body.bones.hand_l, a.body.bones.hand_r].filter(Boolean) : null) : null;
  }
  function stopAim() { aimFx?.h.stop(); aimFx = null; windFx?.stop(); windFx = null; S.aimingSlot = null; }
  function cast(slot) {
    let at = aim ? [aim.point.x, aim.point.y, aim.point.z] : null;
    // report #257: an exploding ball (Fireball) flies as far as the camera's pitch says, not just to where the
    // crosshair meets the ground under a downward-looking camera (js/client/play/reach.js); a foe under the crosshair
    // is still hit where it stands
    const crow = at && !aim.unit ? rowOf(slotSpell(slot)) : null;
    if (crow?.explode && crow.shape === 'bolt') { at = reachAt(at, { x: pred.state.x, z: pred.state.z }, aim.dir, cam.state.pitch, crow.range || 30); at[1] = heightAt(at[0], at[2]); }
    pending = { slot, at, held: false };
    predictCast(slot);
  }
  /** The key press shows at once (client prediction, CASE-PALADIN §4 phase 0): the body moves and the hands light up
   *  when the spell is ready and paid for; the server's 'cast' then adds the impacts without moving the body again. */
  /** known, off cooldown (within a step or so) and paid for: what the hands may light up for */
  function readyToCast(spell, row) {
    const me = meUnit();
    return !!(row && me && !me.downed && (S.cooldowns[spell] || 0) <= 0.2 && (me.mp ?? 0) >= (row.mp || 0));
  }
  function predictCast(slot) {
    const spell = slotSpell(slot), row = spell && rowOf(spell);
    if (!readyToCast(spell, row)) return;
    lastCastAt = performance.now() / 1000;
    look.press(spell, row);
    app.sfx(snd.cue(spell, 'windup', row.element));   // K10: the spell's own wind-up cue on the key press
  }
  /** D3/D4: my sheet (cast speed, Walking Cast), worked out again only when my character changes */
  let sheetKey = null, sheetNow = null;
  function mySheet() { const c = app.me?.char; if (!c) return null; if (c !== sheetKey) { sheetKey = c; try { sheetNow = sheetOf(app.rules, c); } catch { sheetNow = null; } } return sheetNow; }
  /** The press the predictor needs (js/rules/casting.js, the server's own formulas): the wind-up and channel in steps */
  function castPlan(slot) {
    const spell = slotSpell(slot), row = spell && rowOf(spell);
    if (!row) return null;
    return { spell, steps: castSteps(row, mySheet(), STEP), chan: channelSteps(row, STEP) };
  }
  /** Will the server start this slot's spell on the next step? (the same checks as predictCast: known, ready, paid for) */
  function castWillStart(slot, me) {
    const spell = slotSpell(slot), row = spell && rowOf(spell);
    return !!(row && me && !me.downed && (S.cooldowns[spell] || 0) <= 0.2 && (me.mp ?? 0) >= (row.mp || 0));
  }
  function cancelPlace() { placeSlot = null; placeScreen = null; stopAim(); app.play.touch?.placing(null); }
  // report #153: on a phone the ground marker follows the finger while a spell waits to be placed, and the spell
  // lands exactly on that marker (it used to sit at the screen's middle while the tap went elsewhere)
  let placeScreen = null;
  const toScreen = (x, y) => ({ x: (x / innerWidth) * 2 - 1, y: -(y / innerHeight) * 2 + 1 });
  function placeAim(x, y) { if (placeSlot != null) placeScreen = toScreen(x, y); }
  function tapAt(x, y) {
    const sc = toScreen(x, y);
    const me = meUnit(); if (!me) return;
    const hit = cam.aim({ units: aimUnits(), from: { x: pred.state.x, z: pred.state.z }, screen: sc });
    if (placeSlot != null) {
      const row = aimFx?.row, rng = row?.range || 20, mx = pred.state.x, mz = pred.state.z;
      const dd = Math.hypot(hit.point.x - mx, hit.point.z - mz);
      if (aimFx?.kind === 'ground' && dd > rng) { const px = mx + (hit.point.x - mx) / dd * rng, pz = mz + (hit.point.z - mz) / dd * rng; hit.point = { x: px, y: heightAt(px, pz), z: pz }; }
      aim = hit; const s = placeSlot; placeSlot = null; placeScreen = null; stopAim(); app.play.touch?.placing(null); cast(s); return;
    }
    // what's under the finger wins (js/client/play/tap-pick.js): a chest beside a rat opens the chest, the rat itself is targeted
    const got = pickTap(tapShapes(), x, y);
    if (got?.kind === 'thing') reach(got.ref);
    else if (got) S.target = got.ref.id;
  }
  /** Half widths (m) of the things you can use, for their tap shape on screen. */
  const TAP_W = { chest: 0.7, loot: 0.6, talk: 0.45, revive: 0.6, use: 0.6, grave: 0.8, shrine: 1.0, gate: 1.2, dungeon: 0.6, arena: 1.0 };
  /** Every tappable thing and unit as an upright capsule on screen (feet → head, its own width) for pickTap. */
  function tapShapes() {
    const out = [], rt = cam.right(), cp = view.camera.position;
    const shape = (x, y, z, h, w) => {
      const a = project(x, y, z), b = project(x, y + h, z), c = project(x, y + h / 2, z), e = project(x + rt.x * w, y + h / 2, z + rt.z * w);
      if (!a || !b) return null;
      return { a, b, r: c && e ? Math.hypot(e.x - c.x, e.y - c.y) : 0, depth: Math.hypot(x - cp.x, y - cp.y, z - cp.z) };
    };
    for (const o of interactables(45)) { const s = shape(o.x, o.y, o.z, o.h, o.w ?? TAP_W[o.kind] ?? 0.6); if (s) out.push({ ...s, kind: 'thing', ref: o }); }
    for (const u of aimUnits()) { const s = shape(u.x, u.y, u.z, u.height, u.radius); if (s) out.push({ ...s, kind: u.hostile ? 'foe' : 'unit', ref: u }); }
    return out;
  }

  // ---------------------------------------------------------------- targeting
  function aimUnits() {
    const out = [];
    for (const u of S.units.values()) if (u.id !== S.meId && !u.downed) out.push({ id: u.id, x: u.x, y: u.y, z: u.z, height: actors.get(u.id)?.height || 1.8, hostile: u.hostile, radius: 0.5 });
    return out;
  }
  function pickTarget(next = false) {
    const f = cam.forward(), me = pred.state;
    const list = [...S.units.values()].filter(u => u.hostile && !u.downed && Math.hypot(u.x - me.x, u.z - me.z) < 35)
      .map(u => { const dx = u.x - me.x, dz = u.z - me.z, d = Math.hypot(dx, dz) || 1; return { u, d, front: (dx * f.x + dz * f.z) / d }; })
      .filter(o => o.front > 0.2).sort((a, b) => a.d - b.d);
    if (!list.length) { S.target = null; return; }
    if (next && S.target) { const i = list.findIndex(o => o.u.id === S.target); S.target = list[(i + 1) % list.length].u.id; }
    else S.target = list[0].u.id;
  }

  // ---------------------------------------------------------------- interaction (E / Use)
  const LOOT_R = 4.5, NPC_R = 4.5, OBJ_R = 4, SHRINE_R = 6;
  function wsLike() { const c = app.me?.char; return { quests: app.ws?.quests || {}, flags: app.ws?.flags || [], playerFlags: c ? { [c.id]: app.ws?.my || [] } : {}, shrines: app.ws?.shrines || [], players: {}, history: { took: app.ws?.took || [] } }; }
  /** Everything near you can use, with where it stands on screen-height terms (feet `y`, height `h`) and its reach `r`.
   *  One list for the E / Use prompt, a tap on a phone and a click with a free mouse. */
  function interactables(maxD = 60) {
    const me = pred.state, out = [];
    const R = app.tuning?.interactMetres || LOOT_R;
    const add = (o, x, z) => { const d = Math.hypot(x - me.x, z - me.z); if (d <= maxD) out.push({ ...o, x, z, d, y: heightAt(x, z) }); };
    const D = app.rules.data.combat.death;
    const mySide = S.units.get(S.meId)?.info.side || 'heroes';   // report #227: never a beaten champion (play/revive.js)
    for (const u of S.units.values()) if (revivable(u, { meId: S.meId, side: mySide })) add({ kind: 'revive', id: u.id, name: u.info.n, r: D.reviveRange + 0.5, bias: -99, h: 0.6, text: `Hold to bring ${u.info.n} back`, progress: S.revive?.id === u.id ? S.revive.held / D.reviveSeconds : null }, u.x, u.z);
    for (const b of S.lootBoxes) add({ kind: 'loot', id: b.id, name: b.name || 'the remains', r: R, bias: -1, h: 0.7, rarity: b.best, text: `Search ${b.name || 'the remains'}` }, b.x, b.z);
    for (const o of app.arenaUi?.spots() || []) add(o, o.x, o.z);       // the arena's bracket board (js/client/arena-ui.js)
    for (const n of S.npcs) add({ kind: 'talk', id: n.id, name: n.name, r: NPC_R, bias: 0, h: 1.85, text: `Talk to ${npcCall(book.npcs[n.id] || n)}` }, n.x, n.z);
    for (const c of placements.chests) if (!S.chestGone?.has(c.id) && !(c.hidden && Math.hypot(c.at[0] - me.x, c.at[1] - me.z) > 3.5)) add({ kind: 'chest', id: c.id, name: c.name || 'the chest', r: OBJ_R, bias: 0, h: 0.9, rarity: S.chestBest?.get(c.id) || null, text: `Open ${c.name || 'the chest'}` }, c.at[0], c.at[1]);
    for (const o of [...(S.liveObjects || []), ...(S.looseObjects || [])]) { const ob = book.objects[o.object]; if (ob) add({ kind: 'use', id: o.object, name: ob.name, r: OBJ_R + 0.5, bias: -0.5, h: 1.2, text: `${o.kind === 'use' ? 'Use' : 'Search'} ${ob.name}` }, ob.at[0], ob.at[1]); }
    // a Dungeon Kit dungeon (K1): levers, the bar, the key, locked gates, cracked walls to search (server/dungeon-kit.js)
    for (const o of dungeonUses()) add(o, o.at[0], o.at[1]);
    // open graves (Ashfield): dig in — a cache, a skeleton, or a named dead (story graves are quest objects instead)
    for (const g of W.graveyard?.openGraves || []) if (!g.object) add({ kind: 'grave', id: g.id, name: 'the open grave', r: OBJ_R, bias: 0.1, h: 0.5, text: 'Search the open grave' }, g.at[0], g.at[1]);
    // travel points: a road out, a crypt door (regions, owner 2026-11-27) — the prompt says where it goes and its levels
    for (const p of S.points || []) add({ kind: 'gate', id: p.id, name: p.label, r: (p.radius || 7) - 1, bias: 0.2, h: 2.2, toName: p.toName, toLevels: p.toLevels, text: p.toName ? `${p.label}: travel to ${p.toName}${p.toLevels ? ` (levels ${p.toLevels[0]}-${p.toLevels[1]})` : ''}` : p.label }, p.at[0], p.at[1]);
    for (const sh of placements.shrines) add({ kind: 'shrine', id: sh.id, name: sh.name, r: SHRINE_R, bias: 0.5, h: 2.6, text: `${sh.name}: travel, change your path` }, sh.at[0], sh.at[1]);
    return out;
  }
  /** What can be used in a kit dungeon right now, from the plan + the server's 'wstate' dg (open gates, keys). */
  function dungeonUses() {
    const D = W.dungeon; if (!D?.kit) return [];
    const dg = app.ws?.dg || {}, open = dg.open || D.state.open, keys = new Set(dg.keys || []), out = [], me = pred.state;
    for (const f of D.plan.features) {
      if (f.kind === 'lever') {
        const bar = f.mechanism === 'bar';
        if (bar && open[f.gate]) continue;
        out.push({ kind: 'dungeon', id: f.id, at: f.at, name: bar ? 'the bar' : 'the lever', r: 3.6, bias: -0.4, h: 1.2, text: bar ? 'Lift the bar off the old door' : open[f.gate] ? 'Push the lever back' : 'Pull the lever' });
      } else if (f.kind === 'key' && !keys.has(f.gate)) out.push({ kind: 'dungeon', id: f.id, at: f.at, name: 'the iron key', r: 3.6, bias: -0.4, h: 1.1, text: 'Take the iron key' });
      else if (f.kind === 'gate' && f.opens === 'key' && !open[f.id] && keys.has(f.id)) out.push({ kind: 'dungeon', id: f.id, at: f.at, name: 'the gate', r: f.width / 2 + 2.5, bias: -0.2, h: 2, text: 'Unlock the gate with the iron key' });
      else if (f.kind === 'secret' && !open[f.id]) {
        const sa = f.searchAt || f.at;
        if (Math.hypot(sa[0] - me.x, sa[1] - me.z) < 4) out.push({ kind: 'dungeon', id: f.id, at: sa, name: 'the cracked wall', r: 3.4, bias: -0.3, h: 1.4, text: 'Search the cracked wall' });
      }
    }
    return out;
  }
  function findInteract() {
    const mu = meUnit();
    if (!mu || mu.downed) return null;
    let best = null;
    for (const o of interactables(12)) {
      if (o.d > o.r) continue;
      if (o.kind === 'revive') return o;                  // a fallen friend first
      if (!best || o.d + o.bias < best.d + best.bias) best = o;
    }
    return best;
  }
  /** The usable thing under a screen point (css px), by the same rule as a tap (pickTap: what's under the pointer wins);
   *  null when nothing usable is there or a unit is what's under it (a free click on a foe is not a "use"). */
  function pickAtScreen(x, y) {
    const got = pickTap(tapShapes(), x, y);
    return got?.kind === 'thing' ? got.ref : null;
  }
  /** Use a thing you tapped or clicked: in reach → use it now; further → walk there first (any move input cancels). */
  function reach(o) {
    if (!o || meUnit()?.downed) return;
    if (o.d <= o.r) { useThing(o); return; }
    S.goTo = { kind: o.kind, id: o.id, lastD: o.d, d0: o.d, stuck: 0, side: 0, t: 0, x: pred.state.x, z: pred.state.z };
  }
  function useThing(o) {
    if (o.kind === 'revive') { S.autoRevive = o.id; return; }
    interact(o);
  }
  /** One step of walking to a tapped thing: the world direction to it, or null (arrived, stuck, gone or cancelled). */
  function goToStep(manual) {
    const g = S.goTo; if (!g) return null;
    if (manual || meUnit()?.downed) { S.goTo = null; return null; }
    const o = interactables(60).find(t => t.kind === g.kind && t.id === g.id);
    if (!o) { S.goTo = null; return null; }
    if (o.d <= o.r - 0.6) { S.goTo = null; useThing(o); return null; }
    // stuck = not moving at all (going round a fence can take you a little further off first); a long detour gives up too
    const me = pred.state, moved = Math.hypot(me.x - g.x, me.z - g.z); g.x = me.x; g.z = me.z; g.t += STEP;
    g.stuck = moved < 0.03 ? g.stuck + STEP : 0; g.lastD = o.d;
    // the straight way, or a turn to the side round a fence / house corner (js/client/play/tap-pick.js steerAround)
    const way = steerAround((a, b) => predGround.settle(a, b), me, { x: o.x, z: o.z }, { side: g.side });
    if (!way || g.stuck > 1.2 || g.t > 4 + g.d0 * 0.5) { S.goTo = null; app.toast(`You can't reach ${o.name} from here.`, 'info'); return null; }
    g.side = way.side;
    return { x: way.x, z: way.z };
  }
  function interact(it) {
    if (!it) return;
    if (it.kind === 'loot') app.act('loot-open', { id: it.id });
    else if (it.kind === 'talk') app.act('talk', { npc: it.id });
    else if (it.kind === 'chest') app.act('chest', { id: it.id });
    else if (it.kind === 'use') app.act('use', { id: it.id });
    else if (it.kind === 'shrine') { input.unlock(); app.openWindow('shrine', { id: it.id, name: it.name }); }
    else if (it.kind === 'arena') { input.unlock(); app.arenaUi.use(it); }
    else if (it.kind === 'gate') { input.unlock(); travelAsk(it); }
    else if (it.kind === 'grave') app.act('grave', { id: it.id });
    else if (it.kind === 'dungeon') app.act('dungeon', { id: it.id });
  }

  /** A travel point: ask first (no accidental travel), then the server moves us; its 'enter' brings the loading screen. */
  async function travelAsk(it) {
    const lv = it.toLevels ? ` Levels ${it.toLevels[0]}-${it.toLevels[1]}.` : '';
    const mine = app.me?.char?.level || 1;
    const warn = it.toLevels && mine < it.toLevels[0] ? ` You are level ${mine}: it will be hard.` : '';
    if (!await ask({ title: `Travel to ${it.toName || it.name}?`, text: `${it.name}.${lv}${warn}`, ok: 'Travel', cancel: 'Stay' })) return;
    app.act('goto', { id: it.id });
  }

  // ---------------------------------------------------------------- the HUD
  app.play = {
    S, cam, pred, moves, slotDown, slotUp, cancelPlace, tapAt, placeAim, myForm, placing: () => placeSlot != null, ambient, villagers,
    /** D9: drink the healing draught on the next step (the flask buttons; Q / L3 come through the bindings). */
    drink() { potionPress = true; },
    /** Where a world point is on screen (css px) or null — tests and game-eye aim taps with it. */
    screenOf(x, z, h = 1) { return project(x, heightAt(x, z) + h, z); },
    /** What a tap at a screen point (css px) would pick: { kind, id, gap } or null (tests). */
    tapPick(x, y) { const g = pickTap(tapShapes(), x, y); return g && { kind: g.kind, id: g.ref.id, gap: g.gap }; },
    get target() { return S.target; },
    auraUnit(id) {
      const list = S.auras.get(id) || [];
      const statuses = Object.fromEntries(list.map(a => [a.id, { ...(a.e || {}), name: a.n, remaining: a.r, total: a.to, stacks: a.s, beneficial: a.k === 'buff' }]));
      const u = S.units.get(id);
      return { statuses, maxHp: u?.mh || 1, barrier: id === S.meId ? S.barrier : 0 };
    },
    meState() { const u = meUnit(); return u ? { id: u.id, x: pred.state.x, z: pred.state.z, hp: u.hp, maxHp: u.mh, mp: u.mp, stamina: u.st, downed: u.downed, mounted: !!(u.fl & UF.mounted), target: S.target, aiming: S.aimingSlot, q: pred.state.q, ack: lastAck } : null; },
    playersState() { return [...S.units.values()].filter(u => u.info.k === 'player').map(u => ({ id: u.id, name: u.info.n, x: u.id === S.meId ? pred.state.x : u.x, z: u.id === S.meId ? pred.state.z : u.z, hp: u.hp, downed: u.downed })); },
    positions() { return app.play.playersState().map(p => ({ ...p, me: p.id === S.meId })); },
    unitsState() { return [...S.units.values()].map(u => ({ id: u.id, k: u.info.k, name: u.info.n, x: u.x, z: u.z, hp: u.hp, hostile: u.hostile })); },
  };
  app.play.hud = createHud(app, app.play);
  // a click with a free mouse (not looking around) on a person, corpse, chest or shrine uses it
  input.onFreeClick = (x, y) => { const t = pickAtScreen(x, y); if (!t) return false; reach(t); return true; };
  const touchy = matchMedia('(pointer: coarse)').matches;
  app.play.touch = touchy ? createTouch(app, input, app.play) : null;
  document.body.classList.toggle('ow-touch', touchy);

  // ---------------------------------------------------------------- the step (20 a second): input → prediction → server
  function step() {
    const me = meUnit(); if (!me) return;
    const ax = input.moveAxis();
    const f = cam.forward(), r = cam.right();
    let dx = r.x * ax.x + f.x * ax.y, dz = r.z * ax.x + f.z * ax.y;
    const manual = Math.hypot(ax.x, ax.y) > 0.1;
    const walk = goToStep(manual);
    if (walk) { dx = walk.x; dz = walk.z; }
    const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; }
    if (input.take('sneak')) sneakOn = !sneakOn;
    const dodge = dodgePress; dodgePress = false;
    const mount = mountPress; mountPress = false;
    const power = powerPress; powerPress = false;
    const respawn = respawnPress; respawnPress = false;
    const potion = potionPress; potionPress = false;
    const auras = S.auras.get(S.meId) || [];
    const held = auras.some(a => ['root', 'sleep', 'stagger', 'knockdown', 'stasis', 'transmuted'].includes(a.id));
    // report #155: pressing Attack while a spell is being aimed / waiting for a tap cancels that aim and attacks
    const attackIn = input.held('attack') || input.take('attackTap');
    if (attackIn && !attackWas && (placeSlot != null || S.aimingSlot != null)) { if (placeSlot != null) cancelPlace(); else slotUp(S.aimingSlot, { cancel: true }); }
    const attack = attackIn && S.aimingSlot == null && placeSlot == null;
    if ((attack || power) && !attackWas && !me.downed) look.pressAttack(attackStyle());     // the first swing starts on the press, not a round trip later
    attackWas = !!(attack || power);
    // D2 kiting: the facing exactly as the server will read it (the sent, rounded aim), a held attack and a cast that
    // will start, so the predicted hero is slowed on the same steps as on the server (js/client/play/predict.js)
    const fd = aim?.dir || f, facingDir = { x: round(fd.x), z: round(fd.z) };
    const mounted = !!(me.fl & UF.mounted);
    pred.step({ x: dx, z: dz }, {
      canMove: !me.downed && !held, speed: app.me?.speed || 5, sneak: sneakOn, dodge, stamina: me.st, maxStamina: me.ms, power: !!power,
      mounted, facingDir, attack: (attack || power) && !me.downed && !held && !mounted && !pred.state.rush, cast: pending && castWillStart(pending.slot, me) ? castPlan(pending.slot) : null,
      castMove: castMoveShare(app.rules.data.combat.casting, mySheet()),
    }, STEP);
    if (pred.state.dodged) actors.get(S.meId)?.roll(app.rules.data.combat.stamina.dodgeSeconds ?? 0.3);   // my roll, drawn at once
    const hero = { x: pred.state.x, z: pred.state.z };
    const d = aim?.dir || f;
    const it = S.interact;
    if (S.autoRevive && (manual || it?.kind !== 'revive' || it.id !== S.autoRevive)) S.autoRevive = null;
    const reviving = it?.kind === 'revive' && (input.held('interact') || S.autoRevive === it.id);
    app.inputQ = pred.state.q;                              // (#299: the next play screen counts on from here)
    const msg = { t: 'in', q: pred.state.q, mx: round(dx), mz: round(dz), ax: round(hero.x), ay: round(heightAt(hero.x, hero.z) + 1.4), az: round(hero.z), dx: round(d.x), dy: 0, dz: round(d.z),
      b: packButtons({ attack: attack || power, power, sneak: sneakOn, dodge, mount, respawn, interact: reviving, potion }), c: -1, h: channelSlot != null };
    if (pending) { msg.c = pending.slot; if (pending.at) msg.at = pending.at.map(round); msg.h = !!pending.held || channelSlot != null; predictRush(pending, msg, me, held); pending = null; }
    else if ((attack || power) && aim && LANDS.has(myPlan()?.shape)) msg.at = landAt().map(round);     // where a lobbed wand / tome / staff attack lands
    if (reviving) msg.rv = it.id;
    if (S.target) msg.tg = S.target;
    app.net.send(msg);
    if (attack || power) lastAttackAt = performance.now() / 1000;
  }
  const round = v => Math.round(v * 100) / 100;
  /** D3: the cast bar over the action bar — a wind-up fills (pushed back: it slips), a channel drains; from the
   *  prediction, which the server's snapshot re-bases every few steps */
  function drawCastBar() {
    const P = pred.state, hud = app.play?.hud;
    if (!hud?.castBar) return;
    const spell = P.cspell, name = spell ? rowOf(spell)?.name || '' : '';
    if (P.cs > 0) hud.castBar(name, 1 - P.cs / Math.max(1, P.ctotal), { left: P.cs * STEP, kind: 'cast' });
    else if (P.cc > 0) hud.castBar(name, P.cc / Math.max(1, P.cctotal), { left: P.cc * STEP, kind: 'channel' });
    else hud.castBar(null, null);
  }
  /** my basic attack's body move: a magic weapon points and fires (a sceptre swings), a bow shoots, the rest swing */
  function attackStyle() {
    const p = myPlan();
    if (p) return p.shape === 'melee' ? 'swing' : LANDS.has(p.shape) || p.shape === 'pool' ? 'ground' : 'wand';
    const w = app.me?.char?.gear?.weapon;
    return /bow|crossbow|sling/.test(`${w?.subtype || ''} ${w?.baseKey || ''} ${w?.weaponCategory || ''}`) ? 'shoot' : 'swing';
  }

  // ---------------------------------------------------------------- leaps and charges, predicted
  // A leap / charge cast in this step moves me along the same steps the server will (js/rules/combat.js startRush,
  // predict.js rush) from the next step on, so the hero flies at once and lands where the server lands it — no snap.
  const rushUntil = {};
  function predictRush(p, msg, me, held) {
    const spell = slotSpell(p.slot); const row = spell && rowOf(spell);
    if (!row || (row.shape !== 'leap' && row.shape !== 'dash') || me.downed || held || pred.busy()) return;
    const now = performance.now() / 1000;
    if ((S.cooldowns?.[spell] || 0) > 0.15 || (rushUntil[spell] || 0) > now || (me.mp ?? 0) < (row.mp || 0)) return;
    const x = pred.state.x, z = pred.state.z;
    let dir = { x: msg.dx, z: msg.dz }, len;
    if (row.shape === 'dash') {
      // = combat.js: a charge stops a body short of the first foe in its path (chargeLength, report #146)
      const l = Math.hypot(dir.x, dir.z) || 1, d = { x: dir.x / l, z: dir.z / l };
      const foes = [...S.units.values()].filter(u => u.hostile && !u.downed && u.id !== S.meId).map(u => ({ x: u.x, z: u.z, r: 0.5 * (u.info?.scale || 1) }));
      len = chargeLength(row, { x, z }, d, Math.min(row.dash?.range || row.range || 10, row.range || 99), foes);
    } else {
      // = combat.js groundPoint: the aimed point, pulled in to the range; no point → 12 m (or less) ahead
      const range = row.range || 12;
      let tx, tz;
      if (msg.at) { tx = msg.at[0]; tz = msg.at[2]; const d = Math.hypot(tx - x, tz - z); if (d > range) { tx = x + (tx - x) / d * range; tz = z + (tz - z) / d * range; } }
      else { const l = Math.hypot(dir.x, dir.z) || 1; tx = x + dir.x / l * Math.min(range, 12); tz = z + dir.z / l * Math.min(range, 12); }
      len = Math.hypot(tx - x, tz - z);
      if (len > 0.05) dir = { x: tx - x, z: tz - z };
    }
    const secs = pred.rush(row.blink ? 'blink' : row.shape, dir, len, STEP);
    rushUntil[spell] = now + Math.max(0.5, (row.cooldown || 1) * 0.5);
    if (row.blink) look.blink({ who: S.meId, spell, from: [x, z], to: [x + dir.x / (Math.hypot(dir.x, dir.z) || 1) * len, z + dir.z / (Math.hypot(dir.x, dir.z) || 1) * len] });
    else if (row.shape === 'leap') actors.get(S.meId)?.leap({ air: secs, me: true, len });
    else actors.get(S.meId)?.lunge({ seconds: secs, me: true });
  }

  // ---------------------------------------------------------------- the magic weapon's attack (lobs and placed styles)
  const LANDS = new Set(['lob', 'ground']);
  let planKey = '', planNow = null, landFx = null;
  /** My main hand's caster plan (js/rules/casters.js), recomputed when the weapon or off hand changes. */
  function myPlan() {
    const g = app.me?.char?.gear || {};
    const k = `${g.weapon?.id || ''}|${g.offhand?.id || ''}`;
    if (k !== planKey) { planKey = k; try { planNow = attackPlan(app.rules, g, null); } catch { planNow = null; } }
    return planNow;
  }
  /** The crosshair's ground point clamped to the attack's reach (what the server does too). */
  function landAt() {
    const p = myPlan(), mx = pred.state.x, mz = pred.state.z;
    let x = aim.point.x, z = aim.point.z;
    const d = Math.hypot(x - mx, z - mz);
    if (p && d > p.range) { x = mx + (x - mx) / d * p.range; z = mz + (z - mz) / d * p.range; }
    return [x, heightAt(x, z), z];
  }
  /** While attacking with a lobbed or placed style, the ground indicator shows where it will land and how wide. */
  function updateLandFx() {
    const p = myPlan();
    const want = p && LANDS.has(p.shape) && aim && S.aimingSlot == null && !meUnit()?.downed && (input.held('attack') || performance.now() / 1000 - lastAttackAt < 0.6);
    if (!want) { landFx?.stop(); landFx = null; return; }
    if (!landFx) landFx = fx.indicator('circle', { at: { x: 0, z: 0 }, radius: p.radius, kind: 'hostile' });
    const [x, , z] = landAt();
    landFx.set({ at: { x, z }, radius: p.radius });
  }

  // ---------------------------------------------------------------- the frame
  const ndc = new THREE.Vector3();
  function project(x, y, z) {
    ndc.set(x, y, z).project(view.camera);
    if (ndc.z > 1 || ndc.z < -1 || Math.abs(ndc.x) > 1.1 || Math.abs(ndc.y) > 1.1) return null;
    return { x: (ndc.x + 1) / 2 * view.size.w, y: (1 - ndc.y) / 2 * view.size.h };
  }
  let npcTick = 0, slowTick = 0, bodyTick = 0;
  // frame pacing (P1 2026-12-05, a GTX 1070 "kicked into overdrive"): Settings → Graphics → Frame rate limit (60 by
  // default), lower while the tab is hidden / the window is not focused / a full window covers the world
  // (render/pace-live.js, frame-pace.js); the world still steps on time (fixed steps from the real clock)
  const pacer = createPacer({ fps: app.pace?.cap() ?? 60 });
  // an automatic graphics pick is watched: down a step while frames stay slow, up once (at the next loading screen)
  // when the graphics chip has lots of room (GPU timer only). Automated checks run slow on purpose: not watched.
  const watching = () => app.settings.qualityAuto !== false && !navigator.webdriver;
  const tierWatch = app.tierWatch || (app.tierWatch = createTierWatch());   // one a session (once up, never up after a down)
  tierWatch.changed(performance.now() / 1000);                                // a new place: settle again
  if (watching() && !app.gpuTimer) app.gpuTimer = createGpuTimer(view.renderer);
  function frame(t) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const cap = app.pace?.cap() ?? 60;
    pacer.set(cap);
    if (!pacer.due(t)) return;
    if (lag) lag.capMs = cap ? 1000 / cap : 0;
    lag?.begin(t);
    const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    input.poll(dt);
    // one-shot presses are taken here (frame rate) and handed to the next step
    if (input.take('menu')) { if (windowsOpen()) closeAll(); else { input.unlock(); app.openWindow('menu', { where: 'play' }); } }
    for (const w of ['bag', 'sheet', 'levelup', 'classes', 'talents', 'spellbook', 'quests', 'trade', 'map', 'emotes']) if (input.take(w)) { if (findWin(w)) findWin(w).close(); else { input.unlock(); app.openWindow(w); } }
    if (input.take('dodge')) dodgePress = true;
    if (input.take('mount')) mountPress = true;
    if (input.take('power')) powerPress = true;
    if (input.take('sheathe')) sheathToggle();                // #214: Z draws / puts away my weapons (desktop)
    if (input.take('potion')) potionPress = true;           // D9: the healing draught (Q / L3 / the flask button)
    if (input.take('target')) pickTarget(false);
    if (input.take('targetNext')) pickTarget(true);
    const ia = findInteract(); S.interact = ia;
    if (input.take('interact') && ia && ia.kind !== 'revive') interact(ia);
    for (let i = 1; i <= 8; i++) {
      const pressed = input.take(`slot${i}`), held = input.held(`slot${i}`);
      if (pressed) slotDown(i - 1, input.device);
      if (S.aimingSlot === i - 1 && !held && placeSlot == null) slotUp(i - 1);
    }
    if (input.held('freeMouse') && input.locked) input.unlock();
    const lookIn = input.takeLook();      // (not `look`: that name is the spell-look below — shadowing it broke the frame)
    if (lookIn.dx || lookIn.dy) cam.look(lookIn.dx, lookIn.dy, { pad: input.device === 'pad' });
    const wh = input.takeWheel(); if (wh) cam.zoom(wh);
    // fixed steps
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 4) { acc -= STEP; step(); n++; }
    if (acc > STEP) acc = 0;
    pred.decay(dt, app.tuning?.correctionFade || 14);
    // draw: me between the last two steps; others on the server's clock
    const me = meUnit();
    const rt = (clockOff == null ? 0 : performance.now() / 1000 + clockOff) - (app.tuning?.interpDelay ?? 0.1);
    for (const u of S.units.values()) {
      if (u.id === S.meId) {
        const p = pred.drawn(acc / STEP);
        u.x = p.x; u.z = p.z;
      } else if (u.buf.length) {
        let a = u.buf[0], b = u.buf[u.buf.length - 1];
        for (let i = 0; i < u.buf.length - 1; i++) if (u.buf[i].t <= rt && u.buf[i + 1].t >= rt) { a = u.buf[i]; b = u.buf[i + 1]; break; }
        const k = b.t > a.t ? Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))) : 1;
        u.x = a.x + (b.x - a.x) * k; u.z = a.z + (b.z - a.z) * k;
        u.facing = lerpAngle(a.f, b.f, k);
      }
      u.y = heightAt(u.x, u.z);
      if (u.lastX != null) { const sp = Math.hypot(u.x - u.lastX, u.z - u.lastZ) / Math.max(dt, 1e-3); u.speed += (sp - u.speed) * Math.min(1, dt * 10); }
      u.lastX = u.x; u.lastZ = u.z;
    }
    // aim (the hero's crosshair) and facings
    if (me) {
      const mx = pred.state.x, mz = pred.state.z;
      aim = cam.aim({ units: aimUnits(), from: { x: mx, z: mz }, range: 80, assistDeg: input.device === 'keys' ? 0 : (app.tuning?.aimAssistDeg ?? 9), screen: placeSlot != null && placeScreen ? placeScreen : null });
      if (aimFx) {
        const row = aimFx.row, rng = row.range || 20;
        if (aimFx.kind === 'ground') { let px = aim.point.x, pz = aim.point.z; const dd = Math.hypot(px - mx, pz - mz); if (dd > rng) { px = mx + (px - mx) / dd * rng; pz = mz + (pz - mz) / dd * rng; aim.point = { x: px, y: heightAt(px, pz), z: pz }; } aimFx.h.set({ at: { x: px, z: pz } }); }
        else if (aimFx.kind === 'self') aimFx.h.set({ at: { x: mx, z: mz } });
        else aimFx.h.set({ at: { x: mx, z: mz }, dir: aim.dir });
      }
      app.play.hud.crosshair(aim.unit ? (aim.unit.hostile ? 'foe' : 'friend') : '');
      updateLandFx();
    }
    updateTells();
    updateFoeRings();
    const nowS = performance.now() / 1000;
    for (const u of S.units.values()) {
      const a = actors.get(u.id); if (!a) continue;
      let face = u.facing;
      if (u.id === S.meId) {
        const moving = u.speed > 0.6;
        const fighting = nowS - lastAttackAt < 1.2 || nowS - lastCastAt < 1.2 || S.aimingSlot != null;
        if (fighting && aim) face = Math.atan2(aim.dir.x, aim.dir.z);
        else if (moving) face = Math.atan2(u.x - (u.prevDrawX ?? u.x), u.z - (u.prevDrawZ ?? u.z)) || u.drawFacing || 0;
        else face = u.drawFacing ?? face;
        u.prevDrawX = u.x; u.prevDrawZ = u.z;
        S.meFacing = face;
      } else if (u.info.k === 'player' || u.info.k === 'pet' || u.info.k === 'monster') {
        if (u.speed > 0.6 && nowS - (u.actedAt || -9) > 1.2) face = Math.atan2(u.x - (u.prevDrawX ?? u.x), u.z - (u.prevDrawZ ?? u.z)) || u.facing;
        u.prevDrawX = u.x; u.prevDrawZ = u.z;
      }
      if (!Number.isFinite(face)) face = u.drawFacing || 0;
      u.drawFacing = lerpAngle(u.drawFacing ?? face, face, Math.min(1, dt * 12));
      a.swimming = app.ground.swimming(u.x, u.z);
      // a swimmer: the library swim clips already drop the body (head ≈ 0.5 m above the base), so the base goes UP to
      // just under the surface (the walked height is surface − wadeDepth): head and shoulders out of the water
      const lift = a.swimming ? (a.clip === 'Swim_Fwd_Loop' ? (app.tuning?.swimLiftStroke ?? 0.8) : (app.tuning?.swimLift ?? 0.55)) : 0;   // the stroke lies flatter: a little higher so the back shows
      a.lift = (a.lift ?? lift) + (lift - (a.lift ?? lift)) * Math.min(1, dt * 6);
      a.place(u.x, u.y + a.lift, u.z, u.drawFacing);
      a.channeling = !!(u.fl & (UF.channel | UF.casting)) || (u.id === S.meId && pred.casting());   // D3: a wind-up holds the casting pose too
      if (!!(u.fl & UF.mounted) !== !!a.mounted) actors.setMounted(a, !!(u.fl & UF.mounted));
      sheathFor(u, a);                                          // #214: weapons at the hip / on the back out of combat
      if (u.downed && !a.dead) a.act('death'); else if (!u.downed && a.dead && !dying.has(u.id)) a.revive();
      actors.moveClip(a, u.speed);
    }
    // people: drawn while near, facing whoever comes close
    if (me && (npcTick += dt) > 0.5) { npcTick = 0; syncNpcs(); }
    if ((bodyTick += dt) > 0.25) { bodyTick = 0; actors.budget(pred.state.x, pred.state.z); }   // nearest people get bodies first
    // townspeople work at their spot (data/towns.json idles: the smith at the anvil, the shopkeeper behind the stall…),
    // turn to a hero who comes close, and talk while their window is open
    for (const n of S.npcs) {
      const a = actors.get('npc:' + n.id); if (!a) continue;
      const def = book.npcs[n.id] || {}, y = heightAt(n.x, n.z);
      const dx = pred.state.x - n.x, dz = pred.state.z - n.z, close = Math.hypot(dx, dz) < 4.5, talking = app.talkingTo === n.id;
      const f = close || talking ? Math.atan2(dx, dz) : (def.face ?? n.face ?? 0);
      n.face = lerpAngle(n.face ?? f, f, Math.min(1, dt * 4));
      a.place(n.x, y, n.z, n.face);
      if (talking) actors.playLoop(a, 'talk');
      else if (close || n.escort || !IDLES[def.idle]) actors.moveClip(a, 0);
      else actors.playLoop(a, routineClip(IDLES[def.idle], nowS + (n.id.length * 7.3) % 11));
    }
    villagers?.update(dt, pred.state);
    qMarks.update(S.npcs.filter(n => n.mark && Math.hypot(n.x - pred.state.x, n.z - pred.state.z) < 60), nowS, heightAt);
    // tags: enemies near, damaged ones, the party, people (with ! / ? for quests)
    S.tags = [];
    const tagR = app.tuning?.nameplateMetres || 38;
    for (const u of S.units.values()) {
      if (u.id === S.meId) continue;
      const d = Math.hypot(u.x - pred.state.x, u.z - pred.state.z);
      if (d > tagR && u.info.k !== 'player') continue;
      if (!actors.shown(u.id)) continue;                 // no floating name over a body that is still loading
      const cls = u.info.k === 'player' ? 'ally' : u.hostile ? `${u.info.tp ? 'calm' : 'foe'} ${u.info.rank || ''}${S.target === u.id ? ' tgt' : ''}` : 'pet';   // calm: an animal that will not start a fight
      // a peaceful animal is scenery until you deal with it (owner 2026-11-25, "like wow … neutral, no healthbar"): no
      // tag at all, its name only while targeted, its bar only once it is hurt
      const calm = u.info.tp && u.hostile;
      if (calm && S.target !== u.id && u.hp >= u.mh) continue;
      S.tags.push({ id: u.id, x: u.x, y: u.y, z: u.z, h: actors.get(u.id)?.height || 1.8, name: u.info.k === 'monster' ? (calm ? u.info.n : `${u.info.n} · ${u.info.lv}`) : u.info.ti ? `${u.info.n}, ${u.info.ti}` : u.info.n, cls, hp: calm ? (u.hp < u.mh ? u.hp / Math.max(1, u.mh) : null) : u.hostile || u.info.k === 'player' ? u.hp / Math.max(1, u.mh) : null });
    }
    // people: the name within 22 m (it waits for the body). A quest giver's ! / ? is not a tag any more: it is drawn in
    // the 3D scene over the head (render/quest-marks.js, #203-#205) out to 60 m, so walls and trees hide it
    for (const n of S.npcs) {
      const d = Math.hypot(n.x - pred.state.x, n.z - pred.state.z);
      if (d >= 22 || !actors.shown('npc:' + n.id)) continue;
      S.tags.push({ id: 'npc:' + n.id, x: n.x, y: heightAt(n.x, n.z), z: n.z, h: 1.85, name: n.name, mark: '', cls: `npc${n.mark ? ` quest${n.main ? ' story' : ''}` : ''}`, hp: null });
    }
    if ((slowTick += dt) > 0.5) {
      slowTick = 0;
      S.liveObjects = liveObjects(book, wsLike());
      S.looseObjects = looseObjects(book, wsLike());   // quest items you can pick up before their quest (#267): a prompt, no glint
      const area = T.areaAt?.(pred.state.x, pred.state.z);
      S.placeName = area?.name || T.map?.regions?.[T.regionAt(pred.state.x, pred.state.z)]?.name || W.data.map?.regions?.[T.regionAt(pred.state.x, pred.state.z)]?.name || '';
      if (softTarget && performance.now() > softTarget.until) softTarget = null;
    }
    if (S.target && !S.units.has(S.target)) S.target = null;
    if (!S.target && softTarget && S.units.has(softTarget.id)) S.target = softTarget.id;
    S.drawnMe = me ? { x: pred.state.x, z: pred.state.z } : null;
    // camera follows the drawn hero
    if (me) {
      const y = heightAt(me.x, me.z) + ((me.fl & UF.mounted) ? 0.9 : 0);
      cam.update(dt, { x: me.x, y, z: me.z });
      view.follow(me.x, y, me.z);
    }
    // a hit-stop holds the world (bodies, spells) for a few hundredths of a second on your own big hits
    const wdt = look.update(dt);
    actors.update(wdt);
    moves.update(wdt);
    if (fx.kit) { fx.kit.shakeOn = app.settings.shake !== false; view.shakeOffset = fx.kit.shakeOffset; }
    fx.update(wdt);
    app.worldView.update(dt, { x: pred.state.x, z: pred.state.z });
    veil?.update(app.ws, dt);
    // the weather here (the server's, per region) before the ambience, so its rain bed wins over the place's
    const wxN = app.weather.update(dt, { wire: W.dungeon ? null : (app.ws?.wx || null), seed: app.ws?.wxs ?? 1, time: wxClock.t + (performance.now() - wxClock.at) / 1000, sentAt: wxSent, at: { x: pred.state.x, z: pred.state.z } });
    ambient.wet = wxN.rain;
    ambient.update(dt, { x: pred.state.x, z: pred.state.z });
    app.zones?.update(dt, { x: pred.state.x, z: pred.state.z });
    if (watching()) watchTier(dt, cap);
    app.play.hud.update(dt, { ...S, meUnit: me, cooldowns: S.cooldowns }, project);
    drawCastBar();
    lag?.mid();
    const gt = watching() ? app.gpuTimer : null;
    gt?.begin();
    if (!warming) view.render();                              // #292: a quality change's shaders are being built (above)
    gt?.end();
    lag?.end();
  }
  /** The automatic graphics pick's watch (render/frame-pace.js createTierWatch): a step down at once (render scale
   *  first costs nothing to change; a tier change rebuilds the after-effects), a step up saved for the next loading screen. */
  function watchTier(dt, cap) {
    const nowS = performance.now() / 1000;
    if (document.hidden || !app.pace?.focused || app.pace?.covered()) return;      // throttled on purpose: not a slow frame
    tierWatch.sample(dt * 1000, app.gpuTimer?.ms ?? null, cap, nowS);
    const d = tierWatch.decide(nowS, (app.settings.autoScale ?? 1) < 1 ? 1.3 : upCostFrom(app.settings.quality));
    if (!d) return;
    tierWatch.changed(nowS, d);
    const S0 = app.settings;
    if (d === 'down') {
      const next = ladderDown({ quality: S0.quality, autoScale: S0.autoScale ?? 1, touch: view.touch, scale: S0.renderScale ?? 'auto' });
      if (!next) return;
      const tierChanged = next.quality !== S0.quality;
      S0.quality = next.quality; S0.autoScale = next.autoScale; app.saveSettings();
      if (tierChanged) view.setQuality(next.quality); else view.setRenderScale(view.renderScale, next.autoScale);
      app.toast(tierChanged ? `Graphics lowered to ${next.quality === 'medium' ? 'Medium' : 'Low'} to keep the game smooth. Change it in Settings → Graphics.` : 'Drawing at a lower resolution to keep the game smooth. Change it in Settings → Graphics → Render scale.', 'info', 6000);
    } else if (d === 'up') {
      const up = S0.quality === 'low' ? 'medium' : S0.quality === 'medium' ? 'high' : null;
      if (up && (S0.autoScale ?? 1) < 1) { S0.autoScale = 1; app.saveSettings(); view.setRenderScale(view.renderScale, 1); return; }
      if (!up) return;
      S0.quality = up; app.saveSettings();                                         // applied at the next loading screen
      app.toast(`Your graphics card has room to spare: graphics go up to ${up === 'medium' ? 'Medium' : 'High'} at the next loading screen.`, 'info', 6000);
    }
  }
  function syncNpcs() {
    const ws = wsLike();
    const near = [];
    const esc = new Map((app.ws?.esc || []).map(e => [e.npc, e.at]));
    for (const n of Object.values(book.npcs)) {
      if (n.body?.kind === 'object') continue;
      if (!npcPresent(book, ws, n.id)) continue;
      const at = esc.get(n.id) || npcAt(book, ws, n.id);
      if (!at) continue;
      const d = Math.hypot(at[0] - pred.state.x, at[1] - pred.state.z);
      if (d > 70) { if (actors.get('npc:' + n.id)) actors.drop('npc:' + n.id); continue; }
      // ? (a hand-in) beats ! (an offer); the main story beats a side quest — a giver of both shows the story seal (#200).
      // Helpers (#211) show the same marks as the giver / hand-in they stand in for.
      let mark = '', main = false;
      const rank = (m, isMain) => (m === '?' ? 2 : 1) * 2 + (isMain ? 1 : 0);
      for (const q of Object.values(book.quests)) {
        const takes = takesQuest(q, n.id), offers = offersQuest(q, n.id);
        if (!takes && !offers) continue;
        const s = questStatus(book, ws, q.id, { playerId: app.me?.char?.id, level: app.me?.char?.level, flags: app.me?.flags || [] });
        let m = '';
        if (takes && (s === 'ready' || (s === 'done' && !ws.quests[q.id]?.rewarded?.[app.me?.char?.id]))) m = '?';
        else if (offers && s === 'available') m = '!';
        if (m && (!mark || rank(m, q.kind === 'main') > rank(mark, main))) { mark = m; main = q.kind === 'main'; }
      }
      if (!mark && n.services?.some(v => v.kind === 'arena') && app.arena?.rewards?.length) mark = '?';   // an arena reward to hand in
      const prev = S.npcs.find(x => x.id === n.id);
      near.push({ id: n.id, name: n.name, x: at[0], z: at[1], quest: !!mark, mark, main, face: prev?.face, escort: esc.has(n.id) });
      actors.npc(n, { quest: !!mark });
    }
    S.npcs = near;
  }
  /** The clip a work routine ([clip, min s, max s]…, looping) plays at time t: each step lasts the middle of its range. */
  function routineClip(steps, t) {
    const total = steps.reduce((s, [, lo, hi]) => s + (lo + hi) / 2, 0);
    let x = t % total;
    for (const [clip, lo, hi] of steps) { if ((x -= (lo + hi) / 2) < 0) return clip; }
    return steps[0][0];
  }
  const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  // the lag recorder (owner 2026-11-26: stalls on desktop) — ☰ → Send a lag report; every bug report carries its summary
  // every shader of this place built before its first frame (lag reports #245 / #261; place.js preparePlace)
  await preparePlace(app, [ambient.ready]);
  const lag = app.lag = createLagMeter({ ...app, play: { me: () => pred?.state ?? null } }, view);
  if (/[?&]camera\b/.test(location.search)) setTimeout(() => app.cameraTuner?.open(), 800);   // ?camera opens the camera tuner
  raf = requestAnimationFrame(frame);
  if (!touchy) setTimeout(() => { if (!windowsOpen()) app.toast('Click the world to look around. Esc for the menu.', 'info', 4000); }, 600);

  return {
    view: 'ready',
    close() {
      alive = false; cancelAnimationFrame(raf); lag?.stop();
      for (const off of offs) off();
      veil?.dispose();
      qMarks.dispose(); if (app.questMarks === qMarks) app.questMarks = null;
      stopAim();
      landFx?.stop(); landFx = null;
      ambient.dispose();
      app.zones?.dispose(); app.zones = null;
      for (const id of [...S.units.keys()]) actors.drop(id);
      for (const n of S.npcs) actors.drop('npc:' + n.id);
      villagers?.dispose();
      app.snapBuf = [];
      app.play.hud.destroy(); app.play.touch?.destroy();
      app.play = null;
      input.onFreeClick = null;
      input.unlock();
      canvas.style.visibility = 'hidden';
    },
  };
}
export { BTN };
