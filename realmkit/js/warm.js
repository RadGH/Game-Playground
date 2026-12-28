// Realm Kit — no shader is ever built in the middle of a frame (owner 2026-12-10: "sometimes … when flying around or
// zooming in freezes for 5-10 seconds and snaps back to smooth FPS"; Oathwild's 3-9 s freezes were the same thing: a
// Windows graphics driver builds a new shader in one long stop the first time a new material shows up).
//
//   const warm = createShaderWarm({ renderer, scene, camera })
//   await warm.all()          behind the loading screen: every material in the scene now, in its screen and shadow forms
//                             (shared/shader-warm.js warmShaders), then remembered as built
//   warm.guard()              every frame, just before renderer.render: any mesh whose material + kind (instanced,
//                             skinned…) has not been built yet is held out of the picture (its layers emptied, so
//                             neither the camera nor the sun's shadow maps draw it) while its shaders are built off to
//                             the side (KHR_parallel_shader_compile), then let in — a new tree species, rock, water
//                             style or the traveller appears a few frames late instead of freezing the page
//   warm.stats                { warmed, held, released, worstWaitMs, at load: { materials, depth, ms } }
// Anything held is marked in the lag record (lagnote.js), so a lag report shows what was being built.
//
// Built shaders are KEPT: three.js deletes a shader program when the last material using it is disposed, so every time
// the near water window was rebuilt (its old bodies disposed before the new ones were first drawn) the water shaders
// were built again — a fresh freeze on each rebuild. For each program, the first material seen with it is kept from
// being disposed (its dispose() made a no-op), so the program lives for the page's life.
import { warmShaders } from '../../shared/shader-warm.js';
import { note } from './lagnote.js';

const kindOf = o => (o.isInstancedMesh || o.geometry?.isInstancedBufferGeometry ? 'i' : 'm') + (o.isSkinnedMesh ? 's' : '') + (o.isPoints ? 'p' : '') + (o.isLine ? 'l' : '') + (o.geometry?.morphAttributes?.position ? 'M' : '') + (o.instanceColor ? 'c' : '') + (o.receiveShadow ? 'r' : '');
// (Far Wilds C3, 2026-12-28) three.js draws a transparent two-sided material in two passes and sets needsUpdate on it
// for each (WebGLRenderer renderObject / compile prepareMaterial): its version climbs by 4 every frame. Keyed by version,
// every such mesh in view (the knife fan, rift light, blight growth…) was warmed again every frame — two renderer.compile
// calls, each walking the whole scene for its lights (~3-5 ms a frame on a phone). Their version is left out of the key.
const twoPass = m => m.transparent === true && m.side === 2 && m.forceSinglePass === false;
const keysOf = o => (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean).map(m => m.uuid + ':' + (twoPass(m) ? '2p' : m.version) + ':' + kindOf(o));

export function createShaderWarm({ renderer, scene, camera }) {
  const built = new Set(), held = new Map(), kept = new Set();
  // #319: the guard looked at every drawn mesh's material keys (strings) every frame, ~1 ms a frame with ~1500 meshes.
  // A mesh checked once is remembered with its material, the material's version and the flags in its key: unchanged,
  // it is skipped with a few comparisons.
  const okSeen = new WeakMap();
  const same = (o, c) => c.m === o.material && (c.v === o.material.version || twoPass(o.material)) && c.r === o.receiveShadow && c.ic === !!o.instanceColor;
  const mark = o => { if (!Array.isArray(o.material)) okSeen.set(o, { m: o.material, v: o.material.version, r: o.receiveShadow, ic: !!o.instanceColor }); };
  const noop = () => {};
  /** keep each program o's materials use alive (see above) */
  const keep = o => o.traverse(c => {
    if (!c.material) return;
    for (const m of Array.isArray(c.material) ? c.material : [c.material]) {
      const p = renderer.properties.get(m)?.currentProgram;
      if (p && !kept.has(p)) { kept.add(p); m.dispose = noop; stats.kept = kept.size; }
    }
  });
  const stats = { warmed: 0, held: 0, released: 0, worstWaitMs: 0, load: null, log: [] };
  const remember = obj => obj.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && o.material) for (const k of keysOf(o)) built.add(k); });
  return {
    stats,
    async all() {
      const r = await warmShaders(renderer, scene, { camera, scene, into: ['screen'], timeout: 20000 });
      remember(scene); keep(scene); stats.load = r; stats.warmed = built.size;
      return r;
    },
    guard() {
      scene.traverseVisible(o => {
        if (!(o.isMesh || o.isPoints || o.isLine) || !o.material || held.has(o)) return;
        const c = okSeen.get(o); if (c && same(o, c)) return;
        const ks = keysOf(o);
        if (ks.every(k => built.has(k))) { mark(o); return; }
        // ask for its shaders (screen + shadow forms): one three.js already has costs nothing; a new one is started off
        // to the side, and the mesh waits for it out of the picture
        const n0 = renderer.info.programs?.length ?? 0;
        const job = warmShaders(renderer, o, { camera, scene, into: ['screen'], timeout: 10000 });
        if ((renderer.info.programs?.length ?? 0) === n0) { for (const k of ks) built.add(k); keep(o); mark(o); return; }
        // new: hold it out of the picture while its shaders are built
        const mask = o.layers.mask, t0 = performance.now();
        held.set(o, mask); o.layers.mask = 0; stats.held++;
        const name = o.name || o.material.name || o.material.type || 'mesh';
        note('shader held ' + name);
        const entry = { at: Math.round(t0), name, progs: (renderer.info.programs?.length ?? 0) - n0 };
        stats.log.push(entry); if (stats.log.length > 200) stats.log.shift();
        job.finally(() => {
          for (const k of ks) built.add(k); keep(o);
          if (o.layers.mask === 0) o.layers.mask = mask;
          held.delete(o); stats.released++;
          const w = Math.round(performance.now() - t0); stats.worstWaitMs = Math.max(stats.worstWaitMs, w); entry.waitMs = w;
        });
      });
    },
  };
}
