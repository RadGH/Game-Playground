// Oathwild — the standard TOOLTIP TEXT MODEL (owner 2026-11-23: real numbers, standardised). Pure.
// The client's one tooltip renderer draws only what this returns; every number goes through
// shared/format.js (via the bridge). One printer per sentence (lessons rule 4).
//
// Every describe* returns the same shape:
//   { title, kind, icon, rank: { now, max } | null,
//     rows:    [{ label, value }]                 cost / cast / cooldown / range / area (spells), stats (items)
//     lines:   [string]                           what it does, with this character's live numbers
//     auras:   [{ name, text }]                   each status it applies, explained
//     how:     [string]                           "How it's worked out" with this character's numbers
//     compare: [{ label, now, then, diff, better }]   items: against what is worn (green/red)
//     next:    { title, lines, needs } | null     the next rank
//     needs:   [string]                           what is missing to take / use it (empty = fine)
//     reqs:    [{ text, ok }]                     items: each requirement, short ("Requires [[prof:plate|Plate armour]] training")
//     synergy: { parts: [{ name, per, points, max, pct }], pct } | null   spells (D8): what adds to it per point, live
//
// Text may carry linked words, [[id|Label]] (js/rules/terms.js): the client draws them as tappable words that open
// their own small card (report #176), so a card names a rule instead of explaining it inline. Code that shows a line
// outside the card renderer takes the marks out with plainTerms().
//     ok:      bool }                             can it be taken / worn right now
//
//   describeSpell(rules, char, spellId, { rank, cls })
//   describeItem(rules, char, item, { slot })   (a wand / tome / staff / sceptre / focus: what its attack does, js/rules/casters.js)
//   describeAura(rules, unit, statusId)
//   describeTalent(rules, char, talentId)
//   describeNode(rules, char, cls, nodeId)
//   describeClass(rules, char, cls, { flags })
//   describeSkill(rules, char, skillId)
//   enchantLine(def, { ilvl, power, roll })     what a learned enchantment adds to an item ("+6% attack speed")
//   modLine(rules, key, value)                   one stat change as a sentence piece ("+5% maximum health")

import { fmt, fmtHp, fmtPctOf, fmtSign, fmtRange, fmtSecs, describeAffix, handText, cooldownPower, STATUS_POWER_SHARE, makeRng, OFFHAND_DAMAGE as OFFHAND_SHARE } from './farhold.js';
import { sheetOf, attrTotals, shieldBlock, farholdShieldBlock } from './sheet.js';
import { spellRow, targetKind } from './spells.js';
import { castRow, spellSources, classDef, nodeOf, nodeKey, nodeName, nodeMaxRank, levelForRank, nodeRefusal, nodeNeeds, modsForSpell, classRefusal, classPower, rankCapAt, rankLevel, pointsLeft, classRules, requirementGaps, synergyOf, synergyReads } from './classes.js';
import { talentDef, talentRefusal, rowLevel } from './talents.js';
import { canWear, itemNeeds, profSources, attrHave } from './proficiency.js';
import { itemWeight, durabilityOf, isBroken } from './inventory.js';
import { auraNumbers, iconOf, dispelKind, isBeneficial } from './auras.js';
import { skillValue, xpToNext } from './skills-use.js';
import { spellPowerRange, spellMultiplier, monsterDef } from './combat.js';
import { finishCaster, casterKind, attackCard, riderLine, casterForms } from './casters.js';
import { term } from './terms.js';
import { ownLine, isRetired, weaponTrait } from './item-affixes.js';
import { uniqueLines } from './uniques.js';
import { weaponDps } from './dps.js';
import { castSeconds, channelSeconds, castMoveShare } from './casting.js';

export const ELEMENT_NAME = Object.freeze({ physical: 'Physical', fire: 'Fire', ice: 'Frost', lightning: 'Lightning', arcane: 'Arcane', shadow: 'Shadow', holy: 'Holy', nature: 'Nature', poison: 'Poison' });
const KIND_TEXT = { bolt: 'Aimed bolt', ground: 'Placed on the ground', cone: 'In front of you', line: 'A line ahead', self: 'On yourself', beam: 'Held beam' };
const ATTR_NAME = { int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const deg = rad => Math.round(rad * 180 / Math.PI);
const r0 = v => Math.round(v);
const range2 = ([a, b]) => (r0(a) === r0(b) ? fmt(r0(a)) : fmtRange(a, b));
const metres = v => `${fmt(v, { decimals: 1 })} m`;
const pctN = v => fmtPctOf(v * 100);           // 0.25 -> "25%"
const blank = (extra = {}) => ({ title: '', kind: '', icon: null, rank: null, rows: [], lines: [], auras: [], how: [], compare: [], next: null, needs: [], reqs: [], ok: true, ...extra });

/** Stat change text, the one vocabulary for passives, talents, backgrounds and shapes. */
const STAT_TEXT = {
  str: v => `${fmtSign(v)} Strength`, dex: v => `${fmtSign(v)} Dexterity`, con: v => `${fmtSign(v)} Constitution`,
  int: v => `${fmtSign(v)} Intelligence`, wis: v => `${fmtSign(v)} Wisdom`, cha: v => `${fmtSign(v)} Charisma`,
  maxHp: v => `${fmtSign(v)} maximum health`, maxHpPct: v => `${fmtSign(v)}% maximum health`,
  maxMp: v => `${fmtSign(v)} maximum mana`, maxMpPct: v => `${fmtSign(v)}% maximum mana`,
  maxStaminaPct: v => `${fmtSign(v)}% maximum stamina`, staminaRegen: v => `${fmtSign(v)} stamina a second`,
  hpRegen: v => `${fmtSign(v)} health a second`, mpRegen: v => `${fmtSign(v)} mana a second`,
  armor: v => `${fmtSign(v)} armour`, armorPct: v => `${fmtSign(v)}% armour`, magicResist: v => `${fmtSign(v)} magic resistance`,
  dodge: v => `${fmtSign(v)}% dodge chance`, critChance: v => `${fmtSign(v)}% critical chance`, critDamage: v => `${fmtSign(v)}% critical damage`,
  blockChance: v => `${fmtSign(v)}% block chance (with a shield)`, blockPower: v => `${fmtSign(v)} damage stopped by each shield block`, resistAll: v => `${fmtSign(v)}% less damage taken`,
  meleePct: v => `${fmtSign(v)}% melee damage`, rangedPct: v => `${fmtSign(v)}% bow and thrown damage`, spellPct: v => `${fmtSign(v)}% spell damage`,
  healPct: v => `${fmtSign(v)}% healing`, petPct: v => `${fmtSign(v)}% companion damage and health`,
  firePct: v => `${fmtSign(v)}% Fire damage`, icePct: v => `${fmtSign(v)}% Frost damage`, lightningPct: v => `${fmtSign(v)}% Lightning damage`,
  arcanePct: v => `${fmtSign(v)}% Arcane damage`, shadowPct: v => `${fmtSign(v)}% Shadow damage`, holyPct: v => `${fmtSign(v)}% Holy damage`,
  naturePct: v => `${fmtSign(v)}% Nature damage`, poisonPct: v => `${fmtSign(v)}% Poison damage`, physicalPct: v => `${fmtSign(v)}% Physical damage`,
  movePct: v => `${fmtSign(v)}% move speed`, castMovePct: v => `Walk while casting or channelling at ${fmtSign(v)}% of your speed (moving no longer stops a spell)`, hastePct: v => `${fmtSign(v)}% attack speed`, cooldownPct: v => `${fmtSign(-v)}% spell cooldowns`,
  threatPct: v => `${fmtSign(v)}% threat`, carry: v => `${fmtSign(v)} kg carry weight`, priceCut: v => `${fmtSign(-v)}% shop prices`,
  lifeSteal: v => `${fmtSign(v)}% of weapon damage back as health`, thorns: v => `attackers take ${fmtPctOf(v * 100)} of their hit back`,
  enchantSlots: v => `${fmtSign(v)} enchantment slot on each item`,
  // a mastery of one weapon kind (owner 2026-11-26)
  daggerPct: v => `${fmtSign(v)}% damage with daggers`, swordPct: v => `${fmtSign(v)}% damage with swords`, axePct: v => `${fmtSign(v)}% damage with axes`,
  macePct: v => `${fmtSign(v)}% damage with maces and hammers`, spearPct: v => `${fmtSign(v)}% damage with spears`, staffPct: v => `${fmtSign(v)}% damage with staves`,
  twohandPct: v => `${fmtSign(v)}% damage with two-handed weapons`, bowPct: v => `${fmtSign(v)}% damage with bows`, crossbowPct: v => `${fmtSign(v)}% damage with crossbows`,
  wandPct: v => `${fmtSign(v)}% spell power while holding a wand`, scepterPct: v => `${fmtSign(v)}% spell power while holding a sceptre`,
};
export const STAT_TEXT_KEYS = Object.freeze(Object.keys(STAT_TEXT));
export function modLine(rules, key, value) {
  const f = STAT_TEXT[key];
  return f ? f(Math.round(value * 100) / 100) : '';
}
const modLines = (rules, mods = {}) => Object.entries(mods).map(([k, v]) => modLine(rules, k, v)).filter(Boolean);

// ---------------------------------------------------------------- statuses

/** One status as a sentence, from its numbers. `power` = the DoT base it would land with. */
function statusSentence(rules, id, over = {}, { power = 0, bonusSeconds = 0, strength = 1, stackMax = null } = {}) {
  const row = { ...(rules.statuses[id] || {}), ...over };
  const name = row.name || id;
  const secs = (row.seconds || 4) + bonusSeconds;
  const k = strength || 1;
  const parts = [];
  if (row.perSecond > 0) {
    const total = row.perSecond * power * secs;
    parts.push(`${fmtHp(total)} ${ELEMENT_NAME[row.element] || ''} damage over ${fmtSecs(secs)}`.replace('  ', ' '));
  }
  if (row.healPerSecond > 0) parts.push(`heals ${pctN(row.healPerSecond * secs * k)} of maximum health over ${fmtSecs(secs)}`);
  if (row.takeMore) parts.push(`takes ${pctN(row.takeMore * k)} more damage`);
  if (row.dealLess) parts.push(`deals ${pctN(row.dealLess * k)} less damage`);
  if (row.damage) parts.push(`deals ${pctN(row.damage * k)} more damage`);
  if (row.resist) parts.push(`takes ${pctN(Math.min(0.8, row.resist * k))} less damage`);
  if (row.haste) parts.push(`attacks ${pctN(row.haste * k)} faster`);
  if (row.move) parts.push(`moves ${pctN(row.move * k)} faster`);
  if (row.slow || row.slowPerStack) parts.push(`moves ${pctN(row.slow || row.slowPerStack)} slower${row.slowPerStack ? ' per stack' : ''}`);
  if (id === 'root') parts.push('cannot move');
  if (id === 'sleep') parts.push('cannot act until hit');
  if (id === 'fear') parts.push('runs away');
  if (id === 'silence') parts.push('cannot cast');
  if (id === 'stagger') parts.push('is stunned');
  const stacks = stackMax ? `, stacking up to ${fmt(stackMax)}` : '';
  const what = parts.length ? parts.join(', ') : 'is marked';
  // "11 Fire damage over 4s" already says how long: no "… for 4s" after it (report #176: no repeats in cards)
  const lasts = parts.some(p => p.endsWith(`over ${fmtSecs(secs)}`)) ? '' : ` for ${fmtSecs(secs)}`;
  return { name, text: `${name}: ${what}${lasts}${stacks}.` };
}

// ---------------------------------------------------------------- spells

function shapePhrase(row) {
  switch (row.shape) {
    case 'bolt': return row.explode ? `to everything within ${metres(row.explode.radius)} where it bursts — on the first enemy it hits, or ${metres(row.range || 34)} away` : `to the first enemy it hits, up to ${metres(row.range || 34)} away${row.splash ? `, and half that to everything within ${metres(row.splash)} of it` : ''}`;
    case 'ground': return `to everything within ${metres(row.radius || 3)} of a spot up to ${metres(row.range || 20)} away`;
    case 'melee': return `to everything in a ${deg(row.arc || 1.6)}° arc ${metres(row.reach || 3)} in front of you`;
    case 'around': return `to everything within ${metres(row.radius || 3)} of you`;
    case 'beam': return `to everything in a ${metres(row.width || 1.6)} wide line ${metres(row.range || 20)} long`;
    case 'dash': return `as you dash up to ${metres(row.dash?.range || row.range || 10)}, to everything on the way`;
    default: return `to everything within ${metres(row.radius || 3)} of you`;
  }
}

/** The power range a spell's numbers start from, and how it is made, in words. */
function powerWords(rules, sheet, row) {
  const pr = spellPowerRange(rules, sheet, row);
  let src;
  if (row.powerFrom === 'blend') src = 'half your weapon, half your spell power';
  else if (row.powerFrom === 'blendRanged') src = 'half your bow, half your spell power';
  else if (row.mult && (row.element || 'physical') === 'physical') src = sheet.holdsRanged && row.shape === 'bolt' ? 'your bow' : 'your weapon';
  else if (row.healPower) src = 'your healing power (Wisdom)';
  else src = `spell power (${ATTR_NAME[row.school === 'song' ? 'cha' : rules.data.attributes.schoolAttr[row.element] || 'int']})`;
  return { range: pr, words: src };
}

/** Lines for one spell row (also used for a next-rank preview). */
function spellLines(rules, char, sheet, row) {
  const lines = [], auras = [], how = [];
  const el = ELEMENT_NAME[row.element] || 'Physical';
  const pw = powerWords(rules, sheet, row);
  const k = spellMultiplier(sheet, row);
  const hit = pw.range.map(v => v * k);
  const reps = row.repeats || 1, n = row.projectiles || 1;
  if (row.mult) {
    let s = `Deals ${range2(hit)} ${el} damage ${shapePhrase(row)}`;
    if (n > 1) s = `Looses ${fmt(n)} bolts in a fan, each dealing ${range2(hit)} ${el} damage to the first enemy it hits`;
    if (reps > 1) s += `, ${fmt(reps)} times over ${fmtSecs(reps * (row.repeatEvery || 0.5))}`;
    if (row.channel) s = `Channelled: deals ${range2(hit)} ${el} damage ${shapePhrase(row)} ${fmt(reps)} times, once every ${fmtSecs(row.repeatEvery || 0.5)}, for as long as you keep channelling`;
    if (row.delay) s += `, landing ${fmtSecs(row.delay)} after you cast`;
    // a scattered storm (Meteor Storm): each stone has its own spot and a small blast, so the line says so
    if (row.scatter) s = `Calls ${fmt(reps)} burning stones over ${fmtSecs(reps * (row.repeatEvery || 0.3))} onto spots within ${metres(row.radius || 6)} of a point up to ${metres(row.range || 20)} away; each deals ${range2(hit)} ${el} damage to everything within ${metres(row.scatter.radius || 2)} of where it lands, marked on the ground ${fmtSecs(row.scatter.warn || 0)} before`;
    lines.push(s + '.');
    const parts = [`${cap(pw.words)} ${range2(pw.range)}`, `${fmtPctOf((row.mult || 0) * 100)} (${row.name}${row.rank > 1 ? ` rank ${row.rank}` : ''})`];
    const cdk = cooldownPower(row.cooldown);
    if (cdk !== 1) parts.push(`${fmt(cdk)} (its ${fmtSecs(row.cooldown)} cooldown)`);
    const lvlP = row.levelPower ?? row.classPower ?? 1;
    if (lvlP !== 1 && row.cls) parts.push(`${fmt(lvlP)} (${classDef(rules, row.cls).name} level ${char.classLevels[row.cls]})`);
    if (row.synergy?.pct) parts.push(`${fmt(row.synergy.mult)} (synergies)`);
    const sch = sheet.school?.[row.element || 'physical'] || 0;
    if (sch) parts.push(`${fmt(1 + sch / 100)} (${fmtSign(sch)}% ${el})`);
    if ((row.castPower || 1) !== 1) parts.push(`${fmt(row.castPower)} (its ${fmtSecs(row.cast)} cast)`);
    how.push(`${parts.join(' x ')} = ${range2(hit)} per hit, before armour.`);
    how.push(`Critical hits (${fmtPctOf(sheet.critChance + (row.critBonus || 0))} chance) deal ${fmtPctOf(sheet.critDamage)} more.`);
  }
  if (row.target === 'ally' && row.healPower) {
    const h = (pw.range).map(v => v * row.healPower * (row.classPower || 1) * (row.castPower || 1));
    lines.push(row.channel && reps > 1
      ? `Channelled: restores ${range2(h)} health to the ally you aim at (or you), up to ${metres(row.range || 20)} away, ${fmt(reps)} times, once every ${fmtSecs(row.repeatEvery || 0.5)}, while you keep channelling.`
      : `Restores ${range2(h)} health to the ally you aim at (or you), up to ${metres(row.range || 20)} away.`);
    how.push(`${pw.words} ${range2(pw.range)} x ${fmtPctOf(row.healPower * 100)}${(row.classPower || 1) !== 1 ? ` x ${fmt(row.classPower)} (class level)` : ''}${(row.castPower || 1) !== 1 ? ` x ${fmt(row.castPower)} (its ${fmtSecs(row.cast)} cast)` : ''} = ${range2(h)}.`);
  }
  if (row.heal && row.shape !== 'beam') {
    const amt = sheet.maxHp * row.heal * (row.classPower || 1) * (1 + (sheet.mods?.healPct || 0) / 100);
    const who = row.target === 'ally' ? `the ally you aim at within ${metres(row.range || 8)} (or you)` : row.allies ? `you and allies within ${metres(row.allies)}` : 'you';
    lines.push(`Heals ${who} for ${fmtPctOf(row.heal * 100 * (row.classPower || 1))} of maximum health (${fmtHp(amt)} for you).`);
  }
  if (row.heal && row.shape === 'beam') lines.push(`Heals you for ${pctN(row.heal)} of the damage it deals.`);
  if (row.leech) lines.push(`Heals you for ${pctN(row.leech)} of the damage dealt.`);
  if (row.onHit?.heal) lines.push(`Each hit heals you for ${pctN(row.onHit.heal)} of maximum health (${fmtHp(sheet.maxHp * row.onHit.heal)}).`);
  if (row.onHit?.healAllies) lines.push(`Each hit heals you and allies within 12 m for ${pctN(row.onHit.healAllies)} of maximum health.`);
  if (row.barrier) lines.push(`Shields ${row.allies ? `you and allies within ${metres(row.allies)}` : 'you'} for ${pctN(row.barrier.share)} of maximum health (${fmtHp(sheet.maxHp * row.barrier.share)} for you) for ${fmtSecs(row.barrier.seconds || 10)}.`);
  if (row.selfBuff) lines.push(`For ${fmtSecs((row.selfBuff.seconds || 6) + (row.bonusSeconds || 0))}: ${statusSentence(rules, 'x', { ...row.selfBuff, name: row.selfBuff.name }, {}).text.replace(/^[^:]+: /, '').replace(/( for [\d.]+s)?\.$/, '')}.`);
  for (const b of row.buffs || []) {
    const st = statusSentence(rules, b.id, b, { bonusSeconds: row.bonusSeconds || 0 });
    lines.push(`Gives ${row.allies ? `you and allies within ${metres(row.allies)}` : 'you'} ${st.text}`);
  }
  if (row.place) {
    const p = row.place;
    const bits = [];
    if (p.strike?.mult) bits.push(`strikes up to ${fmt(p.strike.targets || 8)} enemies for ${range2(pw.range.map(v => v * p.strike.mult * (row.classPower || 1)))} ${el} damage`);
    if (p.heal) bits.push(`heals allies inside for ${pctN(p.heal * (row.classPower || 1))} of maximum health (${fmtHp(sheet.maxHp * p.heal * (row.classPower || 1))} for you)`);
    if (p.debuff) bits.push(`leaves enemies inside ${statusSentence(rules, p.debuff.id, p.debuff).name}`);
    if (p.buff) bits.push(`gives allies inside ${statusSentence(rules, p.buff.id, p.buff).name}`);
    lines.push(`Leaves a zone ${metres((p.radius || row.radius || 4) * 2)} across for ${fmtSecs((p.seconds || 6) + (row.bonusSeconds || 0))}: every ${fmtSecs(p.every || 1)} it ${bits.join(' and ')}.`);
    if (p.debuff) auras.push(statusSentence(rules, p.debuff.id, p.debuff));
  }
  for (const a of row.applies || []) {
    const sr = rules.statuses[a.id];
    if (!sr) continue;
    const power = avgOf(hit) * STATUS_POWER_SHARE * (row.statusMult || 1);
    const st = statusSentence(rules, a.id, a.over, { power, bonusSeconds: row.bonusSeconds || 0, strength: row.statusStrength || 1, stackMax: a.stackMax });
    auras.push(st);
    lines.push(`Leaves ${st.name}${a.stackMax ? ` (stacks up to ${fmt(a.stackMax)})` : ''}.`);
  }
  if (row.knock?.stagger) lines.push(`${term('status:stagger', 'Stuns')} for ${fmtSecs(row.knock.stagger)}.`);
  if (row.knock?.push) lines.push(`Knocks targets back ${metres(row.knock.push)}.`);
  if (row.pullIn?.metres) lines.push(`Pulls targets up to ${metres(row.pullIn.metres)} toward you.`);
  if (row.taunt) lines.push(`Enemies within ${metres(row.taunt.radius || 6)} attack you for ${fmtSecs(row.taunt.seconds || 3)}.`);
  if (row.onHit?.taunt) lines.push(`Each enemy hit attacks you for ${fmtSecs(row.onHit.taunt)}.`);
  if (row.ricochet) lines.push(`Jumps to ${fmt(row.ricochet.bounces)} more enemies within ${metres(row.ricochet.range || 8)}, each jump ${pctN(row.ricochet.keep || 0.8)} of the last.`);
  if (row.pierce) lines.push(`Passes through ${fmt(row.pierce)} enemies.`);
  if (row.pen) lines.push(`Ignores ${pctN(Math.min(0.85, row.pen))} of the target's ${term('armour', 'armour')}.`);
  if (row.critBonus) lines.push(`${fmtSign(row.critBonus)}% ${term('crit', 'critical')} chance with this spell.`);
  if (row.execute) lines.push(`Deals ${pctN(row.execute.mult)} more damage to enemies below ${pctN(row.execute.below)} health.`);
  if (row.hpCost) lines.push(`Costs ${pctN(row.hpCost)} of your health (${fmtHp(sheet.maxHp * row.hpCost)}).`);
  if (row.revive) lines.push(`Brings a fallen ally within ${metres(row.range || 8)} back with ${pctN(row.revive.share)} of their health.`);
  if (row.pet || row.summon) {
    const id = row.pet || row.summon.def;
    const count = row.count || row.summon?.count || 1;
    const def = monsterDef(rules, id, { companion: true });
    if (def) {
      const pk = (row.petPower || 1) * (1 + (sheet.petPct || 0) / 100);
      const e = rules.rpg.makeEnemy(def, sheet.level, makeRng(1));
      lines.push(`Summons ${fmt(count)} ${def.name}${count > 1 ? 's' : ''} (${fmtHp(e.hp * pk)} health, hits for ${range2(e.dmg.map(v => v * pk))})${row.summon?.lifetime ? ` for ${fmtSecs(row.summon.lifetime)}` : ''}; casting it again calls them anew.`);
    }
  }
  if (row.form) {
    const f = row.form;
    const st = Object.entries(f.stats || {}).map(([k2, v]) => modLine(rules, k2 === 'thorns' ? 'thorns' : k2, k2 === 'thorns' ? v : v * 100)).filter(Boolean);
    lines.push(`Become a ${f.name}: ${st.join(', ')}. Cast again to return to your own body.`);
    if (f.basic) {
      const base = f.basic.element && f.basic.element !== 'physical' ? sheet.spell.wis : sheet.melee;
      lines.push(`Your attack becomes ${f.basic.hits > 1 ? `${fmt(f.basic.hits)} bites` : 'a strike'} for ${range2(base.map(v => v * (f.basic.mult || 1)))} each${f.basic.status ? `, leaving ${statusSentence(rules, f.basic.status).name}` : ''}.`);
    }
    if (f.basic?.stack && f.basic.status) lines.push(`Each bite adds a stack of ${statusSentence(rules, f.basic.status).name}, up to ${fmt(f.basic.stack)}.`);
    if (f.skills?.length) lines.push(`In ${f.name} shape your first action buttons become ${f.skills.map(id => rules.spells[id]?.base?.name || id).join(' and ')}.`);
    if (f.pack) {
      const def = monsterDef(rules, f.pack.pet, { companion: true });
      lines.push(`Taking the shape calls ${fmt(f.pack.count)} ${def?.name || 'companion'}${f.pack.count > 1 ? 's' : ''} for ${fmtSecs(f.pack.seconds)}.`);
    }
  }
  if (row.formOnly) { const fs = Object.values(rules.spells).find(c => c.base?.form?.id === row.formOnly); lines.push(`Comes with ${fs?.base?.name || 'the shape'}: used in ${fs?.base?.form?.name || row.formOnly} shape only.`); }
  if (row.mods?.length) lines.push(`Changed by: ${row.mods.join(', ')}.`);
  return { lines, auras, how };
}
const avgOf = r => (r[0] + r[1]) / 2;

/** The Cast row (D3/D4): the wind-up after cast speed, a channel's length, and what moving does to it. */
export function castWords(rules, row, sheet) {
  const K = rules.data.combat.casting || {};
  const wind = castSeconds(row, sheet), chan = channelSeconds(row);
  if (!wind && !chan) return row.delay ? `Instant, lands after ${row.delay < 1 ? `${+row.delay.toFixed(2)}s` : fmtSecs(row.delay)}` : 'Instant';   // 0.25 s stays 0.25 (#242)
  const parts = [];
  if (wind) parts.push(`${fmtSecs(wind)} cast`);
  if (chan) parts.push(`channelled for ${fmtSecs(chan)}`);
  const share = castMoveShare(K, sheet);
  parts.push(share ? `you walk at ${fmtPctOf(share * 100)} speed while casting` : 'moving stops it');
  return cap(parts.join(', '));
}

function spellRows(row, sheet, rules) {
  const rows = [];
  rows.push({ label: 'Cost', value: row.mp ? `${fmt(row.mp)} mana` : 'No mana' });
  rows.push({ label: 'Cast', value: castWords(rules, row, sheet) });
  const cd = row.cooldown * (1 - (sheet.cooldownPct || 0) / 100);
  rows.push({ label: term('cooldown', 'Cooldown'), value: cd ? fmtSecs(cd) : 'None' });
  const kind = targetKind(row);
  rows.push({ label: 'Target', value: row.target === 'ally' ? 'An ally you aim at' : KIND_TEXT[kind] });
  if (row.range && kind !== 'self' && kind !== 'cone') rows.push({ label: 'Range', value: metres(row.range) });
  if (row.radius && (kind === 'ground' || kind === 'self')) rows.push({ label: 'Area', value: `${metres(row.radius)} radius` });
  return rows;
}

/**
 * A spell tooltip. `rank` previews a rank (default: the rank known, else 1); `cls` = the class whose
 * tree shows it (for class depth on a spell not known yet).
 */
export function describeSpell(rules, char, spellId, { rank = null, cls = null } = {}) {
  const sheet = sheetOf(rules, char);
  let known = spellSources(rules, char)[spellId];
  if (!known && rules.spells[spellId]?.base?.formOnly) { const fr = castRow(rules, char, spellId); if (fr) known = { cls: fr.cls, rank: 1 }; }   // a shape's own ability comes with the shape
  const r = rank || known?.rank || 1;
  const row = known && r === known.rank ? castRow(rules, char, spellId) : spellRow(rules, spellId, { rank: r, mods: modsForSpell(rules, char, spellId) });
  if (!row) return blank({ title: 'Unknown spell', ok: false });
  if (!row.cls) {
    row.cls = known?.cls || cls; row.classPower = row.cls ? classPower(rules, char, row.cls) : 1;
    // a spell not known yet (a tree card) still counts the synergy points the hero has, so the numbers are what they would be
    const syn = row.cls && synergyReads(row) ? synergyOf(rules, char, spellId, row.cls) : null;
    if (syn?.pct) { row.levelPower = row.classPower; row.synergy = syn; row.classPower *= syn.mult; if (row.summon || row.pet) row.petPower = (row.petPower || 1) * syn.mult; }
  }
  const body = spellLines(rules, char, sheet, row);
  const out = blank({
    title: row.name, kind: `${term('el:' + (ELEMENT_NAME[row.element] ? row.element : 'physical'), ELEMENT_NAME[row.element] || 'Physical')} spell`, icon: `spell_${spellId}`,
    rank: { now: r, max: row.maxRank }, rows: spellRows(row, sheet, rules), ...body, ok: !!known,
  });
  // D8 synergies: every listed node, its share a point and the points the hero has in it (live numbers)
  const synCls = row.cls || cls;
  const syn = synCls && synergyReads(row) ? synergyOf(rules, char, spellId, synCls) : null;
  if (syn?.parts.length) out.synergy = { parts: syn.parts.map(p => ({ name: p.name, per: p.per, points: p.points, max: p.max, pct: p.pct })), pct: syn.pct };
  // worn gear changing it: "+1 rank to Mage spells", a unique's power (item-affixes.js / item-powers.js spellPatch)
  if (row.gearRanks) out.lines.push(`Rank ${fmt(row.rank || r)} with your gear (+${fmt(row.gearRanks)} from worn items).`);
  if (row.patchedBy?.length) out.lines.push(`Changed by your ${row.patchedBy.join(' and ')}.`);
  if (r < row.maxRank) {
    const nextRow = spellRow(rules, spellId, { rank: r + 1, mods: modsForSpell(rules, char, spellId) });
    nextRow.cls = row.cls; nextRow.classPower = row.classPower; nextRow.levelPower = row.levelPower; nextRow.synergy = row.synergy;
    out.next = { title: `Rank ${r + 1}`, lines: spellLines(rules, char, sheet, nextRow).lines, rows: spellRows(nextRow, sheet, rules), needs: null };
  }
  return out;
}

// ---------------------------------------------------------------- items

const RARITY_NAME = { normal: 'Common', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', unique: 'Unique', set: 'Set piece' };
const SUBTYPE_NAME = { sword2h: 'Greatsword', axe2h: 'Greataxe', polearm: 'Polearm' };
const cap = s => String(s || '').replace(/^\w/, c => c.toUpperCase());

/** Sum an item's affixes by stat so a base and an affix of the same stat read as one line (game-standards §5b). */
const ownSum = (item, stat) => (item.affixes || []).reduce((t, a) => t + (a.own && a.stat === stat ? a.value : 0), 0);
const ownRange = (item, stat) => (item.affixes || []).reduce((t, a) => (a.own && a.stat === stat ? [t[0] + a.lo, t[1] + a.hi] : t), [0, 0]);

function summedAffixLines(rules, item) {
  const by = new Map();
  for (const a of item.affixes || []) {
    if (a.own && a.stat === 'enhancedDamage' && item.dmg && item.weaponCategory !== 'magic') continue;   // in the enhanced line above
    if (a.stat === 'proficiency' || a.id === 'legendary_effect' || a.stat === 'castElement' || farholdShieldBlock(a)) continue;   // a shield's built-in block: its Block rows say it   // the element: casterLines says it with Oathwild's numbers
    if (isRetired(rules, a)) continue;          // a Farhold stat Oathwild cannot honour (data/affixes.json retired): no false line
    const k = a.own && a.stat === 'classSkills' ? `${a.stat}:${a.cls}` : a.stat;
    const cur = by.get(k);
    if (cur) { cur.value += a.value; if (cur.lo != null) { cur.lo += a.lo; cur.hi += a.hi; } } else by.set(k, { ...a });
  }
  return [...by.values()].map(a => (a.own ? ownLine(rules, a) : affixLine(a))).filter(Boolean);
}
const AFFIX_ATTR = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence', con: 'Constitution', wis: 'Wisdom', cha: 'Charisma' };
/** One affix (with its value) as the item card's line: "+2 Strength", "+6% attack speed". */
const affixLine = a => {
  if (AFFIX_ATTR[a.stat]) return `${fmtSign(Math.round(a.value))} ${AFFIX_ATTR[a.stat]}`;
  // Farhold's spell power is a share (0.06 = +6%); its own sentence printed "+0.1 spell power"
  if (a.stat === 'spellPower') return `${fmtSign(Math.round((a.value > 1 ? a.value / 100 : a.value) * 100))}% spell power`;
  // rounded numbers on cards (lessons: no "+20.6 maximum health"): whole numbers from 3 up, one place below
  const v = Math.abs(a.value) >= 3 ? Math.round(a.value) : Math.abs(a.value) >= 1 ? Math.round(a.value * 10) / 10 : a.value;
  return cap(describeAffix({ ...a, value: v }) || '').replace(/\bintellect\b/gi, 'Intelligence');
};

/**
 * What one of your learned enchantments would add to `item` (Trade skills window): the card's own line for a middle
 * roll at the item's level times your Enchanting strength — "+6% attack speed". `power` = enchantPower (skills-use.js),
 * `roll(def, ilvl)` = a middle roll (the caller passes inventory's rollAffixValue with a fixed 0.5).
 */
export function enchantLine(def, { ilvl = 1, power = 1, roll }) {
  if (!def) return '';
  try {
    const v = roll(def, ilvl) * power;
    return affixLine({ ...def, value: Math.round(v * 100) / 100 });
  } catch { return ''; }
}

export function describeItem(rules, char, item, { slot = null } = {}) {
  if (!item) return blank({ title: 'Nothing', ok: false });
  if (item.type === 'trophy') {
    // goods a monster left (data/loot-tables.json trophies): nothing to wear, only to sell (owner report #172)
    const n = item.count || 1;
    const out = blank({ title: item.name, kind: 'Goods', icon: null, ok: true });
    out.rows.push({ label: 'A shop pays', value: n > 1 ? `${fmt(item.value || 1)} gold each (${fmt((item.value || 1) * n)} for ${fmt(n)})` : `${fmt(item.value || 1)} gold` });
    if (n > 1) out.rows.push({ label: 'Carried', value: fmt(n) });
    out.rows.push({ label: 'Weight', value: `${fmt(itemWeight(rules, item) * n, { decimals: 1 })} kg` });
    out.lines.push('Sell it at any shop. More Speech gets a better price.');
    return out;
  }
  const ck = casterKind(item);
  if (ck) finishCaster(rules, item);                 // an older item learns its element and style (same id = same answer)
  const into = slot || (item.type === 'weapon' ? (ck === 'orb' ? 'offhand' : 'weapon') : item.slot);
  const need = itemNeeds(rules, item);
  const wear = canWear(rules, char, item, { slot: into });
  const rarity = item.setId ? 'set' : item.isUnique ? 'unique' : item.rarity || 'normal';
  const what = item.type === 'weapon' ? (SUBTYPE_NAME[item.subtype] || cap(item.subtype)) : item.type === 'accessory' ? cap(item.slot) : need?.label || cap(item.slot);
  const out = blank({ title: item.name, kind: `${term('rarity:' + (RARITY_NAME[rarity] ? rarity : 'normal'), RARITY_NAME[rarity] || 'Common')} ${what}`, icon: `item_${item.baseKey}`, ok: wear.ok });
  if (item.type === 'weapon' || item.isShield || item.isMagicShield) { const h = ck === 'tome' ? 'One-hand (main hand: its own attack; off hand: Echo)' : handText(item); if (h) out.rows.push({ label: 'Held', value: h }); }
  if (item.dmg && item.weaponCategory === 'magic') {
    const k = rules.data.attributes.base.magicWeaponShare;
    out.rows.push({ label: 'Spell power', value: `+${fmtRange(Math.round(item.dmg[0] * k), Math.round(item.dmg[1] * k))}` });
    out.how.push(`Spell power: ${fmtPctOf(k * 100, 0)} of its ${fmtRange(item.dmg[0], item.dmg[1])}.`);
  } else if (item.dmg) {
    // the weapon's dice with its own enhanced damage and added physical damage in (they go on the dice, D2-style)
    const ed = ownSum(item, 'enhancedDamage'), add = ownRange(item, 'addPhys');
    out.rows.push({ label: 'Damage', value: fmtRange(Math.round(item.dmg[0] * (1 + ed / 100) + add[0]), Math.round(item.dmg[1] * (1 + ed / 100) + add[1])) });
  }
  if (item.castElement) out.rows.push({ label: 'Element', value: ELEMENT_NAME[item.castElement] ? term('el:' + item.castElement, ELEMENT_NAME[item.castElement]) : cap(item.castElement) });
  if (item.armor) {
    const extra = (item.affixes || []).filter(a => a.stat === 'armor').reduce((s, a) => s + a.value, 0);
    out.rows.push({ label: term('armour', 'Armour'), value: fmt(Math.round(item.armor + extra)) });
  }
  const blk = shieldBlock(rules, item);
  if (blk) {
    // the shield blocks by itself (no button; data/combat.json block): its own chance, and this hero's with it held
    const mine = sheetOf(rules, { ...char, gear: { ...char.gear, offhand: item } }).blockChance;
    out.rows.push({ label: term('block', 'Block chance'), value: `${fmtPctOf(blk.chance, 0)}${mine > blk.chance ? ` (${fmtPctOf(mine, 1)} for you)` : ''}` });
    out.rows.push({ label: 'A block stops', value: `${fmtPctOf(blk.stops * 100, 0)} of the blow` });
  }
  out.rows.push({ label: 'Weight', value: `${fmt(itemWeight(rules, item), { decimals: 1 })} kg` });
  const du = durabilityOf(rules, item);
  if (du != null) out.rows.push({ label: term('durability', 'Durability'), value: isBroken(rules, item) ? 'Broken' : `${fmt(du)} / ${fmt(rules.data.inventory.durability.max)}` });
  if (item.ilvl) out.rows.push({ label: term('ilvl', 'Item level'), value: item.power ? `${fmt(item.ilvl)} (${item.power.tier})` : fmt(item.ilvl) });
  // rarity's enhanced damage / armour (js/rules/gear-power.js — D2's "+% enhanced damage"), its own line on top
  // …and a rolled "+x% enhanced damage" joins it in ONE line (both multiply the same dice)
  const edRoll = item.dmg && item.weaponCategory !== 'magic' ? ownSum(item, 'enhancedDamage') : 0;
  const enh = (1 + (item.power?.enhanced || 0)) * (1 + edRoll / 100) - 1;
  // report #240: jewellery has no dice or armour to raise, so it never shows this line (a ring saved before the fix keeps its old roll silently)
  if (enh > 0.005 && (item.dmg || (item.armor || 0) > 0)) out.lines.push(`${fmtSign(Math.round(enh * 100))}% ${term('enhanced', `enhanced ${item.dmg ? (item.weaponCategory === 'magic' ? 'spell power' : 'damage') : 'armour'}`)}`);
  if (need) {
    // every requirement on one short line, red while you lack it (owner 2026-11-25: gear by attributes and training,
    // hardly level; report #176: "requires [plate armor]" — no item name, the training's own card says where to get it)
    const have = attrTotals(rules, char);
    if (need.prof) { const ok = !!profSources(rules, char, { item, slot: into })[need.prof]; out.reqs.push({ text: `Requires ${term('prof:' + need.prof, need.label)} training`, ok }); }
    if (need.attr) { const n = attrHave(need.attr, have), ok = n >= need.attr.value; out.reqs.push({ text: `Requires ${fmt(need.attr.value)} ${need.attr.stats.map(k => term('attr:' + k, rules.data.attributes.names[k] || k)).join(' or ')}${ok ? '' : ` (you have ${fmt(n)})`}`, ok }); }
    if (need.level > 1) { const ok = (char.level || 1) >= need.level; out.reqs.push({ text: `Requires level ${fmt(need.level)}${ok ? '' : ` (you are ${fmt(char.level || 1)})`}`, ok }); }
  }
  // what the weapon KIND does by itself (data/affixes.json weaponKinds: dagger fast + crit, mace stuns, axe bleeds…)
  const trait = weaponTrait(rules, item);
  if (trait?.text) out.lines.push(`${trait.text}.`);
  out.lines.push(...summedAffixLines(rules, item).filter(l => !/^\+?[\d.]+ armou?r$/i.test(l)));
  // a unique's power; a set piece's set and its bonuses (✓ = switched on now)
  out.lines.push(...uniqueLines(rules, char, item, (k, v) => modLine(rules, k, v)));
  for (const a of item.affixes || []) if (a.stat === 'proficiency') out.lines.push(`Grants ${term('prof:' + a.grants, rules.data.proficiency.names[a.grants])} training while worn.`);
  if (ck && ck !== 'pole') casterLines(rules, char, item, ck, out);
  // the requirement lines above say training / attribute / level; anything else (a two-hander in the off hand) here
  if (!wear.ok && out.reqs.every(r => r.ok)) out.needs.push(...(wear.lines?.length ? wear.lines : [wear.why]));
  // compare against what is worn there
  const worn = char.gear?.[into];
  if (worn !== item) {
    const now = sheetOf(rules, char);
    const trial = { ...char, gear: { ...char.gear, [into]: item } };
    const then = sheetOf(rules, trial);
    const rows = [
      ['Health', 'maxHp', false], ['Mana', 'maxMp', false], ['Armour', 'armor', false], ['Dodge', 'dodge', false],
      ['Block chance', 'blockChance', false], ['Critical chance', 'critChance', false], ['Weapon damage', 'melee', true], ['Bow damage', 'ranged', true],
      ['Spell power', 'spellInt', true], ['Healing power', 'heal', true], ['Move speed', 'moveSpeed', false],
    ];
    const val = (s, key, isRange) => key === 'spellInt' ? avgOf(s.spell.int) : isRange ? (s[key] ? avgOf(s[key]) : null) : s[key];
    // first: what it does to your damage per second (D7: "the change in damage per second, not only stat lines") —
    // a short fight against a still monster of your level, run by the world sim itself (js/rules/dps.js)
    if (item.type === 'weapon' || (item.affixes || []).some(a => a.own || a.stat === 'critChance' || a.stat === 'critDamage' || a.stat === 'initiative') || item.uniqueId) {
      const a = weaponDps(rules, char), b = weaponDps(rules, trial);
      if (a != null && b != null && Math.round(b - a) !== 0) out.compare.push({ label: 'Weapon damage per second', now: fmt(Math.round(a)), then: fmt(Math.round(b)), diff: `${fmtSign(Math.round(b - a))} (${fmtSign(Math.round((b / Math.max(1, a) - 1) * 100))}%)`, better: b > a, lead: true });
    }
    for (const [label, key, isRange] of rows) {
      const a = val(now, key, isRange), b = val(then, key, isRange);
      if (a == null || b == null || Math.round((b - a) * 10) === 0) continue;     // no "5.1 → 5.1 (+0)" rows
      out.compare.push({ label, now: fmt(a, { decimals: 1 }), then: fmt(b, { decimals: 1 }), diff: fmtSign(Math.round((b - a) * 10) / 10), better: b > a });
    }
    if (worn) out.how.push(`Compared with ${worn.name} (${into === 'weapon' ? 'main hand' : into}).`);
  }
  return out;
}

/**
 * What a magic item's attack (or rider) does for THIS hero, worked out on a trial sheet with the item in its hand —
 * the same plan the world sim fights with (js/rules/casters.js attackPlan), so the card is never a promise the
 * code does not keep.
 */
function casterLines(rules, char, item, ck, out) {
  const gear = { ...char.gear };
  const asMain = ck === 'wand' || ck === 'tome' || ck === 'staff' || ck === 'sceptre';
  if (asMain) { gear.weapon = item; if (item.twoHanded) delete gear.offhand; if (gear.offhand === item) delete gear.offhand; }
  else gear.offhand = item;
  const trial = sheetOf(rules, { ...char, gear });
  const plan = trial.caster;
  if (asMain && plan) {
    const card = attackCard(rules, plan, trial.spell.int, { sheet: trial });
    out.rows.push(...card.rows);
    out.lines.unshift(...card.lines);
    out.how.push(...card.how);
    if (card.status) {
      const power = avgOf(trial.spell.int) * Math.max(plan.mult, 0.3) * STATUS_POWER_SHARE;
      out.auras.push(statusSentence(rules, card.status, {}, { power }));
    }
  }
  // report #238: a wand held in the off hand fires its own style after each main-hand attack
  if (ck === 'wand') {
    const offGear = { ...char.gear, offhand: item };
    if (offGear.weapon === item) delete offGear.weapon;
    const offSheet = sheetOf(rules, { ...char, gear: offGear }), op = offSheet.offCaster;
    if (op) out.lines.push(`In the off hand: fires its ${op.name} right after each of your attacks, for ${range2(trial.spell.int.map(v => v * op.mult * OFFHAND_SHARE))} ${ELEMENT_NAME[op.element] || 'Arcane'} damage (${Math.round(OFFHAND_SHARE * 100)}% of its own).`);
  }
  // what it adds held in the OFF hand (an orb, a focus, or a tome)
  const { forms, cfg } = casterForms(rules);
  const riderKey = ck === 'tome' ? cfg.offhandTome : (ck === 'orb' || ck === 'focus') ? item.focusRider : null;
  const rider = riderKey ? { ...forms.riders[riderKey], key: riderKey } : null;
  if (rider) {
    const mainPlan = !asMain && plan ? plan : null;
    let line = riderLine(rules, rider, mainPlan ? trial.spell.int : null, mainPlan, { lead: ck === 'tome' ? 'In the off hand, beside a wand, tome or sceptre:' : 'Held in the off hand with a wand, tome or sceptre:' });
    if (!asMain && !plan) line += ' (You hold no wand, tome or sceptre right now.)';
    out.lines.push(line);
  }
}

// ---------------------------------------------------------------- auras

export function describeAura(rules, unit, id) {
  const st = unit.statuses?.[id];
  if (!st) return blank({ title: 'Gone', ok: false });
  const n = auraNumbers(rules, unit, st);
  const good = st.beneficial ?? isBeneficial(rules, id, st);
  const out = blank({ title: st.name || rules.statuses[id]?.name || id, kind: good ? 'Buff' : 'Debuff', icon: iconOf(rules, id) });
  out.rows.push({ label: 'Time left', value: fmtSecs(n.remaining) });
  if (n.stacks > 1) out.rows.push({ label: 'Stacks', value: fmt(n.stacks) });
  const dk = st.dispel || dispelKind(rules, id, st);
  out.rows.push({ label: 'Removed by', value: rules.data.auras.dispelKinds[dk] === 'Cannot be removed' ? 'Nothing (it runs out)' : `${rules.data.auras.dispelKinds[dk]} cures` });
  if (n.tick) out.lines.push(`Takes ${fmtHp(n.tick)} ${ELEMENT_NAME[st.element] || ''} damage a second (${fmtHp(n.tick * n.remaining)} more before it ends).`.replace('  ', ' '));
  if (n.healPerSecond) out.lines.push(`Heals ${fmtHp(n.healPerSecond)} health a second.`);
  if (n.takeMore) out.lines.push(`Takes ${pctN(n.takeMore)} more damage.`);
  if (n.dealLess) out.lines.push(`Deals ${pctN(n.dealLess)} less damage.`);
  if (n.damage) out.lines.push(`Deals ${pctN(n.damage)} more damage.`);
  if (n.resist) out.lines.push(`Takes ${pctN(Math.min(0.8, n.resist))} less damage.`);
  if (n.haste) out.lines.push(`Attacks ${pctN(n.haste)} faster.`);
  if (n.move) out.lines.push(`Moves ${pctN(n.move)} faster.`);
  if (n.slow) out.lines.push(`Moves ${pctN(n.slow)} slower.`);
  if (id === 'root') out.lines.push('Cannot move.');
  if (id === 'sleep') out.lines.push('Cannot act until hit.');
  if (id === 'silence') out.lines.push('Cannot cast.');
  if (id === 'stagger') out.lines.push('Stunned.');
  if (id === 'barrier') out.lines.push(`Absorbs the next ${fmtHp(unit.barrier || 0)} damage.`);
  if (id === 'form' && unit.form) out.lines.push(`In ${unit.form.name} shape.`);
  if (!out.lines.length) out.lines.push('Marked.');
  return out;
}

// ---------------------------------------------------------------- talents, nodes, classes, skills

export function describeTalent(rules, char, id) {
  const def = talentDef(rules, id);
  if (!def) return blank({ title: 'Unknown talent', ok: false });
  const have = char.talents?.[id] || 0;
  const ctx = { attrs: attrTotals(rules, char), profs: profSources(rules, char) };
  const why = talentRefusal(rules, char, id, ctx);
  const out = blank({ title: def.name, kind: `${def.cornerstone ? 'Cornerstone talent' : 'Talent'} · row ${def.row} (level ${rowLevel(rules, def.row)})`, icon: `talent_${id}`, rank: { now: have, max: def.ranks || 1 }, ok: !why });
  const per = def.grants?.mods || {};
  const shown = Math.max(1, have);
  out.lines.push(...modLines(rules, Object.fromEntries(Object.entries(per).map(([k, v]) => [k, v * shown]))));
  for (const p of def.grants?.prof || []) out.lines.push(`Lets you wear or wield ${term('prof:' + p, rules.data.proficiency.names[p].toLowerCase())}.`);
  if (have && have < (def.ranks || 1)) out.next = { title: `Rank ${have + 1}`, lines: modLines(rules, Object.fromEntries(Object.entries(per).map(([k, v]) => [k, v * (have + 1)]))), needs: null };
  if (why && have < (def.ranks || 1)) out.needs.push(why);
  return out;
}

function changeLines(rules, node) {
  const ch = node.change || {};
  const out = [];
  if (ch.mult) out.push(`${fmtSign(Math.round((ch.mult - 1) * 100))}% to its damage and healing`);
  for (const [k, v] of Object.entries(ch.add || {})) {
    if (k === 'radius') out.push(`${fmtSign(v)} m to its area`);
    else if (k === 'explode') out.push(`explodes ${metres(v.radius)} wide`);
    else if (k === 'repeats') out.push(`${fmtSign(v)} more strikes`);
    else if (k === 'projectiles') out.push(`${fmtSign(v)} more bolts`);
    else if (k === 'count') out.push(`${fmtSign(v)} more companions`);
    else if (k === 'pierce') out.push(`passes through ${fmt(v)} more enemies`);
    else if (k === 'splash') out.push(`splashes ${metres(v)} around the target`);
    else if (k === 'seconds') out.push(`${fmtSign(v)}s longer`);
    else if (k === 'pen') out.push(`ignores ${pctN(v)} more armour`);
    else if (k === 'critBonus') out.push(`${fmtSign(v)}% critical chance`);
    else if (k === 'leech') out.push(`heals you for ${pctN(v)} of the damage`);
    else if (k === 'repeatEvery') continue;
    else if (k === 'spread') continue;
    else if (k === 'status') out.push(`leaves ${statusSentence(rules, v).name}`);
    else if (k === 'statuses') out.push(`leaves ${v.map(s => statusSentence(rules, s.id, s).name).join(' and ')}`);
    else if (k === 'ricochet') out.push(`jumps to ${fmt(v.bounces)} enemies within ${metres(v.range || 8)}`);
    else if (k === 'form' && v.pack) out.push(`taking the shape calls ${fmt(v.pack.count)} wolves for ${fmtSecs(v.pack.seconds)}`);
  }
  return out;
}

export function describeNode(rules, char, cls, nodeId) {
  const def = classDef(rules, cls);
  const node = nodeOf(rules, cls, nodeId);
  if (!def || !node) return blank({ title: 'Unknown', ok: false });
  const have = char.nodes?.[nodeKey(cls, nodeId)] || 0;
  const why = have ? null : nodeRefusal(rules, char, cls, nodeId);
  const kindText = { spell: node.rank > 1 ? 'Spell rank' : 'Spell', passive: 'Passive', prof: 'Training', mod: 'Spell modifier' }[node.kind];
  let out;
  if (node.kind === 'spell') {
    // a rank node shows the spell as that rank makes it, and what the rank adds over the one before
    out = describeSpell(rules, char, node.spell, { rank: node.rank || 1, cls });
    out.title = nodeName(rules, node);   // lint-ok: the card's title text, not a browser title=
    out.kind = `${def.name} ${kindText.toLowerCase()} · ${out.kind}`;
    if (node.rank > 1) out.lines.unshift(`Upgrades ${rules.spells[node.spell]?.base.name || node.spell} to rank ${fmt(node.rank)}: ${rankGain(rules, node.spell, node.rank)}.`);
    out.next = null;
  } else {
    out = blank({ title: nodeName(rules, node), kind: `${def.name} ${kindText.toLowerCase()}`, icon: `node_${cls}_${nodeId}` });
    const max = nodeMaxRank(rules, node);
    if (node.kind === 'passive' && max > 1) {
      // D8 ranked passive: what it gives now, a rank, and the next rank (the card's "Rank 2 / 5" corner)
      const times = r => Object.fromEntries(Object.entries(node.mods || {}).map(([k, v]) => [k, v * r]));
      if (have) out.lines.push(`Now: ${modLines(rules, times(have)).join(', ')}.`);
      out.lines.push(`${have ? 'Each rank' : 'A rank'}: ${modLines(rules, node.mods || {}).join(', ')} (up to ${modLines(rules, times(max)).join(', ')} at rank ${fmt(max)}).`);
      if (have < max) out.next = { title: `Rank ${fmt(have + 1)}`, lines: modLines(rules, times(have + 1)), needs: have >= rankCapAt(rules, cls, node, char.classLevels?.[cls] || 0) ? `${def.name} level ${fmt(rankLevel(node, have + 1))}` : null };
    } else if (node.kind === 'passive') {
      out.lines.push(...modLines(rules, node.mods || {}));
    } else if (node.kind === 'prof') {
      // what the training still asks for (its attribute) and where else it comes from live on the linked word's card
      for (const g of node.grants || []) out.lines.push(`Lets you ${g === 'dualWield' ? 'hold' : rules.data.proficiency.armour?.[g] || g === 'shield' ? 'wear' : 'wield'} ${term('prof:' + g, rules.data.proficiency.names[g].toLowerCase())}.`);
    } else if (node.kind === 'mod') {
      const target = nodeOf(rules, cls, node.on);
      out.lines.push(`Changes ${nodeName(rules, target)}: ${changeLines(rules, node).join(', ')}.`);
    }
  }
  const max = nodeMaxRank(rules, node);
  if (node.kind === 'prof') {
    // D8: a training is free — it simply unlocks at its level
    out.rows.unshift({ label: 'Unlocks at', value: `${def.name} level ${fmt(node.level)}` });
    out.rows.splice(1, 0, { label: 'Points', value: 'Free — no point needed' });
  } else {
    out.rows.unshift({ label: 'Opens at', value: `${def.name} level ${fmt(node.level)}` });
    out.rows.splice(1, 0, { label: 'Points', value: node.free ? 'Free with the level' : `${fmt(node.cost || 1)} ${def.name} point${(node.cost || 1) > 1 ? 's' : ''}${max > 1 ? ' a rank' : ''}` });
    if (max > 1) out.rows.splice(2, 0, { label: 'Ranks', value: `${fmt(have)} of ${fmt(max)} (one more each ${def.name} level)` });
  }
  const needs = nodeNeeds(node).map(id => nodeName(rules, nodeOf(rules, cls, id)));
  if (needs.length) out.rows.push({ label: 'Needs', value: needs.join(', ') });
  if (node.choice) out.rows.push({ label: 'Choice', value: 'Only one of these can be taken' });
  out.rank = max > 1 ? { now: have, max } : null;
  // a ranked passive can still be raised once owned: its refusal is the next rank's
  const whyNext = max > 1 && have > 0 && have < max ? nodeRefusal(rules, char, cls, nodeId) : why;
  out.needs = whyNext ? [whyNext] : [];
  out.ok = !whyNext;
  return out;
}

/** What rank `r` of a spell adds over rank r−1, in words ("+40% damage, knocks enemies down"). */
function rankGain(rules, spellId, r) {
  const ranks = rules.spells[spellId]?.ranks || [];
  const now = ranks[r - 1] || {}, before = ranks[r - 2] || {};
  const bits = [];
  const p = (now.power ?? 1) / (before.power ?? 1);
  if (p > 1.001) bits.push(`${fmtSign(Math.round((p - 1) * 100))}% power`);
  if (now.cooldown && now.cooldown !== (before.cooldown ?? 1)) bits.push(`${fmtSign(Math.round((now.cooldown / (before.cooldown ?? 1) - 1) * 100))}% cooldown`);
  if (now.add) bits.push(...changeLines(rules, { change: { add: now.add } }));
  if (now.seconds) bits.push(`effects last ${fmtSecs(now.seconds)} longer`);
  return bits.length ? bits.join(', ') : 'stronger';
}

export function describeClass(rules, char, cls, { flags = [] } = {}) {
  const def = classDef(rules, cls);
  if (!def) return blank({ title: 'Unknown class', ok: false });
  const why = classRefusal(rules, char, cls, { flags, attrs: attrTotals(rules, char) });
  const lvl = char.classLevels?.[cls] || 0;
  const tierText = { base: 'Base class', advanced: 'Advanced class', specialty: 'Specialty class' }[def.tier];
  const out = blank({ title: def.name, kind: `${tierText} · ${def.role}`, icon: `class_${cls}`, rank: { now: lvl, max: def.maxLevel || classRules(rules).maxClassLevel }, ok: !why });
  out.lines.push(def.blurb);
  const g = def.growth;
  out.rows.push({ label: 'Each level', value: `${fmtSign(g.hp)} health, ${fmtSign(g.mp)} mana, ${fmt(classRules(rules).pointsPerLevel)} ${def.name} points` });
  const ag = Object.entries(g.attrs || {}).map(([k, v]) => `${rules.data.attributes.names[k]} +1 every ${fmt(Math.round(1 / v))} levels`);
  if (ag.length) out.rows.push({ label: 'Growth', value: ag.join(', ') });
  if (lvl) out.rows.push({ label: 'Points left', value: fmt(pointsLeft(rules, char, cls)) });
  if (def.requires && !lvl) {
    const gaps = requirementGaps(rules, char, def.requires, { flags, attrs: attrTotals(rules, char) });
    out.rows.push({ label: 'Opens with', value: describeRequires(rules, def.requires) });   // a requirement, not a sum: shown without advanced tooltips
    if (gaps.length) out.needs.push(`Still needs ${gaps.join(', ')}.`);
  }
  if (why && !out.needs.length) out.needs.push(why);
  return out;
}

/** The requirement list in words ("Warrior 3, Cleric 1, Strength 14"). */
export function describeRequires(rules, req) {
  const out = [];
  for (const [c, n] of Object.entries(req.classes || {})) out.push(`${classDef(rules, c)?.name} ${fmt(n)}`);
  for (const [k, n] of Object.entries(req.attrs || {})) out.push(`${rules.data.attributes.names[k]} ${fmt(n)}`);
  for (const [k, n] of Object.entries(req.skills || {})) out.push(`${rules.data.skillsUse.skills[k].name} ${fmt(n)}`);
  for (const t of req.talents || []) out.push(`the ${rules.data.talents.talents[t].name} talent`);
  for (const f of req.flags || []) out.push('something found in the world');
  if (req.characterLevel) out.push(`character level ${fmt(req.characterLevel)}`);
  return out.join(', ');
}

export function describeSkill(rules, char, id) {
  const def = rules.data.skillsUse.skills[id];
  if (!def) return blank({ title: 'Unknown skill', ok: false });
  const v = skillValue(char, id);
  const out = blank({ title: def.name, kind: def.round > 1 ? 'Skill (opens in a later round)' : 'Skill', icon: `skill_${id}`, rank: { now: v, max: rules.data.skillsUse.max } });
  out.lines.push(def.blurb);
  const xp = char.skills?.[id]?.xp || 0;
  if (v < rules.data.skillsUse.max && def.round === 1) out.rows.push({ label: 'Next point', value: `${fmt(Math.round(xp))} / ${fmt(Math.round(xpToNext(rules, v)))}` });
  for (const [at, perk] of Object.entries(def.perks || {})) {
    const text = perk.text.replace('{pct}', pctN(perk.value)).replace('{n}', fmt(perk.value));
    out.lines.push(`${v >= +at ? 'Have' : `At ${at}`}: ${perk.name} — ${text}`);
  }
  return out;
}
