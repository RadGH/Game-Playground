// Drive Kit — playing with vehicles on a page: spawn them, walk up and get in, change seats, get out, passengers, the
// cameras, the readout and the Tuning panel. The review page and Realm Kit both run this; the host keeps its own walker.
//
//   const S = createDriveSession({ THREE, scene, camera, drive, ground, hud, touchHost, walker, getHero, quality, lag })
//     walker  = { get pos() → [x, y, z], place([x, y, z], [dx, dz] facing) }   the host's walking person
//     getHero = async () → a Planet Kit hero ({ group, tabard, set }) or null   the person who sits in the seat
//   S.spawn(model, at [x, z], yaw, { paint }) → vehicle (drawn)
//   S.update(dt, { look, zoom })   every frame (steps the physics, places riders and the camera when seated)
//   S.seated → the vehicle you sit in (null on foot) · S.near → the vehicle you could get in (null) · S.seat
//   S.enter() · S.exit() · S.swap(i?) · S.fillSeats(veh) (passengers) · S.panel (Tuning) · S.cam (createDriveCamera)
//   S.onAction(name) — keys / buttons from the host while walking ('enter') · S.dispose()
//   H6: the dash shows health (a bar with numbers), the ground under the wheels and its grip; Recover (G) lifts the
//   vehicle to the nearest road within 400 m, else its last safe spot (drive.recover); a wrecked vehicle says so
//   H8 (a game's hooks, Farhaul): S.spawn(…, { shell, marks }) draws a Vehicle Kit shell with module marks;
//   governor(veh, input) → input   the host changes the driver's input every frame (a top-speed cap, no fuel);
//   actions(name, veh) → true      the host takes an action first ('recover' with its own rules, 'tuning' off);
//   hide: ['tuning', …]            dash / touch buttons the host doesn't offer; S.enter / exit as before
import { createVehicleView } from './view.js';
import { createDriveInput } from './input.js';
import { createDriveCamera } from './camera.js';
import { seatRider, createPassenger } from './riders.js';
import { createTuningPanel } from './panel.js';
import { joltLoadMs } from './jolt.js';
import { fmt } from '../../shared/format.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GEAR = g => (g < 0 ? 'R' : g === 0 ? 'N' : String(g));
const GROUND = { water: 'Afloat', aground: 'Aground', paved: 'Paved road', gravel: 'Gravel', dirt: 'Dirt', grass: 'Grass', mud: 'Mud', sand: 'Sand', rock: 'Rock', snow: 'Snow', pad: 'Pad', worked: 'Bare earth' };
import { gripOf } from './fleet.js';
/** A seat faces its own way in the vehicle (a rower faces the stern): the vehicle's turn × the seat's yaw. */
function seatQuat(q, yaw) {
  if (!yaw) return q;
  const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), [x, y, z, w] = q;
  return [x * c - z * s, y * c + w * s, z * c + x * s, w * c - y * s];
}
/** F4: the clip a seat's pose plays (craft seats name their own: row, paddle, stand). */
const poseOf = st => (['pedal', 'row', 'paddle', 'stand'].includes(st.pose) ? st.pose : st.role === 'driver' ? 'drive' : 'sit');

export function createDriveSession({ THREE, scene, camera, renderer = null, drive, ground, hud, touchHost = null, walker, getHero = async () => null, quality = 'medium', lag = null, shadows = false, onSeated = () => {}, governor = null, actions = null, hide = [] }) {
  const views = new Map();
  const passengers = new Map();      // vehicle → [{ rider, seat }]
  let seated = null, seat = -1, hero = null, heroPin = null, near = null, msgT = 0, statT = 0, warmed = false, lastSwitch = -1e9;
  const cam = createDriveCamera({ THREE, camera, ground });
  const camNear = camera.near, camFov = camera.fov;
  const me = { id: 'you' };
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  // ---- HUD: the readout, the seats, the prompt, buttons
  hud.classList.add('dk-hud');
  hud.innerHTML = `
    <div class="dk-prompt" data-prompt hidden><kbd>E</kbd><span></span><button type="button" data-enter>Get in</button></div>
    <div class="dk-dash" data-dash hidden>
      <div class="dk-read"><b data-speed>0</b><small>km/h</small><span class="dk-gear" data-gear>N</span><span class="dk-rpm"><i data-rpmbar></i></span><small data-rpm>0 rpm</small></div>
      <div class="dk-state"><span class="dk-health"><i data-hbar></i></span><small data-health></small><small class="dk-ground" data-ground></small></div>
      <div class="dk-seats" data-seats></div>
      <div class="dk-btns"><button type="button" data-a="exit"><kbd>E</kbd>Get out</button><button type="button" data-a="swap"><kbd>X</kbd>Next seat</button><button type="button" data-a="upright" class="dk-upright" hidden><kbd>Q</kbd>Flip back upright</button><button type="button" data-a="recover"><kbd>G</kbd>Recover</button><button type="button" data-a="camera"><kbd>C</kbd>Camera</button><button type="button" data-a="tuning"><kbd>T</kbd>Tuning</button></div>
    </div>
    <div class="dk-msg" data-msg hidden></div>`;
  const $ = s => hud.querySelector(s);
  for (const a of hide) { const b = hud.querySelector(`.dk-btns [data-a="${a}"]`); if (b) b.remove(); }
  const din = createDriveInput({ touchHost, onAction: a => api.onAction(a), hide });
  const panel = createTuningPanel({ host: document.body, drive, getVehicle: () => seated || near || drive.vehicles[0] || null });
  hud.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (b) { api.onAction(b.dataset.a); b.blur(); return; }
    const s = e.target.closest('[data-seat]'); if (s) api.onAction('seat' + s.dataset.seat);
    if (e.target.closest('[data-enter]')) api.enter();
  });
  function say(text, s = 2.2) { const m = $('[data-msg]'); m.textContent = text; m.hidden = false; msgT = s; }
  function drawSeats() {
    if (!seated) return;
    $('[data-seats]').innerHTML = seated.seats.list.map(s => `<button type="button" data-seat="${s.i}" class="${s.i === seat ? 'on' : s.who != null ? 'taken' : ''}"${s.who != null && s.i !== seat ? ' disabled' : ''}><kbd>${s.i + 1}</kbd>${esc(s.label)}</button>`).join('');
  }

  async function seatHero() {
    hero ||= await getHero();
    if (!hero?.tabard || !seated) return;
    const pivot = hero.group.getObjectByName('hero-pivot'); if (pivot) { pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0); }
    heroPin ||= seatRider(THREE, hero.tabard, hero.group);
    const st = seated.seats.list[seat];
    heroPin.sit(poseOf(st));
    hero.group.visible = true;
  }

  const api = {
    get seated() { return seated; }, get seat() { return seat; }, get near() { return near; },
    cam, panel, input: din, views, passengers, say,
    spawn(model, at, yaw = 0, { paint = null, trim = null, shell = null, marks = null, patch = null } = {}) {
      const veh = drive.addVehicle(model, null, { at, yaw, shell, patch });
      views.set(veh, createVehicleView({ THREE, veh, scene, paint, trim, shadows, marks }));
      lag?.note?.('drive: ' + model + ' spawned');
      return veh;
    },
    remove(veh) {
      if (seated === veh) api.exit(true);
      for (const p of passengers.get(veh) || []) p.rider.dispose();
      passengers.delete(veh);
      views.get(veh)?.dispose(); views.delete(veh); drive.removeVehicle(veh);
    },
    enter(veh = near, seatIndex = 'nearest') {
      if (!veh || seated) return -1;
      const w = walker.pos;
      const i = drive.enter(veh, me, seatIndex, [w[0], w[2]]);
      if (i < 0) { say('Every seat is taken'); return -1; }
      seated = veh; seat = i; din.active = true; lastSwitch = performance.now(); cam.mode = 'chase'; cam.snap();
      $('[data-dash]').hidden = false; $('[data-prompt]').hidden = true;
      drawSeats(); seatHero(); panel.refresh();
      // H6: one seat (the bicycle, the motorbike's stand-in): no "Next seat"
      { const one = veh.seats.list.length < 2, sb = touchHost?.querySelector('[data-a="swap"]'), kb = hud.querySelector('.dk-btns [data-a="swap"]'); if (sb) sb.hidden = one; if (kb) kb.hidden = one; }
      onSeated(true, veh, i);
      lag?.note?.('drive: in ' + veh.model + ' seat ' + i);
      return i;
    },
    exit(force = false) {
      if (!seated) return false;
      const r = drive.exit(me, { force });
      if (!r.ok) { say(r.reason); return false; }
      const veh = seated;
      seated = null; seat = -1; din.active = false; lastSwitch = performance.now();
      $('[data-dash]').hidden = true;
      camera.near = camNear; camera.fov = camFov; camera.updateProjectionMatrix();
      if (hero?.tabard) { heroPin?.stand(); hero.tabard.play('idle', 0.3); hero.set?.({ speed: 0, moving: false, air: false, vy: 0, grounded: true }); }
      walker.place(r.at, [r.at[0] - veh.state.pos[0], r.at[2] - veh.state.pos[2]]);   // facing away from the vehicle
      onSeated(false, veh, -1);
      lag?.note?.('drive: out');
      return true;
    },
    swap(i = null) {
      if (!seated) return -1;
      const j = drive.swap(me, i);
      if (j < 0) { if (i != null && seated.seats.list[i]?.who != null && i !== seat) say('That seat is taken'); return -1; }
      seat = j; drawSeats(); seatHero();
      return j;
    },
    async fillSeats(veh, n = 3) {
      const list = passengers.get(veh) || []; passengers.set(veh, list);
      for (const s of veh.seats.list) {
        if (n <= 0) break;
        if (s.role === 'driver' || s.who != null) continue;
        const rider = createPassenger({ THREE, seed: veh.id * 10 + s.i, quality });
        const k = drive.enter(veh, rider, s.i); if (k < 0) continue;
        list.push({ rider, seat: k }); n--;
        rider.ready.then(async () => {
          // its shaders built before it shows (no mid-drive stall)
          rider.pin.sit(poseOf(veh.seats.list[k]) === 'drive' ? 'sit' : poseOf(veh.seats.list[k]), 0); { const sp = drive.seatPose(veh, k); rider.pin.place(sp.pos, seatQuat(veh.pose.quat, sp.yaw), 1 / 60, sp.feet); }
          if (renderer?.compileAsync) await renderer.compileAsync(rider.group, camera, scene).catch(() => {});
          scene.add(rider.group);
        }).catch(e => console.warn('drivekit passenger', e));
      }
      drawSeats();
      return list;
    },
    emptySeats(veh) {
      for (const p of passengers.get(veh) || []) { drive.exit(p.rider, { force: true }); p.rider.dispose(); }
      passengers.set(veh, []); drawSeats();
    },
    onAction(a) {
      // one key press reaches the drive keys and the host's walking keys: the second one (same moment) is not a new press
      if ((a === 'enter' || a === 'exit') && performance.now() - lastSwitch < 300) return;
      if (actions && actions(a, seated) === true) return;          // H8: the host's own rules first
      if (a === 'enter') { if (seated) api.exit(); else if (near) api.enter(); return; }
      if (!seated) { if (a === 'tuning') panel.toggle(); return; }
      if (a === 'exit') api.exit();
      else if (a === 'swap') api.swap();
      else if (a.startsWith('seat')) api.swap(+a.slice(4));
      else if (a === 'camera') { const m = cam.toggle(); say(m === 'seat' ? (seat === 0 ? 'Hood view' : 'Seat view') : 'Chase view', 1.2); }
      else if (a === 'shiftUp' || a === 'shiftDown') { if (seated.def.gearbox.mode !== 'manual') say('Set the gearbox to "by hand" in Tuning to change gears yourself', 2.5); else seated.shift(a === 'shiftUp' ? 1 : -1); }
      else if (a === 'tuning') panel.toggle();
      else if (a === 'recover') {
        // H6: the nearest road within 400 m, else the last safe spot (recorded every 5 s while driving)
        const r = drive.recover(seated);
        say(r.kind === 'road' ? 'Lifted to the nearest road' : r.kind === 'safe' ? 'Lifted back to the last safe spot' : 'Set upright here (no road near, no safe spot yet)', 2.4);
        lag?.note?.('drive: recovered (' + r.kind + ')'); cam.snap();
      }
      else if (a === 'upright') {
        // V3: lift it back onto its wheels on clear ground (only while it lies on its side or roof, nearly still)
        const r = drive.canRight(seated) ? drive.right(seated) : null;
        if (r?.ok) { say('Back on its wheels', 1.4); lag?.note?.('drive: flipped back upright'); } else say('Only when it lies on its side or roof and has stopped', 2.2);
      }
    },
    update(dt, { look = [0, 0], zoom = 0 } = {}) {
      const d = din.read(dt);
      if (seated && seat === 0) { const g = governor ? governor(seated, d) : d; seated.drive({ throttle: g.throttle, steer: g.steer, brake: 0, handbrake: g.handbrake }); }
      drive.step(dt);
      for (const [, v] of views) v.update();
      // riders: the passengers and you, pinned to the seats at the drawn pose
      for (const [veh, list] of passengers) for (const p of list) if (p.rider.pin) { const sp = drive.seatPose(veh, p.seat), cr = views.get(veh)?.crew?.(p.seat); p.rider.pin.place(sp.pos, seatQuat(veh.pose.quat, sp.yaw), dt, cr?.feet || sp.feet, cr); }
      if (seated) {
        const sp = drive.seatPose(seated, seat);
        const cr = views.get(seated)?.crew?.(seat);
        if (heroPin && hero) { heroPin.place(sp.pos, seatQuat(seated.pose.quat, sp.yaw), dt, cr?.feet || sp.feet, cr); hero.group.visible = cam.mode !== 'seat'; }
        cam.update(dt, seated, { seatPos: sp.pos, seat: seated.seats.list[seat], look: [look[0] + d.look[0], look[1] + d.look[1]], zoom });
        const st = seated.state;
        $('[data-speed]').textContent = fmt(Math.abs(st.forward) * 3.6, { decimals: 0 });
        const craft = seated.craft;
        $('[data-gear]').textContent = craft ? (st.gear > 0 ? 'F' : st.gear < 0 ? 'B' : 'N') : GEAR(st.gear);
        const pedals = !craft && seated.def.kind === 'bike' && seated.def.engine.maxRPM < 300;
        $('[data-rpm]').textContent = craft ? fmt(Math.round(st.rpm), { decimals: 0 }) + (craft === 'sled' ? ' kicks a minute' : seated.def.drive.style === 'pole' ? ' pole pushes a minute' : ' strokes a minute')
          : pedals ? fmt(Math.round(st.rpm), { decimals: 0 }) + ' pedal turns a minute' : fmt(Math.round(st.rpm / 50) * 50, { decimals: 0 }) + ' rpm';
        // H6: health and the ground under the wheels
        $('[data-hbar]').style.width = (seated.health / seated.maxHealth * 100).toFixed(1) + '%';
        $('[data-health]').textContent = seated.wrecked ? 'Wrecked: it will not drive until repaired' : 'Health ' + fmt(Math.ceil(seated.health), { decimals: 0 }) + ' / ' + fmt(seated.maxHealth, { decimals: 0 });
        const gs = [...new Set(seated.surfaces.filter(Boolean))];
        $('[data-ground]').textContent = craft === 'boat' ? (st.aground ? 'Aground: back it off the shore' : 'Afloat · ' + fmt(st.depth, { decimals: 1 }) + ' m deep')
          : craft === 'sled' ? (st.grounded ? (GROUND[st.surface] || st.surface || '') + (st.surface === 'snow' ? ' · gliding' : ' · grinding: no snow') : 'In the air')
            : gs.length ? gs.map(g => (GROUND[g] || g) + ' (grip ×' + fmt(gripOf(g), { decimals: 2 }) + ')').join(' · ') : '';
        $('[data-rpmbar]').style.width = Math.min(100, st.rpm / (craft ? seated.def.drive.rate : seated.def.engine.maxRPM) * 100).toFixed(0) + '%';
        // V3: the flip-back button only while it lies on its side or roof and has (nearly) stopped
        const can = drive.canRight(seated), ub = $('[data-a="upright"]');
        if (ub.hidden === can) { ub.hidden = !can; din.showUpright(can); if (can && !coarse) say('On its side: press Q (controller B) to flip back upright', 3); }   // (phones: the big Flip back button says it)
      } else {
        // on foot: the nearest vehicle within reach offers its seat
        const w = walker.pos;
        const n = drive.nearest(w[0], w[2], 3.2);
        if (n !== near) {
          near = n;
          const p = $('[data-prompt]');
          p.hidden = !near;
          if (near) { p.querySelector('span').textContent = `Get in the ${near.name.toLowerCase()}`; p.querySelector('kbd').hidden = coarse; }
        }
      }
      if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('[data-msg]').hidden = true; }
      statT -= dt;
      if (statT <= 0 && panel.open) {
        statT = 0.25;
        const s = drive.stats;
        panel.stats([
          ['Physics a frame', fmt(s.physicsMs, { decimals: 2 }) + ' ms'], ['Steps this frame', s.frameSteps], ['One step', fmt(s.stepMs, { decimals: 2 }) + ' ms'],
          ['Jolt loaded in', fmt(joltLoadMs(), { decimals: 0 }) + ' ms'], ['Ground patches rebuilt', s.patchSwaps], ['Trees as posts', s.trees], ['Bodies', s.bodies],
        ]);
      }
    },
    /** Shaders for every vehicle and rider built before they show (the host's warm-up). */
    async warm(renderer) {
      if (warmed) return; warmed = true;
      if (renderer?.compileAsync) await renderer.compileAsync(scene, camera).catch(() => {});
    },
    dispose() { for (const v of [...views.keys()]) api.remove(v); din.dispose(); panel.el.remove(); hud.innerHTML = ''; },
  };
  return api;
}
