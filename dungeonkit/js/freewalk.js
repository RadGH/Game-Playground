// Dungeon Kit — free walk on the review page (S6, 2026-12-11; was parked since round 2). Browser only.
//
// Walk a built dungeon on foot as a Tabard traveller (Planet Kit's hero: the look made in the Tabard dressing room, else
// a Trailwarden explorer). Feet obey Oathwild's own walk grid (prototypes/oathwild/js/world/dungeon/walk.js createWalk):
// walls, pits, columns, every solid prop, ramps (height from the grid), shut gates and hidden doors. The camera rides a
// boom behind the walker that Oathwild's cameraBoom shortens before it would enter rock, a column or a shut gate, and
// eases back out (never pops); V switches to eyes-height (first person: the body hides).
// Use (E / A / the Use button): pull a lever (its gate rises), take a key (then use its locked door), lift a bar from
// its side, search a hidden door — the same awards Oathwild gives, on the kit's own movers.
//
//   const fw = createFreeWalk({ THREE, scene, camera, renderer, plan, scene3d })
//   await fw.start(x?, z?)     at the main entrance (or a spot); the body loads the first time (a capsule stands in meanwhile)
//   fw.update(dt, { mx, my, lx, ly, run, use, view })   mx right +, my forward +; lx / ly look (radians this frame)
//   fw.walkTo(x, z)  fw.stop()  fw.state → { at, yaw, fits, cameraClear, firstPerson, prompt }  fw.dispose()
import { createWalk } from '../../prototypes/oathwild/js/world/dungeon/walk.js';
import { cameraBoom, boomPoint } from '../../prototypes/oathwild/js/world/dungeon/camera.js';

const WALK = 3.4, RUN = 6.4, BODY = 0.45, BOOM = 5.2, EYE = 1.6;
const PITCH = [-0.55, 1.05];

export function createFreeWalk({ THREE, scene, camera, renderer, plan, scene3d }) {
  const grid = plan.grid;
  const walk = createWalk(grid, { open: {} });
  const me = { x: 0, z: 0, y: 0, yaw: 0, face: 0, speed: 0, turn: 0 };
  let camYaw = 0, pitch = 0.32, boom = BOOM, firstPerson = false, active = false, hero = null, heroLoading = null, prompt = null;
  const keys = new Set(), opened = new Set();
  const anim = [];      // movers easing to where they belong: { mesh, prop, to, k }
  // the stand-in while the body loads (and if it never does): a plain painted capsule, never shown once the body is in
  const standIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.0, 4, 10), new THREE.MeshStandardMaterial({ color: '#79c7b0', roughness: 0.6 }));
  standIn.position.y = 0.85;
  const body = new THREE.Group(); body.name = 'free walk'; body.add(standIn); body.visible = false;
  scene.add(body);
  // a lantern the walker carries: one light made here, never added or removed later (lessons rule 29)
  const lantern = new THREE.PointLight('#ffd8a0', 0, 11, 1.6);
  scene.add(lantern);

  function loadHero() {
    heroLoading ||= import('../../planetkit/js/hero.js').then(async m => {
      const h = m.createHero({ THREE, quality: 'low' });
      await h.ready;
      await h.warm(renderer, camera, scene);    // its shaders and clips built before it shows
      h.group.parent?.remove(h.group);
      body.add(h.group); standIn.visible = false; hero = h;
      return h;
    }).catch(error => { console.warn('dungeon walk: traveller', error); });
    return heroLoading;
  }

  function place(x, z) {
    const s = walk.standAt(x, z);
    me.x = s.x; me.z = s.z; me.y = walk.y(me.x, me.z); me.speed = 0;
  }
  async function start(x = null, z = null) {
    if (x === null) {
      const e = grid.entrances.find(e => e.id === 'main') ?? grid.entrances[0];
      x = e.at[0]; z = e.at[1];
      // a few strides in from the entrance, facing the entrance room's middle (so the camera has open floor behind)
      const room = grid.rooms.find(r => r.id === e.room);
      const h = room ? room.heart ?? [(room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2] : [x, z + 1];
      const d = Math.hypot(h[0] - x, h[1] - z) || 1, step = Math.min(d * 0.6, Math.max(7, d * 0.35));
      me.face = camYaw = Math.atan2(h[0] - x, h[1] - z);
      x += (h[0] - x) / d * step; z += (h[1] - z) / d * step;
    }
    place(x, z);
    active = true; body.visible = !firstPerson;
    boom = BOOM;   // (cameraBoom shortens it at once where rock is closer)
    loadHero();
  }
  function stop() { active = false; body.visible = false; lantern.intensity = 0; keys.clear(); }
  function walkTo(x, z) { place(x, z); boom = BOOM; }

  // ------------------------------------------------------------ use: levers, keys, bars, hidden doors
  const gateOf = id => grid.features.find(f => f.id === id);
  function openFeature(id) {
    if (opened.has(id)) return;
    opened.add(id);
    walk.setOpen(id, true);
    for (const g of scene3d.movers.gates) if (g.f.id === id) anim.push({ mesh: g.mesh, to: g.y0 + g.lift });
    for (const b of scene3d.movers.bars) if (b.f.id === id) anim.push({ mesh: b.mesh, to: b.y0 + 3.2 });
    for (const s of scene3d.movers.secrets) if (s.f.id === id) anim.push({ mesh: s.mesh, to: s.y0 - s.drop });
  }
  function nearest() {
    let best = null;
    const consider = (d, item) => { if (d < (best?.d ?? Infinity)) best = { d, ...item }; };
    for (const f of grid.features) {
      if (!f.at) continue;
      const d = Math.hypot(f.at[0] - me.x, f.at[1] - me.z);
      if (f.kind === 'lever' && d < 2.8 && !opened.has(f.gate)) consider(d, { f, label: f.mechanism === 'bar' ? 'Lift the bar' : 'Pull the lever', act: () => { openFeature(f.gate); for (const l of scene3d.movers.levers) if (l.f.id === f.id) anim.push({ mesh: l.mesh, rot: true, to: -0.9 }); } });
      else if (f.kind === 'key' && d < 2.8 && !keys.has(f.gate) && !opened.has(f.gate)) consider(d, { f, label: 'Take the key', act: () => keys.add(f.gate) });
      else if (f.kind === 'gate' && !opened.has(f.id) && d < 4) {
        if (f.opens === 'key' && keys.has(f.id)) consider(d, { f, label: 'Unlock the door', act: () => openFeature(f.id) });
        else if (f.opens === 'key') consider(d + 2, { f, label: 'Locked: the key is elsewhere', act: null });
        else if (f.opens === 'lever') consider(d + 2, { f, label: 'Shut: a lever opens it', act: null });
        else if (f.opens === 'bar') consider(d + 2, { f, label: 'Barred from the far side', act: null });
      } else if (f.kind === 'secret' && !opened.has(f.id) && d < 3.6) consider(d, { f, label: 'Search the wall', act: () => openFeature(f.id) });
    }
    return best;
  }

  // ------------------------------------------------------------ the frame
  const target = new THREE.Vector3(), want = new THREE.Vector3();
  let cameraClear = true;
  function update(dt, inp = {}) {
    for (const a of anim) {
      if (a.rot) a.mesh.rotation.x += (a.to - a.mesh.rotation.x) * Math.min(1, dt * 4);
      else a.mesh.position.y += (a.to - a.mesh.position.y) * Math.min(1, dt * 2.5);
    }
    if (!active) return;
    // look
    camYaw -= inp.lx ?? 0;
    pitch = Math.max(PITCH[0], Math.min(PITCH[1], pitch + (inp.ly ?? 0)));
    if (inp.view) { firstPerson = !firstPerson; body.visible = !firstPerson; }
    // move, relative to the camera
    const mx = inp.mx ?? 0, my = inp.my ?? 0, mag = Math.min(1, Math.hypot(mx, my));
    const goal = mag > 0.05 ? (inp.run ? RUN : WALK) * mag : 0;
    me.speed += (goal - me.speed) * Math.min(1, dt * 10);
    const prevFace = me.face;
    if (mag > 0.05) {
      const dir = Math.atan2(mx, my) + camYaw;
      const vx = Math.sin(dir) * me.speed * dt, vz = Math.cos(dir) * me.speed * dt;
      const next = walk.settle({ x: me.x, z: me.z }, { x: me.x + vx, z: me.z + vz }, { body: BODY });
      const moved = Math.hypot(next.x - me.x, next.z - me.z);
      me.x = next.x; me.z = next.z;
      if (dt > 0) me.speed = Math.min(me.speed, moved / dt + 0.2);   // pressed into a wall: the body slows, the feet don't slide
      let d = dir - me.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      me.face += d * Math.min(1, dt * 12);
    }
    me.turn = dt > 0 ? Math.atan2(Math.sin(me.face - prevFace), Math.cos(me.face - prevFace)) / dt : 0;
    me.y += (walk.y(me.x, me.z) - me.y) * Math.min(1, dt * 14);
    body.position.set(me.x, me.y, me.z);
    body.rotation.y = me.face;
    if (hero) {
      hero.set({ speed: me.speed, moving: mag > 0.05 && me.speed > 0.3, run: !!inp.run, air: false, vy: 0, swim: 0, turn: me.turn * 0.2, grounded: true });
      hero.update(dt);
    }
    // use
    prompt = nearest();
    if (inp.use && prompt?.act) { prompt.act(); prompt = nearest(); }
    // camera: behind and above, shortened before it would enter rock; first person at the eyes
    target.set(me.x, me.y + EYE, me.z);
    if (firstPerson) {
      camera.position.set(me.x + Math.sin(camYaw) * 0.25, me.y + EYE, me.z + Math.cos(camYaw) * 0.25);
      cameraClear = walk.air(camera.position.x, camera.position.y, camera.position.z);
      camera.lookAt(camera.position.x + Math.sin(camYaw) * Math.cos(pitch), camera.position.y - Math.sin(pitch) * 0.9, camera.position.z + Math.cos(camYaw) * Math.cos(pitch));
    } else {
      const len = cameraBoom(walk, { x: me.x, z: me.z, y: target.y }, camYaw, pitch, BOOM, { radius: 0.3 });
      boom = len < boom ? len : boom + (len - boom) * Math.min(1, dt * 3);   // in at once, back out slowly
      const p = boomPoint({ x: me.x, z: me.z, y: target.y }, camYaw, pitch, Math.max(0.6, boom));
      camera.position.set(p.x, p.y, p.z);
      body.visible = boom > 1.1;   // a camera squeezed against the walker's back would only see a cape
      cameraClear = walk.air(p.x, p.y, p.z);
      want.set(me.x, me.y + EYE - 0.2, me.z);
      camera.lookAt(want);
    }
    lantern.position.set(me.x + Math.sin(me.face) * 0.4, me.y + 2.1, me.z + Math.cos(me.face) * 0.4);
    lantern.intensity = 6;
  }

  return {
    start, stop, update, walkTo, walk,
    get active() { return active; },
    get state() {
      return { at: [me.x, me.y, me.z], yaw: camYaw, speed: me.speed, fits: walk.fits(me.x, me.z, BODY - 0.05), cameraClear, firstPerson, prompt: prompt ? { label: prompt.label, can: !!prompt.act } : null, keys: [...keys], opened: [...opened] };
    },
    dispose() {
      stop();
      scene.remove(body, lantern);
      standIn.geometry.dispose(); standIn.material.dispose();
      hero?.dispose?.();
    },
  };
}
