// Drive Kit — driving in a Realm Kit world. Realm Kit's page loads this only when its Drive button is pressed (Jolt
// downloads then, not before). The realm is just the ground source: realm.groundAt (the drawn 2 m ground) for the
// heightfield patches, the tree trunks and solid rocks near a vehicle as posts.
// V2 (2026-12-10): the trees are Tree Kit's — Realm Kit's trees object (realmkit/js/trees3d.js) gives the standing
// trunks with their ids (saplings and bushes soft) and decides each hit with Tree Kit's felling rules (trees.impact):
// small trees snap and fall along the car's path, big ones stop it; a felled tree is gone for good (the edits list).
//
//   const rd = await createRealmDrive({ THREE, scene, camera, renderer, realm, ctl, input, trees, rocks, lag, getHero, hudHost, touchHost })
//     trees: Realm Kit's trees (near + impact); rocks(x, z, r) → [[x, z, r, top?]] solid rocks (posts that never
//     break; one whose top is under LOW_ROCK above the ground is rolled over)
//     (colliders(x, z, r) → [[x, z, r]] still works in place of both: posts only, nothing breaks)
//   rd.spawn('jeep' | 'rover' | 'bicycle' | 'motorbike' | 'boxtruck')   a vehicle in front of the walker, its driver's
//                                  door toward you
// H6: each wheel's grip from the ground under it (realm-ground.js realmSurface: player roads from realm.edits, generated
// roads by tier, the land's layer), Recover finds the nearest road (realmRoads) and the last-safe-spot rule's "way out"
// is a road or trail within 150 m (realmReachable); `statics` (Build Kit bases: base.driveStatics) pass through.
//   rd.getIn() · rd.onKey(code) → true when Drive Kit used the key · rd.update(dt, inp) · rd.seated · rd.session
// H8 (a game, Farhaul): spawnBar: false (no Bicycle / Jeep / … bar: the game owns its vehicles), governor, actions, hide
// (createDriveSession's hooks), rd.place(model, [x, z], yaw, { shell, paint, marks }) a vehicle at a spot of the game's
// choosing (its footprint kept clear: drive.recover's placement)
import { createDrive } from './drive.js';
import { createDriveSession } from './session.js';
import { joltLoadMs } from './jolt.js';
import { realmSurface, realmRoads, realmReachable } from './realm-ground.js';
import { specFor, PRESETS, presetId } from './drive.js';

/** Rocks standing lower than this above the ground (metres, about knee height) are driven over, not hit. */
export const LOW_ROCK = 0.5;
/** R6 (owner report realmkit 315: "Stuck on a rock that should be no issue to drive over the top of" — a 0.8 m boulder
 *  was a post): rocks up to this high are no post but a HUMP in the drive ground (a dome of the rock's reach and height),
 *  so the tyres climb it; taller ones stay posts. */
export const CLIMB_ROCK = 1.0;
/** The rock humps a set of rocks adds at (x, z): the highest dome (r = reach, top = how high it stands). */
export function rockHump(list, x, z) {
  let h = 0;
  for (const [rx, rz, r, top] of list) { if (!(top >= LOW_ROCK && top < CLIMB_ROCK)) continue; const d = Math.hypot(x - rx, z - rz) / (r + 0.6); if (d < 1) h = Math.max(h, top * (1 - d * d) ** 0.75); }
  return h;
}

export async function createRealmDrive({ THREE, scene, camera, renderer, realm, ctl, input, colliders = null, trees = null, rocks = null, boxes = null, statics = null, lag, getHero, hudHost, touchHost, shadows = false, quality = 'medium', onSeated = () => {}, spawnBar = true, governor = null, actions = null, hide = [] }) {
  if (!document.querySelector('link[data-drivekit]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/drivekit.css', import.meta.url).href; l.dataset.drivekit = '1';
    document.head.append(l); await new Promise(r => { l.onload = r; l.onerror = r; });
  }
  const { latticeHeights } = await import('../../realmkit/js/nodebuild.js');
  const ground = {
    heightAt: (x, z) => { const g = realm.groundAt(x, z) + (rocks ? rockHump(rocks(x, z, 3), x, z) : 0), d = realm.deckAt ? realm.deckAt(x, z) : null; return d !== null && d > g ? d : g; },
    // a batch of the 2 m lattice (exactly the corners groundAt splits into triangles, prefiltered the same way)
    // (Realm Kit W3: a bridge deck is part of the drivable ground where it spans a river — realm.deckAt)
    rows: (x0, z0, s, n, j0, j1) => {
      const h = latticeHeights(realm, x0, z0 + j0 * s, s, n, j1 - j0);
      if (rocks) {
        // the rocks over these rows (asked once), their humps added to the lattice
        const zc = z0 + (j0 + j1) / 2 * s, xc = x0 + n * s / 2, list = rocks(xc, zc, Math.hypot(n * s, (j1 - j0) * s) / 2 + 3).filter(c => c[3] >= LOW_ROCK && c[3] < CLIMB_ROCK);
        if (list.length) for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < n; i++) h[j * n + i] += rockHump(list, x0 + i * s, z0 + (j0 + j) * s);
      }
      if (realm.deckAt) for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < n; i++) { const d = realm.deckAt(x0 + i * s, z0 + (j0 + j) * s); if (d !== null && d > h[j * n + i]) h[j * n + i] = d; }
      return h;
    },
    waterAt: (x, z) => realm.waterAt(x, z),
  };
  // trunks (Tree Kit: they can break) and solid rocks (they never do) as posts
  // R5 (2026-12-11): a rock lower than LOW_ROCK (its 4th number, how high it stands above the ground) is no post —
  // the tyres roll over it, as they would over a knee-high stone
  // R6: and one under CLIMB_ROCK is a hump in the ground instead (rockHump)
  const posts = (f, x, z, r) => (f ? f(x, z, r).filter(c => !(c[3] < (f === rocks ? CLIMB_ROCK : LOW_ROCK))).map(([tx, tz, tr]) => ({ x: tx, z: tz, r: tr })) : []);
  const treeSource = trees ? {
    near: (x, z, r) => [...trees.near(x, z, r), ...posts(rocks, x, z, r)],
    impact: (trunk, hit) => {
      if (!trunk.id) return { broken: false, energyLeft: 0 };             // a rock
      const r = trees.impact(trunk.id, hit);
      if (r.broken) lag?.note?.(`drive: ${trunk.soft ? 'flattened' : 'snapped'} a tree at ${(hit.speed * 3.6).toFixed(0)} km/h (${Math.round(r.energy / 1000)} of ${Math.round(r.needed / 1000)} kJ)`);
      return r;
    },
  } : { near: (x, z, r) => posts(colliders, x, z, r) };
  // R6 (report 312): bridge railings, walls and houses as boxes the vehicles meet
  const drive = await createDrive({ ground, trees: treeSource, boxes, statics, surface: realmSurface(realm), roads: realmRoads(realm), reachable: realmReachable(realm) });
  lag?.note?.('drive: Jolt loaded ' + Math.round(joltLoadMs()) + ' ms');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const W = ctl.walker;
  const S = createDriveSession({
    THREE, scene, camera, renderer, drive, ground, hud: hudHost, touchHost, lag, shadows, quality,
    walker: {
      get pos() { return [W.x, W.y, W.z]; },
      place(at, dir) { W.x = at[0]; W.y = at[1]; W.z = at[2]; W.vx = W.vz = W.vy = 0; W.grounded = true; W.air = false; W.yaw = W.camYaw = Math.atan2(-dir[0], -dir[1]); },
    },
    getHero, governor, actions, hide,
    onSeated: (on, veh, seat) => { input.touch.show(!on && coarse); bar.hidden = on || !spawnBar; onSeated(on, veh, seat); },
  });
  // the spawn bar: add a jeep or a rover in front of you
  const bar = document.createElement('div');
  bar.className = 'dk-spawn';
  bar.innerHTML = '<span>Drive</span><button type="button" data-spawn="bicycle">Bicycle</button><button type="button" data-spawn="motorbike">Motorbike</button><button type="button" data-spawn="jeep">Jeep</button><button type="button" data-spawn="rover">Rover</button><button type="button" data-spawn="boxtruck">Truck</button><button type="button" data-tune><kbd>T</kbd>Tuning</button>';
  hudHost.append(bar);
  bar.hidden = !spawnBar;
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; b.blur();
    if (b.dataset.spawn) api.spawn(b.dataset.spawn); else if (b.dataset.tune != null) S.panel.toggle();
  });
  const MAX = 3;
  /** The flattest dry spot for a 4 × 2.6 m footprint near (x, z), searching out to 40 m (nearest wins among the flat).
   *  R6: and clear of trunks, rocks and the other vehicles (a jeep used to appear round a tree and stay stuck in it). */
  async function flatSpot(x, z, yaw, model = 'jeep') {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    // H6: the model's own footprint (a 7.4 m truck, a 1.8 m bicycle)
    const dm = specFor(PRESETS[presetId(model)]).dims, hw = dm.width / 2 + 0.25, hl = dm.length / 2 + 0.2;
    const rough = (px, pz) => {
      if (drive.footClear(px, pz, yaw, model, 0.4)) return 99;
      if (realm.waterAt(px, pz) != null && realm.waterAt(px, pz) > realm.groundAt(px, pz) - 0.2) return 99;
      let lo = Infinity, hi = -Infinity;
      for (const [a, b] of [[0, 0], [hw, hl], [-hw, hl], [hw, -hl], [-hw, -hl]]) { const h = realm.groundAt(px + a * cy + b * sy, pz - a * sy + b * cy); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      return hi - lo;                      // metres of rise across the footprint
    };
    let best = { x, z, r: rough(x, z), d: 0 };
    if (best.r < 0.7) return best;
    // (#319: searched a few milliseconds a frame — the whole search was ~100 ms in one go)
    let t0 = performance.now();
    for (let ring = 4; ring <= 40; ring += 4) {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * ring, pz = z + Math.sin(a) * ring, r = rough(px, pz);
        if (r + ring * 0.01 < best.r + best.d * 0.01) best = { x: px, z: pz, r, d: ring };
      }
      if (performance.now() - t0 > 4) { await new Promise(r => requestAnimationFrame(() => r())); t0 = performance.now(); }
    }
    return { ...best, steep: best.r > 1.4 };
  }
  const api = {
    drive, session: S, get joltMs() { return joltLoadMs(); },
    get seated() { return S.seated; },
    /** A vehicle 7 m in front of the walker, side on, its driver's (left) door facing you. */
    async spawn(model = 'jeep') {
      if (ctl.mode !== 'walk') return null;
      // at most three: the oldest empty one goes
      if (drive.vehicles.length >= MAX) { const old = drive.vehicles.find(v => v.seats.list.every(s => s.who == null)); if (old) S.remove(old); }
      const fx = -Math.sin(W.yaw), fz = -Math.cos(W.yaw);
      const yaw = Math.atan2(fz, -fx);      // forward = the walker's left, so its left (driver's) side faces the walker
      const reach = 4 + specFor(PRESETS[presetId(model)]).dims.width;
      const at = await flatSpot(W.x + fx * reach, W.z + fz * reach, yaw, model);
      if (at.steep) S.say?.('Steep ground here: it may roll');
      // #319: its ground patch sampled a few rows a frame first (it was one 250-450 ms stop per spawn)
      const patch = await drive.preparePatch(at.x, at.z, 4);
      const veh = S.spawn(model, [at.x, at.z], yaw, { patch });
      const m = S.views.get(veh).model;
      if (renderer.compileAsync) { m.visible = false; await renderer.compileAsync(m, camera, scene).catch(() => {}); m.visible = true; }
      lag?.note?.(`drive: ${model} at ${Math.round(at.x)}, ${Math.round(at.z)} (${at.r.toFixed(1)} m rise across it)`);
      return veh;
    },
    /** H8: a vehicle of the game's at a spot (x, z) facing yaw, set down clear of trunks, rocks, walls and other vehicles. */
    async place(model, at, yaw = 0, { shell = null, paint = null, marks = null } = {}) {
      const veh = S.spawn(model, at, yaw, { shell, paint, marks });
      if (drive.footClear(at[0], at[1], yaw, veh)) drive.recover(veh, { x: at[0], z: at[1], yaw, kind: 'placed' });
      const m = S.views.get(veh).model;
      if (renderer.compileAsync) { m.visible = false; await renderer.compileAsync(m, camera, scene).catch(() => {}); m.visible = true; }
      return veh;
    },
    /** Get into the nearest vehicle (up to 60 m away: the walker steps to its door; tests and the Get in button). */
    getIn() {
      const v = S.near || drive.nearest(W.x, W.z, 60);
      return v ? S.enter(v) : -1;
    },
    /** Keys Drive Kit uses while walking (E get in, T tuning). True = used. */
    onKey(code) {
      if (S.seated) return true;                       // the drive keys own the keyboard while seated
      if (code === 'KeyE' && S.near) { S.onAction('enter'); return true; }
      if (code === 'KeyT') { S.panel.toggle(); return true; }
      return false;
    },
    update(dt, inp) {
      const t0 = performance.now();
      S.update(dt, { look: S.seated ? inp.look : [0, 0], zoom: S.seated ? inp.zoom : 0 });
      const ms = performance.now() - t0;
      if (ms > 8) lag?.note?.('drive ' + Math.round(ms) + ' ms (physics ' + drive.stats.physicsMs.toFixed(1) + ', ground ' + drive.stats.patchMs.toFixed(1) + ', trees ' + drive.stats.treesMs.toFixed(1) + ')');
    },
  };
  return api;
}
