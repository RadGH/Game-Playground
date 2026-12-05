// Fellhost — the rules it IMPORTS from Oathwild (classes, spells, monsters, loot), plus its own small overlay.
// Nothing of Oathwild's data is copied: its rules engine is booted as is (browser: fetch, node: fs) and read here.
//
//   const R = await loadRules();      { rules, troops, overlay, world, classes: [{ id, name, role, blurb, abilities }], ability(id), rollLoot(rng, level, n) }
import { bootRules } from '../../oathwild/js/rules/boot.js';
import { spellRow } from '../../oathwild/js/rules/spells.js';
import { monsterDef } from '../../oathwild/js/rules/combat.js';
import { rollItem, monsterTable } from '../../oathwild/js/rules/loot.js';

async function readJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`fellhost data ${url} → ${r.status}`);
  return r.json();
}
const here = p => new URL(p, import.meta.url);

/**
 * A foe troop from an Oathwild monster row: its health, average hit, armour, speed, blow timing and bow range.
 * Fellhost keeps only what a mass battle adds (reach in a packed line, morale, spacing, look).
 */
export function monsterTroop(rules, id, row) {
  const m = monsterDef(rules, row.oathwild);
  if (!m) throw new Error(`fellhost: no Oathwild monster ${row.oathwild}`);
  const dmg = Array.isArray(m.dmg) ? (m.dmg[0] + m.dmg[1]) / 2 : (m.dmg || 6);
  const out = { id, ...row, hp: m.hp, atk: Math.round(dmg * 10) / 10, def: Math.round((m.armor || 0) / 2), speed: m.speed || 3.6, every: m.attackEvery || 1.3, oathwildName: m.name };
  if (m.ranged?.range) { out.range = m.ranged.range; out.aim = row.aim ?? 0.5; out.every = Math.max(out.every, 2); }
  if (row.bulk) { out.hp = Math.round(out.hp * (1 + row.bulk)); }
  return out;
}

/** The troops table with every Oathwild-backed foe row filled in. */
export function buildTroops(rules, troopsJson) {
  const out = {};
  for (const [id, row] of Object.entries(troopsJson.troops)) out[id] = row.oathwild ? monsterTroop(rules, id, row) : { id, ...row };
  return out;
}

/** One ability as a field battle uses it: Oathwild's spell row + the overlay's mass-battle numbers. */
export function abilityOf(rules, overlay, id) {
  const row = spellRow(rules, id);
  if (!row) return null;
  const repeats = row.repeats || 1;
  const m = overlay.mass?.[id] || {};
  const kind = id === 'chain_lightning' ? 'chain' : row.target === 'ally' ? 'heal' : row.shape;   // melee around dash bolt ground beam chain heal
  return {
    id, name: row.name, kind, element: row.element || 'physical', mult: row.mult || 0, repeats, repeatEvery: row.repeatEvery || 0.3,
    reach: row.reach || 0, arc: row.arc || 0, radius: row.radius || row.explode?.radius || row.splash || 0, range: row.range || row.dash?.range || 0,
    width: row.width || 0, delay: row.delay || 0, cast: row.cast || 0, cooldown: m.cooldown ?? (row.cooldown || 1), mp: row.mp || 0, mana: m.mana ?? null,
    push: row.knock?.push || 0, down: row.knock?.down || 0, healPower: row.healPower || 0, zone: row.place?.kind === 'zone' ? row.place : null,
    chain: kind === 'chain' ? { ...overlay.chain, arcs: m.targets ?? overlay.chain.arcs } : null,
    // F1 mass-battle caps (overlay.mass): most soldiers a hit / pulse damages, rim damage share, a zone's later pulses
    targets: m.targets ?? null, edge: m.edge ?? 1, zoneMult: m.zoneMult ?? null, zoneTargets: m.zoneTargets ?? null,
    oathwild: { cooldown: row.cooldown || 1, mp: row.mp || 0 }, clip: overlay.castClips?.[id] || null,
  };
}

export async function loadRules({ seed = 1 } = {}) {
  const [rules, troopsJson, overlay, world] = await Promise.all([
    bootRules({ seed }), readJson(here('../data/troops.json')), readJson(here('../data/overlay.json')), readJson(here('../data/world.json')),
  ]);
  const troops = buildTroops(rules, troopsJson);
  const C = rules.data.classes.classes;
  const classes = overlay.order.map(id => {
    const c = C[id], o = overlay.classes[id];
    if (!c || !o) throw new Error(`fellhost: class ${id} missing`);
    return { id, name: c.name, role: c.role, blurb: c.blurb, basic: o.basic, look: o.look, abilities: o.abilities.map(a => abilityOf(rules, overlay, a)) };
  });
  const byClass = Object.fromEntries(classes.map(c => [c.id, c]));
  /** Spoils after a win: Oathwild items rolled from the beaten band's own loot table. */
  function rollLoot(rng, level, monsterIds, n) {
    const items = [];
    const cfg = rules.data.lootTables || rules.data['loot-tables'];
    for (let k = 0; k < n; k++) {
      const mid = monsterIds[Math.floor(rng() * monsterIds.length)] || 'road_thug';
      const m = monsterDef(rules, mid) || monsterDef(rules, 'road_thug');
      const tableId = monsterTable(rules, m);
      const table = (cfg?.tables || {})[tableId] || (cfg?.tables || {}).beast || { kinds: { armour: 1 } };
      const it = rollItem(rules, table, level, rng);
      // the whole Oathwild item (F1.9: it can be WORN — js/sim/gear.js — and drawn on the hero through Oathwild's own
      // look mapping); `level` kept for older saves and prices
      if (it) items.push({ ...it, slot: it.slot || it.type, level: it.ilvl || level });
    }
    return items;
  }
  return { rules, troops, overlay, world, classes, byClass, ability: id => abilityOf(rules, overlay, id), rollLoot };
}
