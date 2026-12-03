// Larkfield — the app (Lead L6; PLAN §3.1–3.13, §6.4). It wires the parts together and owns nothing else:
//   the sim in a Worker (js/net/link.js → js/worker/sim-worker.js) ⇄ every DOWN message into the UI (ui.feed) and the
//   renderer (tiles, weather, effects) · the input door (I.poll first each frame) → `in` at 30 Hz + `use` / `ui` for
//   people, shops and things · the renderer draws AFTER everything moved (rule 51: the camera follows the DRAWN farmer,
//   who is predicted here and eased onto the sim's position) · sound beds and one-shots · saves on this device
//   (save-local.js: the day save BEFORE the summary shows, resume points every save.resumeEverySec and when the tab hides).
//
// Screens: title (the real valley at dawn behind it) → New farm: Your look (the live Tabard farmer drawn into the
// creator's stage by the portrait pass) → Names → Loading (real promises: the valley, your farm, neighbours, sounds) →
// play. Continue / My farms → Loading → play where you stood.
//
// Things the context button can do besides farm tiles (the sim's own act view): talk to a person within reach, open a
// shop at its door or counter, sleep in the bed, the TV (by the armchair) and the radio (on the table), the shipping
// bin, the well. The label on the button IS the action (PLAN §3.6).
// Round 2 (helper B's systems, drawn by render/farm-life.js + the Tree Kit's own stump / sapling states): a tree in front
// (Chop / Clear the stump), the woodpile by the chopping block (Split a log, else the woodpile card), the kitchen stove
// (Cook; in the evening Light the stove for a warm start), the campfire ring by the pond (Campfire), water in front with
// a rod (Fish: the same button then holds for power, taps the bite, holds to reel — the sim's `in.act`), a forage
// glint (Pick …), a farm animal within reach (Collect / Pet / Brush), an animal building's door (Feed / Water / Open the
// doors) and the silo (Load hay). Map M / pad Y, People P / pad down, Skills K; portraits for People and Animals.
//
// Round 3: vehicles (render/vehicles.js from the snapshot; helper V's sim): Get in by a vehicle (the context button), Get
// out when it has stopped, Hitch the trailer when a free one is behind you, Lower / Raise an attachment while rolling,
// the horn (H / pad B). Your own vehicle is predicted here at 1/30 s with the sim's own stepVehicle (the same env) and
// drawn between its last two steps, corrections faded out (rule 51: the driving camera — Drive zoom, look-ahead —
// follows the DRAWN vehicle). The farmer sits in the seat (Tabard's existing sit clip: real driving / pedalling poses
// come with the Tabard animation round). Engine voices per vehicle (sound.js), headlights at dusk / rain / fog, mud
// from the sim. The garage spot: a gravel pad in front of the farm's machine shed, where a new vehicle is parked.
// The town projects' looks (render/projects.js) follow the state layer from the welcome and the snapshot.
// window.gameEye.state() → { screen, me, clock, money, nearby, context, talk, … } (game-standards §7); gameEye also
// has small helpers the browser checks use (saveNow, save(id) / putSave(save) for a resume point edited by a test).
import { createUi } from './ui/index.js';
import './ui/screens.js';
import { endOfDay } from './ui/summary.js';
import { hudLayout } from './ui/hud.js';
import { personName, itemName } from './ui/names.js';
import { defaultFarmLook } from './ui/front.js';
import { createLink } from '../net/link.js';
import { applyDelta } from '../net/snap.js';
import { loadData } from '../worker/sim-worker.js';
import { placeBoxes } from '../sim/farm-places.js';
import { newSave } from '../sim/world.js';
import { tune as tuneOf, secondsPerGameHour } from '../sim/clock.js';
import { createGround, tileStore } from '../sim/ground.js';
import { stepBody } from '../sim/body.js';
import { meetPoints } from '../world/places.js';
import { walkMul } from '../sim/energy.js';
import { woodOf } from '../sim/forest.js';
import { stepVehicle, DT as VDT } from '../sim/vehicle.js';
import { createRenderer } from './render/index.js';
import { bakedWorld } from './render/world-source.js';
import { createInput } from './input/index.js';
import { createSound } from './audio/sound.js';
import { createLocalSaves } from './save-local.js';

const DATA = new URL('../../data/', import.meta.url);
const getJson = p => fetch(new URL(p, DATA)).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${p}: ${r.status}`))));
const REACH_PERSON = 3.2;        // metres: the sim talks within 4 m of its own position
const REACH_THING = 2.4;
const REACH_TREE = 2.6, REACH_ANIMAL = 2.2, REACH_DOOR = 2.6, REACH_FORAGE = 2.2, REACH_VEHICLE = 1.4;
/** the Tabard sit clip's hips stand this far above the body's feet: the seated farmer's feet go this far under the seat's hip point */
const SIT_HIP = 0.5;
const VOICE_OF = { bicycle: 'bike', tractor: 'tractor', boxtruck: 'truck' };
/** closed cabs: seen from above, the roof covers whoever sits inside (the body is kept, not drawn) */
const CLOSED = new Set(['hatchback', 'pickup', 'boxtruck']);
/** the shop → its place when the ids differ (shops.json yard = Hugo's Brennick Building Yard) */
const SHOP_PLACE = { yard: 'building_yard', general: 'general_store' };
const IN_HZ = 30;
const CREATOR_WHOLE = { height: 0.92, dist: 5.4, side: 1.1 };
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[a.length === 3 ? 2 : 1] - b[b.length === 3 ? 2 : 1]);
const xz = p => [p[0], p.length === 3 ? p[2] : p[1]];

export async function startApp() {
  const canvas = document.getElementById('view');
  const [data, palettes, bindings, sounds] = await Promise.all([loadData(DATA), getJson('palettes.json'), getJson('bindings.json'), getJson('sounds.json')]);
  const T = (k, d) => tuneOf(data, k, d);
  const store = createLocalSaves({ data });
  await store.ready;

  let link = null, R = null, src = null, snd = null;
  const ui = createUi({ data, send: m => link?.send(m) });
  const G = {
    screen: 'title', busy: false, snap: null, welcome: null, look: defaultFarmLook(), name: 'Farmer', farmId: null, farmName: '',
    pred: [0, 0, 0], vel: [0, 0, 0], yaw: Math.PI, pending: [], seq: 0, inAcc: 0, ack: 0, simPos: null,
    goTo: null, goAct: null, ctx: null, portrait: null, stage: null, close: false, lookKey: '', lookDrop: 0,
    clockMin: 360, weather: null, dayMsg: null, resumeT: 0, winClosedAt: -1e9, stride: 0, inside: false, home: null,
    folk: new Map(), panels: new Map(), stills: new Map(), faces: new Map(), treeSpecies: new Map(), castAt: 0, forestSig: '', callT: 8, farmRect: null, t: 0, lastInput: null, errors: 0, sent: [], recv: [], fps: 0,
  };

  // ---------------------------------------------------------------- places the context button knows (besides tiles)
  const P = data.world?.places || {};
  const layout = data.world?.brief?.places?.lark_hollow?.layout || null;
  const spot = (place, s) => P[place]?.spots?.[s]?.at || null;
  const THINGS = [];
  const addThing = (kind, at, label, extra = {}) => { if (at) THINGS.push({ kind, at: xz(at), label, ...extra }); };
  addThing('bed', spot('farmhouse', 'bed'), 'Sleep', { r: 1.8 });
  addThing('tv', spot('farmhouse', 'armchair'), 'Watch TV', { r: 1.4 });
  addThing('radio', spot('farmhouse', 'table'), 'Radio', { r: 1.4 });
  addThing('bin', spot('lark_hollow', 'shipping_bin'), 'Ship');
  if (layout?.well) addThing('well', [layout.origin[0] + layout.well[0] + 0.5, layout.origin[1] + layout.well[1] + 0.5], 'Fill the can');
  for (const [id, row] of Object.entries(data.shops || {})) {
    const pid = P[id] ? id : SHOP_PLACE[id];
    if (id.startsWith('_') || !P[pid]) continue;
    addThing('shop', spot(pid, 'door'), 'Shop', { id, r: 2.6 });
    addThing('shop', spot(pid, 'counter'), 'Shop', { id, r: 2.2 });
  }
  // round 2: the woodpile by the chopping block, the kitchen stove, the campfire ring on the farm pond's north shore
  addThing('woodpile', spot('farmhouse', 'chopping_block'), 'Woodpile', { r: 2.2 });
  addThing('stove', spot('farmhouse', 'stove'), 'Cook', { r: 1.5 });
  const FARM = data.world?.map?.farm || null;
  // round 3: the garage spot — the sim's first bay (data/vehicles.json _garage: in front of the barn, facing the yard); a
  // gravel pad is drawn under each bay (farm-life.js setGarage from s.d.garage.bays)
  const GB = data.vehicles?._garage?.bays?.[0];
  const GARAGE = FARM && GB ? { at: [FARM.origin[0] + GB[0], FARM.origin[1] + GB[1]], yaw: GB[2] || 0 } : null;
  // the birds' areas (the farm, the town round its shops) and the ponds they and the ducks use (filled once the valley loads)
  const shopDoors = Object.keys(data.shops || {}).map(id => spot(P[id] ? id : SHOP_PLACE[id], 'door')).filter(Boolean);
  const BIRD_AREAS = [...(FARM ? [{ x: FARM.origin[0], z: FARM.origin[1], r: 95 }] : []), ...(shopDoors.length ? [{ x: shopDoors.reduce((a, p) => a + p[0], 0) / shopDoors.length, z: shopDoors.reduce((a, p) => a + p[2], 0) / shopDoors.length, r: 120 }] : [])];
  let PONDS = [];
  const FIRE = FARM?.pondRect ? [FARM.origin[0] + (FARM.pondRect[0] + FARM.pondRect[2]) / 2 + 4, FARM.origin[1] + FARM.pondRect[1] - 3.2] : null;
  addThing('campfire', FIRE, 'Campfire', { r: 1.8 });
  // the farmhouse footprint (cutaway while you are inside)
  const house = layout?.house ? { x0: layout.origin[0] + layout.house[0], z0: layout.origin[1] + layout.house[1], x1: layout.origin[0] + layout.house[0] + layout.house[2], z1: layout.origin[1] + layout.house[1] + layout.house[3] } : null;
  const insideHouse = p => !!house && p[0] > house.x0 && p[0] < house.x1 && p[2] > house.z0 - 0.3 && p[2] < house.z1;
  // any House Kit building's footprint: its lot frame (at, facing, w × d). Which way the frame turns and which side of
  // the front the rooms lie is read once from the farmhouse (its bed must come out inside), then used for every house.
  let frameWay = null;
  const local = (h, p, [sr, sz]) => { const dx = p[0] - h.at[0], dz = p[2] - h.at[1], c = Math.cos(h.facing || 0), s = Math.sin(h.facing || 0) * sr; return [dx * c - dz * s, (dx * s + dz * c) * sz]; };
  const inFoot = (h, p, way) => { const [lx, lz] = local(h, p, way); return Math.abs(lx) < (h.w || 0) / 2 - 0.1 && lz > 0.15 && lz < (h.d || 0) - 0.1; };
  function houseAt(p) {
    if (!R?.houses?.length) return null;
    if (!frameWay) {
      const bed = spot('farmhouse', 'bed');
      frameWay = (G.home && bed && [[1, 1], [1, -1], [-1, 1], [-1, -1]].find(w => inFoot(G.home, bed, w))) || 'none';
    }
    if (frameWay === 'none') return insideHouse(p) ? G.home : null;
    for (const h of R.houses) if (Math.abs(p[0] - h.at[0]) < 30 && Math.abs(p[2] - h.at[1]) < 30 && inFoot(h, p, frameWay)) return h;
    return null;
  }

  // ---------------------------------------------------------------- input
  const I = createInput({ bindings, canvas, stickZone: () => hudLayout(innerWidth, innerHeight, { touch: true, leftHanded: !!ui.settings.leftHanded }).stickZone });
  I.setContext('menu');

  // ---------------------------------------------------------------- the renderer: the valley behind the title from the start
  const quality = new URLSearchParams(location.search).get('q') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'medium');
  const worldReady = (async () => {
    const pieces = await getJson('world/pieces.json').catch(() => null);
    R = await createRenderer({ canvas, data: { palettes, sky: data.sky, tuning: data.tuning }, quality, game: { stateLayer: data.world?.state_layer || null, pieces, data, ponds: () => PONDS, birdAreas: BIRD_AREAS } });
    src = await bakedWorld();
    src.patch = [];                                 // the farm's tiles come from the sim (its tiles messages), not the bake's stand-in
    // the walk the farmer is predicted on: js/sim/ground.js over the SAME tile bytes the renderer draws (lessons rule 22) —
    // walls, doors, water, fences, trees and barriers stop the guess exactly where the sim stops him
    G.tiles = tileStore();
    src.onTile((tx, tz, b, sc) => { G.tiles.put('scatter', tx, tz, sc); G.tiles.put('bytes', tx, tz, b); });
    await R.loadWorld(src);
    R.setZoom('far', true);
    G.home = nearestHouse(spot('farmhouse', 'door'));
    const cb = spot('farmhouse', 'chopping_block');
    if (FARM?.pondRect) {
      const pr = FARM.pondRect, x = FARM.origin[0] + (pr[0] + pr[2]) / 2, z = FARM.origin[1] + (pr[1] + pr[3]) / 2;
      const w = src.terrain?.().waterAt(x, z);
      PONDS = [{ x, z, r: Math.min(pr[2] - pr[0], pr[3] - pr[1]) / 2 - 1.5, y: w?.surface ?? src.heightAt(x, z) }];
    }
    const pier = spot('lake', 'pier');
    if (pier) { const w = src.terrain?.().waterAt(pier[0], pier[2]); if (w) PONDS.push({ x: pier[0], z: pier[2] - 6, r: 14, y: w.surface }); }
    const porch = spot('farmhouse', 'door');
    R.life?.setPlaces({ woodpile: cb ? [cb[0] - 0.1, cb[2] - 3.4] : null, fire: FIRE, pond: PONDS[0] || null, garage: GARAGE, porch: porch ? [porch[0] + 1.6, porch[2] + 1.2] : null });
    document.querySelector('.lf-front-title')?.classList.remove('is-bare');
    G.titleWorld = true;
    requestAnimationFrame(loop);
  })();
  worldReady.catch(e => console.error('[larkfield] the valley did not load', e));
  const nearestHouse = at => {
    if (!at || !R?.houses?.length) return null;
    let best = null, bd = 1e9;
    for (const h of R.houses) { const d = dist2(h.at, xz(at)); if (d < bd) { bd = d; best = h; } }
    return bd < 20 ? best : null;
  };

  // ---------------------------------------------------------------- title, farms, creator, names
  const farmsList = () => store.list().map(r => ({ id: r.id, name: r.name, lines: r.lines, badges: r.badges || ['device'] }));
  const showTitle = () => { R?.setZoom('far', true); G.screen = 'title'; I.setContext('menu'); ui.show('title', { farms: farmsList(), last: store.last(), world: !!G.titleWorld }); };
  showTitle();
  ui.on('continue', ({ id }) => begin({ id }));
  ui.on('play', ({ id }) => begin({ id }));
  ui.on('create', ({ look, name, farm }) => begin({ fresh: { look, name, farm } }));
  ui.on('rename-farm', async ({ id, name }) => { await store.rename(id, name); ui.show('farms', { farms: farmsList() }); });
  ui.on('delete-farm', async ({ id }) => { await store.remove(id); ui.show('farms', { farms: farmsList() }); });
  ui.on('download-farm', ({ id }) => store.download(id));
  ui.on('look', preset => { G.look = preset; });
  ui.on('creator-stage', ({ el }) => { G.stage = el; G.close = false; });
  ui.on('creator-zoom', ({ close }) => { G.close = !!close; });

  // ---------------------------------------------------------------- windows pause the solo clock (PLAN §3.0)
  const SELF = new Set(['shop', 'bin', 'tv', 'radio', 'cook']);   // the sim opened these itself (they pause it already)
  ui.on('windows', n => {
    if (G.screen !== 'play') return;
    if (n > 0) { I.setContext('menu'); const id = ui.current(); if (!SELF.has(id)) link?.send({ type: 'ui', op: 'open', id: String(id || 'menu') }); }
    else { I.setContext('play'); G.winClosedAt = performance.now(); link?.send({ type: 'ui', op: 'close' }); }
  });
  ui.on('portrait', e => {
    if (e.where === 'talk') G.portrait = { person: e.person, rect: e.rect };
    // the shop keeper (shop.js) and the TV presenter (talk.js: Otto Fairweather, the Valley Radio forecaster, reads the
    // news and the weather): their bodies are kept even when they are far away (people.pin), drawn into the window's square
    // People / Animals: the big live one is drawn every frame; the rows and the still card once each (stillPortraits)
    else if (e.where === 'people-row' || e.where === 'people-still' || e.where === 'animal-row') G.stills.set(e.el, { person: e.person || null, animal: e.animal || null, done: false, t: 0 });
    else if (e.el && e.animal) G.panels.set(e.where, { animal: e.animal, el: e.el });
    else if (e.el && e.person) { G.panels.set(e.where, { person: e.person, el: e.el }); pinPerson(e.person); }
  });
  const lookOf = id => (id === 'me' ? G.look : data.people?.[id]?.look);
  const pinPerson = id => { if (id !== 'me') R?.people.pin(id, lookOf(id)); };
  /** one still portrait a frame: its body pinned (loaded one at a time), drawn once into its box, then let go. A row
   *  scrolled out of sight, or an animal whose body is still loading, is passed over (never holds up the rows after it:
   *  on a short landscape screen the first rows can sit below the fold — the round-2 "0 of 2" report) */
  const inView = el => { const b = el.getBoundingClientRect(); return b.width >= 8 && b.height >= 8 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; };
  /** a cached face canvas copied into a new row's box (the same size) → true */
  function pasteFace(el, src) {
    if (!src.width) return false;
    const cv = document.createElement('canvas'); cv.className = 'lf-portrait-copy'; cv.setAttribute('aria-hidden', 'true');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    cv.style.cssText = src.style.cssText; cv.width = src.width; cv.height = src.height;
    cv.getContext('2d').drawImage(src, 0, 0); el.append(cv);
    return true;
  }
  function stillPortraits() {
    for (const [el, st] of G.stills) {
      if (!el.isConnected) { G.stills.delete(el); if (st.person && st.pinned && ![...G.panels.values()].some(q => q.person === st.person)) R.people.unpin(st.person); continue; }
      if (st.done) continue;
      if (!inView(el)) continue;
      if (st.animal) {
        // the Animals window redraws its rows whenever the farm changes (a hen walks nearer): a face drawn a moment ago is
        // put straight back from the cache, so a row never flickers back to its icon (and never waits behind the others)
        const key = st.animal + ':' + el.clientWidth + 'x' + el.clientHeight, hit = G.faces.get(key);
        if (hit && pasteFace(el, hit)) { st.done = true; continue; }
        if (!R.life?.animalAt(st.animal)?.group) continue;
        if (R.copyAnimal(st.animal, el)) { st.done = true; const cv = el.querySelector(':scope > canvas.lf-portrait-copy'); if (cv) { if (G.faces.size > 60) G.faces.clear(); G.faces.set(key, cv); } return; }
        continue;
      }
      if (!st.pinned) { pinPerson(st.person); st.pinned = true; }
      if (R.people.get(st.person)) {
        st.t++;
        if (st.t > 3 && R.copyPortrait(st.person, el)) {          // a few frames posed first (not the bind pose)
          st.done = true;
          if (st.person !== 'me' && ![...G.panels.values()].some(q => q.person === st.person) && ![...G.stills.values()].some(q => q !== st && !q.done && q.person === st.person)) R.people.unpin(st.person);
        }
      }
      return;
    }
  }
  ui.on('talk-close', () => { G.portrait = null; });
  ui.on('talk-line', e => { if (e.g && R) R.people.gesture(e.person, e.g); });
  ui.on('blip', () => snd?.blip());
  ui.on('clink', () => snd?.play('coin_count'));
  ui.on('hud', e => { if (e.act === 'act') I.press('act', !!e.down && !e.cancel); if (e.act === 'slot') ui.hud.hotbarPeek(); });
  ui.on('settings', ({ key, value, all }) => applySettings(all, key, value));
  ui.on('save-quit', () => saveAndQuit());
  function applySettings(s = ui.settings, key = null, value = null) {
    if (snd) { snd.setBus('effects', (s.master ?? 0.8) * (s.effects ?? 0.8)); snd.setBus('ambience', (s.master ?? 0.8) * (s.ambience ?? 0.7)); snd.blipOn = s.blip !== false; }
    if (key === 'dayLength' && link) link.send({ type: 'ui', op: 'settings', value: { dayMinutes: +value } });
  }

  // ---------------------------------------------------------------- start a farm (new or saved)
  async function begin({ id = null, fresh = null }) {
    if (G.busy) return;
    G.busy = true;
    try {
      let save;
      if (fresh) {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 0;
        save = newSave({ seed, data, now: Date.now(), name: fresh.farm });
        G.look = fresh.look; G.name = fresh.name;
      } else {
        const got = await store.load(id);
        if (!got) { G.busy = false; showTitle(); return; }
        save = got.save;
        G.look = save.players?.p1?.look || defaultFarmLook(); G.name = save.players?.p1?.name || 'Farmer';
      }
      G.farmId = save.id; G.farmName = save.name;
      G.screen = 'loading'; G.stage = null;
      const load = ui.show('loading', { farm: save.name });
      load.set('valley', 0.3);
      await worldReady;
      load.done('valley');
      // your farm: the sim boots in its Worker and says welcome, a full snapshot and the farm's tiles
      G.snap = null; G.welcome = null; G.pending = []; G.seq = 0; G.ack = 0; G.folk.clear(); G.dayMsg = null; G.portrait = null;
      link = createLink({ mode: 'worker' });
      link.on(onMsg);
      link.boot({ save, seed: save.seed, name: G.name, epoch: Date.now() });
      link.send({ type: 'hello', token: 'solo', name: G.name });
      load.set('farm', 0.3);
      await until(() => G.welcome && G.snap?.me, 90000);
      load.done('farm');
      // the client's own ground (no road graph: only the farmer's body steps on it), the save's open projects
      G.ground = data.world?.map?.baked && G.tiles ? createGround({ world: { ...data.world, roads: { nodes: [], edges: [] } }, tiles: G.tiles, save: save.stateLayer || null }) : null;
      G.ground?.syncOpen(save.stateLayer?.open || []);
      G.pred = [G.snap.me.pos[0], src.heightAt(G.snap.me.pos[0], G.snap.me.pos[2]), G.snap.me.pos[2]];
      G.simPos = G.pred.slice(); G.yaw = G.snap.me.yaw ?? Math.PI;
      R.setZoom('normal', true); R.cam.jump(G.pred);
      G.screen = 'arriving';                         // the loop draws the farmer so the body loads
      await Promise.race([R.settle(['me']), wait(30000)]);
      load.done('people');
      if (!snd) snd = await createSound({ data: sounds }).catch(e => { console.warn('[larkfield] sound', e?.message); return null; });
      applySettings();
      load.done('sounds');
      load.close();
      ui.show('play');
      G.screen = 'play'; I.setContext(ui.windowsOpen() ? 'menu' : 'play'); G.resumeT = 0;
      if (fresh) link.saveNow();                     // the new farm is on My farms straight away
    } catch (e) {
      console.error('[larkfield] could not start the farm', e);
      showTitle();
    } finally { G.busy = false; }
  }
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  async function until(fn, ms) { const t0 = performance.now(); while (!fn()) { if (performance.now() - t0 > ms) throw new Error('the farm did not answer'); await wait(30); } }

  function saveAndQuit() {
    if (!link) return;
    const l = link;
    G.onResume = () => { G.onResume = null; l.close(); if (link === l) link = null; G.snap = null; showTitle(); };
    l.saveNow();
    setTimeout(() => G.onResume?.(), 4000);          // never stuck on a lost answer
  }

  // ---------------------------------------------------------------- DOWN messages
  function onMsg(m) {
    if (m.type !== 's' && m.type !== 'tiles') { G.recv.push(m.type + (m.op ? ':' + m.op : '') + (m.why ? ':' + m.why + ' ' + (m.msg || '') : '')); if (G.recv.length > 30) G.recv.shift(); }
    switch (m.type) {
      case '__ready': return;
      case '__save': {
        if (m.kind === 'day') {
          const day = G.dayMsg; G.dayMsg = null;
          // the day is saved FIRST, then the summary shows (quitting on the sheet is safe; PLAN §3.11)
          endOfDay({ save: () => store.write(m.save, 'day', { look: G.look }), show: () => { if (day) ui.feed(day); } }).catch(e => console.warn('[larkfield] day save', e?.message));
        } else store.write(m.save, 'resume', { look: G.look }).then(() => G.onResume?.()).catch(e => console.warn('[larkfield] resume save', e?.message));
        return;
      }
      case 'day': G.dayMsg = m; G.faces.clear(); return;          // (the young grow up: faces are drawn afresh)
      case 's': G.snap = applyDelta(G.snap, m.d, m.full); G.ack = m.ack ?? G.ack; ui.feed(m); onSnap(); return;
      case 'welcome': G.welcome = m; ui.feed(m); if (m.stateLayer) setStateLayer(m.stateLayer); return;
      case 'tiles': G.farmRect = m.farm; R?.applyTiles(m); ui.feed(m); return;
      case 'ev': ui.feed(m); onEv(m); return;
      case 'err': console.warn('[larkfield]', m.why, m.msg); ui.feed(m); return;
      default:
        if (m.type === 'ui' && m.op === 'cook' && m.id === 'campfire' && (G.fireUntil ?? -1) < G.clockMin) { G.fireUntil = G.clockMin + 120; R?.life?.campfire(null, G.fireUntil); snd?.play('fire'); }
        ui.feed(m);
    }
  }
  function onSnap() {
    const s = G.snap, me = s?.me;
    if (!me) return;
    G.pending = G.pending.filter(p => p.seq > G.ack);
    const h = src ? src.heightAt(me.pos[0], me.pos[2]) : 0;
    const before = G.simPos;
    G.simPos = [me.pos[0], h, me.pos[2]];
    // a big jump (bed → morning, a loaded resume point): no easing, the camera jumps too
    if (!before || dist2(before, G.simPos) > 6) { G.pred = G.simPos.slice(); G.pending = []; R?.cam.jump(G.pred); G.yaw = me.yaw ?? G.yaw; }
    if (s.clock && Math.abs(s.clock.minute - G.clockMin) > 3) G.clockMin = s.clock.minute;
    // the forest the sim says (felled / stumps / saplings within 80 m): the drawn trees and the guessed walk follow it
    if (s.forest && R && src) {
      const sig = JSON.stringify(s.forest);
      if (sig !== G.forestSig) { G.forestSig = sig; R.forest(s.forest, [me.pos[0], me.pos[2]]).then(() => G.ground?.setFelled?.(src.forest.felled())).catch(e => console.warn('[larkfield] forest', e?.message)); }
    }
    if (s.stateLayer) setStateLayer(s.stateLayer);
    // the farm buildings on their plots block my walk guess too (the sim's own boxes: data/building-boxes.json at each place)
    if (s.buildings && G.ground?.setBuildings) G.ground.setBuildings(s.buildings.filter(b => b.place).flatMap(b => placeBoxes(data['building-boxes']?.[b.kind], b.place, b.id)));
    if (s.garage?.bays?.length) R?.life?.setGarage(s.garage.bays);
    // my own vehicle: a new snapshot of it re-bases the prediction (replayed through the moves not answered yet)
    const seat = mySeat();
    if (seat?.driver) rebaseDrive(seat.v); else G.drive = null;
    const kind = s.weather?.kind || 'clear';
    if (kind !== G.weather) { R?.setWeather(kind, { seconds: G.weather ? 6 : 0 }); G.weather = kind; }
  }
  const keyAt = k => { const m = /^t(-?d+)_(-?d+)$/.exec(k || ''); return m ? [+m[1] / 10, +m[2] / 10] : null; };
  /** a farm animal's call (Sound Lab: hen cluck, cow moo, sheep bleat, pig oink), panned by where it stands */
  const CALL = { chicken: 'call_hen', duck: 'call_hen', cow: 'call_cow', goat: 'call_sheep', sheep: 'call_sheep', pig: 'call_pig' };
  function animalCall(id) {
    const a = (G.snap?.animals || []).find(x => x.id === id); if (!a || !CALL[a.kind]) return;
    const p = R?.life?.animalAt(id)?.pos;
    const d = p ? Math.hypot(p[0] - G.pred[0], p[2] - G.pred[2]) : 4;
    snd?.play(CALL[a.kind], { gain: Math.max(0.15, 1 - d / 30), pan: p ? Math.max(-0.8, Math.min(0.8, (p[0] - G.pred[0]) / 15)) : 0 });
  }
  /** now and then one of the nearby animals calls; the fishing line's splash / bite / reel */
  function lifeSounds(dt) {
    const L = R?.life; if (!L || !snd) return;
    for (const e of L.events.splice(0)) snd.play({ splash: 'splash', bite: 'splash', run: 'reel', reel: 'reel', caught: 'splash_big' }[e] || e);
    G.callT -= dt;
    if (G.callT <= 0) {
      G.callT = 9 + Math.random() * 16;                    // lint-ok: sound variety, not the sim
      const near = L.animalsNear([G.pred[0], G.pred[2]], 25);
      if (near.length) animalCall(near[Math.floor(Math.random() * near.length)].id);   // lint-ok: sound variety
    }
  }
  function tileCentre(t) { const f = G.farmRect; return f && t ? [f.x0 + t[0] + 0.5, f.z0 + t[1] + 0.5] : null; }

  // ---------------------------------------------------------------- round 3: the state layer, vehicles
  /** the town projects' looks: the renderer's pieces + interiors, and the client's own walk (barriers, scaffolds) */
  function setStateLayer(st) {
    R?.setStateLayer(st);
    if (G.ground?.state) { G.ground.syncOpen(st.open || []); for (const [site, look] of Object.entries(st.looks || {})) if (G.ground.state.lookOf(site) !== look) G.ground.state.setLook(site, look); }
  }
  /** the seat I am in (from the snapshot's vehicles: a seat holds my player id) */
  function mySeat() {
    const id = G.welcome?.you; if (!id) return null;
    for (const v of G.snap?.vehicles || []) { const i = (v.seats || []).indexOf(id); if (i >= 0) return { v, seat: i, driver: i === 0 }; }
    return null;
  }
  const drivingMode = () => ((G.snap?.me?.driving || ui.settings.driving) === 'classic' ? 'classic' : 'point');
  /** the env the sim's stepVehicle reads, from what this client knows (the same walk, roads, other vehicles, people) */
  function driveEnv(mine) {
    const T = src?.terrain?.(), rain = ['rain', 'storm'].includes(G.snap?.weather?.kind);
    const bodies = [];
    for (const [id, d] of G.folk) bodies.push({ id, kind: 'person', pos: [d.pos[0], d.pos[2]], r: 0.35 });
    for (const a of R?.life?.animalsNear([G.pred[0], G.pred[2]], 40) || []) bodies.push({ id: a.id, kind: a.kind || 'animal', pos: a.pos, r: 0.6 });
    return {
      data, walk: G.ground?.walk?.() || null,
      surfaceAt: (x, z) => { const r = T?.roadAt(x, z); if (r) return r.surface || 'tarmac'; const t = R?.farm?.at?.(x, z); if (t?.g === 1) return rain ? 'mud' : 'dirt'; return rain ? 'mud' : 'grass'; },
      roadAt: T ? (x, z) => T.roadAt(x, z) : null,
      vehicles: (G.snap?.vehicles || []).filter(v => v.id !== mine).map(v => ({ ...v, pos: v.pos.slice() })),
      trailers: Object.fromEntries((G.snap?.trailers || []).map(t => [t.id, { ...t, pos: t.pos.slice() }])),
      bodies,
    };
  }
  const copyVeh = v => ({ ...v, pos: v.pos.slice(), seats: (v.seats || []).slice(), implement: v.implement ? { ...v.implement } : null, lowered: !!v.implement?.lowered, horned: { ...(v.horned || {}) }, reversing: !!(v.reversing ?? v.rev), braking: !!(v.braking ?? v.brake) });
  function stepOwn(v, mx, mz, dt) {
    try { stepVehicle(v, { mx, mz, act: false, mode: drivingMode() }, driveEnv(v.id), dt); } catch (e) { if (G.errors++ < 3) console.warn('[larkfield] drive predict', e?.message); }
    return v;
  }
  /** a new snapshot of my vehicle: replay the unanswered moves from it; the drawn pose keeps going (the difference fades) */
  function rebaseDrive(sv) {
    const D = G.drive && G.drive.id === sv.id ? G.drive : (G.drive = { id: sv.id, prev: copyVeh(sv), cur: copyVeh(sv), off: [0, 0], offYaw: 0, acked: -1 });
    if (D.acked === G.ack && D.snapT === sv) return;
    D.acked = G.ack; D.snapT = sv;
    let r = copyVeh(sv);
    for (const e of G.pending) r = stepOwn(r, e.mx, e.mz, e.dt);
    D.off = [D.off[0] + D.cur.pos[0] - r.pos[0], D.off[1] + D.cur.pos[2] - r.pos[2]];
    D.offYaw += wrapA(D.cur.yaw - r.yaw);
    if (Math.hypot(D.off[0], D.off[1]) > 6) { D.off = [0, 0]; D.offYaw = 0; }      // a big jump (a reload): no easing
    D.prev = copyVeh(r); D.cur = r;
  }
  const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  /** the drawn pose of my vehicle: between its last two predicted steps, plus the fading correction */
  function drawnDrive(dt) {
    const D = G.drive; if (!D) return null;
    const k = Math.exp(-dt * 14); D.off[0] *= k; D.off[1] *= k; D.offYaw *= k;
    const a = Math.min(1, G.inAcc / (1 / IN_HZ));
    const pos = [D.prev.pos[0] + (D.cur.pos[0] - D.prev.pos[0]) * a + D.off[0], 0, D.prev.pos[2] + (D.cur.pos[2] - D.prev.pos[2]) * a + D.off[1]];
    pos[1] = src.heightAt(pos[0], pos[2]);
    return { pos, yaw: D.prev.yaw + wrapA(D.cur.yaw - D.prev.yaw) * a + D.offYaw, steer: D.cur.steer, speed: D.cur.speed };
  }
  function onEv(m) {
    const d = m.data || {};
    const key = String(m.key || '');
    if (m.kind === 'harvested' && key.startsWith('felled:')) { snd?.play('tree_fall'); R?.fell(d.tree, G.treeSpecies.get(d.tree) || G.ground?.trees?.(...(keyAt(d.tree) || [0, 0]), 1)?.find(t => t.key === d.tree)?.species || 'oak', d.fall || 0); }
    else if (m.kind === 'harvested' && key.startsWith('stump:')) snd?.play('split');
    else if (m.kind === 'harvested' && key.startsWith('dish:')) { snd?.play('sizzle'); const st = spot('farmhouse', 'table') || spot('farmhouse', 'stove'); const near = FIRE && dist2(G.pred, FIRE) < 4 ? [FIRE[0], src.heightAt(FIRE[0], FIRE[1]) + 0.05, FIRE[1] + 0.7] : st ? [st[0], st[1] + 0.8, st[2]] : null; R?.life?.dish(key.slice(5), near); }
    else if (m.kind === 'harvested' && key.startsWith('fruit:')) { snd?.play('harvest_pop'); const p = keyAt(d.tree); if (p && R) R.fx.pop(p[0], src.heightAt(p[0], p[1]) + 3.5, p[1], '#d8342a'); }
    else if (m.kind === 'harvested' && key.startsWith('fish:')) { snd?.play('splash_big'); R?.life?.caught(key.slice(5)); }
    else if (m.kind === 'harvested' && key.startsWith('product:')) { snd?.play('harvest_pop'); animalCall(d.animal); }
    else if (m.kind === 'harvested' && (key.startsWith('forage:') || key.startsWith('find:'))) { snd?.play('harvest_pop'); const f = (G.snap?.forage || []).find(x => x.id === d.spot); if (f && R) R.fx.pop(f.at[0], src.heightAt(f.at[0], f.at[1]) + 0.3, f.at[1], '#d8a050'); }
    else if (m.kind === 'strike') { R?.life?.strike(d.at); const dd = d.at ? Math.hypot(d.at[0] - G.pred[0], d.at[1] - G.pred[2]) : 200; setTimeout(() => snd?.play('thunder', { gain: Math.max(0.35, 1 - dd / 600) }), Math.min(2500, dd * 3)); }
    else if (m.kind === 'harvested') { snd?.play('harvest_pop'); const c = tileCentre(d.tile); if (c && R) { R.fx.pop(c[0], src.heightAt(c[0], c[1]) + 0.3, c[1]); if (key.startsWith('harvest:')) R.life?.produce(d.item || key.slice(8), [c[0], src.heightAt(c[0], c[1]) + 0.2, c[1]]); } }
    else if (m.kind === 'sold' || m.kind === 'bought') snd?.play('coin_count');
    else if (m.kind === 'mail') snd?.play('mailbox');
    // round 3: a vehicle's horn / bell (another driver's, or a townsfolk-warning one) and the thunk of a bump
    else if (m.kind === 'sound' && /^horn:/.test(key) && d.player !== G.welcome?.you) snd?.horn(/bell/.test(d.sound || '') ? 'bike' : /truck/.test(d.sound || '') ? 'truck' : 'car');
    else if (m.kind === 'sound' && /^bump:/.test(key)) snd?.play('door', { gain: 0.6 });
  }

  // ---------------------------------------------------------------- the context: a person, a shop, a thing, else the tile
  /** in a seat: what the button does (Lower / Raise an attachment while rolling, Hitch a free trailer behind you, Get out
   *  once stopped; the horn while driving with nothing else to do) */
  function vehicleContext(seat) {
    const v = seat.v, sp = Math.abs(v.speed || 0), impl = v.implement, at = [v.pos[0], v.pos[2]];
    const iname = impl ? (data.implements?.[impl.kind]?.name || 'attachment').replace(/^(the|a) /i, '').toLowerCase() : '';
    if (seat.driver && impl && (sp > 0.3 || impl.lowered)) return { kind: 'drive', op: impl.lowered ? 'raise' : 'lower', label: `${impl.lowered ? 'Raise' : 'Lower'} the ${iname}`, at, d: 0 };
    if (seat.driver && sp < 0.5 && !v.trailer && data.vehicles?.[v.kind]?.hitch) {
      const h = data.vehicles[v.kind].hitch, c = Math.cos(v.yaw), sn = Math.sin(v.yaw), hp = [v.pos[0] + h[0] * c + h[2] * sn, v.pos[2] - h[0] * sn + h[2] * c];
      const t = R?.vehicles?.trailersNear(hp, 4)[0];
      if (t) return { kind: 'drive', op: 'hitch', label: 'Hitch the trailer', at, d: 0 };
    }
    if (sp < 0.5 || !seat.driver) return { kind: 'drive', op: 'exit', label: 'Get out', ok: sp < (seat.driver ? 0.5 : 2), at, d: 0 };
    return { kind: 'drive', op: 'horn', label: 'Horn', at, d: 0 };
  }
  function contextAt(pos) {
    const seat = mySeat();
    if (seat) return vehicleContext(seat);
    let best = null;
    const consider = (o, d, r) => { if (d <= r && (!best || d < best.d)) best = { ...o, d }; };
    // a vehicle within reach of its body: Get in (the driver's seat first, else the nearest free one)
    for (const v of R?.vehicles?.near([pos[0], pos[2]], REACH_VEHICLE) || []) {
      const free = (v.seats || []).some(x => x == null);
      consider({ kind: 'vehicle', id: v.id, label: free ? (v.kind === 'bicycle' ? 'Get on' : 'Get in') : 'Every seat is taken', ok: free, at: [v.pos[0], v.pos[2]] }, v.d, REACH_VEHICLE);
    }
    for (const p of G.snap?.people || []) {
      if (p.talkable === false) continue;
      const at = G.folk.get(p.id)?.pos || p.pos;
      // at their spot, or at the door of a building nobody walks into yet (meetPoints: the sim's talk check is the same)
      const d = Math.min(...meetPoints(P, at).map(q => Math.hypot(q[0] - pos[0], q[1] - pos[2])));
      consider({ kind: 'person', id: p.id, label: `Talk to ${personName(p.id).split(' ')[0]}`, at: xz(at) }, d, REACH_PERSON);
    }
    // a shop keeper standing at their own door (Hugo at the yard gate) does not hide the shop: the shop window greets you
    // with them anyway, so the door wins over talking to its keeper
    const keeper = best?.kind === 'person' ? best.id : null;
    for (const t of THINGS) { const d = dist2(pos, t.at), r = t.r || REACH_THING; if (keeper && best?.kind === 'person' && t.kind === 'shop' && d <= r && data.shops?.[t.id]?.keeper === keeper) best = null; consider(thingLabel(t), d, r); }
    if (best) return best;
    return lifeContext(pos);
  }
  /** the fixed things whose label depends on the day: the woodpile (logs in the bag?), the stove (evening: light it) */
  function thingLabel(t) {
    const me = G.snap?.me;
    if (t.kind === 'woodpile') {
      const log = (me?.bag || []).find(b => b && data.items?.[b.item]?.tags?.includes('log'));
      return log && me?.tools?.maul ? { ...t, label: 'Split a log', verb: 'split', item: log.item } : { ...t, label: 'Woodpile', verb: 'look' };
    }
    if (t.kind === 'stove') {
      const st = G.snap?.stove, wp = G.snap?.woodpile;
      if (G.clockMin >= 18 * 60 && !st?.lit && (wp?.seasoned || 0) > 0) return { ...t, label: 'Light the stove', verb: 'open' };
      return { ...t, label: 'Cook', verb: 'auto' };
    }
    return t;
  }
  const ahead = (pos, at, cone = 1.25) => { const a = Math.atan2(at[0] - pos[0], at[1] - pos[2]); let d = Math.abs(a - G.yaw) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return d < cone; };
  /** round 2 in the open: an animal, a forage glint, a building's door, a tree in front, water in front (with a rod) */
  function lifeContext(pos) {
    const me = G.snap?.me, L = R?.life, at = [pos[0], pos[2]];
    if (!me) return null;
    // an animal within reach (care is offered only near: the sim lets you care for any animal from anywhere)
    // of the animals within reach, one that still wants something today (an egg to collect, a pat) before the nearest
    const near = L?.animalsNear(at, REACH_ANIMAL) || [];
    const wants = x => { const a = (G.snap.animals || []).find(q => q.id === x.id); return a && (a.ready?.length || !a.today?.pet || (data.animals?.[a.kind]?.brush && !a.today?.brush)); };
    const an = near.find(wants) || near[0];
    if (an) {
      const a = (G.snap.animals || []).find(x => x.id === an.id);
      if (a) {
        const row = data.animals?.[a.kind] || {};
        const ready = a.ready?.length ? (row.product?.verb === 'milk' || a.kind === 'cow' || a.kind === 'goat' ? 'Milk' : a.kind === 'sheep' ? 'Shear' : 'Collect') : null;
        const label = ready ? `${ready} ${a.name || ''}`.trim() : !a.today?.pet ? `Pet ${a.name || ''}`.trim() : row.brush && !a.today?.brush ? `Brush ${a.name || ''}`.trim() : `Pet ${a.name || ''}`.trim();
        return { kind: 'animal', id: a.id, label, at: an.pos, d: an.d };
      }
    }
    // a forage glint
    let fbest = null;
    for (const f of G.snap.forage || []) { const d = Math.hypot(f.at[0] - pos[0], f.at[1] - pos[2]); if (d <= REACH_FORAGE && (!fbest || d < fbest.d)) fbest = { kind: 'forage', id: f.id, label: itemName(f.item).length <= 8 ? `Pick ${itemName(f.item).toLowerCase()}` : 'Forage', at: f.at, d }; }
    if (fbest) return fbest;
    // an animal building's door (or the silo)
    const b = L?.buildingsNear(at, REACH_DOOR)[0];
    if (b) {
      if (b.kind === 'silo') return { kind: 'silo', id: b.id, label: 'Load hay', at: b.door, d: b.d };
      const v = (G.snap.buildings || []).find(x => x.id === b.id);
      if (v && v.spaces) {
        if ((v.hopper || 0) < (v.animals || 0)) return { kind: 'building', id: b.id, label: 'Feed', at: b.door, d: b.d, verb: 'auto' };
        if (!v.water && v.animals) return { kind: 'building', id: b.id, label: 'Fill the water', at: b.door, d: b.d, verb: 'auto' };
        // in the day with the doors shut, opening them comes first (they walk out when the weather lets them)
        const fd = G.snap.farmDay, day = fd ? G.clockMin >= fd.outFrom && G.clockMin < fd.dusk : G.clockMin >= 360 && G.clockMin < 1170;
        if (!v.out && day) return { kind: 'building', id: b.id, label: 'Open the doors', at: b.door, d: b.d, verb: 'auto' };
        // animals kept in (a rain day, the night, doors shut after dusk) are cared for at the door: an egg to collect, a pat
        const inside = (G.snap.animals || []).filter(a => a.home === b.id && (a.inside || !L.animalAt(a.id)?.out));
        const ia = inside.find(a => a.ready?.length) || inside.find(a => !a.today?.pet);
        if (ia) {
          const row = data.animals?.[ia.kind] || {}, nm = ia.name || row.name || '';
          const label = ia.ready?.length ? `${row.product?.verb === 'milk' || ia.kind === 'cow' || ia.kind === 'goat' ? 'Milk' : ia.kind === 'sheep' ? 'Shear' : 'Collect'} ${nm}`.trim() : `Pet ${nm}`.trim();
          return { kind: 'animal', id: ia.id, label, at: b.door, d: b.d };
        }
        return { kind: 'building', id: b.id, label: v.out ? 'Shut the doors' : 'Open the doors', at: b.door, d: b.d, verb: 'auto' };
      }
    }
    // a tree in front (the bake's scatter and the farm's own trees: js/sim/ground.js G.trees, the sim's rows)
    if (me.tools?.axe && G.ground?.trees) {
      let tb = null;
      for (const t of G.ground.trees(pos[0], pos[2], REACH_TREE + 0.6)) {
        const d = Math.hypot(t.at[0] - pos[0], t.at[1] - pos[2]);
        if (d > REACH_TREE + 0.6 || !ahead(pos, t.at, 1.0) || (tb && d >= tb.d)) continue;
        const gone = src?.forest?.tree(t.key, {}) === null;
        if (gone) continue;
        const stump = (G.snap.forest?.stumps || []).some(x => x.key === t.key);
        const young = t.stage === 'sapling' || t.stage === 'seed';
        const wood = woodOf(data, t.species);
        if (young || !wood) continue;                               // a shrub (hydrangea, hazel…) is not timber
        // a fruit tree with fruit waiting: Pick first (B: use tree:<key> verb 'harvest'); chopping it is the next press after
        const fruit = (G.snap.forest?.fruit || []).find(x => x.key === t.key && x.n > 0);
        tb = fruit ? { kind: 'tree', id: t.key, species: t.species, label: `Pick ${itemName(fruit.item).toLowerCase()}${fruit.n > 1 && !/s$/.test(itemName(fruit.item)) ? 's' : ''}`, verb: 'harvest', at: t.at, d, fruit: true }
          : wood.row.never ? { kind: 'tree', id: t.key, label: wood.row.why || "Can't be cut", ok: false, at: t.at, d }
          : !stump && (t.stage === 'ancient' || t.species === 'ancient_oak') && me.tools.axe !== 'master' ? { kind: 'tree', id: t.key, label: 'Needs a Master axe', ok: false, at: t.at, d }
          : { kind: 'tree', id: t.key, species: t.species, label: stump ? 'Clear the stump' : 'Chop', verb: stump ? 'clear' : 'chop', at: t.at, d };
      }
      if (tb) return tb;
    }
    // water in front, with a rod: Fish
    if (me.tools?.fishing_rod && src?.terrain) {
      const T = src.terrain();
      // the sim casts along ITS facing (me.yaw), so the button offers Fish only when that way is water — past the shore,
      // where a middling cast lands (a short one onto the beach says "No water there")
      const yaw = me.yaw ?? G.yaw;
      for (const r of [3, 5, 7]) {
        const x = pos[0] + Math.sin(yaw) * r, z = pos[2] + Math.cos(yaw) * r;
        if (T.waterAt(x, z)) return { kind: 'water', label: 'Fish', at: [x, z], d: r, r: 4 };
      }
    }
    return null;
  }
  function doContext(c) {
    if (!link || !c || c.ok === false) return;
    if (c.kind === 'person') { send({ type: 'use', person: c.id, verb: 'talk' }); G.yaw = Math.atan2(c.at[0] - G.pred[0], c.at[1] - G.pred[2]); }
    else if (c.kind === 'shop') { send({ type: 'ui', op: 'open', shop: c.id, tab: 'buy' }); snd?.play('door'); }
    else if (c.kind === 'well') send({ type: 'use', thing: 'well', verb: 'refill' });
    else if (c.kind === 'woodpile') { if (c.verb === 'split') { send({ type: 'use', thing: 'woodpile', verb: 'split', item: c.item }); snd?.play('split'); } else ui.open('woodpile'); }
    else if (c.kind === 'stove') send({ type: 'use', thing: 'stove', verb: c.verb || 'auto' });
    else if (c.kind === 'campfire') send({ type: 'use', thing: 'campfire', verb: 'auto' });
    else if (c.kind === 'tree') { send({ type: 'use', thing: 'tree:' + c.id, verb: c.verb }); G.yaw = Math.atan2(c.at[0] - G.pred[0], c.at[1] - G.pred[2]); if (!c.fruit) snd?.play('chop'); G.treeSpecies.set(c.id, c.species); }
    else if (c.kind === 'water') { send({ type: 'use', thing: 'water', verb: 'cast' }); G.castAt = performance.now(); }
    else if (c.kind === 'forage') send({ type: 'use', thing: 'forage:' + c.id, verb: 'forage' });
    else if (c.kind === 'animal') { send({ type: 'use', thing: 'animal:' + c.id, verb: 'auto' }); G.yaw = Math.atan2(c.at[0] - G.pred[0], c.at[1] - G.pred[2]); animalCall(c.id); }
    else if (c.kind === 'building') send({ type: 'use', thing: 'building:' + c.id, verb: c.verb || 'auto' });
    else if (c.kind === 'silo') send({ type: 'use', thing: 'silo', verb: 'load' });
    else if (c.kind === 'vehicle') { send({ type: 'drive', op: 'enter', vehicle: c.id }); snd?.play('door'); G.goTo = null; G.goAct = null; }
    else if (c.kind === 'drive') { send({ type: 'drive', op: c.op }); if (c.op === 'horn') snd?.horn(VOICE_OF[mySeat()?.v.kind] === 'bike' ? 'bike' : VOICE_OF[mySeat()?.v.kind] === 'truck' ? 'truck' : 'car'); else if (c.op === 'exit') snd?.play('door'); }
    else send({ type: 'use', thing: c.kind, verb: 'open' });
  }
  const send = m => { G.sent.push(m.type === 'use' ? `${m.type}:${m.person || m.thing || 'tile'}` : `${m.type}:${m.op}`); if (G.sent.length > 40) G.sent.shift(); link?.send(m); };

  // ---------------------------------------------------------------- resume points (every save.resumeEverySec, and when the tab hides)
  const resumeNow = () => { if (G.screen === 'play' && link && !G.saveHeld) link.saveNow(); };
  document.addEventListener('visibilitychange', () => {
    if (G.screen !== 'play' || !link) return;
    if (document.hidden) { resumeNow(); link.send({ type: 'ui', op: 'settings', value: { hidden: true } }); }
    else link.send({ type: 'ui', op: 'settings', value: { hidden: false } });
  });
  addEventListener('pagehide', resumeNow);
  // a phone starts on touch (no key has been pressed): the HUD shows the stick and the context button from the first frame
  const coarse = matchMedia('(pointer: coarse)').matches;
  addEventListener('keydown', () => { G.keyUsed = true; });
  const deviceOf = f => (f.device === 'mouse' ? 'keys' : f.device === 'keys' && coarse && !G.keyUsed ? 'touch' : f.device);
  const wakeSound = () => snd?.wake();
  addEventListener('pointerdown', wakeSound); addEventListener('keydown', wakeSound);

  // ---------------------------------------------------------------- the frame
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    G.t += dt; G.fps = G.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    try {
      if (G.screen === 'play') playFrame(dt, now);
      else frontFrame(dt, now);
    } catch (e) { if (G.errors++ < 3) console.error('[larkfield] frame', e); }
  }

  /** Title / creator / loading: the valley at dawn, the camera drifting along the farm lane; the creator's farmer. */
  function frontFrame(dt, now) {
    const f = I.poll(dt);
    ui.input({ device: deviceOf(f), stick: f.stick });
    ui.frame(now);
    if (!R) return;
    const sp = src.spawn, creator = ui.front === 'creator' && G.stage?.isConnected;
    let focus, people = [];
    const lk = JSON.stringify(G.look);
    if (lk !== G.lookKey) { G.lookKey = lk; G.lookDrop = 2; }      // a new look: drop the body for a frame, it rebuilds
    if (G.screen === 'arriving') {
      focus = { pos: G.pred, vel: [0, 0, 0] };
      people = [meView(0)];
    } else {
      // the farmyard from a little further out: the farmhouse, the barn, the lane, the field
      const door = spot('farmhouse', 'door') || [sp[0], 0, sp[1]], k = G.t;
      focus = { pos: [door[0] + 4 + Math.sin(k * 0.03) * 12, 0, door[2] + 2 + Math.cos(k * 0.025) * 5], vel: [Math.cos(k * 0.03) * 0.36, 0, -Math.sin(k * 0.025) * 0.12] };
      focus.pos[1] = src.heightAt(focus.pos[0], focus.pos[2]);
      if (creator) { const at = [sp[0], 0, sp[1]]; at[1] = src.heightAt(at[0], at[2]); people = [{ id: 'me', me: true, look: G.look, pos: at, yaw: 0.35, speed: 0 }]; }
    }
    if (G.lookDrop > 0) { G.lookDrop--; people = people.filter(p => p.id !== 'me' || G.screen === 'arriving'); }
    R.frame(dt, { focus, clock: { minute: G.screen === 'arriving' ? G.clockMin : 400, season: 'spring', day: 1 }, people, act: null });
    if (creator) {
      const r = G.stage.getBoundingClientRect();
      const acts = G.stage.querySelector('.lf-cre-stage-acts')?.getBoundingClientRect();
      const rect = { x: r.x, y: r.y, w: r.width, h: Math.max(40, r.height - (acts ? 0 : 0)) };
      G.stageDrawn = R.drawPortrait('me', rect, G.close ? undefined : CREATOR_WHOLE);
    }
  }
  const meView = speed => ({ id: 'me', me: true, look: G.look, pos: G.pred, yaw: G.yaw, speed });

  function playFrame(dt, now) {
    const f = I.poll(dt);
    G.lastInput = f;
    ui.input({ device: deviceOf(f), stick: f.stick });
    const me = G.snap?.me;
    const seat = mySeat(); G.seat = seat;
    // ---- actions fired this frame
    for (const id of f.actions) {
      if ((id === 'horn' || (id === 'cancel' && f.device === 'pad')) && seat?.driver && !ui.windowsOpen()) { send({ type: 'drive', op: 'horn' }); snd?.horn(VOICE_OF[seat.v.kind] || 'car'); continue; }
      if (id === 'zoom_in') R.zoomStep(-1);
      else if (id === 'zoom_out') R.zoomStep(1);
      else if (id === 'backpack') ui.open('backpack');
      else if (id === 'journal') ui.open('journal', { tab: 'today' });
      else if (id === 'map' || id === 'people' || id === 'skills') { if (!ui.windowsOpen()) ui.open(id); }
      else if (id === 'menu') { if (!ui.windowsOpen() && now - G.winClosedAt > 250) ui.open('menu'); }
      else if (id === 'tool_prev' || id === 'tool_next' || id.startsWith('slot_')) {
        const cur = me?.held?.slot ?? me?.hotbar ?? 0;
        const slot = id.startsWith('slot_') ? +id.slice(5) - 1 : (cur + (id === 'tool_next' ? 1 : 9)) % 10;
        link?.send({ type: 'ui', op: 'settings', value: { hotbar: slot } }); ui.hud.hotbarPeek();
      }
    }
    // ---- where to go: keys / stick, else a tap's target
    let [mx, mz] = f.move;
    if (f.walk && (mx || mz)) { const k = Math.min(1, T('move.walk', 2.2) / T('move.jog', 5)) / Math.max(0.01, Math.hypot(mx, mz)); mx *= Math.min(1, k); mz *= Math.min(1, k); }
    if (f.tap && f.tap.button === 'left' && !seat) {
      const g = R.groundAt(f.tap.x, f.tap.y);
      if (g) { G.goTo = g; const c = contextAt(g); G.goAct = c && dist2(g, c.at) < 2 ? c : null; }
    }
    if (mx || mz) { G.goTo = null; G.goAct = null; }
    else if (G.goTo) {
      const dx = G.goTo[0] - G.pred[0], dz = G.goTo[2] - G.pred[2], d = Math.hypot(dx, dz);
      const near = G.goAct ? dist2(G.pred, G.goAct.at) < (G.goAct.r || REACH_THING) * 0.8 : d < 0.4;
      if (near) { if (G.goAct) doContext(G.goAct); G.goTo = null; G.goAct = null; } else { mx = dx / d; mz = dz / d; }
    }
    // ---- predict the farmer (the sim moves the same way; its answer eases the guess back)
    // the sim's own step: move.jog × energy.tiredWalk (js/sim/energy.js walkMul) × the stick, through js/sim/body.js on
    // the same walk (js/sim/world.js step does exactly this), so a wall stops the guess where it stops the sim
    const speed = T('move.jog', 5) * walkMul(me || { energy: 1 }, data);
    let drawnV = null;
    if (seat) {
      // ---- in a seat: the farmer rides; the driver's vehicle is predicted (stepped when each `in` is sent, below)
      G.goTo = null; G.goAct = null;
      if (seat.driver && !G.drive) rebaseDrive(seat.v);
      drawnV = seat.driver ? drawnDrive(dt) : R.vehicles?.drawnOf(seat.v.id) || { pos: [seat.v.pos[0], src.heightAt(seat.v.pos[0], seat.v.pos[2]), seat.v.pos[2]], yaw: seat.v.yaw };
      const sp = data.vehicles?.[seat.v.kind]?.seatPoints?.[seat.seat] || [0, 1, 0], c = Math.cos(drawnV.yaw), sn = Math.sin(drawnV.yaw);
      const was = G.pred;
      G.pred = [drawnV.pos[0] + sp[0] * c + sp[2] * sn, drawnV.pos[1] + sp[1] - SIT_HIP, drawnV.pos[2] - sp[0] * sn + sp[2] * c];
      G.yaw = drawnV.yaw; G.vel = [(G.pred[0] - was[0]) / Math.max(dt, 1e-3), 0, (G.pred[2] - was[2]) / Math.max(dt, 1e-3)];
      G.focusV = { pos: drawnV.pos, vel: [Math.sin(drawnV.yaw) * (drawnV.speed ?? seat.v.speed ?? 0), 0, Math.cos(drawnV.yaw) * (drawnV.speed ?? seat.v.speed ?? 0)] };
    } else { G.drive = null; G.focusV = null; }
    if (!seat) {
    const move = (p, ix, iz, d) => (Math.hypot(ix, iz) <= 0.05 ? p : G.ground ? G.ground.step(p, ix, iz, speed, d).pos : stepBody(null, p, ix, iz, speed, d).pos);   // stepBody applies the stick once
    const mag = Math.hypot(mx, mz);
    // a guess standing inside a wall would walk free (stepBody lets a body stuck inside something out) and drift through
    // the house: put it back where the sim has him first
    if (G.ground && G.simPos && !G.ground.fits(G.pred[0], G.pred[2]) && G.ground.fits(G.simPos[0], G.simPos[2])) G.pred = G.simPos.slice();
    const was = G.pred, np = move(G.pred, mx, mz, dt);
    const step = [np[0] - was[0], np[2] - was[2]];
    G.pred = [np[0], was[1], np[2]];
    if (mag > 0.05) G.yaw = Math.atan2(mx, mz);
    if (G.simPos) {
      // where the sim will have him once it has the moves it has not answered yet: replayed through the same step
      const tp = G.pending.reduce((p, e) => move(p, e.mx, e.mz, e.dt), G.simPos);
      const tx = tp[0], tz = tp[2], k = Math.min(1, dt * 6);
      if (Math.hypot(tx - G.pred[0], tz - G.pred[2]) > 5) { G.pred[0] = tx; G.pred[2] = tz; }
      else {
        const nx = G.pred[0] + (tx - G.pred[0]) * k, nz = G.pred[2] + (tz - G.pred[2]) * k;
        // easing in a straight line can cut a door frame or a wall corner: then take the sim's answer as it is, so the
        // guess never stands inside a wall (where the step would let him walk free, through it)
        if (!G.ground || G.ground.fits(nx, nz)) { G.pred[0] = nx; G.pred[2] = nz; } else { G.pred[0] = tx; G.pred[2] = tz; }
      }
    }
    G.pred[1] = src.heightAt(G.pred[0], G.pred[2]);
    G.vel = [step[0] / Math.max(dt, 1e-3), 0, step[1] / Math.max(dt, 1e-3)];
    }
    // ---- the context: a person / shop / thing in reach wins over the farm tile
    const fishing = ['aim', 'wait', 'bite', 'reel'].includes(G.snap?.fishing?.phase) || performance.now() - G.castAt < 400;
    const ctx = ui.windowsOpen() || fishing ? null : contextAt(G.pred);
    G.ctx = ctx;
    if (ctx && ui.state.v.me) ui.state.v.me = { ...ui.state.v.me, act: { verb: ctx.kind, label: ctx.label, ok: ctx.ok !== false } };
    else if (fishing && ui.state.v.me) { const ph = G.snap?.fishing?.phase; ui.state.v.me = { ...ui.state.v.me, act: { verb: 'fish', label: { aim: 'Cast', wait: 'Wait for a bite', bite: 'Hook it', reel: 'Reel' }[ph] || 'Fish', ok: true } }; }
    let actDown = f.act.down;
    if (ctx) { if (f.act.pressed) doContext(ctx); actDown = false; }
    else if (fishing) { /* the held button is the cast's power, the bite's tap and the reel (the sim's in.act) */ }
    else if (f.act.pressed && me?.act?.ok) {
      const c = tileCentre(me.act.tile);
      if (c) {
        const y = src.heightAt(c[0], c[1]);
        if (me.act.verb === 'till' || me.act.verb === 'plant' || me.act.verb === 'clear') { R.fx.soil(c[0], y, c[1]); snd?.play('hoe'); }
        else if (me.act.verb === 'water') { R.fx.water([G.pred[0], G.pred[1] + 0.9, G.pred[2]], [c[0], y, c[1]]); snd?.play('water'); }
      }
    }
    // ---- `in` at 30 Hz (the sim takes the newest each tick)
    G.inAcc += dt;
    if (G.inAcc >= 1 / IN_HZ) {
      const slot = G.inAcc; G.inAcc = 0;
      const live = I.state.ctx === 'play';
      // the stick inside its circle, rounded TOWARD zero (rounding up could leave it a hair outside; the sim refuses those)
      const l = Math.hypot(mx, mz), k = live && l > 1 ? 1 / l : live ? 1 : 0, q = v => Math.trunc(v * k * 1000) / 1000;
      const m = { type: 'in', seq: ++G.seq, mx: q(mx), mz: q(mz), act: !!(live && actDown), held: live && !!f.act.row };
      link?.send(m);
      const sl = Math.hypot(m.mx, m.mz);
      G.pending.push({ seq: m.seq, mx: sl > 0.05 ? m.mx : 0, mz: sl > 0.05 ? m.mz : 0, dt: slot });
      if (seat?.driver && G.drive) { G.drive.prev = copyVeh(G.drive.cur); G.drive.cur = stepOwn(G.drive.cur, sl > 0.05 ? m.mx : 0, sl > 0.05 ? m.mz : 0, slot); }
      if (G.pending.length > 90) G.pending.shift();
    }
    // ---- the clock runs smoothly between snapshots (paused while the sim says so)
    const c = G.snap?.clock;
    if (c && !c.paused) G.clockMin = Math.min(c.minute + 1, G.clockMin + dt * 60 / secondsPerGameHour(data, ui.settings.dayLength));
    // ---- the building you are in opens by cutaway (the farmhouse, a shop); the farmhouse windows are lit at night
    const inHouse = seat ? null : houseAt(G.pred);
    const inside = !!inHouse;
    if ((inHouse?.cutTag ?? 0) !== (G.inside || 0)) { G.inside = inHouse?.cutTag ?? 0; R.cutaway(G.inside); snd?.play('door'); }
    if (G.home && !G.litDone) { R.litHouse(G.home.cutTag); G.litDone = true; }
    // ---- townsfolk at their drawn spots (eased onto the sim's, so nobody teleports)
    const folk = [];
    const seen = new Set();
    for (const p of G.snap?.people || []) {
      if (p.activity === 'sleep') continue;
      seen.add(p.id);
      let d = G.folk.get(p.id);
      if (!d) { d = { pos: [p.pos[0], 0, p.pos[2]], speed: 0 }; G.folk.set(p.id, d); }
      const ox = d.pos[0], oz = d.pos[2], k = Math.min(1, dt * 5);
      if (Math.hypot(p.pos[0] - ox, p.pos[2] - oz) > 8) { d.pos[0] = p.pos[0]; d.pos[2] = p.pos[2]; } else { d.pos[0] += (p.pos[0] - ox) * k; d.pos[2] += (p.pos[2] - oz) * k; }
      d.pos[1] = src.heightAt(d.pos[0], d.pos[2]);
      d.speed = d.speed * 0.8 + (Math.hypot(d.pos[0] - ox, d.pos[2] - oz) / Math.max(dt, 1e-3)) * 0.2;
      const talking = G.portrait?.person === p.id;
      const yaw = talking ? Math.atan2(G.pred[0] - d.pos[0], G.pred[2] - d.pos[2]) : (p.yaw ?? 0);
      folk.push({ id: p.id, look: data.people?.[p.id]?.look, pos: d.pos, yaw, speed: d.speed, clip: talking ? 'talk' : (p.activity === 'sit' ? 'sit' : undefined) });
    }
    for (const id of [...G.folk.keys()]) if (!seen.has(id)) G.folk.delete(id);
    // ---- draw (after everything moved)
    const tile = !ctx && !fishing && me?.act && me.act.verb !== 'none' ? tileCentre(me.act.tile) : null;
    const act = tile ? { centre: tile, ok: me.act.ok !== false, row: f.act.row ? [] : undefined } : null;
    const meNow = seat ? { ...meView(0), clip: 'sit', hidden: CLOSED.has(seat.v.kind) || (seat.v.kind === 'tractor' && seat.v.cab) } : meView(Math.hypot(G.vel[0], G.vel[2]));
    R.frame(dt, { focus: G.focusV || { pos: G.pred, vel: G.vel }, driving: !!seat, drawnVehicles: seat?.driver && drawnV ? { [seat.v.id]: drawnV } : {}, clock: { minute: G.clockMin, season: c?.season || 'spring', day: c?.day || 1 }, act, snap: G.snap, people: [meNow, ...folk] });
    engineSounds(seat);
    // the fishing meter by the bobber (the farmer's head while aiming), every frame
    if (G.snap?.fishing?.phase) {
      const b = R.life?.bobber();
      const p = b && G.snap.fishing.phase !== 'aim' ? R.screenOf(b) : R.screenOf([G.pred[0], G.pred[1] + 2.3, G.pred[2]]);
      ui.fish?.place(p[0], p[1] - (b && G.snap.fishing.phase !== 'aim' ? 46 : 0));   // just above the bobber, which stays in sight
    }
    lifeSounds(dt);
    if (G.portrait) G.portraitDrawn = R.drawPortrait(G.portrait.person, G.portrait.rect);
    for (const [where, pn] of G.panels) {
      if (!pn.el.isConnected) { G.panels.delete(where); if (pn.person && ![...G.panels.values()].some(q => q.person === pn.person)) R.people.unpin(pn.person); continue; }
      pn.drawn = pn.animal ? R.copyAnimal(pn.animal, pn.el) : R.copyPortrait(pn.person, pn.el);
    }
    stillPortraits();
    // the desktop "E Water" label by the tile marker
    const mk = fishing ? null : tile ? R.screenOf([tile[0], src.heightAt(tile[0], tile[1]) + 0.6, tile[1]]) : ctx ? R.screenOf([G.pred[0], G.pred[1] + 2.2, G.pred[2]]) : null;
    ui.hud.marker(mk?.[0] ?? 0, mk?.[1] ?? 0, !!mk && !ui.windowsOpen());
    ui.frame(now);
    // ---- sound: footfalls by the ground underfoot, beds by the hour and the weather
    if (snd) {
      G.stride += Math.hypot(G.vel[0], G.vel[2]) * dt;
      if (G.stride > (f.walk ? 0.62 : 0.9)) { G.stride = 0; if (!seat) snd.step(inside ? 'wood' : surfaceUnder(G.pred)); }
      const sk = R.sky.state, cond = R.weather.wx?.state?.conditions || {};
      snd.beds({ day: 1 - (sk?.night ?? 0), night: sk?.night ?? 0, rain: cond.rain || 0, storm: (cond.lightning || 0) > 0.3 ? cond.rain || 0 : 0, wind: cond.wind || 0, indoors: inside }, dt);
    }
    // ---- a resume point every save.resumeEverySec of play
    G.resumeT += dt;
    if (G.resumeT >= store.resumeEvery()) { G.resumeT = 0; resumeNow(); }
  }
  /** every driven vehicle near: an engine voice whose pitch follows its speed (yours always, the 3 nearest) */
  function engineSounds(seat) {
    if (!snd?.engines) return;
    const list = [];
    for (const v of G.snap?.vehicles || []) {
      if (v.seats?.[0] == null || v.kind === 'bicycle' || v.kind === 'horse') continue;
      const top = data.vehicles?.[v.kind]?.speed || 15, mine = seat?.v.id === v.id;
      const sp = Math.abs(mine && G.drive ? G.drive.cur.speed : v.speed || 0), stick = mine ? Math.min(1, Math.hypot(G.lastInput?.move?.[0] || 0, G.lastInput?.move?.[1] || 0)) : Math.min(1, sp / top * 1.4);
      list.push({ id: v.id, voice: VOICE_OF[v.kind] || 'car', rpm: Math.min(1, sp / top), load: Math.max(0.15, stick), d: Math.hypot(v.pos[0] - G.pred[0], v.pos[2] - G.pred[2]), mine });
    }
    snd.engines(list);
  }
  function surfaceUnder(p) {
    const s = src.surfaceAt(p[0], p[2]) || [0, 0, 0, 0];   // null = plain grass
    if (s[1] > 0.5 || s[2] > 0.5) return 'gravel';
    const f = R.farm?.at?.(p[0], p[2]);
    return s[0] > 0.5 || f?.g === 1 ? 'dirt' : 'grass';
  }

  // ---------------------------------------------------------------- gameEye (game-standards §7) + test helpers
  const DEV = new URLSearchParams(location.search).get('dev') === '1';
  const seat0 = () => { const q = mySeat(); return q ? { vehicle: q.v.id, kind: q.v.kind, seat: q.seat, driver: q.driver, speed: +(q.v.speed || 0).toFixed(2), trailer: q.v.trailer || null, implement: q.v.implement || null, drawn: G.drive ? G.drive.cur.pos.map(v => +v.toFixed(2)) : null } : null; };
  window.gameEye = {
    drawsBy: () => (R ? R.drawsBy() : null),
    state() {
      const me = G.snap?.me, c = G.snap?.clock;
      return {
        screen: G.screen === 'play' ? (ui.current() || 'play') : ui.front || G.screen, play: G.screen === 'play',
        farm: G.farmName, me: me ? { name: me.name, pos: G.pred.map(v => +v.toFixed(2)), sim: me.pos, yaw: +G.yaw.toFixed(2), energy: me.energy, held: me.held, act: me.act, place: me.place, bag: (me.bag || []).filter(Boolean) } : null,
        clock: c ? { ...c, minute: Math.floor(G.clockMin) } : null, money: me?.purse ?? null, weather: G.snap?.weather?.kind || null,
        nearby: (G.snap?.people || []).map(p => ({ id: p.id, name: personName(p.id), pos: G.folk.get(p.id)?.pos?.map(v => +v.toFixed(2)) || p.pos, activity: p.activity, talkable: p.talkable, d: +dist2(G.pred, p.pos).toFixed(1) })).sort((a, b) => a.d - b.d),
        context: G.ctx ? { kind: G.ctx.kind, id: G.ctx.id || null, label: G.ctx.label } : (me?.act ? { kind: 'tile', label: me.act.label, ok: me.act.ok, why: me.act.why } : null),
        talk: G.portrait ? { person: G.portrait.person, rect: G.portrait.rect, drawn: !!G.portraitDrawn } : null,
        panels: [...G.panels].map(([where, p]) => ({ where, person: p.person, drawn: !!p.drawn })),
        stage: G.stage?.isConnected ? { drawn: !!G.stageDrawn } : null,
        windows: ui.windowsOpen(), inside: G.inside || 0, device: G.lastInput?.device || null, fps: Math.round(G.fps), render: R ? R.stats() : null,
        screenOfMe: R && G.screen === 'play' ? R.screenOf(G.pred) : null, sent: G.sent.slice(-12), recv: G.recv.slice(-12),
        fishing: G.snap?.fishing ? { phase: G.snap.fishing.phase, result: G.snap.fishing.result || null, fish: G.snap.fishing.fish || null } : null,
        life: R?.life ? R.life.stats : null, seat: seat0() , vehicles: R?.vehicles?.list || [], projects: R?.projects?.stats || null, birds: R?.birds?.stats || null, stills: [...G.stills.values()].map(x => ({ person: x.person, animal: x.animal, done: x.done })),
      };
    },
    things: () => THINGS.map(t => ({ kind: t.kind, id: t.id || null, at: t.at })),
    garage: () => { const b = G.snap?.garage?.bays?.[0]; return b ? { at: b.at, yaw: b.yaw } : GARAGE; },
    /** round 2 for the browser checks: the drawn buildings (doors), animals, forage, woodpile, the forest view, trees near */
    life: () => ({ buildings: R?.life?.buildings || [], animals: (G.snap?.animals || []).map(a => ({ ...a, at: R?.life?.animalAt(a.id)?.pos || null })), forage: G.snap?.forage || [], woodpile: G.snap?.woodpile || null, stove: G.snap?.stove || null, forest: G.snap?.forest || null, fire: FIRE }),
    trees: (x, z, r = 6) => G.ground?.trees?.(x, z, r) || [],
    waterAt: (x, z) => src?.terrain?.().waterAt(x, z) || null,
    tiles: () => ui.state.v.tiles,
    tileAt: (x, z) => R?.farm?.at?.(x, z) || null,
    saveNow: () => new Promise(ok => { const prev = G.onResume; G.onResume = () => { G.onResume = prev || null; ok(true); }; resumeNow(); }),
    farms: () => store.list(),
    load: id => store.load(id),
    /** A test's edited copy becomes the newest resume point; this tab stops saving so it is not written over. */
    putSave: save => { G.saveHeld = true; return store.write(save, 'resume'); },
    /** testers' hooks, only with ?dev=1 in the address (README "Dev hooks"): js/sim/world.js dev — force a day's weather,
     *  set the clock, where everyone is, walking waypoints round walls / fences / trees → a promise of the answer */
    dev: msg => (DEV && link ? link.dev(msg) : Promise.resolve({ ok: false, why: 'add ?dev=1 to the address' })),
    /** dev only: send one message up as the game would (a `drive` op the screens will offer in round 4: fit an attachment) */
    send: m => (DEV && link ? (send(m), true) : false),
    ui, get R() { return R; }, G,
  };
  window.larkfield = { ...(window.larkfield || {}), screen: () => window.gameEye.state().screen, ui };
  return window.gameEye;
}
