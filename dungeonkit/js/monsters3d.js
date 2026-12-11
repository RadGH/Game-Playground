// Dungeon Kit — the review page's monsters drawn with Oathwild's own monster models (K4, 2026-12-04). Browser only.
// A plan's encounters name Oathwild monster ids (the themes' rosters); this finds each one's body the way the game does
// (prototypes/oathwild/js/client/render/actors.js bodyFor + library-mobs.js): a Model Library model where
// data/library-mobs.json maps the monster, else its fal.ai body from data/art.json (a recolour where the art row is a
// stand-in: the Deep Troll is the troll, bigger and moss-green), else a Fauna Kit / Quaternius critter (the cave bat).
//
//   const M = createMonsterModels()
//   const g = await M.make(monsterId, { boss })   → { group, update(dt), height } or null (unknown id: the caller keeps a ring)
//   M.lookOf(monsterId)                            → { body, height, tint, critter, library } (tests and the legend)
// A named recolour variant (model-library/data/recolours.json, e.g. 'frost-goblin') works as an id too: its base
// monster's body in its own colours (model-library/js/recolour.js, the hook Deepmark draws its variants with).
// make(id, { recolour }) recolours any body with a spec or a variant name.
import * as THREE from 'three';
import { recolourBody, variant } from '../../model-library/js/recolour.js';

const OW = new URL('../../prototypes/oathwild/', import.meta.url);
const RC = new URL('../../model-library/data/recolours.json', import.meta.url);
let DATA = null;
function data() {
  DATA ??= Promise.all([...['data/monsters.json', 'data/art.json', 'data/critters.json', 'data/library-mobs.json'].map(p => new URL(p, OW)), RC].map(u => fetch(u).then(r => r.json()).catch(e => { if (u === RC) return null; throw e; })))
    .then(([monsters, art, critters, library, recolours]) => ({ monsters: monsters.monsters, art, critters: critters.critters, library, recolours }));
  return DATA;
}

export function lookFor(D, id) {
  const v = !D.monsters[id] && variant(id, D.recolours);
  if (v?.monster) { const base = lookFor(D, v.monster); return base && { ...base, recolour: v.recolour }; }
  const def = D.monsters[id];
  if (!def) return null;
  const art = def.art || id;
  const lib = D.library?.monsters?.[id];
  if (lib && D.library.models?.[lib.model]) return { library: { model: lib.model, height: lib.height || 1.8, clips: D.library.models[lib.model].clips, weapon: D.library.models[lib.model].weapon || {} }, height: lib.height || 1.8 };
  if (D.critters?.[art]) return { critter: D.critters[art], height: D.critters[art].height };
  for (const r of Object.values(D.art.regions || {})) for (const list of Object.values(r.enemies || {})) for (const e of list) {
    if (e.id !== art) continue;
    if (e.status === 'ready') return { body: e.id, height: e.height || 1.8, tint: null };
    if (e.fallback) return { body: e.fallback.body, height: e.fallback.height || 1.8, tint: e.fallback.tint || null };
    return { body: e.id, height: e.height || 1.8, tint: null };
  }
  return { body: art, height: 1.8, tint: null };
}

export function createMonsterModels() {
  const heights = new Map();
  let fal = null, critters = null, lib = null;
  return {
    async lookOf(id) { return lookFor(await data(), id); },
    async make(id, { boss = false, recolour = null } = {}) {
      const D = await data().catch(() => null);
      const spec = D && lookFor(D, id);
      if (!spec) return null;
      let c = null;
      try {
        if (spec.library) {
          lib ??= import('../../prototypes/oathwild/js/client/render/library-mobs.js');
          c = await (await lib).createLibraryBody(spec.library);
        } else if (spec.critter) {
          critters ??= import('../../prototypes/oathwild/js/client/render/critters.js');
          c = await (await critters).createCritter(spec.critter);
          if (spec.critter.lift) c.group.children[0].position.y = spec.critter.lift;
        } else {
          fal ??= import('../../avatar-3d/fal/js/fal.js');
          c = await (await fal).createFalCharacter(spec.body);
          if (!heights.has(spec.body)) { c.group.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(c.group); heights.set(spec.body, Math.max(0.2, b.max.y - b.min.y)); }
          c.group.scale.setScalar(spec.height / heights.get(spec.body));
          if (spec.tint) {
            const tint = new THREE.Color(spec.tint);
            c.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.color.lerp(tint, 0.55); } });
          }
        }
      } catch (e) { console.warn('dungeon review monster', id, e); return null; }
      const rc = recolour || spec.recolour;
      if (rc) recolourBody(c.group, typeof rc === 'string' ? variant(rc, D.recolours)?.recolour : rc);
      c.play?.('idle', 0);
      if (boss) c.group.scale.multiplyScalar(1.12);
      return { group: c.group, update: dt => c.update?.(dt), height: spec.height };
    },
  };
}
