// Larkfield — Tabard people in the world (PLAN §4.1, §4.4, §5.3 budget; Lead L4). The farmer and the townsfolk are
// real Tabard bodies (avatar-3d/tabard — read only, never edited here), 512² textures on phones (Tabard's own rule).
// Round 1 dresses everyone in today's Tabard sets: a person's `look.round1` ({ outfit: cloth | leather | sage, hair })
// picks the set (no weapons, capes or circlets — Larkfield has none) and the hair style; skin and hair colour come from
// the look. The wardrobe (round 2) replaces round1 with real `items`.
//
// Budget (rule 22b / Oathwild budget()): only the nearest `people.maxBodiesNear` (tuning; capped at 10 on Low, 14 on
// Medium) within `people.farCopyDistance` get a body; bodies load one at a time and are handed to whoever is nearest.
// The farmer always has one. Everyone's position is the DRAWN one the app gives (rule 51).
//
// Clips: CLIP_MAP is the Larkfield-side clip map onto the CC0 animation library Tabard ships (round 1 stand-ins: till /
// water = Interact, plant = Crouch, harvest = PickUp_Table; round 2 adds the pose clips).
//
//   const people = createPeople(scene, { tune, quality, style })      style(root) = the pixel pass's material patch
//   people.sync([{ id, look, pos: [x, y, z], yaw, clip?, speed?, hidden? }], focus [x, y, z])   once a frame, after moving
//                                             (hidden: keep the body, don't draw it — the farmer inside a closed cab)
//   people.update(dt) · people.get(id) → { tabard, group } | null · people.gesture(id, name) · people.ready(id) → promise
//   people.pin(id, look) / people.unpin(id)   keep a body for someone who is NOT near (the TV presenter, a shop keeper's
//                                             portrait): loaded and posed like everyone, never drawn in the world (R2)
//   people.stats → { people, bodies, loading }
import * as THREE from 'three';
import { createTabard, loadTabardData } from '../../../../../avatar-3d/tabard/js/tabard.js';
import { resolvePreset, PRESET_FORMAT } from '../../../../../avatar-3d/tabard/js/preset.js';
import { PEOPLE_LAYER } from './pixel.js';

export const CLIP_MAP = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', stroll: 'Walk_Formal_Loop', talk: 'Idle_Talking_Loop',
  till: 'Interact', water: 'Interact', use: 'Interact', plant: 'Crouch_Idle_Loop', harvest: 'PickUp_Table', pick: 'PickUp_Table',
  sit: 'Sitting_Idle_Loop', sitTalk: 'Sitting_Talking_Loop', push: 'Push_Loop', fix: 'Fixing_Kneeling', drive: 'Driving_Loop',
  dance: 'Dance_Loop', crouch: 'Crouch_Idle_Loop', lantern: 'Idle_Torch_Loop',
};
/** Dialog gestures (lines' {g:…} tags, PLAN §2.19) → today's clips; round 2 brings the ~28 real gesture layers. */
export const GESTURE_MAP = {
  nod: 'Idle_Talking_Loop', explain: 'Spell_Simple_Idle_Loop', point: 'Spell_Simple_Idle_Loop', shrug: 'Spell_Simple_Idle_Loop',
  wave: 'Interact', beckon: 'Interact', surprise: 'Hit_Chest', laugh: 'Hit_Chest', hand_on_chest: 'Hit_Chest', think: 'Idle_Loop',
  sigh: 'Idle_Loop', cheer: 'Dance_Loop', ta_da: 'Spell_Simple_Shoot',
};
const DROP = new Set(['mainhand', 'offhand', 'back', 'head']);   // no weapons, capes or circlets / helms in Larkfield

/** A person's look → createTabard's inputs (round-1 stand-in: a Tabard set by look.round1.outfit). */
export async function tabardSpec(look = {}) {
  const D = await loadTabardData();
  // the farmer: a versioned Tabard appearance preset from the creator (ui/creator) — drawn exactly as chosen
  if (look?.format === PRESET_FORMAT) { const r = resolvePreset(look, { data: D, game: 'larkfield' }); return { body: r.body, items: r.items.filter(id => !DROP.has(D.items.items[id]?.slot) || D.items.items[id]?.slot === 'head'), look: r.look }; }
  const set = D.items.sets[look.round1?.outfit] || D.items.sets.cloth;
  const items = set.items.filter(id => !DROP.has(D.items.items[id]?.slot));
  const hair = look.round1?.hair || 'short';
  return {
    body: look.body === 'female' ? 'female' : 'male', items,
    look: { skin: { color: look.skin || '#e7b48f' }, hair: { id: hair, color: look.hair?.color || '#4a3426' }, eyes: { id: 'round', color: look.eyes || '#4a3a2a' }, brows: { id: 'soft' }, extras: { id: 'none' }, facialHair: { id: look.beard || 'none' } },
  };
}

export function createPeople(scene, { tune = () => null, quality = 'medium', style = null } = {}) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  const max = () => Math.min(tune('people.maxBodiesNear') ?? 16, quality === 'low' ? 10 : 14);
  const far = () => tune('people.farCopyDistance') ?? 45;
  const P = new Map();        // id → { id, look, pos, yaw, clip, body, pending, root }
  const pins = new Map();     // id → look: bodies kept for a portrait only
  let loading = 0;
  async function give(p) {
    p.pending = true; loading++;
    try {
      const spec = await tabardSpec(p.look);
      const t = await createTabard({ ...spec, clip: 'idle', calm: 0.5 });
      t.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); o.layers.enable(PEOPLE_LAYER); } });
      if (style) style(t.group);
      if (!P.has(p.id) || !p.want) { t.dispose?.(); return; }
      p.body = t; p.clipNow = null; p.root.add(t.group);
    } catch (e) { console.warn('[larkfield] person body', p.id, e?.message); }
    finally { p.pending = false; loading--; }
  }
  function release(p) { if (!p.body) return; p.root.remove(p.body.group); p.body.dispose?.(); p.body = null; }
  const api = {
    group,
    get stats() { return { people: P.size, bodies: [...P.values()].filter(p => p.body).length, loading }; },
    get: id => { const p = P.get(id); return p?.body ? { tabard: p.body, group: p.root, pos: p.pos, yaw: p.yaw } : null; },
    /** Resolves when this person's body is in (portraits wait for it). */
    ready(id) { return new Promise(ok => { const t = setInterval(() => { const p = P.get(id); if (!p || p.body) { clearInterval(t); ok(!!p?.body); } }, 50); }); },
    sync(list, focus = [0, 0, 0]) {
      const seen = new Set();
      for (const s of list) {
        let p = P.get(s.id);
        if (!p) { p = { id: s.id, root: new THREE.Group(), body: null, pending: false }; p.root.name = 'person ' + s.id; group.add(p.root); P.set(s.id, p); }
        p.look = s.look; p.pos = s.pos; p.yaw = s.yaw ?? 0; p.clip = s.clip; p.speed = s.speed ?? 0; p.me = !!s.me; p.hidden = !!s.hidden;
        p.root.position.set(s.pos[0], s.pos[1], s.pos[2]); p.root.rotation.y = p.yaw;
        seen.add(s.id);
      }
      for (const [id, look] of pins) if (!seen.has(id)) {
        let p = P.get(id);
        if (!p) { p = { id, root: new THREE.Group(), body: null, pending: false, pos: [0, 0, 0], yaw: 0, speed: 0 }; p.root.name = 'portrait only ' + id; group.add(p.root); P.set(id, p); }
        p.look = look; p.only = true; p.clip = 'talk'; seen.add(id);
      }
      for (const p of P.values()) if (seen.has(p.id) && !pins.has(p.id)) p.only = false;
      for (const [id, p] of P) if (!seen.has(id)) { release(p); group.remove(p.root); P.delete(id); }
      // the budget: the farmer, then the nearest within reach
      const ranked = [...P.values()].map(p => [p, p.me ? -1 : p.only ? 0 : Math.hypot(p.pos[0] - focus[0], p.pos[2] - focus[2])]).sort((a, b) => a[1] - b[1]);
      ranked.forEach(([p, d], i) => { p.want = p.me || p.only || (i < max() && d < far()); p.root.visible = p.want && !p.only && !p.hidden; });
      for (const [p] of ranked) if (!p.want && p.body) release(p);
      if (!loading) { const next = ranked.find(([p]) => p.want && !p.body && !p.pending); if (next) give(next[0]); }
    },
    pin(id, look) { if (id) pins.set(id, look || P.get(id)?.look || {}); },
    unpin(id) { pins.delete(id); },
    gesture(id, name) { const p = P.get(id); if (!p?.body) return false; p.gestureT = 1.6; return p.body.play(GESTURE_MAP[name] || name, 0.2); },
    update(dt) {
      for (const p of P.values()) {
        if (!p.body) continue;
        if (p.gestureT > 0) { p.gestureT -= dt; if (p.gestureT > 0) { p.body.update(dt); continue; } p.clipNow = null; }
        const want = p.clip || (p.speed > 3.2 ? 'jog' : p.speed > 0.3 ? 'walk' : 'idle');
        if (want !== p.clipNow) { p.body.play(CLIP_MAP[want] || want, 0.2); p.clipNow = want; }
        p.body.update(dt);
      }
    },
  };
  return api;
}
