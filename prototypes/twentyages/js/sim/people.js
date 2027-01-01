// The Enhanced game's ways to run an empire: policies, a steward, new gear for old soldiers, and shops that serve empires too.
import * as R from './rules.js'; import { TOWN, MOST } from './plus.js';
const MACHINE = /tank|catapult|cannon|ram$|trebuchet|colossus|artillery|robotic|destroyer|galley|cog|galleon|ironclad|ship|cruiser/;
export const POLICIES = {
  longShifts: { name: 'Long shifts', good: '+20% gold and wood', bad: '−1.5% mood every 5 s' },
  warTax: { name: 'War tax', good: '+30% gold', bad: '−1.2% mood every 5 s' },
  festivals: { name: 'Festivals', good: '+1% mood every 5 s', bad: '−10% gold' },
  openGates: { name: 'Open gates', good: 'Homes fill faster', bad: 'People eat 15% more' },
  granaries: { name: 'Granaries', good: '+15% food, rats take half', bad: '−10% wood' },
  scholarship: { name: 'Scholarships', good: '+30% science', bad: '−10% gold' },
  masons: { name: 'Guild of masons', good: 'Building goes 30% faster', bad: '−10% gold' },
  conscription: { name: 'Conscription', good: 'Training goes 30% faster', bad: '−0.5% mood every 5 s' },
  drill: { name: 'Drill yards', good: 'New soldiers start as Veterans', bad: 'Training takes 25% longer' },
  levy: { name: 'Standing army', good: 'Population limit +15', bad: 'People eat 20% more' },
  medics: { name: 'Field medics', good: 'Soldiers out of a fight heal 1% a second', bad: 'People eat 10% more' },
  watch: { name: 'Town watch', good: 'Towers deal +30% damage', bad: '−5% gold' },
};
export const slotsAt = age => 1 + Math.floor(age / 5), SWAP = 60;
// Which soldier follows which. New gear turns one into a later one of the same line.
export const LINES = ['club-fighter,improved-club-fighter,stone-club-fighter,mace-fighter,swordsman,fine-swordsman,master-swordsman,musketeer,elite-musketeer,commando,trained-commando,seal,elite-seal,laser-soldier', 'stone-thrower,spear-thrower,archer,improved-archer,composite-archer,sharpshooter,sniper', 'assassin,trained-assassin,master-assassin,grand-master-assassin,genesis-assassin', 'light-priest,combat-priest,combat-medic,cleric', 'catapult,heavy-catapult,steel-war-catapult,small-cannon,cannon,paladin-cannon,artillery', 'small-tank,tank,assault-tank,laser-tank', 'horseman,cavalier,heavy-cavalier,knight', 'horse-archer,heavy-horse-archer', 'helicopter,assault-helicopter,wraith', 'bombing-helicopter,atomic-bomber-helicopter,advanced-atomic-bomber,nuclear-bomber', 'light-fighter,storm-fighter,apex-fighter', 'colossus-i,colossus-ii,colossus-iii,robotic-destroyer'].map(l => l.split(','));
export const lineOf = t => LINES.find(l => l.includes(t));
export const refitCost = (D, from, to) => { const a = D[from], b = D[to]; return ['gold', 'wood'].map(k => Math.max(Math.round(b[k] * .25), b[k] - a[k])); };
// What a shop does for an empire whose soldiers stand next to it. each: price per soldier, at most 12 of them.
const up = (p, n) => Math.round(n * (1 + (p.age - 1) * .6) / 5) * 5;
export const SERVICE = {
  'weapon-smith': [{ k: 'edge', name: 'Sharpen weapons', what: '+20% damage for good', each: p => up(p, 15), men: u => !u.edge, does: u => { u.edge = 1; } }],
  'armor-smith': [{ k: 'plate', name: 'Fit armor', what: '+20 armor and +15% health for good', each: p => up(p, 15), men: u => !u.plate, does: u => { u.plate = 1; } }],
  priestess: [{ k: 'heal', name: 'Heal your soldiers', what: 'Full health for everyone here', each: p => up(p, 3), men: u => u.hp < u.max * .99, does: u => { u.hp = u.max; } }, { k: 'bless', name: 'A blessing', what: '+25% damage for 3 minutes', each: p => up(p, 5), men: () => true, does: (u, W) => W.buff(u, 'bless', 180, { might: .25 }) }],
  'resource-trader': [{ k: 'wood', name: 'Buy wood', gives: p => `${(up(p, 100) * 12).toLocaleString('en-US')} wood`, gold: p => up(p, 100), does: p => { p.wood += up(p, 100) * 12; } }, { k: 'food', name: 'Buy food', gives: p => `${(up(p, 100) * 30).toLocaleString('en-US')} food`, gold: p => up(p, 100), does: p => { p.food += up(p, 100) * 30; } }, { k: 'sell', name: 'Sell wood', gives: p => `${up(p, 100)} gold`, wood: p => up(p, 100) * 16, does: p => { p.gold += up(p, 100); } }],
  merchant: [{ k: 'spice', name: 'Spices and silk', gives: () => '+10% mood at home', gold: p => up(p, 80), does: p => { p.happiness = Math.min(1000, p.happiness + 100); } }, { k: 'plans', name: 'Foreign plans', gives: () => 'A quarter of your research done', gold: p => up(p, 120), can: p => p.project ? '' : 'No research is under way', does: p => { p.project.left = Math.max(1, p.project.left - p.project.need / 4); } }],
  'camp-leader': ['mercenary-warrior', 'mercenary-archer', 'mercenary-cleric', 'mercenary-defender', 'mercenary-night-rider'].map(t => ({ k: t, hire: t, gold: p => up(p, 60) })),
};
export const people = {
  pol(p, k) { return !!p.policies?.includes(k); },
  capOf(p) { return this.rule.popCap + (this.pol(p, 'levy') ? 15 : 0) + (p.room ?? 0) + (this.rule.pace && this.players.filter(q => q.active && q.role === 'empire').length <= 4 ? 2 * Math.max(0, p.age - 6) : 0); },
  // What the empire's own progress adds to a soldier or a tower: a little for every age, more for the ages since his kind was new
  paceOf(u) { const p = this.players[u.own], w = u.d.weapon; if (!this.rule.pace || u.own > 11 || !p?.research || p.role !== 'empire' || !w || u.hero || u.band || u.pet || u.type === 'worker') return null; const late = Math.max(0, p.age - (u.d.age ?? 1)), all = .02 * (p.age - 1), old = (u.bld ? .12 : .08) * late, arms = p.research[u.bld ? 'defense' : 'weapons']; return { share: all + old, hit: all + old + .04 * arms, pierce: Math.min(.6, .02 * arms) }; },
  setPolicy(p, k) { // once to take it up, once more to drop it
    if (!this.rule.policies || !POLICIES[k]) return 'No such policy'; p.policies ??= []; const i = p.policies.indexOf(k), T = this.time; if ((p.policyAt ?? -99) + SWAP > T && p.policies.length >= 1) return `The people need ${Math.ceil(p.policyAt + SWAP - T)} s to get used to the last change`;
    if (i >= 0) { p.policies.splice(i, 1); p.policyAt = T; } else { if (p.policies.length >= slotsAt(p.age)) return 'No free place. Drop another policy first'; p.policies.push(k); p.policyAt = T; } this.restatOwner(p.id); return '';
  },
  moodChange(p) { return -20 + p.rations * 6 - p.tax * 10 + (this.pol(p, 'festivals') ? 10 : 0) - (this.pol(p, 'longShifts') ? 15 : 0) - (this.pol(p, 'warTax') ? 12 : 0) - (this.pol(p, 'conscription') ? 5 : 0); },
  setRules(p, c) { for (const k of ['tax', 'rations']) if (Number.isInteger(c[k])) p[k] = Math.max(0, Math.min(99, c[k])); if (c.steward !== undefined && this.rule.steward) p.steward = ['people', 'gold', 'calm'].includes(c.steward) ? c.steward : null; else if (Number.isInteger(c.tax) || Number.isInteger(c.rations)) p.steward = null; return ''; },
  setJobs(p, c) { const w = {}; let n = 0; for (const k of ['industry', 'trade', 'science']) { const v = Number.isFinite(c[k]) ? Math.max(0, Math.min(100, Math.round(c[k] / 5) * 5)) : p.work[k]; w[k] = Math.min(v, 100 - n); n += w[k]; } p.work = { ...w, relax: 100 - n }; return ''; },
  stewardStep(p) { // every 5 seconds: one step towards what was asked, food first
    const want = { people: 750, gold: 420, calm: 600 }[p.steward], made = this.foodMade(p), short = p.food < this.foodNeeded(p) * 12 && made < this.foodNeeded(p), low = p.happiness < want, d = this.moodChange(p); if (short && p.rations > 3) { p.rations--; if (p.tax > 0) p.tax--; return; }
    if (low && d <= 4) { if (p.rations < 10 && !short && (made > this.foodNeeded(p) * 1.25 || p.food > this.foodNeeded(p) * 60)) p.rations++; else if (p.tax > 0) p.tax--; } else if (!low && d >= 0 && p.happiness > want + 60) { if (p.steward !== 'people' && p.tax < 10) p.tax++; else if (p.steward === 'people' && p.tax < 2) p.tax++; else if (p.rations > 5 && made < this.foodNeeded(p)) p.rations--; }
  },
  // Once a second: banner bearers hearten, engineers mend, field medics heal
  helpTick() { if (!this.rule.arsenal && !this.rule.policies) return; const T = this.time; for (const u of this.list) { if (u.dead || u.own > 11 || u.bld) continue; const d = u.d; if (d.aura) this.near(u.x, u.y, d.aura[0], o => { if (!o.bld && o.d.weapon && this.ally[u.own][o.own]) this.buff(o, 'banner', 2, { might: d.aura[1] }); }); else if (d.mend && !(u.hurt > T - 3)) { let b = null, low = .995; this.near(u.x, u.y, d.mend[1], o => { if (!o.site && this.ally[u.own][o.own] && o.own < 12 && (o.bld || MACHINE.test(o.type)) && !o.burning && o.hp / o.max < low) { low = o.hp / o.max; b = o; } }); if (b) { b.hp = Math.min(b.max, b.hp + Math.max(b.max * d.mend[0] * .5, Math.min(b.max * d.mend[0], 40))); this.emit('hammer', { id: u.id }); } }
    if (u.hp < u.max && d.weapon && this.pol(this.players[u.own], 'medics') && !(u.hurt > T - 6)) u.hp = Math.min(u.max, u.hp + u.max * .01); } },
  tally(p) { const n = {}; for (const u of this.list) if (u.own === p.id && !u.dead && !u.site && TOWN[u.type]) n[u.type] = Math.min(MOST, (n[u.type] ?? 0) + 1); const s = {}; for (const k in n) s[TOWN[k][0]] = n[k] * TOWN[k][1]; p.plus = s; },
  // What policies, buildings and the event of the day make of an income: [gold, wood, food, science]
  gain(p, what) { let n = 1 + (p.plus?.[what] ?? 0); const o = k => this.pol(p, k); if (what === 'gold') n += (o('longShifts') ? .2 : 0) + (o('warTax') ? .3 : 0) - (o('festivals') ? .1 : 0) - (o('scholarship') ? .1 : 0) - (o('masons') ? .1 : 0) - (o('watch') ? .05 : 0) + .5 * this.now('goldRush'); else if (what === 'wood') n += (o('longShifts') ? .2 : 0) - (o('granaries') ? .1 : 0); else if (what === 'food') n += (o('granaries') ? .15 : 0) + .5 * this.now('harvest2') - .35 * this.now('drought') - .3 * this.now('locusts'); else if (what === 'science') n += (o('scholarship') ? .3 : 0) + .4 * this.now('omen') + (this.places?.length ? .1 * this.held(p, 'old-shrine').length : 0); return Math.max(.1, n); },
  appetite(p) { return 1 + (this.pol(p, 'openGates') ? .15 : 0) + (this.pol(p, 'levy') ? .2 : 0) + (this.pol(p, 'medics') ? .1 : 0) + .3 * this.now('cold'); },
  // ---- new gear ----
  nextKind(p, type) { const l = lineOf(type); if (!l) return null; for (let i = l.length - 1; i > l.indexOf(type); i--) { const d = this.D[l[i]]; if (!d || (d.age ?? 1) > p.age || this.allowed(p, l[i])) continue; if (this.list.some(b => b.own === p.id && b.bld && !b.dead && !b.site && b.d.trains?.includes(l[i]))) return l[i]; } return null; },
  refitAll(p, men) { // as many as the purse allows; returns why not
    if (!this.rule.refit) return 'Not in this match'; let did = 0, why = 'These soldiers already have the best you can make'; for (const u of men) { if (u.bld || u.own !== p.id || u.band || u.hero) continue; const to = this.nextKind(p, u.type); if (!to) continue; if (u.hurt > this.time - 8) { why = 'Not in the middle of a fight'; continue; } if (!this.list.some(b => b.own === p.id && b.bld && !b.dead && !b.site && b.d.trains?.includes(to) && Math.hypot(b.x - u.x, b.y - u.y) < 1600)) { why = `They must be near a building that trains ${this.D[to].name}`; continue; } const [g, w] = refitCost(this.D, u.type, to), f = this.D[to].food - u.d.food; if (p.gold < g || p.wood < w) { why = 'Not enough gold or wood'; continue; } if (p.pop + f > this.capOf(p)) { why = 'Population is full'; continue; } p.gold -= g; p.wood -= w; p.pop += f; const s = u.hp / u.max; u.type = to; u.d = this.D[to]; u.target = 0; this.restat(u, true); u.hp = u.max * s; u.r = Math.max(14, u.d.radius || 14); u.room = Math.max(u.r, R.roomOf(to)); this.emit('become', { id: u.id, utype: to }); did++; }
    if (did) this.tell(p.id, `${did} ${did === 1 ? 'soldier has' : 'soldiers have'} new gear`, 'good'); return did ? '' : why;
  },
  // ---- shops for empires ----
  menAt(p, s) { const l = []; this.near(s.x, s.y, 380, u => { if (u.own === p.id && !u.bld && u.d.weapon && u.type !== 'worker') l.push(u); }); return l.sort((a, b) => a.id - b.id).slice(0, 12); },
  serve(p, c) {
    const s = this.units.get(c.id), S = this.rule.shops && s && SERVICE[s.type]?.find(q => q.k === c.k); if (!S) return 'They can’t help with that'; const men = this.menAt(p, s); if (!men.length) return 'Bring soldiers to the shop first'; if (S.each) { const l = men.filter(S.men), n = S.each(p); if (!l.length) return 'Nobody here needs that'; let did = 0; for (const u of l) { if (p.gold < n) break; p.gold -= n; S.does(u, this); this.restat(u); did++; } if (!did) return 'Not enough gold'; this.tell(p.id, `${S.name}: ${did} ${did === 1 ? 'soldier' : 'soldiers'}`, 'good'); this.emit('fx', { k: 'heal', x: Math.round(s.x), y: Math.round(s.y), r: 300 }); return ''; }
    const g = S.gold?.(p) ?? 0, w = S.wood?.(p) ?? 0, no = S.can?.(p); if (no) return no; if (p.gold < g) return 'Not enough gold'; if (p.wood < w) return 'Not enough wood'; if (S.hire) { const d = this.D[S.hire]; if (p.pop + d.food > this.capOf(p)) return 'Population is full'; p.gold -= g; const u = this.spawn(S.hire, p.id, s.x + 90 + this.rnd() * 60, s.y - 90 - this.rnd() * 60, { merc: p.age }); this.emit('trained', { id: u.id }, p.id); return ''; } p.gold -= g; p.wood -= w; S.does(p); return '';
  },
  serviceList(p) { // shops with your soldiers beside them: [shop id, type, [[k, name, what, gold, wood, how many, why not]]]
    if (!this.rule.shops) return undefined; const out = []; for (const s of this.list) { if (s.own !== 15 || !SERVICE[s.type]) continue; const men = this.menAt(p, s); if (!men.length) continue; out.push([s.id, s.type, SERVICE[s.type].map(S => S.hire ? [S.k, this.D[S.hire].name, `${this.D[S.hire].hp} health, ${this.D[S.hire].food} places in your army`, S.gold(p), 0, 1, ''] : S.each ? [S.k, S.name, S.what, S.each(p), 0, men.filter(S.men).length, men.some(S.men) ? '' : 'Nobody here needs that'] : [S.k, S.name, S.gives(p), S.gold?.(p) ?? 0, S.wood?.(p) ?? 0, 1, S.can?.(p) ?? ''])]); } return out;
  },
};
