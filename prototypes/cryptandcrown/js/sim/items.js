// Things: making them, and what they give. An item is { i, b: base, r: rarity, l: level, a: [[affix, 0..1, step, extra]], lg, n: count }.
import { BASES, AFFIXES, TWISTS, LEGENDS, RARITY, STONES, SHARDS, SKILLUP } from '../data/items.js';
import { SKILLS } from '../data/skills.js'; import { CLASSES } from '../data/classes.js'; import { powerOf, lifeOf, armorOf, regenOf, goldOf } from './scale.js';
export const STEPS = [1, 8, 20, 38, 60], SHARE = [.4, .55, .7, .85, 1];   // five steps of every affix: from which item level, how much of the best
const FLAT = { life: l => lifeOf(l) * 2.4, regen: l => regenOf(l) * 1.3, power: l => powerOf(l) * .6 };
export const stepOf = l => { let s = 0; while (s < 4 && l >= STEPS[s + 1]) s++; return s; };
const slotOf = b => b.slot, inPlace = (a, b) => a.where.includes(b.slot) || a.where.includes(b.kind);
// How much an affix gives: flat ones grow with the item's level, others by its step
export function valueOf([k, roll, step], l) { const a = AFFIXES[k], v = a.v[0] + (a.v[1] - a.v[0]) * roll; if (a.flat) return FLAT[a.flat](l) * v; if (a.whole) return Math.round(v); return v * SHARE[step]; }
export function affixMods(x, l) { if (x[0] === 'skill') return [{ s: 'rank', op: 'add', v: x[2], k: x[3] }]; if (x[0] === 'twist') { const t = TWISTS[x[3]]; return [{ f: t.f, v: t.v, k: t.k }]; } return AFFIXES[x[0]].make(valueOf(x, l)); }
const memo = new WeakMap();
export function modsOf(it) {
  if (memo.has(it)) return memo.get(it); const b = BASES[it.b], out = [], R = RARITY[it.r].base; let own = 0, pow = 0; if (!b) return out; for (const x of it.a ?? []) for (const m of affixMods(x, it.l)) { if (m.local) own += m.v; else if (m.s === 'power') pow += m.v; else out.push(m); }
  if (b.power) out.push({ s: 'power', op: 'add', v: powerOf(it.l) * b.power * R * (1 + pow) }); if (b.armor) out.push({ s: 'armor', op: 'add', v: armorOf(it.l) * b.armor * R * (1 + own) }); for (const m of b.imp ?? []) out.push(m); if (it.lg) out.push(...LEGENDS[it.lg].mods); memo.set(it, out); return out;
}
export const forget = it => memo.delete(it);
export const shown = it => { const b = BASES[it.b], m = modsOf(it); return { power: b.power ? m.find(x => x.s === 'power')?.v : 0, armor: b.armor ? m.find(x => x.s === 'armor')?.v : 0 }; };
export const nameOf = it => { if (it.stone) return STONES[it.stone].name; if (it.shard) return SHARDS[it.shard].name; if (it.gold) return `${it.gold} gold`; if (it.lg) return LEGENDS[it.lg].name; if (it.nm) return it.nm; const b = BASES[it.b]; if (it.r === 'magic') return `${label(it.a[0])} ${b.name}`; return b.name; };
const label = x => x[0] === 'skill' ? SKILLUP.name : x[0] === 'twist' ? 'Twisted' : AFFIXES[x[0]].name;
const ODD = ['Grave', 'Storm', 'Raven', 'Moon', 'Thorn', 'Ash', 'Winter', 'Wolf', 'Bell', 'Iron', 'Mist', 'Candle'], END = { helm: ['Crest', 'Brow', 'Mask'], chest: ['Shroud', 'Ward', 'Mantle'], gloves: ['Grip', 'Touch', 'Hands'], boots: ['Tread', 'Stride', 'Steps'], belt: ['Clasp', 'Cord', 'Girdle'], amulet: ['Charm', 'Eye', 'Heart'], ring: ['Loop', 'Band', 'Coil'], main: ['Song', 'Bite', 'Call'], off: ['Keep', 'Watch', 'Whisper'] };
export const fits = (b, cls) => !b.cls || b.cls.includes(cls), slotsFor = b => b.slot === 'ring' ? ['ring1', 'ring2'] : [b.slot];
const ready = () => Object.keys(CLASSES).filter(c => CLASSES[c].ready);
function pool(b, l, cls, has) { return Object.entries(AFFIXES).filter(([k, a]) => inPlace(a, b) && (a.min ?? 0) <= l && (!a.cls || a.cls === cls) && !has.has(k)); }
export function addAffix(rng, it, cls, x = {}) { // one more; twists and skill ranks are rarer and come with better things
  const b = BASES[it.b], has = new Set(it.a.map(a => a[0])), step = Math.max(0, stepOf(it.l) - (rng.chance(.3) ? 1 : 0)), good = it.r === 'legendary' ? 3 : it.r === 'rare' ? 1 : .25; const own = Object.values(SKILLS).filter(s => s.cls === cls);
  if (own.length && ['main', 'off', 'helm', 'amulet', 'gloves', 'chest'].includes(b.slot)) { if (!has.has('twist') && (x.twist || rng.chance(.045 * good))) { const t = Object.keys(TWISTS).filter(k => SKILLS[TWISTS[k].k].cls === cls); if (t.length) { it.a.push(['twist', 1, 0, rng.pick(t)]); return true; } } if (!has.has('skill') && rng.chance(.14)) { const s = rng.pick(own.filter(s => s.lvl <= Math.max(3, it.l + 2))); it.a.push(['skill', 1, 1 + (rng.chance(.12 * good) ? 1 : 0) + (it.l > 40 && rng.chance(.3) ? 1 : 0), s.id]); return true; } }
  const p = pool(b, it.l, cls, has); if (!p.length) return false; const k = rng.weighted(Object.fromEntries(p.map(([k, a]) => [k, a.w ?? 1]))); it.a.push([k, Math.round(rng.f() * 100) / 100, step]); return true;
}
let next = 1; export const newId = () => `${Date.now().toString(36)}${(next++).toString(36)}`;
export function make(rng, { l, r = 'normal', b, slot, cls, lg, smart = .75 } = {}) {
  if (lg) { const g = LEGENDS[lg]; b = g.base; r = 'legendary'; l = Math.max(l, g.lvl); } const c = cls && rng.chance(smart) ? cls : rng.pick(ready());
  if (!b) { const L = Object.values(BASES).filter(x => x.lvl <= l + 1 && fits(x, c) && (!slot || slotsFor(x).includes(slot) || x.slot === slot)), by = {}; for (const x of L) { const k = x.slot + (x.kind ?? ''); (by[k] ??= []).push(x); } const g = by[rng.weighted(Object.fromEntries(Object.keys(by).map(k => [k, /main/.test(k) ? .7 : /off/.test(k) ? .5 : 1])))]; b = g[g.length - 1 - (g.length > 1 && rng.chance(.25) ? 1 : 0)].id; }
  const it = { i: newId(), b, r, l: Math.max(1, Math.round(l)), a: [] }; if (lg) it.lg = lg; const [lo, hi] = RARITY[r].n, n = rng.int(lo, hi); for (let i = 0; i < n; i++) addAffix(rng, it, c); if (r === 'rare') it.nm = `${rng.pick(ODD)} ${rng.pick(END[BASES[b].slot])}`; return it;
}
export const RATE = { normal: { legendary: .004, rare: .05, magic: .32 }, magic: { legendary: .01, rare: .14, magic: .7 }, rare: { legendary: .05, rare: .5, magic: 1 }, boss: { legendary: .18, rare: .8, magic: 1 }, chest: { legendary: .02, rare: .2, magic: .7 } };
export function rarity(rng, from, find = 0) { const c = RATE[from], k = 1 + find; if (rng.chance(c.legendary * k)) return 'legendary'; if (rng.chance(c.rare * (1 + find * .7))) return 'rare'; return rng.chance(c.magic * k) ? 'magic' : 'normal'; }
export function roll(rng, l, from, cls, find = 0, boss) { const r = rarity(rng, from, find); if (r === 'legendary') { const L = Object.entries(LEGENDS).filter(([, g]) => (g.boss ? g.boss === boss : true) && g.lvl <= l + 4 && fits(BASES[g.base], cls)); if (L.length) return make(rng, { l, lg: rng.pick(L)[0], cls }); return make(rng, { l, r: 'rare', cls }); } return make(rng, { l, r, cls }); }
export const priceOf = it => it.stone ? 60 * 3 ** (it.sl - 1) : Math.round(goldOf(it.l) * 3 * { normal: 1, magic: 2.2, rare: 5, legendary: 14 }[it.r]);
// What breaking a thing gives
export function salvage(rng, it) { const out = { dust: Math.ceil((1 + it.l / 8) * { normal: 1, magic: 2, rare: 5, legendary: 12 }[it.r]) }, p = { normal: .05, magic: .25, rare: .7, legendary: 1 }[it.r]; if (rng.chance(p)) { const k = rng.weighted(Object.fromEntries(Object.entries(SHARDS).map(([k, s]) => [k, s.w * (it.r === 'legendary' && s.w < 10 ? 6 : 1)]))); out[k] = 1; } return out; }
// A shard used on a thing: changes it or says why not
export function craft(rng, it, k, cls) {
  const n = it.a?.length ?? 0, fresh = (r, c) => { it.r = r; it.a = []; for (let i = 0; i < c; i++) addAffix(rng, it, cls); if (r === 'rare' && !it.nm) it.nm = `${rng.pick(ODD)} ${rng.pick(END[BASES[it.b].slot])}`; }; let no = '';
  if (k === 'spark') it.r === 'normal' ? fresh('magic', rng.int(1, 2)) : no = 'Works on common things only'; else if (k === 'change') it.r === 'magic' ? fresh('magic', rng.int(1, 2)) : no = 'Works on magic things only'; else if (k === 'add') it.r !== 'normal' && n < (it.r === 'magic' ? 2 : 5) ? addAffix(rng, it, cls) : no = it.r === 'normal' ? 'Needs a magic, rare or legendary thing' : 'There is no room for another affix'; else if (k === 'royal') { if (it.r === 'magic') { it.r = 'rare'; it.nm = `${rng.pick(ODD)} ${rng.pick(END[BASES[it.b].slot])}`; addAffix(rng, it, cls); } else no = 'Works on magic things only'; } else if (k === 'chaos') it.r === 'rare' ? fresh('rare', rng.int(3, 5)) : no = 'Works on rare things only'; else if (k === 'polish') n ? it.a = it.a.map(a => a[0] === 'skill' || a[0] === 'twist' ? a : [a[0], Math.round(rng.f() * 100) / 100, stepOf(it.l)]) : no = 'It has no affixes'; else if (k === 'cut') n ? it.a.splice(rng.int(0, n - 1), 1) : no = 'It has no affixes'; else if (k === 'twist') { if (it.r === 'normal') no = 'Needs a magic, rare or legendary thing'; else if (it.a.some(a => a[0] === 'twist')) no = 'One spell is bent already'; else if (n >= (it.r === 'magic' ? 2 : 5)) no = 'There is no room for another affix'; else { const m = it.a.length; addAffix(rng, it, cls, { twist: 1 }); if (it.a[m]?.[0] !== 'twist') { it.a.length = m; no = 'This kind of thing cannot bend a spell'; } } } else no = 'Unknown shard'; if (!no) forget(it); return no;
}
