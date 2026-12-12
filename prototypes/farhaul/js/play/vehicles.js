// Farhaul — vehicles on the page (H8): Drive Kit (Jolt) runs the physics of the vehicles near you, the sim decides
// everything else (js/sim/vehicles.js). This module keeps the two in step and draws.
//
//   const vehicles = await createVehicles({ app, world, link, data, tune, THREE })
//   vehicles.sync(view)          after every sim reply: spawn / remove / teleport the physical vehicles, paint, marks,
//                                modules (drive.setModules: the same Jolt settings the card's numbers come from), cargo mass
//                                (drive.setCargo), health, wrecked
//   vehicles.update(dt, inp)     every frame BEFORE world.frame: physics, the drive camera, the driver's reports to the sim
//                                (vehicleMove 4× a second: where it is, its speed for the fuel, the last safe spot), parked
//                                vehicles nudged by the physics, the repair hold
//   vehicles.near(x, z, r)       { thing, dist, label, sub, verb } — your vehicle in reach (the prompt: Get in)
//   vehicles.enter(id) · leave(force) · seated (the sim id you sit in) · driver (true in the driver's seat)
//   vehicles.recover(id) · recall(id) · repairHold(on, id?) · simOf(id) · physOf(id) · stats(id)
// The jeep's governor: Drive Kit's jeep reaches ~137 km/h on the flat; the game caps every vehicle at its design top speed
// (data/vehicles.json topSpeed × the modules' share: js/sim/vehicles.js vehicleStats) — govern() below.
import { createRealmDrive } from '../../../../drivekit/js/realm-drive.js';
import { setLook, setMarks } from '../../../../vehiclekit/js/kit.js';
import { FIXTURES } from '../../../../buildkit/js/fixtures.js';
import { vehicleStats, kindOf, moduleOf, cargoMass, govern } from '../sim/vehicles.js';
import { reasonText } from '../sim/text.js';
import { fmt } from '../../../../shared/format.js';

const MOVE_EVERY = 250;          // ms between the driver's reports (the sim burns fuel by them)
const PARKED_EVERY = 2000;       // ms between checks of a parked vehicle the physics moved

export async function createVehicles({ app, world, link, data, tune, THREE }) {
  const hudHost = document.createElement('div');
  hudHost.id = 'fa-drive-hud'; document.getElementById('app').append(hudHost);
  const W = world.ctl.walker;
  const phys = new Map();          // sim id → Drive Kit vehicle
  const simOfPhys = new WeakMap(); // Drive Kit vehicle → sim id
  const sig = new Map();           // sim id → what was last applied (paint, marks, modules, cargo)
  let seated = null, lastMove = 0, lastParked = 0, outSaid = false;
  const holds = { key: false, ui: false, touch: false };   // the repair hold: R / controller X, the window's button, the touch button
  let holdId = null;
  const sim = id => link.view?.vehicles?.[id] || null;

  // Build Kit bases and placed things are solid for the vehicles (Build Kit's own static boxes; vehicle pads are flat)
  const staticsOf = (x, z, r) => {
    const out = [];
    for (const [id, e] of app.builder.bases || []) if (e.kit.size && e.kit.driveStatics) for (const b of e.kit.driveStatics(x, z, r)) out.push({ ...b, key: id + ':' + b.key });
    for (const f of app.builder.fixtures) {
      if (f.kind === 'vehicle_pad' || Math.abs(f.at[0] - x) > r + 4 || Math.abs(f.at[2] - z) > r + 4) continue;
      const B = FIXTURES[f.kind]; if (!B) continue;
      const y = f.yaw || 0;
      out.push({ key: 'f:' + (f.id || f.kind), kind: 'box', at: [f.at[0], f.at[1] + B.h / 2, f.at[2]], half: [B.w / 2, B.h / 2, B.d / 2], quat: [0, Math.sin(y / 2), 0, Math.cos(y / 2)] });
    }
    return out;
  };
  const rd = await createRealmDrive({
    THREE, scene: world.scene, camera: world.camera, renderer: world.renderer, realm: world.realm, ctl: world.ctl,
    input: { touch: { show: on => app.input.showTouch(on) } },
    trees: world.trees, rocks: (x, z, r) => [...world.detail.colliders(x, z, r), ...(app.piles?.colliders(x, z, r) || []), ...(app.nodes?.colliders(x, z, r) || [])],
    boxes: (x, z, r) => world.towns.colliders(x, z, r), statics: staticsOf,
    getHero: async () => { await world.hero?.ready; return world.hero; }, hudHost, touchHost: document.getElementById('touch-host'),
    quality: world.quality, spawnBar: false, hide: ['tuning'],
    governor: (veh, d) => govern(d, veh.state.forward * 3.6, statsOf(veh), fuelOf(veh)),
    actions: (a, veh) => {
      if (a === 'recover') { api.recover(simOfPhys.get(veh)); return true; }
      if (a === 'tuning' || a === 'shiftUp' || a === 'shiftDown') return true;      // no Jolt tuning or hand gears in the game
      return false;
    },
    onSeated: (on, veh, seat) => onSeated(on, veh, seat),
  });
  world.setDrive(rd.drive);                    // Realm Kit's edits (roads, pads) rebuild the vehicles' ground too
  const S = rd.session, D = rd.drive;
  const statsOf = veh => { const v = sim(simOfPhys.get(veh)); return v ? vehicleStats(data, v) : null; };
  const fuelOf = veh => { const v = sim(simOfPhys.get(veh)); return !v || !kindOf(data, v.kind).fuel ? null : v.fuel; };

  // the game's row in the dash: fuel, the vehicle screen
  const strip = document.createElement('div');
  strip.className = 'fa-veh-strip';
  strip.innerHTML = '<span class="fa-veh-name"></span><span class="fa-veh-fuel"><i class="fa-bar"><i></i></i><small></small></span><button type="button" class="uk-btn uk-small fa-veh-open"><span class="fa-burger"><i></i><i></i><i></i></span>Vehicle</button>';
  hudHost.querySelector('[data-dash]').prepend(strip);
  strip.querySelector('.fa-veh-open').addEventListener('click', e => { e.currentTarget.blur(); if (seated) app.vehicleScreen?.open(seated); });

  // crashes and blows: the raw damage goes to the sim (plating, wrecked: its rules); the sim's health is set back
  D.on('damage', e => {
    const id = simOfPhys.get(e.vehicle); if (!id) return;
    const v = sim(id); if (!v || (v.driver && v.driver !== 'p1')) return;
    link.send('vehicleHit', { vehicle: id, amount: Math.round(e.raw * 10) / 10, kmh: e.kmh != null ? Math.round(e.kmh) : null });
  });

  function onSeated(on, veh, seat) {
    const id = simOfPhys.get(veh);
    if (on) {
      seated = id; outSaid = false;
      document.body.classList.add('fa-driving');
      if ((seat ?? S.seat) === 0) link.send('vehicleEnter', { vehicle: id }).then(ev => { const r = ev.find(x => x.type === 'refused'); if (r) { app.toast(reasonText(r.reason), 'warn'); S.exit(true); } });
      app.screens.prompt(null);
    } else {
      seated = null;
      document.body.classList.remove('fa-driving');
      link.send('vehicleExit', { vehicle: id, at: [W.x, W.y, W.z] });
      report(veh, id, true);
    }
    app.onDriving?.(on);
  }

  /** The vehicle's yaw (radians, the sim's: forward = (sin, cos)). */
  const yawOf = veh => { const q = veh.state.quat; return Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])); };
  function report(veh, id, force = false) {
    const p = veh.state.pos;
    return link.send('vehicleMove', { vehicle: id, at: [p[0], p[1], p[2]], yaw: yawOf(veh), kmh: Math.round(veh.state.forward * 36) / 10, safe: veh.safe ? { x: veh.safe.x, z: veh.safe.z, yaw: veh.safe.yaw } : null, force });
  }

  /** Marks shown on the model: the modules fitted that have one (H7 marks), only those the shell has. */
  const marksOf = v => v.modules.map(m => moduleOf(data, m.id)?.mark).filter(Boolean);

  async function spawn(v) {
    const K = kindOf(data, v.kind);
    const veh = await rd.place(K.preset, [v.at[0], v.at[2]], v.yaw, { shell: K.shell, paint: v.paint, marks: marksOf(v) });
    phys.set(v.id, veh); simOfPhys.set(veh, v.id);
    D.focus = seated ? phys.get(seated) : D.focus;
    apply(v, veh, true);
    return veh;
  }
  function apply(v, veh, fresh = false) {
    const s = sig.get(v.id) || {};
    const model = S.views.get(veh)?.model;
    if (fresh || s.paint !== v.paint) { if (model) setLook(model, { paint: v.paint }); s.paint = v.paint; }
    const mods = JSON.stringify(v.modules);
    if (fresh || s.mods !== mods) {
      D.setModules(veh, v.modules);
      if (model) setMarks(model, marksOf(v));
      s.mods = mods;
    }
    const box = link.view?.containers?.[v.id], kg = box ? cargoMass(data, box.slots) : 0;
    if (fresh || s.kg !== kg) { D.setCargo(veh, kg); s.kg = kg; }
    veh.health = v.health; veh.maxHealth = kindOf(data, v.kind).health; veh.wrecked = v.wrecked;
    sig.set(v.id, s);
  }
  function remove(id) {
    const veh = phys.get(id); if (!veh) return;
    if (seated === id) S.exit(true);
    S.remove(veh); phys.delete(id); sig.delete(id);
  }

  let syncing = false, staticSig = '';
  async function sync(view) {
    if (syncing) return; syncing = true;
    try {
      // a piece or a placed thing came or went: the vehicles' static boxes are read again
      const ss = JSON.stringify([Object.values(view?.bases || {}).map(b => b.rows.length), Object.keys(view?.fixtures || {})]);
      if (ss !== staticSig) { staticSig = ss; D.refreshStatics(); }
      const list = view?.vehicles || {}, sight = tune('vehicle.sight');
      for (const [id] of phys) if (!list[id] || list[id].recall) remove(id);
      for (const v of Object.values(list)) {
        if (v.recall) continue;
        const far = Math.hypot(v.at[0] - W.x, v.at[2] - W.z) > sight;
        let veh = phys.get(v.id);
        if (far && veh && seated !== v.id) { remove(v.id); continue; }
        if (far) continue;
        if (!veh) { veh = await spawn(v); continue; }
        // the sim moved it (recover, recall arrived, another device): set it down there
        const p = veh.state.pos;
        if (seated !== v.id && Math.hypot(p[0] - v.at[0], p[2] - v.at[2]) > 3) { D.recover(veh, { x: v.at[0], z: v.at[2], yaw: v.yaw, kind: 'sim' }); report(veh, v.id); }
        apply(v, veh);
      }
    } finally { syncing = false; }
  }

  const api = {
    rd, drive: D, session: S, hudHost,
    get seated() { return seated; },
    get driver() { return !!seated && S.seat === 0; },
    simOf: id => sim(id), physOf: id => phys.get(id) || null,
    stats: id => { const v = sim(id); return v ? vehicleStats(data, v) : null; },
    sync,
    /** Your vehicle within reach of (x, z): the prompt's thing (Use gets in). */
    near(x, z, r) {
      let best = null;
      for (const v of Object.values(link.view?.vehicles || {})) {
        if (v.recall || v.owner !== 'p1') continue;
        const veh = phys.get(v.id), p = veh ? veh.state.pos : v.at;
        const d = Math.hypot(p[0] - x, p[2] - z) - (kindOf(data, v.kind).halfLength || 1);
        if (d < r && (!best || d < best.dist)) best = { v, dist: d, at: [p[0], p[1], p[2]] };
      }
      if (!best) return null;
      const v = best.v, K = kindOf(data, v.kind), st = vehicleStats(data, v);
      const sub = [`Health ${fmt(Math.ceil(v.health))} / ${fmt(K.health)}`, K.fuel ? `Fuel ${fmt(v.fuel, { decimals: 1 })} / ${fmt(st.tank, { decimals: 1 })} cans` : 'Pedal power', v.wrecked ? 'Wrecked' : null].filter(Boolean).join(' · ');
      return { thing: { id: v.id, kind: 'vehicle', vehicle: v.id, at: best.at }, dist: best.dist, label: v.name, sub, verb: v.wrecked ? 'Get in (wrecked)' : 'Get in' };
    },
    async enter(id) {
      const veh = phys.get(id); if (!veh) return false;
      // the sim hears where you stand first (reach)
      await link.send('move', { at: [W.x, W.y, W.z] });
      return S.enter(veh) >= 0;
    },
    leave(force = false) { return seated ? S.exit(force) : true; },
    async recover(id) {
      const v = sim(id); if (!v) return;
      const veh = phys.get(id);
      const pos = veh ? veh.state.pos : v.at;
      if (veh) await report(veh, id);
      const road = rd.drive && world.realm ? (await import('../../../../drivekit/js/realm-ground.js')).realmRoads(world.realm).nearest(pos[0], pos[2], tune('vehicle.recoverRoad')) : null;
      const ev = await link.send('vehicleRecover', { vehicle: id, road: road ? { x: road.x, z: road.z, yaw: road.yaw } : null, y: pos[1] });
      const r = ev.find(e => e.type === 'refused');
      if (r) { app.toast(r.reason === 'recoverCooldown' && r.readyAt ? `Recover is ready in ${fmt(Math.ceil((r.readyAt - link.clock.now()) / 1000))} s.` : reasonText(r.reason), 'warn'); return; }
      const e = ev.find(x => x.type === 'vehicleRecovered');
      if (veh) { D.recover(veh, { x: e.at[0], z: e.at[2], yaw: e.yaw ?? v.yaw, kind: e.kind }); S.cam.snap?.(); await report(veh, id); }
      app.toast(e.kind === 'road' ? 'Lifted to the nearest road.' : e.kind === 'safe' ? 'Lifted back to its last safe spot.' : 'Set upright where it was (no road near, no safe spot yet).', 'info');
      return e;
    },
    async recall(id) {
      const v = sim(id); if (!v) return;
      const veh = phys.get(id);
      const near = !!(await import('../../../../drivekit/js/realm-ground.js')).realmRoads(world.realm).nearest(v.at[0], v.at[2], tune('vehicle.recallFreeRoad'));
      const ev = await link.send('vehicleRecall', { vehicle: id, nearRoad: near });
      const r = ev.find(e => e.type === 'refused');
      if (r) { app.toast(r.reason === 'noCredits' ? `Recall costs ${fmt(r.need)} credits (you have ${fmt(r.have)}).` : reasonText(r.reason), 'warn'); return; }
      const e = ev.find(x => x.type === 'vehicleRecallStarted');
      app.toast(`${v.name} is on its way to ${e.where === 'pad' ? 'your vehicle pad' : 'the Landing’s garage pad'} (${fmt(Math.round((e.doneAt - link.clock.now()) / 1000))} s${e.paid ? `, ${fmt(e.paid)} credits` : ', free: near a road'}).`, 'info', 4000);
      if (veh) remove(id);
    },
    /** The repair hold (R, controller X, the touch button, the window's button): held down → repairStart, let go → stop. */
    repairHold(on, id = null, src = 'key') { holds[src] = !!on; if (on && id) holdId = id; if (!holds.key && !holds.ui && !holds.touch) holdId = null; },
    get holding() { return holds.key || holds.ui || holds.touch; },
    update(dt, inp) {
      rd.update(dt, inp);
      const now = performance.now();
      if (seated) {
        const veh = phys.get(seated);
        if (veh) {
          // the walker rides along (the corner map, reach, Return home's "moved" check follow the vehicle)
          const p = veh.pose.pos; W.x = p[0]; W.y = p[1]; W.z = p[2];
          if (S.seat === 0 && now - lastMove > MOVE_EVERY) { lastMove = now; report(veh, seated); }
          const v = sim(seated), K = v && kindOf(data, v.kind);
          if (v) {
            strip.querySelector('.fa-veh-name').textContent = v.name;
            const fu = strip.querySelector('.fa-veh-fuel');
            fu.hidden = !K.fuel;
            if (K.fuel) {
              const st = vehicleStats(data, v);
              fu.querySelector('.fa-bar > i').style.width = `${Math.round(Math.min(1, v.fuel / Math.max(0.01, st.tank)) * 100)}%`;
              fu.querySelector('small').textContent = v.fuel > 0 ? `Fuel ${fmt(v.fuel, { decimals: 1 })} / ${fmt(st.tank, { decimals: 1 })} cans · about ${fmt(Math.max(1, Math.round(v.fuel * st.minutesPerCan)))} min` : 'Out of fuel: refuel from the vehicle screen';
              fu.classList.toggle('empty', v.fuel <= 0);
              if (v.fuel <= 0 && S.seat === 0 && !outSaid) { outSaid = true; S.say('Out of fuel: refuel with fuel cans (Vehicle screen)', 3); }
              if (v.fuel > 0) outSaid = false;
            }
          }
        }
      } else if (now - lastParked > PARKED_EVERY) {
        lastParked = now;
        // parked vehicles the physics moved (rolled, pushed) tell the sim where they are now
        for (const [id, veh] of phys) { const v = sim(id); if (v && !v.driver && Math.hypot(veh.state.pos[0] - v.at[0], veh.state.pos[2] - v.at[2]) > 0.6) report(veh, id); }
      }
      // the repair hold
      const me = link.view?.me;
      const holding = holds.key || holds.ui || holds.touch;
      if (holding && !me?.repairing && !seated && !holdBusy && now > holdWait) {
        const id = holdId || api.near(W.x, W.z, tune('vehicle.repairReach'))?.thing.vehicle;
        const v = id && sim(id);
        if (v && v.health < kindOf(data, v.kind).health) {
          holdBusy = true;
          link.send('move', { at: [W.x, W.y, W.z] }).then(() => link.send('repairStart', { vehicle: id })).then(ev => {
            const r = ev.find(e => e.type === 'refused');
            if (r && r.reason !== 'repairing') { app.toast(r.reason === 'needGoods' ? `Repair needs ${fmt(r.need)} ${app.name(r.item, r.need)} (you have ${fmt(r.have)}).` : reasonText(r.reason), 'warn'); holdWait = performance.now() + 1500; }
          }).finally(() => { holdBusy = false; });
        }
      }
      if (!holding && me?.repairing && !holdBusy) { holdBusy = true; link.send('repairStop').finally(() => { holdBusy = false; }); }
    },
  };
  let holdBusy = false, holdWait = 0;
  return api;
}
