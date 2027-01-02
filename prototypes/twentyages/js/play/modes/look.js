// Small helpers every custom game's page shares: team colours, rows with a price, records on this device.
import { TEAM } from '../../render/models.js'; import { pic } from '../../ui/pic.js'; import { esc } from '../../../../../shared/esc.js'; import { fmt } from '../../../../../shared/format.js'; import { TEAM_COLOURS, shadeOf } from '../../sim/modes/games.js';
export const n0 = v => fmt(Math.floor(v), { decimals: 0 }), clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')}`;
// Your side is always blue, the others red, green, gold and so on, whoever looks
export const rankOf = (st, team) => { const mine = st.player(st.slot)?.team ?? 0; return team === mine ? 0 : team < mine ? team + 1 : team; };
export const sideColour = (st, team) => TEAM_COLOURS[rankOf(st, team) % 12];
export function paintTeams(st) { const n = {}; for (const p of [...st.all.players].sort((a, b) => (b.id === st.slot) - (a.id === st.slot) || a.id - b.id)) { const k = n[p.team] = (n[p.team] ?? -1) + 1; TEAM[p.id].set(shadeOf(rankOf(st, p.team), k)); } st.painted = true; }
export const sideName = (st, team) => { const l = st.all.players.filter(p => p.team === team), mine = st.player(st.slot)?.team === team; return mine ? l.length > 1 ? 'Your side' : 'You' : l.length > 1 ? `${l[0].name}’s side` : l[0]?.name ?? ''; };
// A thing to buy or choose: picture, name, what it does, price. Shut ones say why when pressed
export const row = ({ img, icon, name, what, price, lv, cmd, on, no, gold = 1e9, cls = '' }) => `<button class="deal${on ? ' on' : ''}${no || price > gold ? ' no' : ''} ${cls}" data-deal='${esc(JSON.stringify(cmd))}' aria-pressed="${!!on}">${img ? `<img src="${img}" alt="">` : pic(icon)}<span><b>${esc(name)}${lv ? ` <em>${lv}</em>` : ''}</b><small>${no ? esc(no) : what}</small></span>${price !== undefined ? `<strong>${n0(price)}</strong>` : ''}</button>`;
export const choice = (label, list) => `<div class="choice"${label ? ` aria-label="${label}"` : ''}>${list.map(([icon, name, cmd, on]) => `<button class="btn${on ? ' on' : ''}" data-deal='${esc(JSON.stringify(cmd))}' aria-pressed="${!!on}">${pic(icon)}<span>${esc(name)}</span></button>`).join('')}</div>`;
export const bar = (v, colour) => `<i class="mbar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${colour}"></i></i>`;
// Won and played, and the best of each game, on this device only
const KEY = 'twentyages.custom'; export const records = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export function keepRecord(id, won, best) { const r = records(), q = r[id] ??= { n: 0, won: 0 }; q.n++; if (won) q.won++; const better = best && (q.best === undefined || (best.low ? best.v < q.best : best.v > q.best)); if (better) q.best = best.v; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* a private window keeps nothing */ } return !!better; }
