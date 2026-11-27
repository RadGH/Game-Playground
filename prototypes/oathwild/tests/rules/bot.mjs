// Test helper: a simple player bot and fight runner for the combat sims (tests + tools/sim-levels.mjs).
import { createCharacter, levelUp, addXp, xpToReach } from '../../js/rules/levels.js';
import { suggestSpend, classDef, castRow, spellSources } from '../../js/rules/classes.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { createWorld, addPlayer, spawnMonster, step, castRefusal } from '../../js/rules/combat.js';
import { makeRng } from '../../js/rules/farhold.js';
import { canWear, profSources } from '../../js/rules/proficiency.js';
import { takeTalent, talentPointsLeft } from '../../js/rules/talents.js';
import { attrTotals } from '../../js/rules/sheet.js';
import { gainSkill } from '../../js/rules/skills-use.js';
import { planReach } from '../../js/rules/casters.js';

/** Talents the bot takes, in order, when it can (the first one it can take each time). */
export const BOT_TALENTS = ['weapon_focus', 'arcane_focus', 'toughness', 'deep_reserves', 'iron_lungs', 'weapon_specialist', 'battle_caster', 'second_wind', 'pack_master', 'fleet_foot'];
export function botTalents(rules, char) {
  for (let g = 0; g < 10 && talentPointsLeft(rules, char) > 0; g++) {
    const ctx = { attrs: attrTotals(rules, char), profs: profSources(rules, char) };
    const id = BOT_TALENTS.find(t => takeTalent(rules, char, t, ctx).ok);
    if (!id) break;
  }
}

/** A character built along `plan` (a list of class ids, one per level after the first), points auto-spent. */
export function buildCharacter(rules, plan, { seed = 1, background = 'farmhand', prefer = [], attrPlan = null, gearLevel = null, gearRarity = 'magic', skills = {} } = {}) {
  const rng = makeRng(seed);
  const first = plan[0];
  // raise what the planned classes require first, then the main class's attributes
  const req = {};
  for (const c of new Set(plan)) for (const [k, n] of Object.entries(classDef(rules, c).requires?.attrs || {})) req[k] = Math.max(req[k] || 0, n);
  const lastAdv = plan.findLast(c => classDef(rules, c).tier !== 'base') || first;
  const primary = classDef(rules, lastAdv).primary;
  const order = [...new Set([...Object.keys(req).sort((a, b) => req[b] - req[a]), ...primary, ...classDef(rules, first).primary])];
  const attrs = suggestedSpread(rules, order.slice(0, 3));
  const made = createCharacter(rules, { id: `hero_${plan.join('_')}_${seed}`, name: 'Bot', background, attributes: attrs, cls: first }, rng);
  if (!made.ok) throw new Error(made.why);
  const char = made.char;
  suggestSpend(rules, char, first, { prefer });
  // use-skills the plan needs (a player raises these by doing them: sneaking past camps, picking locks…)
  for (const [k, v] of Object.entries(skills)) for (let g = 0; g < 5000 && (char.skills[k]?.v || 0) < v; g++) gainSkill(rules, char, k, Object.keys(rules.data.skillsUse.skills[k].gain)[0], 5);
  addXp(rules, char, xpToReach(rules, plan.length));
  for (let i = 1; i < plan.length; i++) {
    const cls = plan[i];
    const attr = char.level % 2 === 1 ? (attrPlan?.[i] || primary[0]) : null;
    const r = levelUp(rules, char, { cls, flags: ['pact_sealed', 'barrow_tome', 'gravecutter_contract'], attr: null });
    if (!r.ok) throw new Error(`level ${i + 1} into ${cls}: ${r.why}`);
    if (r.gained.attrPoint) { const k = attr || primary[0]; char.attrSpent[k] = (char.attrSpent[k] || 0) + 1; }
    for (const c of Object.keys(char.classLevels)) suggestSpend(rules, char, c, { prefer });
    botTalents(rules, char);
  }
  if (gearLevel) outfit(rules, char, gearLevel, rng, gearRarity);
  fillBar(rules, char);
  return char;
}

/**
 * The bar a player would set up: the newest class's spells first, then by power (a multiclass hero whose 8 slots were
 * filled by the first classes would otherwise never cast the advanced class's abilities — found 2026-11-26 when the
 * Paladin lost its level-10 fight holding only Warrior and Cleric spells). One heal is kept if the hero has any.
 */
export function fillBar(rules, char) {
  const known = spellSources(rules, char), order = char.classOrder || [];
  const score = id => { const r = castRow(rules, char, id); return (order.indexOf(known[id].cls) + 1) * 100 + (r.mult || 0) * (r.repeats || 1) * 10 + (r.heal || r.healPower ? 5 : 0); };
  const ids = Object.keys(known).sort((a, b) => score(b) - score(a));
  const heal = ids.find(id => { const r = castRow(rules, char, id); return r.healPower || r.heal; });
  const bar = ids.filter(id => castRow(rules, char, id).mult || castRow(rules, char, id).form).slice(0, heal ? 7 : 8);
  if (heal && !bar.includes(heal)) bar.push(heal);
  char.bar = bar.slice(0, rules.data.classes.rules.barSlots);
}

/** Swap the starter kit for level-appropriate normal items of the same kinds (what a player would have found). */
export function outfit(rules, char, level, rng, rarity = 'magic') {
  for (const [slot, it] of Object.entries(char.gear)) {
    const fresh = rules.rpg.loot.generate(it.baseKey, rarity, rarity === 'magic' ? 'high' : 'mid', { rng, ilvl: level, level });
    if (fresh && canWear(rules, char, fresh, { slot }).ok) char.gear[slot] = fresh;
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * One bot input for player `u`. opts: basic (weapon only, no spells), dodge (roll out of a monster's wind-up that is
 * aimed at it and about to land — what a player does when they see the tell; lessons rule 39).
 */
export function botInput(world, u, { basic = false, dodge = false, dodgeSkill = 1 } = {}) {
  if (u.downed) return { respawn: false };
  const foes = [...world.units.values()].filter(m => m.kind === 'monster' && m.alive);
  if (!foes.length) return {};
  const t = foes.sort((a, b) => dist(a, u) - dist(b, u))[0];
  const d = dist(u, t);
  const dir = [(t.x - u.x) / (d || 1), 0, (t.z - u.z) / (d || 1)];
  const ranged = (u.sheet.holdsRanged || u.sheet.weapon?.weaponCategory === 'magic') && !u.form;
  // a magic weapon fights at its own reach (a ring or a cone of a staff is close work; a wand's bolt is not)
  const reach = u.sheet.caster && !u.form ? planReach(u.sheet.caster) : null;
  const want = reach != null ? Math.min(9, Math.max(1.6, reach * 0.75)) : ranged && !u.form ? 9 : 1.6;
  const move = d > want + 0.5 ? { x: dir[0], z: dir[2] } : (d < want - 3 && Math.hypot(u.x, u.z) < 20 ? { x: -dir[0], z: -dir[2] } : null);
  const input = { aim: { origin: [u.x, 1.5, u.z], dir }, move, attack: d < (reach != null ? reach + 0.5 : ranged ? 30 : 3.5) };
  if (dodge && !u.dash && !u.rush && u.stamina >= world.rules.data.combat.stamina.dodge) {
    // a wind-up aimed at me that lands within the next 0.2 s: roll sideways and a little back
    // dodgeSkill: the share of tells this player reacts to (a hash of the tell, so the world's dice are untouched)
    const sees = m => dodgeSkill >= 1 || ((Math.imul(Math.round(m.windup.started * 20) + 7, 2654435761) ^ m.id.length * 977) >>> 0) % 1000 < dodgeSkill * 1000;
    // only a SPECIAL blow shows a mark (owner report #137); a plain blow is too quick to react to, so the bot never rolls from it
    const w = foes.find(m => m.windup && m.windup.special !== false && m.windup.target === u.id && m.windup.until - world.t < 0.2 && dist(m, u) < (m.ranged ? 99 : (m.reach || 2.2) + 1.5) && sees(m));
    if (w) { const ax = (u.x - w.x) / (dist(u, w) || 1), az = (u.z - w.z) / (dist(u, w) || 1); input.move = { x: az * 0.8 + ax * 0.6, z: -ax * 0.8 + az * 0.6 }; input.dodge = true; return input; }
  }
  if (basic) return input;
  // spells: heal when hurt, otherwise the first damaging one in range that is ready
  // every known spell, biggest cooldown first (a player would arrange their own bar the same way)
  const known = Object.keys(spellSources(world.rules, u.char)).map(id => castRow(world.rules, u.char, id)).sort((a, b) => (b.cooldown || 0) - (a.cooldown || 0)).map(r => r.id);
  for (const id of known) {
    if (castRefusal(world, u, id)) continue;
    const row = castRow(world.rules, u.char, id);
    if (row.form && u.form) continue;
    // a shapeshifter bot fights as the bear when it knows it (the sturdy shape), else the first it has
    if (row.form && known.includes('bear_shape') && id !== 'bear_shape') continue;
    if (row.revive) continue;
    if ((row.heal || row.healPower || row.target === 'ally') && !row.mult) { if (u.hp < u.maxHp * 0.6) { input.cast = { spell: id, at: [u.x, 0, u.z], held: true }; break; } continue; }
    const reach = row.range || row.reach || row.radius || 6;
    if (row.mult && d > reach + 1) continue;
    input.cast = { spell: id, at: [t.x, 0, t.z], held: true };
    break;
  }
  return input;
}

/** Run a fight: players (characters) vs monsters [{ id, level, rank }]. Returns { won, seconds, players, damage }. */
export function runFight(rules, chars, foes, { seed = 7, maxSeconds = 120, spread = 10, basic = false, dodge = false, dodgeSkill = 1 } = {}) {
  const world = createWorld(rules, { seed });
  const players = chars.map((c, i) => addPlayer(world, c, { at: [i * 1.5, 0] }));
  foes.forEach((f, i) => spawnMonster(world, f.id, f.level, [((i % 3) - 1) * 2, spread + Math.floor(i / 3) * 2], { rank: f.rank || 'normal' }));
  const dt = 1 / rules.data.combat.tickHz;
  let damage = 0, taken = 0, dodges = 0, contact = null;   // contact: the first blow either way (the fight, not the walk)
  for (let t = 0; t < maxSeconds; t += dt) {
    const inputs = {};
    for (const p of players) inputs[p.id] = botInput(world, p, { basic, dodge, dodgeSkill });
    const ev = step(world, dt, inputs);
    for (const e of ev) { if (e.t === 'dodge') dodges++; if (contact == null && (e.t === 'hit' || e.t === 'miss')) contact = t; }
    for (const e of ev) if (e.t === 'hit') { if (players.some(p => p.id === e.from) || world.units.get(e.from)?.owner) damage += e.amount; else taken += e.amount; } else if (e.t === 'tick') { if (!players.some(p => p.id === e.to)) damage += e.amount; }
    const monstersLeft = [...world.units.values()].some(m => m.kind === 'monster');
    if (!monstersLeft) return { won: true, seconds: Math.round(t * 10) / 10, players: players.map(p => ({ hp: Math.round(p.hp), maxHp: p.maxHp, downed: !!p.downed })), damage: Math.round(damage), taken: Math.round(taken), dodges, fight: Math.round((t - (contact ?? 0)) * 10) / 10, world };
    if (players.every(p => p.downed)) return { won: false, seconds: Math.round(t * 10) / 10, players: players.map(p => ({ hp: 0, maxHp: p.maxHp, downed: true })), damage: Math.round(damage), taken: Math.round(taken), world };
  }
  return { won: false, seconds: maxSeconds, timeout: true, players: players.map(p => ({ hp: Math.round(p.hp), maxHp: p.maxHp, downed: !!p.downed })), damage: Math.round(damage), taken: Math.round(taken), world };
}
