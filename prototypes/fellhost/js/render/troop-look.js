// Fellhost — a troop type's look, built from Tabard (and the Fauna Kit horse for riders). The SAME builder makes the
// near-tier characters and the soldier that is baked for the mid and far tiers, so the three tiers always match.
//
//   const c = await troopCharacter(troop, { faction: 'redmarch' });
//   c.group / c.update(dt) / c.play(act)  — act: idle walk run attack hit die
//   c.bakeClips → the clip list for vat-bake.js
import * as THREE from 'three';
import { createTabard, loadTabardData } from '../../../../avatar-3d/tabard/js/tabard.js';
import { factionSoldier } from '../../../../avatar-3d/tabard/js/heraldry.js';
import { addAnims } from '../../../../avatar-3d/tabard/js/anims-extra.js';

const SETS = { plate: 'faction:plate', mail: 'faction:mail', leather: 'faction:leather', cloth: 'faction:cloth' };
const HAND_SLOTS = new Set(['mainhand', 'offhand']);

/** The weapon decides the attack clip (Tabard extras: thrust for poles, bow for bows, slash for blades). */
export function attackClip(weaponId, D) {
  const it = D?.items?.items?.[weaponId] || {};
  // (2026-12-17, Crownmarch R5) crossbows and guns aim and fire (Tabard's crossbow shot); before, crossbows slashed
  if (/xbow|crossbow|musket|rifle|wpn_gun_/i.test(weaponId || '')) return 'shoot';
  if (/bow/i.test(weaponId) && !/xbow/.test(weaponId)) return 'bow';
  if (it.hold === 'pole' || /spear|partisan|pike/i.test(weaponId)) return 'thrust';
  return 'slash';
}

/** Items a troop wears: the faction's armour set, without its weapons, plus the troop's weapon (+ a shield). */
export async function troopItems(troop, faction) {
  const D = await loadTabardData();
  const look = troop.look || {};
  // (2026-12-17, Crownmarch R5: look.set may also name any Tabard armour set — 'crownwall', 'saltwind' … — worn with the
  // faction's cape and shield, for troops of later ages; the four types stay the faction's own recolours)
  const s = await factionSoldier(look.faction || faction, SETS[look.set] || (look.set && D.items.sets[look.set] ? look.set : SETS.leather));
  const items = s.items.filter(id => !HAND_SLOTS.has(D.items.items[id]?.slot));
  // (2026-12-18, Crownmarch R9) look.wear: Tabard items worn over the set, each one replacing the set's piece in its slot
  // (the field medic: 'belt_fieldgrey_medic' = the satchel belt, 'chest_fieldgrey_medic' = the tunic with a white armband)
  for (const id of [].concat(look.wear || [])) {
    const sl = D.items.items[id]?.slot; if (!sl) continue;
    const i = items.findIndex(x => D.items.items[x]?.slot === sl); if (i >= 0) items.splice(i, 1);
    items.push(id);
  }
  if (look.weapon) items.push(look.weapon);
  if (look.shield) { const sh = s.items.find(id => D.items.items[id]?.slot === 'offhand'); if (sh) items.push(sh); }
  return { items, banner: s.banner, D };
}

let horseMod = null;
async function horseKit() {
  if (!horseMod) horseMod = Promise.all([import('../../../../faunakit/js/models.js'), import('../../../../faunakit/js/rider.js')]);
  return horseMod;
}

/**
 * Build one soldier of a troop type. opts: { faction, body, texSize }. A troop with look.fal is an Oathwild monster.
 * Returns { group, update(dt), play(act), act, bakeClips, tabard, horse, height }.
 */
export async function troopCharacter(troop, opts = {}) {
  // Oathwild's monsters wear their own fal.ai bodies (the same art Oathwild draws them with); a body that fails to load
  // falls back to a Tabard stand-in (look.fallback) so the band still takes the field.
  if (troop.look?.fal) {
    try { return await monsterCharacter(troop); }
    catch (e) { console.warn('[fellhost] monster body', troop.look.fal, 'fell back to a Tabard stand-in:', e?.message || e); return tabardCharacter({ ...troop, look: troop.look.fallback }, opts); }
  }
  return tabardCharacter(troop, opts);
}

let falMod = null;
const falKit = () => (falMod ||= import('../../../../avatar-3d/fal/js/fal.js'));
const falHeight = new Map();
/**
 * An Oathwild monster as a troop: its fal body (models listed in prototypes/oathwild/data/art.json), armed with its own
 * catalog weapon + off hand like Oathwild's actors.js armBody, scaled to its real height. Same object as a Tabard troop.
 */
export async function monsterCharacter(troop) {
  const { createFalCharacter, loadCatalog } = await falKit();
  const look = troop.look;
  const c = await createFalCharacter(look.fal);
  // its weapon and off hand (lessons: an armed monster never fights empty-handed)
  if (c.equip) {
    const cat = await loadCatalog();
    const row = cat.bodies.find(b => b.id === look.fal);
    for (const id of [row?.weapon, row?.offhand]) { const it = id && cat.items.find(i => i.id === id); if (it) await c.equip(it.slot, it.id).catch(() => {}); }
  }
  const group = new THREE.Group(); group.name = 'troop-' + troop.id;
  group.add(c.group);
  if (!falHeight.has(look.fal)) { c.group.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(c.group); falHeight.set(look.fal, Math.max(0.2, b.max.y - b.min.y)); }
  c.group.scale.setScalar((look.height || 1.8) / falHeight.get(look.fal));
  const NAMES = { idle: 'idle', walk: 'walk', run: 'run', attack: 'attack', hit: 'hit', die: 'death' };
  let act = 'idle';
  const play = (a, fade = 0.2) => { act = a; c.play(NAMES[a] || 'idle', fade); };
  const update = dt => c.update(dt);
  const clipSecs = { idle: 2, walk: 1.0, run: 0.7, attack: 1.0, hit: 0.5, die: 1.4 };
  play('idle', 0); c.update(0);
  const LOOP = new Set(['idle', 'walk', 'run']);
  const bakeClips = Object.keys(NAMES).map(a => ({ name: a, seconds: clipSecs[a], loop: LOOP.has(a), play: () => play(a, 0) }));
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, update, play, get act() { return act; }, bakeClips, tabard: { dispose() {} }, horse: null, height: box.max.y, clipSecs, monster: true };
}

async function tabardCharacter(troop, { faction = 'redmarch', body = null, texSize = 512, pace = null, heldScale = 1 } = {}) {
  const { items, banner, D } = await troopItems(troop, faction);
  const look = troop.look || {};
  const t = await createTabard({ body: body || (look.body === 'female' ? 'female' : 'male'), items, banner, texSize, clip: 'idle', pace });
  const x = await addAnims(t);
  const atk = attackClip(look.weapon, D);
  await x.preload(['walk', 'run', atk].filter(n => n !== 'bow' || true)).catch(() => {});
  const group = new THREE.Group(); group.name = 'troop-' + troop.id;
  let horse = null, seat = null, speed = 0, fall = 0, dying = false;
  const NAMES = { idle: 'idle', walk: 'walk', run: 'run', attack: atk, hit: 'hit', die: 'death' };
  if (look.mount) {
    const [{ loadAnimal }, { attachRider }] = await horseKit();
    horse = await loadAnimal('horse_fal', { quality: 'low' });
    group.add(horse.group); group.add(t.group);
    try { seat = attachRider(horse.group, t.group, { saddle: horse.def.saddle }); } catch { seat = null; t.group.position.y = 1.2; }
    NAMES.idle = NAMES.walk = NAMES.run = NAMES.die = 'sit'; NAMES.hit = 'sit';
  } else group.add(t.group);
  // (optional, 2026-12-17 for Crownmarch's Keep: look.scale makes a troop bigger or smaller — on the body, not the root,
  // so the bake, which samples relative to the root, keeps it)
  if (look.scale && look.scale !== 1 && !look.mount) t.group.scale.setScalar(look.scale);
  // (2026-12-22, Crownmarch R12: "guns hard to read at play zoom") heldScale: what is held in the hands drawn bigger — for the
  // baked tiers only (the army's bake passes it; the close, full characters keep their true size), so a gun or a blade still
  // reads on a soldier a few dozen pixels tall
  if (heldScale !== 1) t.group.traverse(o => { if (/@hand_[lr]$/.test(o.name)) o.scale.multiplyScalar(heldScale); });

  let act = 'idle';
  const SPEED = { idle: 0, walk: 1.6, run: troop.mount ? 8 : 3.6, attack: troop.mount ? 3 : 0, hit: 0, die: 0 };
  function play(a, fade = 0.2) {
    act = a; speed = SPEED[a] ?? 0; dying = a === 'die'; fall = 0;
    t.play(NAMES[a] || 'idle', fade);
  }
  function update(dt) {
    if (horse) {
      if (dying) fall = Math.min(1, fall + dt / 0.9);
      // a fallen horse rolls onto its side (the gait has no death)
      horse.group.rotation.z = fall * fall * 1.45; horse.group.position.y = -fall * 0.25;
      horse.update(dt, { speed: dying ? 0 : speed, fallback: speed ? 0 : 0 });
    }
    t.update(dt);
    seat?.update();
    if (horse && dying) { t.group.rotation.z = fall * fall * 1.3; }
  }
  const dur = n => { t.play(n, 0); return t.duration() || 1; };
  const clipSecs = {};
  for (const [a, n] of Object.entries(NAMES)) clipSecs[a] = Math.max(0.5, Math.min(a === 'idle' ? 2.4 : 3, dur(n)));
  if (horse) { clipSecs.walk = 1.1; clipSecs.run = 0.62; clipSecs.idle = 2; clipSecs.die = 1.2; clipSecs.attack = 1.2; clipSecs.hit = 0.5; }
  play('idle', 0);
  const LOOP = new Set(['idle', 'walk', 'run']);
  const bakeClips = Object.keys(NAMES).map(a => ({ name: a, seconds: clipSecs[a], loop: LOOP.has(a), play: () => play(a, 0) }));
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, update, play, get act() { return act; }, bakeClips, tabard: t, horse, height: box.max.y, clipSecs };
}
