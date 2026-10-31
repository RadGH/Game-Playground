// Oddhaven: the page. Loads the world and the baked cars, starts the sim in its Worker, then runs one frame loop:
// rules (mirror of the sim, Rapier) -> picture (who is drawn where) -> draw.
import * as THREE from 'three';
import RAPIER from '../../../../vendor/rapier/rapier.mjs';
import { FIRST_MAP } from '../world/first-map.js';
import { buildWorld } from '../world/build-world.js';
import { buildNetwork } from '../world/routes.js';
import { createRails } from '../world/rails.js';
import { createPaths } from '../world/pavement.js';
import { createAutopilot } from '../world/autopilot.js';
import { townFromWorld } from '../sim/world-town.js';
import { createInput } from '../../../roverlands/js/game/input.js';
import { svgPortrait } from '../../../thousandvale/js/client/ui/svg-portrait.js';
import { TIERS, chooseTier, deviceFacts } from './gfx-tier.js';
import { createWorldView } from './world-view.js';
import { bakeVehicle } from './vehicle-bake.js';
import { createTrafficView } from './traffic-view.js';
import { createRailCars } from './rail-cars.js';
import { createPeopleView } from './people-view.js';
import { createDrive, spawnSpot } from './drive.js';
import { createGod } from './god.js';
import { pick } from './picking.js';
import { ordersFor, placeName } from './orders.js';
import { createGodHud } from './god-hud.js';
import { createGallery } from './gallery.js';
import { createLooks } from './looks.js';
import { createTown } from './town-link.js';
import { createTalk } from './talk.js';
import { createBubbles } from './bubbles.js';
import { createChatter } from './chatter.js';
import { createVoice, profileFor, delivery } from './voice-api.js';
import { createSaves } from './saves.js';
import { createTouch } from './touch.js';
import { createPerf } from './perf.js';
import { createShell, loadSettings, saveSettings, SOAK_URL, BUILD, el } from './shell.js';
import { createSoak, soakAsked, sendLeftover } from './soak.js';

const line = t => { const b = document.getElementById('boot-line'); if (b) b.textContent = t; };
const breathe = () => new Promise(r => setTimeout(r, 0));
const canvas = document.getElementById('view');
const params = new URLSearchParams(location.search);
const facts = deviceFacts();
const settings = loadSettings();
const forced = params.get('tier');
let tierName = forced === 'low' || forced === 'high' ? forced : chooseTier(settings.tier, facts);

function fail(e) { console.error(e); line('Sorry, the road is closed: ' + (e?.message || e)); }

async function boot() {
  line('Warming the engine');
  await RAPIER.init();
  line('Laying the roads');
  await breathe();
  const world = buildWorld(FIRST_MAP);
  const net = buildNetwork(world);
  const vdata = await (await fetch(new URL('../../../roverlands/data/vehicles.json', import.meta.url))).json();
  const extra = await (await fetch(new URL('../../data/vehicle-extra.json', import.meta.url))).json();
  const presets = await (await fetch(new URL('../../../../avatar-2d/data/presets.json', import.meta.url))).json();
  const dataFile = async f => (await fetch(new URL(`../../data/${f}.json`, import.meta.url))).json();
  const [buildingsData, peopleData, premades] = await Promise.all([dataFile('buildings'), dataFile('people'), dataFile('premades')]);
  const defOf = id => vdata.vehicles.find(v => v.id === id);

  // ---- renderer, light, sky
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierName === 'high', powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = TIERS[tierName].shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.4, TIERS[tierName].fogFar + 30);
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 4; skyCanvas.height = 128;
  { const x = skyCanvas.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#5f9ccf'); g.addColorStop(0.62, '#a8cfe6'); g.addColorStop(1, '#dbe9ee'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); }
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
  scene.fog = new THREE.Fog('#cfe2ea', TIERS[tierName].fogNear, TIERS[tierName].fogFar);
  scene.add(new THREE.HemisphereLight('#e6f1ff', '#6b6a50', 1.5));
  const sun = new THREE.DirectionalLight('#fff1da', 2.3), sunDir = new THREE.Vector3(0.5, 0.8, 0.32).normalize();
  sun.castShadow = TIERS[tierName].shadows; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const enhance = m => { if (m.metalness > 0.2) { m.metalness *= 0.25; m.roughness = Math.min(1, m.roughness + 0.2); } return m; };

  // ---- what stands on the map
  line('Building two towns');
  await breathe();
  const worldView = createWorldView({ THREE, scene, world, tier: tierName });
  line('Washing the cars');
  await breathe();
  const types = new Map(), extras = new Map(extra.vehicles.map(v => [v.id, v]));
  const usedTypes = new Set([...peopleData.cars, peopleData.taxiModel, extra.player]);
  for (const v of extra.vehicles) { if (!usedTypes.has(v.id)) continue; types.set(v.id, await bakeVehicle(THREE, defOf(v.id), v)); await breathe(); }
  const vdefs = new Map([...usedTypes].map(id => [id, defOf(id)]));
  const looks = createLooks({ presets, premades });
  const town = createTown({ onEvent: e => game.simEvent(e), onError: e => console.error('[oddhaven sim]', e) });
  const townData = townFromWorld(world, buildingsData), rails = createRails(net), paths = createPaths(world);
  const cars = createRailCars({ rails, routes: id => town.mirror.routes.get(id), types });
  town.onSnap(snap => { if (snap) cars.apply(snap); else cars.reset(); });
  const traffic = cars;
  const trafficView = createTrafficView({ THREE, scene, traffic, types, extras });
  const people = createPeopleView({ THREE, scene, world, town, looks, paths, cars, carTypes: types, vdefs });
  line('Finding the keys');
  const playerDef = defOf(extra.player), restLift = types.get(extra.player).lift;
  const drive = await createDrive({ THREE, RAPIER, scene, camera, world, def: playerDef, net, enhance, restLift });
  const projected = new THREE.Vector3();
  const project = (x, y, z, out = {}) => { projected.set(x, y, z).project(camera); if (projected.z > 1 || Math.abs(projected.x) > 1.2 || Math.abs(projected.y) > 1.2) return null; out.x = (projected.x + 1) / 2 * innerWidth; out.y = (1 - projected.y) / 2 * innerHeight; return out; };
  const bubbleLayer = document.createElement('div'); document.body.append(bubbleLayer);
  const bubbles = createBubbles({ parent: bubbleLayer, project });
  const voice = createVoice({ volume: settings.sound });
  let talk = null;
  const chatter = createChatter({ town, people, talk: () => talk, bubbles, voice, voiceOn: () => settings.voices !== 'off' && settings.sound > 0, profileFor, delivery });
  const groundY = (x, z) => world.heightAt(x, z);
  const god = createGod({ THREE, camera, canvas, groundY, onTap: (x, y) => game.tap(x, y) });
  const portraits = new Map();
  const portraitOf = p => { let u = portraits.get(p.look); if (!u) portraits.set(p.look, u = svgPortrait(looks.avatarFor(p))); return u; };
  const premadePortrait = (h, m) => { const k = `${h.id}:${m}`; let u = portraits.get(k); if (!u) portraits.set(k, u = svgPortrait(looks.premadeAvatar(h, m))); return u; };
  const GOD_HEIGHT = 0.38, things = world.buildings.map(b => ({ ...b, h: b.h * GOD_HEIGHT }));
  const parks = world.blocks.filter(b => b.style === 'park');
  const saves = createSaves({ canRestore: () => game.screen === 'title' });

  // ---- input, sound, shell
  let sounds = null;
  const unlockSound = async () => {
    if (sounds || settings.sound === 0) return;
    try { const { createSounds } = await import('../../../roverlands/js/client/sounds.js'); sounds = await createSounds({ volume: settings.sound }); await sounds.unlock(); } catch (e) { console.warn('[oddhaven] sound', e); }
  };
  const touch = createTouch({ onView: () => game.toggleView(), onHorn: () => sounds?.play('horn') });
  document.body.append(touch.el);
  const input = createInput(canvas, { touch: () => touch.state(), settings: () => ({}) });
  input.wantLock = false;
  const perf = createPerf(renderer);
  const game = {
    settings, get tier() { return tierName; }, get view() { return drive.view; }, driving: false, screen: 'title', household: null, selected: -1, speed: 1, pending: null,
    modalChanged() {},
    /** A new life: pick a household, the town starts at 06:00 on day one. */
    async begin(h) {
      unlockSound();
      await startTown({ seed: (Math.random() * 1e9) | 0 });
      enterGod(town.roster.households.find(x => x.premade === h.id) ?? town.roster.households[0]);
      game.saveNow();
    },
    async resume() {
      unlockSound();
      const meta = saves.meta();
      await startTown({ save: saves.bytes(), awayMs: Math.max(0, Date.now() - (meta.at || Date.now())) });
      enterGod(town.roster.households[meta.household] ?? town.roster.households[0]);
      const days = town.caughtUp / town.roster.clock.ticksPerDay;
      if (days > 0.04) shell.toast(`The town carried on without you: ${days >= 1 ? `${days.toFixed(1)} days` : `${Math.round(days * 24)} hours`}.`);
    },
    start() { unlockSound(); worldView.setBuildingHeight(1); game.screen = 'drive'; game.driving = true; input.inGame = true; shell.screen('drive'); hud.show(false); touch.show(wantsTouch()); god.active = false; if (!town.roster) startTown({ seed: 1 }); },
    toDrive() { if (!town.roster) return; game.deselect(); const c = god.target; drive.teleportToRoad(c.x, c.z); drive.setView('chase'); game.start(); },
    toGod() { worldView.setBuildingHeight(GOD_HEIGHT); game.driving = false; game.screen = 'god'; touch.show(false); shell.screen('god'); hud.show(true); camera.up.set(0, 1, 0); const p = drive.pos; god.goTo(p.x, p.z); clearParked(); },
    toTitle() { game.saveNow(); shell.closeAll(); game.driving = false; game.screen = 'title'; input.inGame = false; touch.show(false); hud.show(false); god.active = false; game.deselect(); bubbles.clear(); shell.screen('title'); refreshTitle(); },
    toggleView() { drive.setView(drive.view === 'top' ? 'chase' : 'top'); shell.toast(drive.view === 'top' ? 'Top-down. Up is north.' : 'Behind the car'); },
    rescue() { drive.rescue(); },
    setVolume(v) { sounds?.setVolume?.(v); voice.setVolume(v); if (v > 0) unlockSound(); },
    setTierSetting(v) { applyTier(chooseTier(v, facts)); },
    capture() { try { renderer.render(scene, camera); const c = document.createElement('canvas'), k = Math.min(1, 480 / canvas.width); c.width = canvas.width * k; c.height = canvas.height * k; c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6); } catch { return null; } },
    perfReport: () => perf.report(),
    state: () => state(),
    setSpeed(x) { game.speed = x; town.setSpeed(x); hud.speed(x); },
    /** Select someone. `go` also brings the camera to them. */
    select(id, go = false) {
      game.selected = id; people.selected = id; game.info = null; game.following = false; god.follow = null; hud.following(false);
      for (const b of document.querySelectorAll('.od-fam')) b.classList.toggle('on', Number(b.dataset.id) === id);
      if (id >= 0) {
        voice.unlock();
        chatterHello(id);
        hud.person(id, town.roster.people[id], null, null, town);
        hud.hint('Tap a place or a person to give an order');
        refreshInfo();
        if (go) game.jumpTo(id);
      } else { hud.person(-1); hud.hint(''); }
    },
    deselect() { if (game.selected >= 0) game.select(-1); },
    async jumpTo(id) {
      const q = people.spots.get(id);
      if (q && !q.hidden) { god.goTo(q.x, q.z); return; }
      // indoors or far away: go to where the sim says they are
      const info = await town.inspect(id), at = info?.at >= 0 ? info.at : info?.trip?.to ?? town.roster.people[id].home, pl = town.roster.places[at];
      if (pl) god.goTo(pl.x, pl.z);
    },
    toggleFollow() { game.following = !game.following; hud.following(game.following); god.follow = game.following ? () => people.selectedSpot : null; if (game.following) game.jumpTo(game.selected); },
    clearOrders() { town.cmd({ kind: 'cancelOrders', who: game.selected }); setTimeout(refreshInfo, 300); },
    orderName(o) { if (o.kind === 'home') return 'Go home'; if (o.kind === 'work') return 'Go to work'; if (o.kind === 'chat') return `Chat with ${town.roster.people[o.person].name.split(' ')[0]}`; if (o.kind === 'use') return town.roster.actions[o.action]?.verb ?? o.action; return `Go to ${placeName(town.roster.places[o.place])}`; },
    tellSelf() { showOrders({ kind: 'self' }, town.roster.people[game.selected].name.split(' ')[0]); },
    tap(x, y) {
      if (document.querySelector('.modal')) return;
      const hit = tapAt(x, y);
      if (game.selected < 0) { if (hit?.kind === 'person') game.select(hit.id); return; }
      if (!hit) { game.deselect(); return; }
      if (hit.kind === 'person') {
        if (hit.id === game.selected) return game.tellSelf();
        const other = town.roster.people[hit.id];
        return showOrders({ kind: 'person', id: hit.id, name: other.name }, other.name, { label: `Look at ${other.name.split(' ')[0]} instead`, run: () => game.select(hit.id) });
      }
      const id = hit.kind === 'park' ? hit.block.id : hit.b.id;
      const places = town.roster.places.filter(p => p.building === id);
      if (places.length) showOrders({ kind: 'place', places }, placeName(places[0]));
    },
    simEvent(e) {
      if (e.kind === 'order.failed' && e.who === game.selected) { shell.toast(`${shortName(e.who)} could not do that.`); chatter.bark(e.who, 'od_refuse'); }
      else if (e.kind === 'order.done' && e.who === game.selected) refreshInfo();
      else if (e.kind === 'tow' && people.spots.get(e.who) && !people.spots.get(e.who).hidden) chatter.bark(e.who, 'od_towed');
      else if (e.kind === 'obstacle') obstacleIds.push(e.id);
    },
    async saveNow() {
      if (!town.roster || game.household == null) return false;
      const m = await town.save(Date.now());
      return saves.write(new Uint8Array(m.bytes), { household: game.household.id, premade: game.household.premade, name: game.household.title, day: town.mirror.day, minute: town.mirror.minute });
    },
  };
  const shortName = id => town.roster.people[id].name.split(' ')[0];
  async function startTown(opts) {
    cars.reset(); people.reset(); bubbles.clear();
    await town.start({ townData, ...opts });
    talk = null;
    createTalk({ seed: town.roster.people.length * 7 + (opts.seed || 1) }).then(t => { talk = t; });
    game.setSpeed(1);
  }
  function enterGod(h) {
    const homePl = town.roster.places[h.home], pre = premades.households.find(x => x.id === h.premade);
    game.household = { ...h, title: pre?.name ?? `The ${h.name} household` };
    people.household = new Set(h.members);
    hud.family(h.members, town);
    god.goTo(homePl.x, homePl.z, 26);
    worldView.setBuildingHeight(GOD_HEIGHT);
    game.screen = 'god'; game.driving = false; input.inGame = true;
    shell.screen('god'); hud.show(true); hud.speed(game.speed); touch.show(false);
  }
  const chatterHello = id => { if (voiceHeard.has(id) || !talk?.ready) return; voiceHeard.add(id); chatter.bark(id, moodBark(id)); };
  const voiceHeard = new Set();
  const moodBark = id => { const m = town.mirror.people.get(id)?.mood ?? 0.6; return m > 0.75 ? 'od_happy' : m < 0.35 ? 'od_sad' : 'od_greet'; };
  async function refreshInfo() {
    const id = game.selected; if (id < 0) return;
    const info = await town.inspect(id);
    if (id !== game.selected) return;
    game.info = info;
    hud.person(id, town.roster.people[id], info, null, town);
  }
  function tapAt(x, y) {
    const r = god.ray(x, y);
    return pick({ sx: x, sy: y, people: people.drawn(), project, ray: r, ground: god.groundUnder(x, y), buildings: things, parks, reach: Math.max(28, 44 - god.dist * 0.2) });
  }
  function showOrders(target, title, extra = null) {
    const id = game.selected, who = town.roster.people[id];
    const rows = ordersFor({ who: { ...who, id }, target, roster: town.roster, minute: town.mirror.minute });
    const list = el('div', { class: 'od-list' });
    const box = shell.modal({ title, body: [list], buttons: [...(extra ? [{ label: extra.label, quiet: true, onClick: extra.run }] : []), { label: 'Never mind', quiet: true }] });
    for (const row of rows) list.append(el('button', { class: 'od-big', type: 'button', ...(row.off ? { disabled: '' } : {}), text: row.off ? `${row.label}: ${row.off}` : row.label, on: { click: () => { box.close(); giveOrder(id, row.order); } } }));
  }
  function giveOrder(id, order) {
    if ((game.info?.orders?.length ?? 0) >= 3) { shell.toast('They already have three things to do.'); return; }
    town.cmd({ kind: 'order', who: id, order });
    chatter.bark(id, 'od_ack');
    setTimeout(refreshInfo, 400);
  }
  let clearParked = () => {};
  const wantsTouch = () => facts.mobile || matchMedia('(pointer: coarse)').matches || params.has('touch');
  const shell = createShell({ game });
  const hud = createGodHud({ parent: shell.root, game, portrait: portraitOf });
  shell.gallerySlot.append(createGallery({ households: premades.households, portrait: premadePortrait, onPick: h => game.begin(h) }));
  const refreshTitle = () => shell.continueWith(saves.has() ? saves.meta() : null, () => game.resume());
  refreshTitle();
  shell.screen('title');

  function applyTier(name) {
    if (name === tierName) return;
    tierName = name; const S = TIERS[name];
    renderer.setPixelRatio(Math.min(devicePixelRatio, S.dpr));
    renderer.shadowMap.enabled = S.shadows; sun.castShadow = S.shadows;
    scene.fog.near = S.fogNear; scene.fog.far = S.fogFar; camera.far = S.fogFar + 30; camera.updateProjectionMatrix();
    scene.traverse(o => { if (o.material?.needsUpdate !== undefined) o.material.needsUpdate = true; });
    worldView.setTier(name); resize();
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tierName].dpr));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.fov = innerHeight > innerWidth ? 68 : 58; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // ---- day and night: only the light, and only as much as a clock needs
  const hemi = scene.children.find(o => o.isHemisphereLight);
  const dayColour = new THREE.Color('#a8cfe6'), duskColour = new THREE.Color('#d9926a'), nightColour = new THREE.Color('#1b2536'), bgc = new THREE.Color();
  function daylight(minute) {
    const h = minute / 60, up = Math.sin((h - 6) / 13 * Math.PI), day = Math.max(0, Math.min(1, up * 2.2 + 0.25));
    sun.intensity = 0.25 + day * 2.05; hemi.intensity = 0.55 + day * 0.95;
    const dusk = Math.max(0, 1 - Math.abs(up - 0.05) * 5) * (h > 3 ? 1 : 0);
    bgc.copy(nightColour).lerp(dayColour, day).lerp(duskColour, dusk * 0.6);
    scene.background = bgc; scene.fog.color.copy(bgc).lerp(dayColour, day * 0.4);
  }

  // ---- the frame
  let last = performance.now(), simTime = 0, lastTown = null, slow = 0, pile = null, kmh = 0, frozen = false, wasJump = false, wasBoost = false, focusClock = 0, infoClock = 0, saveClock = 0, padUsed = false, parkClock = 0;
  const focus = new THREE.Vector3();
  const obstacleIds = [];
  // while you stand still in a lane the sim's cars treat you like anything else parked there
  let parkedAt = null;
  clearParked = () => { for (const id of obstacleIds.splice(0)) town.cmd({ kind: 'clearObstacle', id }); parkedAt = null; };
  function stopInLane(dt) {
    parkClock += dt; if (parkClock < 1) return; parkClock = 0;
    const p = drive.pos;
    if (parkedAt && (drive.speed > 2 || Math.hypot(p.x - parkedAt.x, p.z - parkedAt.z) > 5)) clearParked();
    if (parkedAt || drive.speed > 1.5) return;
    let best = null, d = 16;
    for (const L of net.roads) for (let i = 0; i < L.n; i += 3) { const e = (L.x[i] - p.x) ** 2 + (L.z[i] - p.z) ** 2; if (e < d) { d = e; best = [L, i]; } }
    if (!best) return;
    const [L, i] = best, fwd = L.id.endsWith(':f'), road = world.roads.find(r => r.id === L.road);
    const edgeLen = (road.pts.length - 1) * 2, s = L.cum[i] + (edgeLen - L.len) / 2;
    town.cmd({ kind: 'placeObstacle', edge: L.road, pos: fwd ? s : edgeLen - s, len: 7, dir: fwd ? 1 : -1 });
    parkedAt = { x: p.x, z: p.z };
  }
  function frame(now, { fixedDt = null } = {}) {
    if (frozen && fixedDt == null) return;
    const dt = fixedDt ?? Math.min(0.1, (now - last) / 1000), ms = now - last; last = now;
    const t0 = performance.now();
    const s = input.read(dt);
    if (s.menu && game.screen !== 'title') shell.toggleMenu();
    const inGod = game.screen === 'god', modal = !!document.querySelector('.modal');
    if (game.driving && !drive.autopilot) {
      if (s.reset) drive.rescue();
      if (s.horn) sounds?.play('horn');
      if (s.map) game.toggleView();
    }
    const simSpeed = town.turbo || game.speed;
    cars.step(dt, simSpeed);
    const inMenu = !game.driving || modal;
    drive.frame(dt, s, { traffic, poses: trafficView.poses, types, inMenu: inMenu && !drive.autopilot });
    if (game.driving) stopInLane(dt);
    simTime += dt;
    const t1 = performance.now();
    if (inGod && s.device === 'pad' && !modal) {
      padUsed = true;
      if (s.jump && !wasJump) game.tap(innerWidth / 2, innerHeight / 2);
      if (s.boost && !wasBoost) game.deselect();
      if (s.use && game.selected >= 0) game.tellSelf();
      if (s.swap) game.setSpeed([1, 2, 4, 0][([0, 1, 2, 4].indexOf(game.speed))]);
    }
    wasJump = s.jump; wasBoost = s.boost;
    if (inGod) hud.reticle(padUsed && s.device === 'pad');
    if (game.screen === 'title') { perf.frame(ms, { rules: t1 - t0, picture: 0, draw: 0 }); return; }  // nothing to draw behind the gallery
    if (inGod) god.update(dt, modal ? null : s, !modal);
    else { god.active = false; if (game.driving || drive.autopilot) drive.camera(dt, s); }
    camera.updateMatrixWorld();
    const p = drive.pos, c = inGod ? { x: god.target.x, y: groundY(god.target.x, god.target.z), z: god.target.z } : p;
    focus.set(c.x, c.y, c.z);
    sun.position.copy(focus).addScaledVector(sunDir, 140); sun.target.position.copy(focus);
    if (inGod) {
      const S = TIERS[tierName];
      scene.fog.near = Math.max(S.fogNear, god.dist * 1.25); scene.fog.far = Math.max(S.fogFar, god.dist * 3.2);
      if (camera.far < scene.fog.far + 30) { camera.far = scene.fog.far + 30; camera.updateProjectionMatrix(); }
    } else if (scene.fog.far !== TIERS[tierName].fogFar) {
      const S = TIERS[tierName]; scene.fog.near = S.fogNear; scene.fog.far = S.fogFar; camera.far = S.fogFar + 30; camera.updateProjectionMatrix();
    }
    daylight(town.mirror.minute);
    worldView.update(focus, dt, camera);
    trafficView.update(camera, dt, tierName, pile);
    people.update(focus, camera, dt, inGod ? god.dist : 40, simSpeed);
    chatter.update(dt, inGod ? god.dist : 40, simSpeed);
    bubbles.update(dt, id => { const q = people.spots.get(id); return q && !q.hidden ? q : null; });
    if (town.roster) {
      focusClock += dt;
      if (focusClock > 0.5) { focusClock = 0; town.cmd({ kind: 'focus', points: [{ x: focus.x, z: focus.z }], party: game.selected >= 0 ? [game.selected] : [] }); }
      hud.time(town.mirror.minute, town.mirror.day);
      infoClock += dt; if (infoClock > 1 && game.selected >= 0) { infoClock = 0; refreshInfo(); }
      saveClock += dt; if (saveClock > 30) { saveClock = 0; game.saveNow(); }
    }
    if (sounds) { const fs = game.driving ? Math.abs(drive.veh.forwardSpeed()) : 0; sounds.engines?.([{ id: 'me', kind: 'car', rpm: Math.min(1, fs / playerDef.engine.top), load: Math.max(drive.veh.input.throttle, 0.15), slide: 0, at: p, mine: true }], { x: p.x, y: p.y, z: p.z }); }
    kmh = Math.round(drive.speed * 3.6); shell.speed(kmh);
    const t = world.towns.find(c2 => Math.hypot(focus.x - c2.x, focus.z - c2.z) < c2.radius * 1.35);
    if (game.screen !== 'title' && (t?.id ?? null) !== lastTown) { lastTown = t?.id ?? null; shell.showPlace(t ? t.name : 'County Road'); }
    const t2 = performance.now();
    renderer.render(scene, camera);
    const t3 = performance.now();
    perf.frame(ms, { rules: t1 - t0, picture: t2 - t1, draw: t3 - t2 });
    soak?.frame();
    // a device that cannot hold the frame rate on high is moved to low
    if (settings.tier === 'auto' && !forced && tierName === 'high' && !document.hidden) { slow = ms > 42 ? slow + dt : Math.max(0, slow - dt); if (slow > 8) { slow = 0; applyTier('low'); shell.toast('Graphics set to Low to keep things smooth.'); } }
  }
  function loop(now) { requestAnimationFrame(loop); if (!document.hidden) frame(now); else last = now; }

  function state() {
    const p = drive.pos, m = town.mirror, tp = town.stats;
    const cs = cars.stats();
    return { build: BUILD, screen: game.screen, pos: [+p.x.toFixed(1), +p.y.toFixed(2), +p.z.toFixed(1)], yaw: +drive.yaw.toFixed(3), kmh, view: drive.view, tier: tierName, dpr: renderer.getPixelRatio(),
      traffic: cs, carsDrawn: trafficView.stats.drawn, carsNear: trafficView.stats.near, bodies: people.stats.bodies, standIns: people.stats.standIns, bodiesBuilt: people.bodiesBuilt, outside: people.stats.outside,
      draws: perf.draws, tris: perf.tris, roadTris: worldView.stats.roadTris, buildingTris: worldView.stats.buildingTris, autopilot: !!drive.autopilot,
      sim: { running: !!town.roster, t: m.t, day: m.day, minute: m.minute, speed: game.speed, turbo: town.turbo, snaps: town.snaps, rows: m.people.size, cars: m.cars.length, tickMs: +(tp.avgMs ?? 0).toFixed(3), tickMax: +(tp.maxMs ?? 0).toFixed(2), people: town.roster?.people.length ?? 0, households: town.roster?.households.length ?? 0 },
      god: { dist: +god.dist.toFixed(1), target: [+god.target.x.toFixed(1), +god.target.z.toFixed(1)], selected: game.selected, moved: god.moved }, household: game.household?.title ?? null, talk: { ready: !!talk?.ready, lines: chatter.stats.lines, spoken: chatter.stats.spoken, voices: voice.spoken } };
  }

  // ---- ?soak=1
  let soak = null;
  const asked = soakAsked(location.search);
  sendLeftover(SOAK_URL);
  const autopilot = (cruise = 15) => {
    const s0 = spawnSpot(world, net);
    drive.autopilot = createAutopilot(net, { lane: s0.lane, seed: world.seed, cruise, prefer: (L, B) => B.county && Math.random() < 0.4 });
  };

  // ---- gameEye: Claude's own hook, and what the Playwright tests read
  window.gameEye = {
    state, world: { size: world.size, towns: world.towns, bridge: world.bridge, nodes: world.roadGraph.nodes.map(n => ({ id: n.id, x: n.x, z: n.z, y: n.y, degree: n.edges.length })) },
    start: () => game.start(), toTitle: () => game.toTitle(), teleport: (x, z, yaw, y) => drive.teleport(x, z, yaw, y), view: v => drive.setView(v), autopilot: on => { if (on) autopilot(); else drive.autopilot = null; },
    /** The sim: what the page is mirroring, and its own health check. */
    begin: id => game.begin(premades.households.find(h => h.id === id) ?? premades.households[0]), speed: x => game.setSpeed(x), turbo: x => town.setTurbo(x), health: () => town.health(), save: () => game.saveNow(), select: (id, go) => game.select(id, go), goTo: (x, z, d) => god.goTo(x, z, d),
    who: () => people.shown.map(q => ({ id: q.id, x: +q.x.toFixed(1), z: +q.z.toFixed(1), anim: q.anim, walking: q.walking, car: q.car?.id ?? null })), mirror: () => [...town.mirror.people.values()], roster: () => town.roster,
    screenOf: id => { const q = people.spots.get(id); return q && !q.hidden ? project(q.x, q.y + 0.8, q.z) : null; }, tapThing: (x, y) => { const h = tapAt(x, y); return h && { kind: h.kind, id: h.id ?? h.b?.id ?? h.block?.id }; },
    selected: () => game.info, saveSize: () => saves.meta(), wipeSave: () => saves.clear(),
    bark: (id, intent) => chatter.bark(id, intent), say: (id, text, opts) => voice.speak(profileFor({ ...town.roster.people[id], id }), text, opts).done, voice: () => ({ spoken: voice.spoken, rendered: voice.rendered }),
    /** M1's pass test: a parked truck across the bridge, both ways. Drawn, and the sim's traffic deals with it. */
    parkOnBridge() { const B = world.bridge, r = world.roads.find(x => x.id === B.road); town.cmd({ kind: 'placeObstacle', edge: r.id, pos: B.from + B.to, len: 16, dir: 0 }); const y = B.deck; cars.park({ type: types.has('semi_truck') ? 'semi_truck' : 'sedan', x: B.cx, y, z: B.cz, yaw: B.yaw }); },
    screenOfPlace: id => { const p = town.roster.places[id]; const b = world.buildings.find(x => x.id === p.building); return project(b ? b.x : p.x, 3, b ? b.z : p.z); }, toDrive: () => game.toDrive(), toGod: () => game.toGod(),
    tier: t => applyTier(t), perf: () => perf.report(), resetPeaks: () => perf.resetPeaks(),
    /** Stack 40 cars and the nearest crowd on one spot, the worst case the budget has to survive. */
    pile: on => { pile = on ? { x: focus.x, y: focus.y, z: focus.z } : null; people.pile = !!on; if (on) cars.pile(40); else cars.unpile(); },
    /** Draw calls and triangles at every junction, looking four ways, on the current tier. */
    sweep() {
      frozen = true;
      const out = [], was = drive.pos;
      for (const n of world.roadGraph.nodes) {
        if (n.edges.length < 3) continue;
        for (let k = 0; k < 4; k++) {
          const yaw = k * Math.PI / 2;
          drive.teleport(n.x, n.z, yaw, n.y); drive.cam.yaw = yaw; drive.cam.snap();
          frame(performance.now(), { fixedDt: 0.26 });
          out.push({ node: n.id, yaw: k, draws: renderer.info.render.calls, tris: renderer.info.render.triangles, cars: trafficView.stats.drawn, bodies: people.stats.bodies, standIns: people.stats.standIns });
        }
      }
      drive.teleport(was.x, was.z);
      frozen = false;
      out.sort((a, b) => b.draws - a.draws || b.tris - a.tris);
      return { worstDraws: out[0], worstTris: out.slice().sort((a, b) => b.tris - a.tris)[0], views: out.length };
    },
    frameOnce: (dt = 1 / 30) => frame(performance.now(), { fixedDt: dt }),
  };

  document.getElementById('boot')?.remove();
  addEventListener('pagehide', () => { game.saveNow(); });
  addEventListener('keydown', e => {
    if (game.screen !== 'god' || document.querySelector('.modal') || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
    if (e.code === 'Space') { e.preventDefault(); game.setSpeed(game.speed === 0 ? 1 : 0); }
    else if (e.code === 'Digit1') game.setSpeed(1); else if (e.code === 'Digit2') game.setSpeed(2); else if (e.code === 'Digit3') game.setSpeed(4);
    else if (e.code === 'Enter') game.tap(innerWidth / 2, innerHeight / 2);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveNow(); });
  if (params.has('play')) { const h = premades.households.find(x => x.id === params.get('play')) ?? premades.households[0]; await game.begin(h); }
  else if (asked) { await startTown({ seed: 1 }); game.start(); }
  if (asked) {
    autopilot();
    const banner = shell.soakBanner();
    soak = createSoak({ mins: asked.mins, perf, url: SOAK_URL, facts: () => ({ build: BUILD, tier: tierName, dpr: renderer.getPixelRatio(), size: [innerWidth, innerHeight], device: facts, ua: navigator.userAgent, gpu: gpuName(renderer) }),
      onTick: (k, left) => { banner.textContent = k >= 1 ? 'Speed test done. Numbers sent, thank you.' : `Speed test: leave this open. ${Math.ceil(left / 60)} min left`; } });
    window.gameEye.soak = soak;
  }
  requestAnimationFrame(loop);
}
function gpuName(r) { try { const gl = r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : null; } catch { return null; } }
boot().catch(fail);
void saveSettings;
