// The custom games: what each is called, what can be chosen, who sits where, and the unit table and rules it is played by.
// Light on purpose: the title screen, the room, the page and the match all read this. The rules themselves are loaded by make.js.
import { rulesOf, tuneUnits } from '../options.js'; import { makeMap } from '../land.js'; import { BARRACKS } from './barracks-data.js'; import { SHIP_GAMES } from './ships-data.js'; import { CLASH, TUG } from './clash-data.js'; import { DUEL } from './duel-data.js'; import { STAND } from './stand-data.js'; import { ROADS3 } from './roads-data.js'; import { ARENA } from './arena-data.js'; import { SEEK } from './hide-data.js'; import { PARTY } from './party-data.js'; import { LANES } from './lanes-data.js'; import { DEFENCE } from './defence-data.js';
const skill = ['Computer players', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'normal'], fill = ['Empty places', [['bots', 'Computer players'], ['none', 'Stay empty']], 'bots'];
export const COMMON = { skill, fill };
export const GAMES = { barracks: BARRACKS, ...SHIP_GAMES, defence: DEFENCE, lanes: LANES, clash: CLASH, tug: TUG, duel: DUEL, stand: STAND, roads: ROADS3, arena: ARENA, hide: SEEK, party: PARTY };
export const gameOptions = id => ({ ...GAMES[id].opts, ...COMMON });
export function cleanGame(got, was) { const id = got && Object.hasOwn(GAMES, String(got.id)) ? got.id : null; if (!id) return null; const old = was?.id === id ? was : {}, out = { id }; for (const [k, [, l, def]] of Object.entries(gameOptions(id))) out[k] = [got[k], old[k], def].find(v => l.some(e => e[0] === v)); return out; }
export const gameOf = o => o?.game && GAMES[o.game.id] ? GAMES[o.game.id] : null;
export const TEAM_NAMES = ['Blue', 'Red', 'Green', 'Gold', 'Violet', 'White', 'Teal', 'Orange', 'Pink', 'Brown', 'Sky', 'Grey'];
// Colours by team; friends on one team are told apart by a lighter or darker shade
export const TEAM_COLOURS = ['#2f74e8', '#dd3a2e', '#33a852', '#e7b422', '#9a5be0', '#e8e8ea', '#22b5ad', '#ef7f27', '#ec7fc0', '#8d5f38', '#7cc4f4', '#8b9099'];
export const shadeOf = (team, k) => { const c = TEAM_COLOURS[team % 12], f = [0, .28, -.26, .5, -.42, .14][k % 6], n = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).map(v => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))); return '#' + n.map(v => v.toString(16).padStart(2, '0')).join(''); };
const NAMES = ['Aldric', 'Bera', 'Corvin', 'Dagna', 'Edric', 'Freya', 'Garrik', 'Hilda', 'Ivo', 'Jorunn', 'Kester', 'Liv', 'Marek', 'Nessa', 'Osric', 'Petra'], CLS = ['warrior', 'ranger', 'wizard', 'cleric', 'monk', 'necromancer', 'trader'];
export const teamsOf = g => GAMES[g.id].teams(g), sizeOf = g => GAMES[g.id].size(g), capsOf = g => GAMES[g.id].caps?.(g) ?? Array(teamsOf(g)).fill(sizeOf(g)), seatsOf = g => capsOf(g).reduce((a, b) => a + b, 0);   // caps: sides of different sizes
// People first (on the side they chose, or the emptiest), then computer players until every side is full
export function fillTeams(g, people, seed = 1) {
  const T = teamsOf(g), S = capsOf(g), n = Array(T).fill(0), out = [], used = new Set(), emptiest = () => { let b = 0; for (let t = 1; t < T; t++) if (n[t] / S[t] < n[b] / S[b]) b = t; return b; }; for (const p of people) { let t = Number.isInteger(p.team) && p.team >= 0 && p.team < T && n[p.team] < S[p.team] ? p.team : emptiest(); if (T === 1) t = 0; n[t]++; used.add(p.slot); out.push({ ...p, team: t }); }
  if (g.fill !== 'none' || T > 1 && n.filter(Boolean).length < 2) for (let guard = 0; guard < 24; guard++) { const t = emptiest(), want = g.fill === 'none' ? 1 : S[t]; if (n[t] >= want || used.size >= 12) break; let slot = 0; while (used.has(slot)) slot++; used.add(slot); n[t]++; const k = (seed + guard * 5) % NAMES.length; out.push({ slot, name: NAMES[k], bot: g.skill, team: t, hero: CLS[(seed + guard * 3) % 7] }); } return out;
}
// Room for everybody who sits there: the smallest size that holds n people, never smaller than chosen
export function fitGame(g, n) { const l = GAMES[g.id].opts.size?.[1].map(e => e[0]) ?? []; let out = g; for (let i = l.indexOf(g.size); i >= 0 && i < l.length; i++) { out = { ...g, size: l[i] }; if (seatsOf(out) >= n) break; } return out; }
// The whole setup of a match, from who sits in the room
export function gameSetup(game, people, seed) { game = fitGame(game, people.length); return { map: 'random', seed, difficulty: 0, land: { game: { ...game, seed: 1 + seed % 999999 } }, options: { pvp: true, emperor: false, game: { ...game, seed: 1 + seed % 999999 } }, players: fillTeams(game, people, seed % 97) }; }
export const makeLand = land => land.game ? makeGameMap(land.game) : makeMap(land);   // any land that is made, not read
export const makeGameMap = g => GAMES[g.id].land(g, g.seed ?? 1);
// ---- rules and units ----
const RULE = { ...rulesOf({ edition: 'enhanced' }), reveal: true, pace: false, companions: false, bounties: false, offers: false, generals: false, wildlife: false, lives: 99, level: 5, bagSize: 9, arsenal: false, boats: false, wonder: 0, autoGates: false, veterans: false, peace: 0, xp: 100 };
export const ruleFor = o => gameOf(o) ? { ...RULE, ...gameOf(o).rule } : rulesOf(o);
// A unit by plain numbers: every custom game weighs its soldiers on one scale, whatever age they come from
export function stat(d, s) {
  const w = d.weapon, [lo, hi] = Array.isArray(s.dmg) ? s.dmg : [s.dmg ?? 0, s.dmg ?? 0], armed = s.dmg !== undefined, air = s.hits === 'all' ? true : s.hits === 'ground' ? false : s.air; const out = { ...d, name: s.name ?? d.name, hp: s.hp ?? d.hp, regen: s.regen ?? 0, armor: s.arm ?? 0, armorType: s.armor ?? (d.building ? 'fort' : 'medium'), speed: s.speed ?? d.speed, mana: s.mana ?? 0, food: 0, abilities: [], gift: s.gift, worth: s.worth, xp: s.xp, needs: [], upgradesTo: undefined, trains: undefined, builds: undefined, plus: undefined, versus: s.versus, air: undefined, sight: 1200, nightSight: 1200, level: s.level ?? d.level };
  out.weapon = armed ? { ...(w ?? { point: 0 }), dmg: lo - 1, dice: 1, sides: Math.max(1, hi - lo + 1), cd: s.cd ?? 1, range: s.range ?? 40, type: s.type ?? w?.type ?? 'normal', kind: s.kind ?? ((s.range ?? 40) > 128 ? w?.kind && w.kind !== 'normal' ? w.kind : 'missile' : 'normal'), hits: s.hits === 'air' ? ['air'] : ['ground', 'structure', ...(air ?? (s.range ?? 40) > 128 ? ['air'] : [])], speed: s.shot ?? (w?.speed || 1100), acquire: s.acquire ?? Math.max(450, (s.range ?? 40) + 120), splash: s.splash } : undefined; return out;
}
export function unitsFor(units, o, rule) { const G = gameOf(o); if (!G) return tuneUnits(units, rule); const out = { ...units }; for (const [k, s] of Object.entries(G.stats)) { const d = units[s.from ?? k]; if (d) out[k] = { ...stat(d, s), ...(s.guns && { guns: s.guns, beast: s.beast, burst: s.burst, boss: s.boss, big: s.big }), cells: s.cells ?? d.cells, turn: s.turn, radius: s.radius ?? d.radius, fleet: s.fleet, body: s.from, tower: s.tower, chill: s.chill, aura: s.aura, pierce: s.pierce, look: s.look }; } return out; }
// ---- the hero's gear, bought anywhere ----
const LINE = { weapon: ['basic-weapon', 'weapon-level-'], armor: ['basic-armor', 'armor-level-'], helm: ['basic-helm', 'helm-level-'] };
export const GEAR = { weapon: 'Weapon', armor: 'Armor', helm: 'Helm' }, gearAt = (line, n) => n > 16 ? null : { k: n === 1 ? LINE[line][0] : LINE[line][1] + (n - 1), price: Math.round((70 + 55 * n + 7 * n * n) * (line === 'weapon' ? 1.1 : line === 'armor' ? 1 : .9) / 10) * 10 };
export const POTIONS = { 'healing-potion': 60, 'mana-potion': 40, 'speed-potion': 80 };
// The order and the headings on the Custom Games screen
export const GROUPS = [['Side against side', ['barracks', 'roads', 'lanes', 'clash', 'tug', 'duel', 'ships']], ['Hold out together', ['stand', 'defence', 'watch']], ['Something else', ['party', 'arena', 'hide']]];
