// Every sentence the screens print about stats, items and spells — generated from the real numbers (lessons rules 3,
// 4: one printer per sentence) and every number through shared/format.js (rule 1). No ids reach the screen (rule 2).
import { fmt, hp as whole, pct } from '../../../../shared/format.js';
import { itemStats, bonusOf, baseOf, rarityOf, heroStats, BLOCK_KINDS } from '../sim/items.js';
import { modShort, modText } from '../sim/spells.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const STAT_NAMES = { power: 'Power', spell: 'Spell power', def: 'Defence', hp: 'Health', crit: 'Crit chance',
  block: 'Block', regen: 'Health regen between fights' };
export const STAT_ORDER = ['power', 'spell', 'def', 'hp', 'crit', 'block', 'regen'];
// the four slots (R3) and what each one drives
export const SLOT_NAMES = { armour: 'Armour', weapon: 'Weapon', offhand: 'Off hand', trinket: 'Trinket' };
export const SLOT_JOB = { armour: 'Health, defence and your look', weapon: 'Light and Heavy', offhand: 'Defend: block or dodge', trinket: 'Your spell' };
/** What an off-hand kind is called on a card ("Defend: Block · shield"). */
export const OFF_KIND_NAMES = { shield: 'shield', buckler: 'buckler', strap: 'strapped arm-shield', ward: 'ward focus, worn at the hip',
  blade: 'second blade', bracers: 'bracers', focus: 'focus, worn at the hip', censer: 'censer, worn at the hip' };
export const CLASS_NAMES = { vanguard: 'Vanguard', duelist: 'Duelist', arcanist: 'Arcanist', warden: 'Warden' };
export const HAND_TEXT = { one: 'One-handed', two: 'Two-handed', main: 'Main hand only', off: 'Off hand only' };

/** One stat's amount with its unit: "+3% crit", "+1.2/s". sign: show + for gains. */
export function statAmount(k, v, { sign = true } = {}) {
  const s = sign && v > 0 ? '+' : v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (k === 'crit' || k === 'block') return `${s}${fmt(a, { decimals: 1 })}%`;
  if (k === 'regen' || k === 'mpRegen') return `${s}${fmt(a, { decimals: 1 })}/s`;
  return `${s}${whole(a)}`;
}
/** "+24 Defence" */
export const statLine = (k, v) => `${statAmount(k, v)} ${STAT_NAMES[k] || 'Bonus'}`;

/** A legendary effect in plain words with its number. */
export function effectText(f) {
  if (!f) return '';
  switch (f.id) {
    case 'shockwave': return `Knock-down hits send out a shockwave: ${pct(f.dmg)} of your power to every enemy within ${fmt(f.r)} m`;
    case 'echo': return `${pct(f.chance)} chance that a hit strikes a second time`;
    case 'splitbolt': return `Fireball splits into ${fmt(f.n)} fireballs`;
    case 'healbonus': return `Your healing is ${pct(f.amount)} stronger`;
    case 'blockheal': return `Every hit you block heals you ${pct(f.amount)} of your health`;
    case 'leech': return `Heals you ${pct(f.amount)} of the damage you deal`;
    case 'extralife': return 'One extra life in every chapter';
    default: return 'A special power';
  }
}

export const itemName = (ITEMS, it) => baseOf(ITEMS, it)?.name || 'Unknown item';
export const rarityName = (ITEMS, it) => rarityOf(ITEMS, it).name;
export const rarityColor = (ITEMS, it) => rarityOf(ITEMS, it).color;

/** The first line under an item's name: its job (R3, lessons rules 3 + 5) — what it does to your four buttons — and how
 *  it is held (game-standards §5b): "Defend: Block · shield", "Spell becomes: Iron Gale", "Spell: +35% size, −15%
 *  damage", "Light and Heavy · Two-handed", "Armour · a whole set". spells = classes.json spells (for a spell's name). */
export function holdLine(ITEMS, it, spells = null) {
  const b = baseOf(ITEMS, it); if (!b) return '';
  if (b.slot === 'offhand') return `Defend: ${BLOCK_KINDS.has(b.offKind) ? 'Block' : 'Dodge'} · ${OFF_KIND_NAMES[b.offKind] || 'off hand'}`;
  if (b.slot === 'weapon') return `Light and Heavy · ${HAND_TEXT[b.hand] || 'One-handed'}`;
  if (b.slot === 'armour') return 'Armour · a whole set, helm to boots';
  if (b.slot === 'trinket') return b.spell ? `Spell becomes: ${b.spellName || spells?.[b.spell]?.name || 'another spell'}` : b.mod ? modShort(b.mod) : 'Trinket · numbers only';
  return SLOT_NAMES[b.slot] || '';
}
/** What a worn piece gives the hero, for the bag's slot (R3): "Defend: Dodge", "Spell: Ground Slam (+35% size)". */
export function slotGives(data, hero, slot) {
  const st = heroStats(data.classes, data.items, { cls: hero.cls, level: hero.level, gear: hero.gear });
  const it = hero.gear?.[slot], b = it && baseOf(data.items, it);
  if (slot === 'offhand') return `Defend: ${b && BLOCK_KINDS.has(b.offKind) && b.cls.includes(hero.cls) ? 'Block' : 'Dodge'}`;
  if (slot === 'trinket') return `Spell: ${data.classes.spells[st.spellId]?.name || 'none'}${st.spellMod ? ` · ${modShort(st.spellMod).replace(/^Spell: /, '')}` : ''}`;
  if (slot === 'weapon') return b ? `Light and Heavy · ${HAND_TEXT[b.hand] || 'One-handed'}` : 'Bare hands';
  return `${whole(st.hp)} health · ${pct(st.cut)} less damage`;
}
export function classLine(ITEMS, it) {
  const b = baseOf(ITEMS, it); if (!b) return '';
  return b.cls.length >= 4 ? 'Any hero' : `${b.cls.map(c => CLASS_NAMES[c]).join(', ')} only`;
}

/**
 * An item card (html). opts.cls = the hero looking (other classes' gear greys out), opts.vs = the equipped item to
 * compare with (green/red differences on every line), opts.expand = show the bonus split "(20 +4)".
 */
export function itemCardHtml(ITEMS, it, { cls = null, vs = null, expand = false, price = null, priceLabel = 'Price', note = '', spells = null } = {}) {
  if (!it) return '<div class="wr-card wr-card-empty">Nothing here</div>';
  const b = baseOf(ITEMS, it), R = rarityOf(ITEMS, it);
  const usable = !cls || b.cls.includes(cls);
  const st = itemStats(ITEMS, it), bon = bonusOf(it), old = vs ? itemStats(ITEMS, vs) : null;
  const keys = STAT_ORDER.filter(k => (st[k] || 0) !== 0 || (old && (old[k] || 0) !== 0));
  const lines = keys.map(k => {
    const v = st[k] || 0, d = old ? Math.round((v - (old[k] || 0)) * 100) / 100 : 0;
    const split = expand && bon[k] ? ` <span class="wr-split">(${statAmount(k, v - bon[k], { sign: false })} ${bon[k] >= 0 ? '+' : '−'}${statAmount(k, Math.abs(bon[k]), { sign: false })})</span>` : '';
    const diff = old && d ? ` <span class="${d > 0 ? 'wr-up' : 'wr-down'}">${statAmount(k, d)}</span>` : '';
    return `<li class="${v ? '' : 'wr-gone'}">${v ? statLine(k, v) : `${STAT_NAMES[k]}`}${split}${diff}</li>`;
  }).join('');
  const eff = b.effect ? `<p class="wr-effect">${esc(effectText(b.effect))}</p>` : '';
  // a spell charm (R3): what it does to your spell, in full
  const spellLine = b.spell ? `<p class="wr-effect wr-effect-spell">${esc(`Your spell becomes ${b.spellName || 'another spell'}: ${b.about || ''}`)}</p>`
    : b.mod ? `<p class="wr-effect wr-effect-spell">${esc(modText(b.mod))}</p>` : '';
  const effLost = vs && baseOf(ITEMS, vs)?.effect && !b.effect ? `<p class="wr-effect wr-down">Loses: ${esc(effectText(baseOf(ITEMS, vs).effect))}</p>` : '';
  return `<div class="wr-card${usable ? '' : ' wr-card-off'}" style="--rar:${R.color}">
    <div class="wr-card-head"><b class="wr-card-name">${esc(b.name)}</b><span class="wr-card-rar">${esc(R.name)}</span></div>
    <p class="wr-card-hold">${esc(holdLine(ITEMS, it, spells))}</p>
    <ul class="wr-card-stats">${lines || (b.spell || b.mod ? '' : '<li>No stats</li>')}</ul>${spellLine}${eff}${effLost}
    <p class="wr-card-foot"><span class="${usable ? '' : 'wr-down'}">${esc(classLine(ITEMS, it))}</span><span>${b.anyTier ? `Spell charm, found from chapter ${fmt(b.chapter + 1)} on` : `${esc(b.set)}${b.set === 'Trinket' || b.set === 'Legendary' ? '' : ' set'}${b.chapter != null ? `, chapter ${fmt(b.chapter + 1)}` : ''}`}</span></p>
    ${price != null ? `<p class="wr-card-price">${esc(priceLabel)} <b>${whole(price)} gold</b></p>` : ''}${note ? `<p class="wr-card-note">${esc(note)}</p>` : ''}
  </div>`;
}

/** What a spell does, with its numbers (power = the caster's spell power, for "about 31 damage"). S = the spell at the
 *  hero's level (js/sim/spells.js rankedSpell), so it already holds what the level ranks added. */
export function spellText(S, power = null, spellPower = null) {
  const k = S.power || 1;
  const dmg = m => (power ? `about ${whole(m * k * power)} damage` : `${fmt(m * k, { decimals: 2 })}× your spell power`);
  const floor = r => (r ? `; within ${fmt(r, { decimals: 1 })} m of the centre the nearest enemy is knocked down` : '');
  const parts = [];
  if (S.aoe) {
    const a = S.aoe, where = a.at === 'self' ? `everyone within ${fmt(a.r, { decimals: 1 })} m of you` : a.at === 'foe' ? `the nearest enemy up to ${fmt(a.ahead)} m ahead and anyone within ${fmt(a.r, { decimals: 1 })} m of them` : `a circle ${fmt(a.r, { decimals: 1 })} m wide ${fmt(a.ahead)} m in front of you`;
    if (a.dmg) parts.push(`Hits ${where} for ${dmg(a.dmg)}${a.delay ? ` after ${fmt(a.delay, { decimals: 2 })} s` : ''}, pushing them back${floor(a.down && a.downR)}`);
    else if (a.stun) parts.push(`Stuns ${where} for ${fmt(a.stun)} s`);
    if (a.freeze) parts.push(`Freezes them for ${fmt(a.freeze)} s${a.shatter ? `; frozen enemies take ${pct(a.shatter)} more damage from you` : ''}`);
    if (a.burn) parts.push(`Sets them burning for ${fmt(a.burn)} s`);
    if (a.after) parts.push(`${fmt(a.after.delay, { decimals: 2 })} s later a wider ring (${fmt(a.after.r, { decimals: 1 })} m) hits for ${dmg(a.after.dmg)}${a.after.stun ? ` and stuns for ${fmt(a.after.stun, { decimals: 1 })} s` : ''}`);
    if (a.leave) parts.push(`Leaves cracks for ${fmt(a.leave.time)} s that slow enemies ${pct(a.leave.slow || 0)}`);
  }
  if (S.channel) {
    const c = S.channel;
    parts.push(`Spins for as long as you hold the button (at least ${fmt(c.min, { decimals: 1 })} s, up to ${fmt(c.max)} s), hitting everyone within ${fmt(c.r, { decimals: 1 })} m ${fmt(1 / c.tick)} times a second for ${dmg(c.dmg)} each`);
    parts.push(`You can walk at ${pct(c.speed)} speed while spinning`);
  }
  if (S.shot) {
    const B = S.shot;
    parts.push(`A ball of fire that flies up to ${fmt(B.range)} m and explodes where it lands: ${dmg(B.dmg)} to the one it hits${B.burst ? `, ${dmg(B.dmg * 0.6)} to everyone within ${fmt(B.burst, { decimals: 1 })} m` : ''}${B.down ? '; the one it hits is knocked down' : ''}${B.burn ? `; sets them burning for ${fmt(B.burn)} s` : ''}`);
    if (B.leave) parts.push(`The ground burns for ${fmt(B.leave.time)} s`);
    if (B.split) parts.push(`${fmt(B.split.n)} small blasts burst out around it for ${dmg(B.split.dmg)} each`);
  }
  if (S.fan) parts.push(`Throws ${fmt(S.fan.n)} blades in a fan, each up to ${fmt(S.fan.range)} m for ${dmg(S.fan.dmg)}${S.fan.pierce ? ', going through everyone in the way' : ''}`);
  if (S.step) parts.push(`Steps ${fmt(S.step.dist, { decimals: 1 })} m forward through enemies, cutting each ${S.step.cuts > 1 ? `${fmt(S.step.cuts)} times ` : ''}for ${dmg(S.step.dmg)} and stunning for ${fmt(S.step.stun, { decimals: 1 })} s`);
  if (S.step?.echo) parts.push(`${fmt(S.step.echo.delay, { decimals: 2 })} s later the cuts burst where each one stood, for ${dmg(S.step.echo.dmg)} more`);
  if (S.hits && S.dmg) parts.push(`${fmt(S.hits)} quick hits of ${dmg(S.dmg)} within ${fmt(S.reach, { decimals: 1 })} m in front`);
  if (S.finish) parts.push(`Ends with a burst ${fmt(S.finish.r, { decimals: 1 })} m wide for ${dmg(S.finish.dmg)}`);
  if (S.heal) parts.push(`Heals you and every partner within ${fmt(S.heal.r)} m for ${pct(S.heal.amount)} of their health${spellPower ? ` + ${whole(spellPower * 0.5)}` : ' + half your spell power'}`);
  if (S.buff) {
    const B = S.buff, who = B.who === 'party' ? `you and every partner within ${fmt(B.r)} m` : 'you';
    if (B.power) parts.push(`${pct(B.power)} more power for ${who} for ${fmt(B.time)} s`);
    if (B.guard) parts.push(`${pct(B.guard)} less damage taken${B.steady ? ' and no flinching' : ''} for ${fmt(B.time)} s`);
    if (B.thorns) parts.push(`Anyone who strikes you up close takes ${dmg(B.thorns)} back`);
    if (B.shield) parts.push(`A shield of light on ${who} soaks blows worth ${pct(B.shield * k)} of their health for ${fmt(B.time)} s`);
  }
  if (S.zone) parts.push(`Lights a circle ${fmt(S.zone.r, { decimals: 1 })} m wide for ${fmt(S.zone.time)} s: partners inside heal ${pct(S.zone.heal * 2)} of their health a second, enemies inside are slowed ${pct(S.zone.slow)}${S.zone.dmg ? ` and burn for ${dmg(S.zone.dmg * 2)} a second` : ''}`);
  if (S.steady) parts.push('You can’t be knocked about while it plays');
  return parts.join('. ') + '.';
}
/** How the spell charges (round 3: no mana). */
export const spellCharge = (S, T = {}) => `Charges in ${fmt(S.charge, { decimals: 1 })} s; every Light or Heavy that lands takes ${fmt(T.spellChargeOnHit ?? 0.2, { decimals: 1 })} s off`;

/**
 * A Defend upgrade (classes.json kit.defend) in plain words with its numbers. power = the hero's power for "about N".
 */
export function kitText(K, power = null) {
  const dmg = m => (power ? `about ${whole(m * power)} damage` : `${fmt(m, { decimals: 2 })}× your power`);
  switch (K.kind) {
    case 'shove': return `Your roll pushes aside the enemies it passes, for ${dmg(K.dmg)}, staggering them for ${fmt(K.stun, { decimals: 1 })} s.`;
    case 'brace': return `After a roll you stand firm for ${fmt(K.time, { decimals: 1 })} s: blows can't stagger or knock you down.`;
    case 'riposte': return `Your counter after a perfect dodge hits harder: ${dmg(K.dmg)}${K.r ? `, and everyone within ${fmt(K.r, { decimals: 1 })} m is hit too` : ''}.`;
    case 'slip': return `Nothing can hit you for ${fmt(K.safe, { decimals: 2 })} s from the start of a roll.`;
    case 'blink': return `Your dodge vanishes and reappears ${fmt(K.dist, { decimals: 1 })} m on, through enemies, and nothing can hit you for ${fmt(K.safe, { decimals: 2 })} s.${K.dmg ? ` Where you left, a burst ${fmt(K.r, { decimals: 1 })} m wide hits for ${dmg(K.dmg)}.` : ''}`;
    case 'ward': return 'With a ward focus, a block stops a hit from the front whole.';
    case 'rush': return `Heavy while you block: run forward behind your shield, knocking back everyone you meet for ${dmg(K.dmg)}; shots from the front bounce off.`;
    case 'wall': return `While you block, partners standing up to ${fmt(K.r, { decimals: 1 })} m behind you are covered too: hits from your front are cut as if they blocked.`;
    default: return '';
  }
}

/** The hero's sheet rows: [{ k, name, total, base, gear, text }] — every number from heroStats (the one stat function). */
export function sheetRows(CLASSES, ITEMS, hero, T = {}) {
  const s = heroStats(CLASSES, ITEMS, { cls: hero.cls, level: hero.level, gear: hero.gear, boons: hero.boons || null });   // R7: a hero's active boons (js/ui/boons.js)
  return STAT_ORDER.map(k => {
    const base = s.base[k] || 0, gear = s.gear[k] || 0, total = s[k] || 0;
    let what = '';
    if (k === 'def') what = `Takes ${pct(s.cut)} less damage`;
    else if (k === 'block') what = `A block stops ${pct(Math.min(0.95, (T.blockCut ?? 0.8) + s.blockCut))} of a hit`;
    else if (k === 'crit') what = `${pct(total / 100)} of hits deal extra damage`;
    else if (k === 'power') what = 'Sets the damage of every attack';
    else if (k === 'spell') what = 'Sets the damage of your spell and adds to its heals';
    else if (k === 'regen') what = total ? `Heals ${statAmount(k, total * (T.regenOutside ?? 3), { sign: false })} between fights (not during a fight)` : 'Health comes back from food';
    return { k, name: STAT_NAMES[k], total, base, gear, text: what };
  });
}

export const timeText = secs => { const s = Math.max(0, Math.round(secs || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * Where a chapter sits in the story (Acts I–III, data/acts.json): { act: 1|2|3, actName: 'Act II', road: 'The Undermaw',
 * n: 2, of: 3, path: 'free' | 'free.bond' | null } — n is its place in its own act's road. One printer for every
 * screen that names a chapter's place (map card, results, play cover, hero cards).
 */
export function chapterPlace(data, id) {
  const A = data.acts, c = data.chapters.chapters.find(x => x.id === id);
  if (!c) return { act: 1, actName: 'Act I', road: '', n: 1, of: 1, path: null };
  if (!A) { const i = data.chapters.chapters.indexOf(c); return { act: 1, actName: 'Act I', road: 'The Wyrmroad', n: i + 1, of: data.chapters.chapters.length, path: null }; }
  const act = c.act || 1, path = c.path || null;
  // R8: a side path hangs off a chapter of its act, off the road (never counted in it)
  if (c.side) return { act, actName: A.acts?.[act - 1]?.name || `Act ${act}`, road: 'A side path', n: 1, of: 1, path: null, side: true, after: c.side.after };
  const list = act === 1 ? A.routes.act1 : act === 2 ? A.routes.act2[path] : A.routes.act3[path];
  const t = A.acts?.[act - 1]?.title;
  const road = typeof t === 'string' ? t : (t && t[path]) || '';
  return { act, actName: A.acts?.[act - 1]?.name || `Act ${act}`, road, n: (list || []).indexOf(id) + 1, of: (list || []).length, path };
}
/** "Act II · The Undermaw · chapter 2 of 3" */
const sideLine = (data, p) => `${p.actName} · side path off ${data.chapters.chapters.find(c => c.id === p.after)?.name || 'the road'}`;
export const placeLine = (data, id) => { const p = chapterPlace(data, id); if (p.side) return sideLine(data, p); return `${p.actName} · ${p.road} · chapter ${whole(p.n)} of ${whole(p.of)}`; };
/** An ending's name and line (data/acts.json endings), or null. */
export const endingOf = (data, id) => (id && data.acts?.endings?.[id]) || null;
/** "Act II · chapter 2 of 3" */
export const placeShort = (data, id) => { const p = chapterPlace(data, id); if (p.side) return sideLine(data, p); return `${p.actName} · chapter ${whole(p.n)} of ${whole(p.of)}`; };
