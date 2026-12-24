// "Take the wheel" (PLAN §7, owner O3): drive the city car or fly the rescue helicopter on missions in the streets you
// built. The city is the level (js/drive/world.js), the vehicles are Drive Kit's arcade car + helicopter
// (drivekit/js/arcade.js) stepped at a fixed 60 Hz and drawn between steps (lessons 28), the camera follows the DRAWN
// vehicle heading-up (W = forward = up the screen — lessons 26, 51). Missions come from the live city (missions.js);
// rewards go through the host (js/sim/missions.js), so they count in the sim. Missions never hurt the city.
//
//   app.drive = createDrive(app)      once (main.js) — needs app.view, app.mirror, app.host, app.windows, app.T, app.D
//   app.drive.open()                  the mission board (UI Kit window)
//   app.drive.start(offer | { free: 'car' | 'heli' | 'hover' })
//   app.drive.update(dt)              every frame (does nothing unless driving)
//   app.drive.exit() · app.drive.active
import * as THREE from 'three';
import { createCar, createHeli, cameraYawFor } from '../../../../drivekit/js/arcade.js';
import { createTouchControls } from '../../../../uikit/js/touch.js';
import { SHARED_DIALOGS } from '../../../../uikit/js/windows.js';
import { ask } from '../../../../shared/dialog.js';
import { fmt, pct } from '../../../../shared/format.js';
import { icon } from '../ui/icons.js';
import { money } from '../ui/hud.js';
import { BST, DAYS_PER_MONTH } from '../sim/consts.js';
import { YS } from '../render/units.js';
import { createParticles } from '../render/fires.js';
import { MEDALS } from '../sim/missions.js';
import { createDriveWorld } from './world.js';
import { makeMissions, nearestRoad, distText, BUMP_SECONDS } from './missions.js';
import { buildHelicopter, buildHoverCar, buildTent, createMarkers, createShadow, MARK_COLORS } from './models.js';
import { createDriveHud, clock, vehicleIcon, VEHICLE_NAME } from './hud.js';

const STEP = 1 / 60;
const CAR_SCALE = 1.5 / 16, HELI_SCALE = 1.2 / 16, HOVER_SCALE = 1.4 / 16;   // model metres → draw units (drawn a little big so they read from above)
const KMH = 16 * 3.6;                                                          // tiles a second → km/h
const ZERO = { throttle: 0, steer: 0, lift: 0, boost: false };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lerpAng = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const CAR_PAINT = { delivery: ['mailvan', 'red'], mayor: ['wagon', 'cream'], _: ['sedan', 'sky'] };

function ensureCss() {
  const href = new URL('../../css/drive.css', import.meta.url).href;
  if ([...document.styleSheets].some(s => s.href === href) || document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l);
}

export function createDrive(app) {
  ensureCss();
  const M = app.mirror;
  const st = { active: false, kind: null, veh: null, model: null, mission: null, run: null, finished: false, acc: 0, prev: null, done: {}, saved: null, mapT: 0, camPitch: 55, rotor: 0, t: 0 };
  let ready = false, scene, world, markers, shadow, spray, tent, hud, touch = null, heliModel = null, hoverModel = null;
  let kit = null, kitWait = null, offersCache = null;

  // ---------------------------------------------------------------- parts made once
  function init() {
    if (ready) return;
    ready = true;
    scene = app.view.scene;
    markers = createMarkers(scene);
    shadow = createShadow(scene);
    spray = createParticles({ scene, max: 700, renderer: app.view.renderer, name: 'drive water' });
    spray.emit({ x: 0, y: -999, z: 0, life: 0.05 });
    tent = buildTent(); tent.scale.setScalar(HELI_SCALE); tent.visible = false; scene.add(tent);
    hud = createDriveHud({ onExit: () => requestExit(), onBoard: () => open() });
    M.on('snap', () => { if (st.active) exit(); offersCache = null; });
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', e => keys.delete(e.code));
    addEventListener('blur', () => keys.clear());
    addEventListener('pointerdown', e => { if (st.active) setDevice(e.pointerType === 'touch' ? 'touch' : 'keys'); }, true);
  }
  /** Vehicle Kit's painted cars (one atlas) load on first use; the board starts loading them as it opens. */
  function loadKit() {
    kitWait ||= import('../../../../vehiclekit/js/kit.js').then(m => { kit = m; return m; }).catch(err => { console.warn('vehicle kit', err); kit = null; return null; });
    return kitWait;
  }

  // ---------------------------------------------------------------- input: keys, touch, controller
  const keys = new Set();
  let action = false, device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  const touchHeld = new Set(), stick = { x: 0, y: 0 };
  const pad = { a: false, b: false, y: false };
  function setDevice(d) {
    if (d === device) return;
    device = d; hud?.setDevice(d);
    touch?.show(d === 'touch');
    measureTouch();
  }
  const blocked = () => app.windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  function onKey(e) {
    if (!st.active || e.target.closest?.('input, textarea, select')) return;
    if (blocked()) return;
    setDevice('keys');
    keys.add(e.code);
    if (e.code === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); requestExit(); }
    else if (e.code === 'KeyM' && !e.repeat) hud.setBig(!hud.big);
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) action = true; }
    else if (e.code === 'KeyB' && !e.repeat && !st.run) open();
  }
  function pollPad() {
    const P = navigator.getGamepads?.() || [], p = P[0] || [...P].find(Boolean);
    if (!p || !p.connected) return null;
    const ax = v => (Math.abs(v) > 0.18 ? v : 0), btn = k => p.buttons[k]?.pressed, val = k => p.buttons[k]?.value || 0;
    const any = ax(p.axes[0]) || ax(p.axes[1]) || p.buttons.some(b => b?.pressed);
    if (any) setDevice('pad');
    if (device !== 'pad') return null;
    const a = btn(0), b = btn(1), y = btn(3);
    if (!blocked()) {
      if (a && !pad.a) action = true;
      if (b && !pad.b) requestExit();
      if (y && !pad.y) hud.setBig(!hud.big);
    }
    pad.a = a; pad.b = b; pad.y = y;
    const heli = st.kind === 'heli';
    return { steer: ax(p.axes[0]), throttle: -ax(p.axes[1]) + (heli ? 0 : val(7) - val(6)), lift: heli ? val(7) - val(6) : 0, boost: !!btn(2) };
  }
  function readInput(padIn) {
    const k = c => keys.has(c);
    let throttle = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    let lift = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0);
    let boost = k('ShiftLeft') || k('ShiftRight');
    if (stick.x || stick.y) { steer += stick.x; throttle -= stick.y; }
    if (touchHeld.has('climb')) lift += 1;
    if (touchHeld.has('descend')) lift -= 1;
    if (touchHeld.has('boost')) boost = true;
    if (padIn) { steer += padIn.steer; throttle += padIn.throttle; lift += padIn.lift; boost ||= padIn.boost; }
    const c = v => Math.max(-1, Math.min(1, v));
    return { throttle: c(throttle), steer: c(steer), lift: c(lift), boost };
  }
  function makeTouch(kind) {
    touch?.destroy();
    const heli = kind === 'heli';
    const buttons = heli
      ? [{ id: 'climb', label: 'Climb', icon: icon('chevrons-up', 24) }, { id: 'descend', label: 'Descend', icon: icon('chevrons-down', 24) }, { id: 'action', label: 'Drop water', icon: icon('arrow-down-to-line', 26), big: true }, { id: 'boost', label: 'Boost', icon: icon('fast-forward', 22) }]
      : [{ id: 'boost', label: 'Boost', icon: icon('fast-forward', 26), big: true }];
    touch = createTouchControls({
      layout: { stick: { side: 'left', size: 132 }, buttons },
      onMove: (x, y) => { stick.x = x; stick.y = y; },
      onDown: (id) => { touchHeld.add(id); if (id === 'action') action = true; },
      onUp: (id) => touchHeld.delete(id),
    });
    touch.el.classList.add('rb-drv-touch');
    touch.el.style.zIndex = 26;
    touch.show(device === 'touch');
    measureTouch();
  }
  function setActionButton(name) {
    const b = touch?.el.querySelector('[data-a="action"]');
    if (b) { b.hidden = !name; if (name) touch.setLabel('action', name); }
    hud.setAction(name);
  }
  function measureTouch() {
    if (!hud) return;
    if (!touch || device !== 'touch') { hud.setTouchHeight(0); return; }
    requestAnimationFrame(() => {
      let topY = innerHeight;
      for (const el of touch.el.querySelectorAll('.uk-stick, .uk-tb:not([hidden])')) topY = Math.min(topY, el.getBoundingClientRect().top);
      hud.setTouchHeight(Math.max(0, innerHeight - topY + 8));
    });
  }

  // ---------------------------------------------------------------- vehicles
  function makeModel(kind, mission) {
    if (kind === 'heli') { heliModel ||= buildHelicopter(); heliModel.scale.setScalar(HELI_SCALE); return heliModel; }
    if (kind === 'hover' || !kit) { hoverModel ||= buildHoverCar(); hoverModel.scale.setScalar(kind === 'hover' ? HOVER_SCALE : CAR_SCALE); return hoverModel; }
    const [id, paint] = CAR_PAINT[mission?.kind] || CAR_PAINT._;
    const m = kit.buildModel(id, { paint });
    m.scale.setScalar(CAR_SCALE);
    return m;
  }
  function footprint(model, scale) {
    const s = model.scale.x; model.scale.setScalar(1);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
    model.scale.setScalar(s);
    return { length: size.z * scale, width: size.x * scale };
  }
  function makeVehicle(kind, model) {
    const T = app.T;
    if (kind === 'heli') return createHeli({ maxSpeed: T.driveHeliSpeed || 3.6, radius: 0.36 });
    const hover = kind === 'hover' || !kit;
    const f = footprint(model, model.scale.x);
    return createCar({ length: Math.max(0.3, f.length * 0.94), width: Math.max(0.14, f.width * 0.86), maxSpeed: (T.driveCarSpeed || 1.9) * (kind === 'hover' ? 1.25 : 1), offroadSpeed: (T.driveCarSpeed || 1.9) * (kind === 'hover' ? 0.8 : 0.47), hover: kind === 'hover', hoverY: hover ? 0.05 : 0 });
  }

  // ---------------------------------------------------------------- start / exit
  function enter() {
    const rig = app.view.rig;
    st.saved = { dist: rig.dist, pitch: rig.pitch, min: rig.min };
    rig.min = 1.2;
    if (app.controls) app.controls.paused = true;
    if (app.tools?.active?.()) app.tools.set(null);
    const h = document.getElementById('hud'); if (h) h.hidden = true;
    st.active = true;
  }
  async function start(def) {
    init();
    const free = def?.free || null, kind = free || (def.vehicle === 'heli' ? 'heli' : 'car');
    if (kind !== 'heli') await loadKit();
    app.windows.find?.('drv-board')?.close();
    app.windows.find?.('drv-result')?.close();
    if (!st.active) enter();
    document.activeElement?.blur?.();             // Space must never press a focused button
    if (st.model) scene.remove(st.model);
    world = createDriveWorld(M, kind === 'heli' ? null : app.traffic);      // R7: traffic is solid to a car
    const model = makeModel(kind, free ? null : def);
    scene.add(model);
    const veh = makeVehicle(kind, model);
    Object.assign(st, { kind, veh, model, mission: free ? null : def, finished: false, acc: 0, t: 0 });
    st.run = free ? null : { i: 0, t: 0, hold: 0, tank: 0, drops: 0, carrying: false, bumps0: 0 };
    // where it starts: the mission's start, else the road (or open ground) nearest the camera
    const rig = app.view.rig;
    let at = def?.start;
    if (!at) at = kind === 'heli' ? { x: rig.tx, z: rig.tz, yaw: 0 } : nearestRoad(M, rig.tx, rig.tz, 60) || { x: rig.tx, z: rig.tz, yaw: 0 };
    if (kind === 'heli') { veh.place(world, at.x, at.z, at.yaw ?? 0, veh.o.minClear); veh.setClear(veh.o.cruise); }
    else veh.place(world, at.x, at.z, at.yaw ?? 0);
    st.prev = snap();
    // the job's props
    const fire = st.mission?.kind === 'fire', rescue = st.mission?.kind === 'rescue';
    if (heliModel) { heliModel.userData.bucket.visible = fire; heliModel.userData.line.visible = false; heliModel.userData.hiker.visible = false; }
    tent.visible = rescue;
    if (rescue) { const p = st.mission.steps[0]; tent.position.set(p.x, world.groundAt(p.x, p.z), p.z); }
    hud.show(kind, { mission: !!st.mission, free: !st.mission });
    hud.paintMap(M);
    hud.bumps(st.mission?.kind === 'mayor' ? 0 : null);
    hud.tank(fire ? 0 : null);
    makeTouch(kind);
    setActionButton(fire ? 'Drop water' : null);
    hud.setDevice(device);
    if (st.mission) hud.banner(st.mission.title, 'info', 2.4);
  }
  function teardown() {
    app.traffic?.setObstacle(null);
    app.trees?.setClear();
    if (st.model) scene.remove(st.model);
    st.model = null; st.veh = null; st.mission = null; st.run = null;
    markers.hide(); shadow.visible = false; tent.visible = false;
    touch?.destroy(); touch = null; stick.x = stick.y = 0; touchHeld.clear(); keys.clear();
    hud.hide();
  }
  function exit() {
    if (!st.active) return;
    const at = st.veh ? { x: st.veh.x, z: st.veh.z } : null;
    teardown();
    st.active = false;
    const rig = app.view.rig;
    if (st.saved) { rig.min = st.saved.min; rig.pitch = st.saved.pitch; }
    if (at) { rig.tx = at.x; rig.tz = at.z; }
    app.view.place();
    if (app.controls) app.controls.paused = false;
    const h = document.getElementById('hud'); if (h) h.hidden = false;
    app.hud?.layout?.();
    app.view.flyTo?.(rig.tx, rig.tz, Math.max(30, st.saved?.dist || 60));
  }
  async function requestExit() {
    if (!st.active || blocked()) return;
    if (st.run && !st.finished) {
      const ok = await ask({ title: 'Leave this mission?', text: 'Stopping now pays nothing. The city is fine either way.', ok: 'Leave', cancel: 'Keep driving' });
      if (!ok) return;
    }
    exit();
  }

  // ---------------------------------------------------------------- the mission
  const banner = (t, k, s) => hud.banner(t, k, s);
  function nextStep(msg, kind = 'good') {
    const R = st.run, def = st.mission;
    R.i++; R.hold = 0;
    if (R.i >= def.steps.length) { complete(); return; }
    if (msg) banner(msg, kind);
  }
  function missionStep(dt) {
    const R = st.run, def = st.mission, v = st.veh;
    if (!R || st.finished) return;
    R.t += dt;
    const s = def.steps[R.i];
    const dd = Math.hypot(v.x - s.x, v.z - s.z);
    const holdIf = (ok, t) => { if (ok) R.hold += dt; else R.hold = Math.max(0, R.hold - dt * 2); return R.hold >= t; };
    const total = def.steps.length;
    switch (s.type) {
      case 'reach': if (dd < s.r) nextStep(`${s.label} — ${fmt(R.i + 1)} of ${fmt(total)}`); break;
      case 'hold': if (holdIf(dd < s.r && Math.abs(v.speed) < 0.45, s.t)) nextStep(null); break;
      case 'hover': if (holdIf(dd < s.r, s.t)) nextStep(`${s.label} reported`); break;
      case 'photo': if (holdIf(dd < s.r, s.t)) { hud.flash(); nextStep('Photo taken'); } break;
      case 'pickup': if (holdIf(dd < s.r && v.low, s.t)) { R.carrying = true; tent.visible = false; nextStep('Hiker aboard — fly to safety'); } break;
      case 'dropoff': if (holdIf(dd < s.r && v.low, s.t)) { R.carrying = false; nextStep(null); } break;
      case 'fire': fireStep(s, dt); break;
    }
    if (!st.finished && R.t > def.limit) fail('Out of time');
  }
  function fireStep(s, dt) {
    const R = st.run, v = st.veh, b = M.buildings[s.building];
    if (!b || b.s !== BST.FIRE) { fail(b ? 'The fire crew from the station put it out first' : 'The building burned down before the water came', !!b); return; }
    if (v.low && world.waterAt(v.x, v.z) && R.tank < 1) {
      R.tank = Math.min(1, R.tank + dt / 2.2);
      if (Math.random() < 0.6) { const a = Math.random() * 6.283; spray.emit({ x: v.x + Math.cos(a) * 0.45, y: world.groundAt(v.x, v.z) + 0.02, z: v.z + Math.sin(a) * 0.45, vx: Math.cos(a) * 0.9, vy: 0.5, vz: Math.sin(a) * 0.9, life: 0.7, size: 0.12, size1: 0.3, color: '#e8f6ff', alpha: 0.8, rise: -1.2 }); }
      if (R.tank >= 1) banner('Bucket full — fly to the fire', 'water');
    }
    if (!action) return;
    if (R.tank < 0.999) { banner(R.tank > 0 ? 'Fill the bucket first — stay low over the water' : 'The bucket is empty — hover low over water', 'bad'); return; }
    R.tank = 0;
    const top = v.y - 0.15, hit = Math.hypot(v.x - s.x, v.z - s.z) < s.r;
    for (let k = 0; k < 110; k++) spray.emit({ x: v.x + (Math.random() - 0.5) * 0.25, y: top - Math.random() * 0.2, z: v.z + (Math.random() - 0.5) * 0.25, vx: v.vx * 0.6 + (Math.random() - 0.5) * 0.7, vy: -1.5 - Math.random() * 1.5, vz: v.vz * 0.6 + (Math.random() - 0.5) * 0.7, life: 0.9 + Math.random() * 0.4, size: 0.1, size1: 0.28, color: '#cfeeff', color1: '#ffffff', alpha: 0.9, alpha1: 0.1, drag: 0.4, rise: -3 });
    if (!hit) { banner('Missed — scoop more water and try again', 'bad'); return; }
    R.drops++;
    st.steam = { x: s.x, z: s.z, y: world.groundAt(s.x, s.z) + world.solidAt(s.x, s.z), t: 2.6 };
    if (R.drops >= s.need) nextStep(null);
    else banner(`On target — ${fmt(s.need - R.drops)} more ${s.need - R.drops === 1 ? 'drop' : 'drops'}`, 'good');
  }
  async function complete() {
    st.finished = true;
    const def = st.mission, R = st.run;
    const bumps = def.kind === 'mayor' ? st.veh.bumps : 0, scored = R.t + bumps * BUMP_SECONDS;
    const medal = scored <= def.par[0] ? 3 : scored <= def.par[1] ? 2 : 1;
    let res = null;
    try { res = await app.host.command({ type: 'mission', id: def.id, kind: def.kind, medal, x: def.x, z: def.z, town: def.town, building: def.building }); } catch (e) { res = { ok: false, why: String(e?.message || e) }; }
    if (res?.ok) st.done[def.id] = Math.max(st.done[def.id] || 0, medal);
    results({ def, medal, time: R.t, bumps, scored, res });
  }
  function fail(why, quiet = false) {
    if (st.finished) return;
    st.finished = true;
    results({ def: st.mission, medal: 0, time: st.run.t, why, quiet });
  }

  // ---------------------------------------------------------------- results card
  function results({ def, medal, time, bumps = 0, scored = time, res = null, why = '' }) {
    const T = app.T, D = app.D;
    const gets = [];
    if (medal && res?.ok) {
      if (res.money > 0) gets.push(['coins', `${money(res.money)} into your purse`, `Pays for about ${fmt(Math.floor(res.money / T.streetCost))} tiles of street`, '']);
      if (res.research > 0) {
        const next = D.ages[M.age + 1];
        gets.push(['flask-conical', `+${fmt(res.research)} research`, next ? `${pct(res.research / next.research, 1)} of the way to the ${next.name} (${fmt(Math.min(M.research, next.research))} of ${fmt(next.research)})` : 'Counts toward the region\'s research', 'sci']);
      }
      if (!res.money && !res.research && res.why) gets.push(['info', res.why, 'Beat your medal for more', '']);
      if (def.kind === 'fire') gets.push(['circle-check', 'The fire is out', `${esc(M.towns[def.town]?.name || 'The town')} is safe again`, 'ok']);
      if (def.kind === 'rescue') gets.push(['circle-check', 'The hiker is safe', 'Back on the ground and on the way home', 'ok']);
    } else if (medal && !res?.ok) gets.push(['circle-alert', 'The town clerk could not pay this one', esc(res?.why || ''), '']);
    const medalCls = ['none', 'bronze', 'silver', 'gold'][medal];
    const title = medal ? `${MEDALS[medal]} medal` : 'No medal this time';
    const timeLine = medal ? `Your time ${clock(scored)}${bumps ? ` (${clock(time)} + ${fmt(bumps * BUMP_SECONDS)} s for ${fmt(bumps)} ${bumps === 1 ? 'bump' : 'bumps'})` : ''}` : esc(why);
    let chosen = false;
    const w = app.windows.open({
      id: 'drv-result', title: def.title, size: 'narrow',
      render: () => `<div class="rb-drv-res">
        <div class="rb-drv-medal"><i class="${medalCls}">${icon(medal ? 'medal' : 'timer', 34)}</i><div><b>${title}</b><small>${timeLine}</small></div></div>
        <div class="rb-drv-meta"><span class="gold">Gold ≤ ${clock(def.par[0])}</span><span class="silver">Silver ≤ ${clock(def.par[1])}</span><span class="bronze">Bronze ≤ ${clock(def.limit)}</span></div>
        ${gets.length ? `<div class="rb-drv-gets">${gets.map(([ic, b, s, c]) => `<div class="rb-drv-get ${c}"><i>${icon(ic, 20)}</i><div><b>${esc(b)}</b><small>${s}</small></div></div>`).join('')}</div>` : (medal ? '' : '<p class="rb-drv-empty">Missions never hurt the city — try again for the reward.</p>')}
      </div>`,
      foot: `<div class="rb-drv-foot"><button class="rb-btn" data-r="again">${icon('rotate-ccw', 18)}Again</button><button class="rb-btn" data-r="board">${icon('clipboard-list', 18)}Missions</button><button class="rb-btn rb-primary" data-r="city">${icon('map', 18)}Back to the city</button></div>`,
      onClose: () => { if (!chosen) freeDrive(); },
    });
    w.el.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r; if (!r) return;
      chosen = true; w.close();
      if (r === 'again') start(def);
      else if (r === 'board') { freeDrive(); open(); }
      else exit();
    });
  }
  /** After a mission: keep driving freely in the same vehicle. */
  function freeDrive() {
    if (!st.active) return;
    st.mission = null; st.run = null; st.finished = false;
    if (heliModel) { heliModel.userData.bucket.visible = false; heliModel.userData.line.visible = false; heliModel.userData.hiker.visible = false; }
    tent.visible = false; markers.hide();
    hud.show(st.kind, { free: true });
    setActionButton(null);
  }

  // ---------------------------------------------------------------- the board
  function offers() {
    const month = Math.floor((M.day || 0) / DAYS_PER_MONTH);
    const fireNow = Object.values(M.buildings).some(b => b.s === BST.FIRE);
    if (!offersCache || offersCache.month !== month || offersCache.fire !== fireNow) offersCache = { ...makeMissions(M, app.T, { D: app.D, month }), fire: fireNow };
    return offersCache.offers;
  }
  function open() {
    init(); loadKit();
    if (st.run && !st.finished) return;
    const days = DAYS_PER_MONTH - ((M.day || 0) % DAYS_PER_MONTH);
    const list = offers();
    const hoverOpen = M.age >= 2;
    const card = (o, k) => {
      const won = st.done[o.id];
      return `<div class="rb-drv-card${won ? ' done' : ''}">
        <div class="rb-drv-card-h"><i class="${o.kind === 'fire' ? 'fire' : ''}">${icon(o.icon, 22)}</i><div><b>${esc(o.title)}</b><small>${vehicleIcon(o.vehicle, 14)}${VEHICLE_NAME[o.vehicle]}</small></div></div>
        <p>${esc(o.goal)}</p>
        <div class="rb-drv-meta"><span class="gold">${icon('medal', 14)}Gold ≤ ${clock(o.par[0])}</span><span class="silver">Silver ≤ ${clock(o.par[1])}</span><span class="bronze">Bronze ≤ ${clock(o.limit)}</span></div>
        <div class="rb-drv-meta"><span class="pay">${icon('coins', 14)}Gold ${money(o.reward[3].money)}</span><span class="pay">Silver ${money(o.reward[2].money)}</span><span class="pay">Bronze ${money(o.reward[1].money)}</span><span class="sci">${icon('flask-conical', 14)}+${fmt(o.reward[3].research)} research</span>${won ? `<span class="won">${icon('circle-check', 14)}${MEDALS[won]} earned</span>` : ''}</div>
        <button class="rb-btn rb-primary rb-small" data-go="${k}">${icon('play', 16)}${won ? 'Again' : 'Start'}</button>
      </div>`;
    };
    const w = app.windows.open({
      id: 'drv-board', title: 'Take the wheel', sub: `New missions in ${fmt(days)} ${days === 1 ? 'day' : 'days'}`,
      render: () => `<div class="rb-drv-board">
        <div class="rb-drv-sec">Missions from the city</div>
        ${list.length ? list.map(card).join('') : `<p class="rb-drv-empty">${M.towns.length ? 'Nothing needs a driver this month. Grow the town and check back.' : 'Found a town first — its people send the missions.'}</p>`}
        <div class="rb-drv-sec">Free drive</div>
        <div class="rb-drv-free">
          <button class="rb-btn" data-free="car">${icon('car', 22)}<span>City car<small>Streets, bridges, tunnels</small></span></button>
          <button class="rb-btn" data-free="heli">${vehicleIcon('heli', 22)}<span>Rescue helicopter<small>Over the whole region</small></span></button>
          <button class="rb-btn" data-free="hover" ${hoverOpen ? '' : 'disabled'}>${icon('car-front', 22)}<span>Hover car<small>${hoverOpen ? 'Floats over water' : `Opens in the ${esc(app.D.ages[2]?.name || 'Green Age')}`}</small></span></button>
        </div>
      </div>`,
    });
    w.body.onclick = (e) => {
      const g = e.target.closest('[data-go]'), f = e.target.closest('[data-free]');
      if (g) start(list[+g.dataset.go]);
      else if (f && !f.disabled) start({ free: f.dataset.free });
    };
    return w;
  }

  // ---------------------------------------------------------------- drawing
  function snap() { const v = st.veh; return { x: v.x, y: v.y, z: v.z, yaw: v.yaw, bank: v.bank || 0, pitch: v.pitch || 0 }; }
  function lerpSnap(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, yaw: lerpAng(a.yaw, b.yaw, t), bank: a.bank + (b.bank - a.bank) * t, pitch: a.pitch + (b.pitch - a.pitch) * t }; }
  let lastDraw = null;
  function drawVehicle(d, dt) {
    const m = st.model, v = st.veh;
    m.position.set(d.x, d.y, d.z);
    if (st.kind === 'heli') {
      m.rotation.set(d.pitch, d.yaw, d.bank, 'YXZ');
      const U = m.userData;
      st.rotor += dt * (26 + v.speed * 3);
      U.rotor.rotation.y = st.rotor; U.tail.rotation.x = st.rotor * 2.6;
      U.disc.material.opacity = 0.7;
      const carry = !!st.run?.carrying;
      U.line.visible = carry; U.hiker.visible = carry;
      if (carry) { U.line.scale.set(1, 2.2, 1); U.hiker.position.set(0.9, 1.2 - 2.2 - 1.64, 0.7); }
      const h = Math.max(0, d.y - v.shadowY);
      shadow.position.set(d.x, v.shadowY + 0.02, d.z); shadow.scale.setScalar(0.85 + h * 0.08); shadow.material.opacity = Math.max(0.25, 0.85 - h * 0.12);
    } else {
      // lean with the ground under the wheels
      const L = v.o.length / 2, W = v.o.width / 2, fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), rx = -fz, rz = fx;
      const g = (x, z) => world.groundAt(x, z);
      const pitch = -Math.atan2(g(d.x + fx * L, d.z + fz * L) - g(d.x - fx * L, d.z - fz * L), L * 2);
      const roll = Math.atan2(g(d.x - rx * W, d.z - rz * W) - g(d.x + rx * W, d.z + rz * W), W * 2);
      m.rotation.set(Math.max(-0.5, Math.min(0.5, pitch)), d.yaw, Math.max(-0.4, Math.min(0.4, roll)), 'YXZ');
      if (v.o.hover) { m.position.y += Math.sin(st.t * 3) * 0.008; const gl = m.userData.glow; if (gl) gl.material.opacity = 0.7 + Math.sin(st.t * 5) * 0.15; }
      else if (kit && m.userData.wheels) {
        const moved = lastDraw ? Math.hypot(d.x - lastDraw.x, d.z - lastDraw.z) * Math.sign(v.speed || 1) : 0;
        kit.animateModel(m, { roll: moved / CAR_SCALE, steer: -v.steerAngle });
      }
      shadow.position.set(d.x, world.groundAt(d.x, d.z) + 0.012, d.z); shadow.scale.set(v.o.width * 1.9, 1, v.o.length * 1.3); shadow.rotation.y = d.yaw; shadow.material.opacity = 0.7;
      hud.tunnel(world.tunnelAt(d.x, d.z));
    }
    shadow.visible = true;
    // R8: tree crowns between the camera and the vehicle are cut away (they hid the car under every wood and avenue tree)
    app.trees?.setClear(d.x, d.y + 0.06, d.z, st.kind === 'heli' ? 0.75 : 0.62);
    lastDraw = d;
  }
  // tall buildings must never hide the vehicle: tilt the camera up until the line of sight is clear
  function clearPitch(d, camYaw, dist, want) {
    const sx = Math.sin(camYaw), sz = Math.cos(camYaw);
    for (const p of [want, want + 9, want + 18, 82]) {
      const r = p * Math.PI / 180, cx = d.x + sx * Math.cos(r) * dist, cz = d.z + sz * Math.cos(r) * dist, cy = d.y + Math.sin(r) * dist;
      let ok = true;
      for (let k = 1; k < 6 && ok; k++) { const t = k / 6, x = d.x + (cx - d.x) * t, z = d.z + (cz - d.z) * t, y = d.y + 0.12 + (cy - d.y - 0.12) * t; if (world.groundAt(x, z) + world.solidAt(x, z) > y) ok = false; }
      if (ok) return p;
    }
    return 82;
  }
  function follow(d, dt) {
    const rig = app.view.rig, v = st.veh, heli = st.kind === 'heli', sp = Math.abs(v.speed || 0);
    const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);
    const ahead = (heli ? 1.0 + sp * 0.35 : 0.5 + sp * 0.4) * (device === 'touch' ? 0.55 : 1);   // phones: the car sits higher, clear of the sticks
    const dist = heli ? 6 + (v.clear || 2) * 1.5 + sp * 0.5 : 3.6 + sp * 0.8;
    const camYaw = cameraYawFor(d.yaw);
    const pitch = clearPitch(d, camYaw, dist, heli ? 60 : 54);
    // the rig looks at the ground: aim past a vehicle up in the air (its ground point shows nearer the camera) so it sits where a car would
    const lift = Math.max(0, d.y - world.baseAt(d.x, d.z));
    const aim = ahead + lift / Math.tan(st.camPitch * Math.PI / 180);
    const kp = 1 - Math.exp(-dt * 9), ky = 1 - Math.exp(-dt * 4), kd = 1 - Math.exp(-dt * 3), kt = 1 - Math.exp(-dt * 2.5);
    rig.tx += (d.x + fx * aim - rig.tx) * kp; rig.tz += (d.z + fz * aim - rig.tz) * kp;
    rig.yaw = lerpAng(rig.yaw, camYaw, ky);
    rig.dist += (dist - rig.dist) * kd;
    st.camPitch += (pitch - st.camPitch) * kt; rig.pitch = st.camPitch;
    app.view.place();
  }
  function objectives() {
    const R = st.run, def = st.mission;
    if (!R || st.finished) return [];
    const s = def.steps[R.i], out = [];
    const top = (x, z) => world.groundAt(x, z) + world.solidAt(x, z);
    if (s.type === 'fire') {
      if (R.tank < 1) out.push({ x: s.wx, z: s.wz, y: world.groundAt(s.wx, s.wz), r: 1.2, color: MARK_COLORS.water, label: 'Scoop water', icon: 'droplet', main: true });
      out.push({ x: s.x, z: s.z, y: top(s.x, s.z), r: s.r, color: MARK_COLORS.fire, label: R.tank >= 1 ? 'Drop the water here' : 'The fire', icon: 'flame', main: R.tank >= 1 });
    } else {
      const roof = s.type === 'dropoff';
      out.push({ x: s.x, z: s.z, y: roof ? top(s.x, s.z) : world.groundAt(s.x, s.z), r: s.r, color: s.type === 'photo' ? MARK_COLORS.photo : s.type === 'dropoff' ? MARK_COLORS.drop : MARK_COLORS.goal, label: s.label, icon: s.type === 'photo' ? 'camera' : s.type === 'pickup' ? 'life-buoy' : s.type === 'hover' ? 'traffic-cone' : 'map-pin', main: true });
      const n = def.steps[R.i + 1];
      if (n && (s.type === 'reach' || s.type === 'photo')) out.push({ x: n.x, z: n.z, y: world.groundAt(n.x, n.z), r: n.r * 0.8, color: MARK_COLORS.goal, label: n.label, icon: 'map-pin', main: false });
    }
    return out;
  }
  function goalText() {
    const R = st.run, def = st.mission, heli = st.kind === 'heli', K = device === 'pad' ? { act: 'A', down: 'LT' } : device === 'touch' ? { act: 'Drop water', down: 'Descend' } : { act: 'Space', down: 'Q' };
    if (!R) return { icon: st.kind === 'heli' ? vehicleIcon('heli', 22) : st.kind === 'hover' ? 'car-front' : 'car', head: `Free drive — ${VEHICLE_NAME[st.kind]}`, sub: heli ? 'Fly anywhere. Missions are on the board.' : 'Drive anywhere. Missions are on the board.' };
    const s = def.steps[R.i];
    if (!s) return { icon: 'circle-check', head: def.title, sub: 'Done' };
    const n = def.steps.length > 1 ? ` (${fmt(R.i + 1)} of ${fmt(def.steps.length)})` : '';
    const prog = s.t ? R.hold / s.t : null;
    switch (s.type) {
      case 'reach': return { icon: def.icon, head: `${s.label}${n}`, sub: heli ? 'Fly through the ring' : 'Drive through the ring' };
      case 'hold': return { icon: def.icon, head: `${s.label}${n}`, sub: `Stop in the ring for ${fmt(s.t)} s`, progress: prog };
      case 'hover': return { icon: def.icon, head: `${s.label}${n}`, sub: `Hover over it for ${fmt(s.t)} s`, progress: prog };
      case 'photo': return { icon: 'camera', head: `${s.label}${n}`, sub: `Hover over it for ${fmt(s.t)} s`, progress: prog };
      case 'pickup': return { icon: 'life-buoy', head: 'Lift the hiker', sub: `Hover low over them (${K.down}) for ${fmt(s.t)} s`, progress: prog };
      case 'dropoff': return { icon: 'life-buoy', head: s.label, sub: `Hover low over the roof for ${fmt(s.t)} s`, progress: prog };
      case 'fire': return R.tank < 1
        ? { icon: 'droplet', head: `Fill the bucket${s.need > 1 ? ` — drop ${fmt(R.drops + 1)} of ${fmt(s.need)}` : ''}`, sub: `Hover low over water (${K.down})`, progress: R.tank }
        : { icon: 'flame', head: 'Drop the water on the fire', sub: `Fly over the flames, then ${device === 'touch' ? 'tap Drop water' : `press ${K.act}`}` };
    }
    return { icon: def.icon, head: def.title, sub: '' };
  }
  function pointer(objs, d) {
    const main = objs.find(o => o.main);
    if (!main) { hud.pointer(null); return; }
    const dist = Math.hypot(main.x - d.x, main.z - d.z);
    const box = hud.safeBox(), s = app.view.toScreen(main.x, main.y + 0.4, main.z);
    const onScreen = !s.behind && s.x > box.left && s.x < box.right && s.y > box.top && s.y < box.bottom;
    if (onScreen) { hud.pointer({ x: s.x, y: s.y - 6, off: false }, main.label, dist, main.icon); return; }
    // off screen: an arrow circling the vehicle, pointing the way (heading-up: right = screen right), clear of the
    // vehicle itself, the minimap and the screen's edges
    const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), rx = -fz, rz = fx, dx = main.x - d.x, dz = main.z - d.z;
    const ux = dx * rx + dz * rz, uy = -(dx * fx + dz * fz), l = Math.hypot(ux, uy) || 1;
    const tx = ux / l, ty = uy / l, me = app.view.toScreen(d.x, d.y, d.z), R = Math.min(110, Math.max(80, innerWidth * 0.2));
    let px = Math.min(innerWidth - 30, Math.max(30, me.x + tx * R)), py = Math.min(innerHeight - 40, Math.max(box.top, me.y + ty * R));
    const mb = box.map;
    if (px > mb.left - 34 && py < mb.bottom + 34) py = Math.max(py, mb.bottom + 34);
    hud.pointer({ x: px, y: py, off: true, angle: Math.atan2(tx, -ty) }, main.label, dist, main.icon);
  }

  // ---------------------------------------------------------------- the frame
  function update(dt) {
    if (!st.active || !st.veh) return;
    st.t += dt;
    const padIn = pollPad();
    const stop = blocked() || st.finished;
    const inp = stop ? ZERO : readInput(padIn);
    if (!blocked()) {
      st.acc += dt;
      let n = 0;
      while (st.acc >= STEP && n < 6) {
        st.prev = snap();
        st.veh.step(STEP, inp, world);
        // R7: ran into a traffic car? it stops and waits (a bump on the mayor's ride like any other)
        if (st.kind !== 'heli' && st.veh.hit > 0.2 && st.veh.blockedBy === 'solid' && app.traffic) { const f = st.veh, nx = Math.sin(f.yaw) * Math.sign(f.speed || 1), nz = Math.cos(f.yaw) * Math.sign(f.speed || 1); if (app.traffic.bump(f.x + nx * f.o.length * 0.6, f.z + nz * f.o.length * 0.6) || app.traffic.bump(f.x, f.z)) app.sound?.('bad'); }
        missionStep(STEP);
        action = false;
        st.acc -= STEP; n++;
      }
      if (n >= 6) st.acc = 0;
    }
    if (!st.active || !st.veh) { app.traffic?.setObstacle(null); return; }      // the step may have ended the drive
    app.traffic?.setObstacle(st.kind === 'heli' ? null : { x: st.veh.x, z: st.veh.z, r: 0.2 });
    const d = lerpSnap(st.prev, snap(), Math.min(1, st.acc / STEP));
    drawVehicle(d, dt);
    follow(d, dt);
    // objectives: markers, label / arrow, minimap
    const objs = objectives();
    markers.set(objs.map(o => ({ ...o, beam: o.main ? 6 : 3 })));
    markers.update(dt);
    pointer(objs, d);
    if ((st.mapT -= dt) <= 0) {
      st.mapT = 0.15;
      const dots = objs.map(o => ({ x: o.x, z: o.z, color: o.color, ring: o.main }));
      for (const b of Object.values(M.buildings)) if (b.s === BST.FIRE) dots.push({ x: b.x + b.w / 2, z: b.z + b.d / 2, color: MARK_COLORS.fire });
      hud.drawMap({ x: d.x, z: d.z, yaw: d.yaw }, dots);
    }
    // the HUD's numbers
    const v = st.veh;
    hud.speed(Math.abs(v.speed) * KMH);
    if (st.kind === 'heli') hud.alt((v.y - v.floor) / YS);
    if (st.run) {
      const R = st.run, def = st.mission, sc = R.t + (def.kind === 'mayor' ? v.bumps * BUMP_SECONDS : 0);
      const [cls, txt] = sc <= def.par[0] ? ['', `Gold ${clock(def.par[0] - sc)}`] : sc <= def.par[1] ? ['silver', `Silver ${clock(def.par[1] - sc)}`] : [def.limit - R.t < 15 ? 'late' : 'bronze', `Bronze ${clock(def.limit - R.t)}`];
      hud.clock(R.t, txt);
      hud.el.querySelector('[data-medal]').className = cls;
      if (def.kind === 'mayor') hud.bumps(v.bumps);
      if (def.kind === 'fire') hud.tank(R.tank);
    }
    hud.goal(goalText());
    // effects: steam off a doused roof, the hiker's flare
    if (st.steam && (st.steam.t -= dt) > 0) for (let k = 0; k < 3; k++) spray.emit({ x: st.steam.x + (Math.random() - 0.5) * 0.8, y: st.steam.y + 0.1, z: st.steam.z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.2, vy: 0.6 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.2, life: 1.8, size: 0.25, size1: 1.1, color: '#f4f6f8', alpha: 0.7, alpha1: 0, drag: 0.5 });
    if (tent.visible && Math.random() < dt * 14) spray.emit({ x: tent.position.x + 0.1, y: tent.position.y + 0.12, z: tent.position.z, vx: 0.08, vy: 0.55, vz: 0.04, life: 2.6, size: 0.12, size1: 0.7, color: '#ff4a3a', color1: '#ffb0a0', alpha: 0.85, alpha1: 0, drag: 0.2 });
    spray.update(dt);
    hud.tick(dt);
  }

  return {
    open, start, exit, update,
    get active() { return st.active; },
    /** For tests and tools: the vehicle and the mission now. */
    get state() { return st.active ? { kind: st.kind, x: st.veh?.x, z: st.veh?.z, y: st.veh?.y, yaw: st.veh?.yaw, speed: st.veh?.speed, low: st.veh?.low, mission: st.mission?.id || null, step: st.run?.i ?? null, tank: st.run?.tank ?? null, finished: st.finished, t: st.run?.t ?? 0 } : null; },
    offers,
    /** R8: research this month's board could still pay (gold on every mission, less what a medal already paid). */
    researchLeft() { let n = 0; for (const o of offers()) n += Math.max(0, o.reward[3].research - (st.done[o.id] ? o.reward[st.done[o.id]].research : 0)); return n; },
    /** Tools and tests: the arcade vehicle itself and the level it drives on. */
    get vehicle() { return st.veh; }, get world() { return world; }, get mission() { return st.mission; },
  };
}
