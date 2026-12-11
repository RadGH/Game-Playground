// Drive Kit — Tabard people in the seats. The driver plays the library's Driving_Loop, passengers Sitting_Idle_Loop,
// each blended in (no get-in clip exists yet); every frame, after the clip has posed the body, its pelvis is pinned to
// the seat's hip point (Vehicle Kit `seats[i].at`) so it rides the bouncing chassis exactly (Fauna Kit attachRider's
// idea, for a car seat).
//
//   seatRider(tabard, group)          → a seat pin for any Tabard body (the walker's hero or a passenger)
//   pin.sit(pose)                     'drive' | 'sit' — plays the clip (0.4 s blend)
//   pin.place(seatPos, quat, dt)      updates the clip (dt) then puts the pelvis on seatPos, facing the vehicle's way
//   createPassenger({ THREE, seed, quality }) → { ready, group, tabard, dispose }   a dressed townsperson for a seat
export const SIT_CLIP = { drive: 'Driving_Loop', sit: 'Sitting_Idle_Loop', pedal: 'Sitting_Idle_Loop', stand: 'Idle_Loop' };
const TABARD = '../../avatar-3d/tabard/js/';

export function seatRider(THREE, tabard, group) {
  const pel = tabard.bones.pelvis || Object.values(tabard.bones).find(b => /pelvis|hips/i.test(b.name));
  const inv = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion();
  let pose = null;
  return {
    sit(p = 'sit', fade = 0.4) { if (p === pose) return; pose = p; tabard.play(SIT_CLIP[p] || SIT_CLIP.sit, fade); },
    get pose() { return pose; },
    stand() { pose = null; },
    place(seatPos, quat, dt = 0) {
      if (dt) tabard.update(dt);
      q.set(quat[0], quat[1], quat[2], quat[3]);
      group.quaternion.copy(q);
      group.position.set(0, 0, 0);
      group.updateMatrixWorld(true);
      // the pelvis in the group's own frame (the clip moves it), then the group placed so it lands on the seat
      v.setFromMatrixPosition(pel.matrixWorld).applyMatrix4(inv.copy(group.matrixWorld).invert());
      v.applyQuaternion(q);
      group.position.set(seatPos[0] - v.x, seatPos[1] - v.y, seatPos[2] - v.z);
      group.updateMatrixWorld(true);
    },
  };
}

/** A townsperson dressed by trade (Tabard trades), for a passenger seat. */
export function createPassenger({ THREE, seed = 1, quality = 'low' }) {
  const out = { group: new THREE.Group(), tabard: null, pin: null };
  out.group.name = 'drive passenger';
  out.ready = (async () => {
    const [tb, trades] = await Promise.all([import(TABARD + 'tabard.js'), import(TABARD + 'trades.js')]);
    const [W, D] = await Promise.all([trades.loadTrades(), tb.loadTabardData()]);
    const p = { id: 'rider-' + seed, role: 'villager', seed: trades.hashOf('drivekit-rider', seed) };
    const body = trades.hashOf(p.seed, 'body') % 2 ? 'female' : 'male';
    const d = trades.dressFor(p, W, D.items, { sex: body, tools: false });
    const t = await tb.createTabard({ body, items: d.items, clip: 'idle', texSize: quality === 'high' ? 'auto' : 512, clothDetail: 'low' });
    t.sheathe?.(true);
    t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    out.group.add(t.group);
    out.tabard = t;
    out.pin = seatRider(THREE, t, out.group);
    return out;
  })();
  out.dispose = () => { out.group.parent?.remove(out.group); out.tabard?.dispose(); };
  return out;
}
