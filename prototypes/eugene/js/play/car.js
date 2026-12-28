// Eugene Drive — the car: Drive Kit (Jolt Physics: real springs, tyres, engine, gearbox) on the streamed map. The
// ground Jolt drives on is the drawn surface: roads, junction pads, bridge decks over the river, the pressed ground.
// Where two roads cross on different levels the height under you is the one nearest your own (an overpass is a road
// over your head, not a wall); a few probes ahead re-sample the ground patch when the level you will meet differs from
// what it holds. Buildings are solid boxes. Recover lifts the car to the nearest road.
//
//   const car = await createCar({ THREE, scene, camera, renderer, world: chunks, walker, hud, touchHost, lag, quality })
//   car.spawn('sedan', x, z, yaw) · car.session (Drive Kit's) · car.update(dt, { look, zoom }) · car.seated
//   car.refreshSquare(x0, z0, x1, z1) (a square finished building under the car)
import { createDrive } from '../../../../drivekit/js/drive.js';
import { createDriveSession } from '../../../../drivekit/js/session.js';

export async function createCar({ THREE, scene, camera, renderer, world, walker, hud, touchHost, lag = null, quality = 'medium', shadows = true, onSeated = () => {} }) {
  if (!document.querySelector('link[data-drivekit]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../../../drivekit/css/drivekit.css', import.meta.url).href; l.dataset.drivekit = '1';
    document.head.append(l); await new Promise(r => { l.onload = r; l.onerror = r; });
  }
  let nearY = null;                              // the focus vehicle's height: picks the level where roads cross
  const ground = {
    heightAt: (x, z) => world.surfaceAt(x, z, nearY).y,
    waterAt: (x, z) => world.waterAt(x, z),
  };
  const boxes = (x, z, r) => world.solids(x, z, r);
  const surface = (x, z) => { const s = world.surfaceAt(x, z, nearY); return s.on === 'road' || s.on === 'walk' ? 'paved' : world.waterAt(x, z) != null ? 'mud' : 'grass'; };
  const roads = { nearest: (x, z, within = 400) => { const n = world.nearestRoad(x, z, Math.min(within, 600)); return n ? { x: n.x, z: n.z, yaw: Math.atan2(Math.cos(n.heading), Math.sin(n.heading)), tier: n.kind, d: n.dist } : null; } };
  const reachable = (x, z) => !!world.nearestRoad(x, z, 150);
  const drive = await createDrive({ ground, boxes, surface, roads, reachable });
  lag?.note?.('drive: Jolt loaded');
  const S = createDriveSession({
    THREE, scene, camera, renderer, drive, ground, hud, touchHost, lag, shadows, quality,
    walker: { get pos() { return walker.pos; }, place(at, dir) { walker.place(at, dir); } },
    getHero: () => walker.hero,
    hide: ['tuning'],
    onSeated: (on, veh, seat) => { walker.active = !on; onSeated(on, veh, seat); },
  });
  let probeT = 0;
  const api = {
    drive, session: S,
    get seated() { return S.seated; },
    get vehicles() { return drive.vehicles; },
    spawn(model, x, z, yaw) { nearY = world.surfaceAt(x, z, null).y; return S.spawn(model, [x, z], yaw); },
    /** Re-sample the ground under the car when a square near it finished building (the patch held the far elevation). */
    refreshSquare(x0, z0, x1, z1) { for (const v of drive.vehicles) { const p = v.state.pos; if (p[0] > x0 - 300 && p[0] < x1 + 300 && p[2] > z0 - 300 && p[2] < z1 + 300) { drive.refreshGround(x0, z0, x1, z1); return; } } },
    update(dt, { look = [0, 0], zoom = 0 } = {}) {
      const v = S.seated || drive.vehicles[0];
      if (v) nearY = v.state.pos[1] - 0.6;
      // probes ahead: does the patch hold the level we are about to meet? (overpasses, decks, the street under them)
      probeT -= dt;
      if (S.seated && probeT <= 0) {
        probeT = 0.2;
        const st = S.seated.state, vel = st.vel, sp = Math.hypot(vel[0], vel[2]);
        if (sp > 2) for (const ahead of [8, 22, 40]) {
          const x = st.pos[0] + vel[0] / sp * ahead, z = st.pos[2] + vel[2] / sp * ahead;
          const want = world.surfaceAt(x, z, nearY + (vel[1] / sp) * ahead).y, have = drive.groundY(S.seated, x, z);
          if (have != null && Math.abs(want - have) > 1.2) { drive.refreshGround(x - 30, z - 30, x + 30, z + 30); lag?.note?.('drive: ground re-sampled ahead (' + (want - have).toFixed(1) + ' m)'); break; }
        }
      }
      S.update(dt, { look, zoom });
    },
  };
  return api;
}
