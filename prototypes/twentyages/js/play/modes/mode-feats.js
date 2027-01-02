// Achievements of the Custom Games. Kept on this device together with the others (ending.js); looked at once, when a match is over.
// q: id of the game, g its options, me your row at the end, won, S the end's story, time in seconds, r the records on this device
import { GAMES } from '../../sim/modes/games.js';
const wins = r => Object.values(r).filter(a => a.won).length, all = Object.keys(GAMES).length, at = (id, f = () => true) => q => q.id === id && q.won && f(q);
// [id, name, what, picture, when]
export const MODE_FEATS = [
  ['cg-first', 'Something Different', 'Play a Custom Game to the end', 'map', () => true],
  ['cg-five', 'Well Travelled', 'Win five different Custom Games', 'ta-lead', q => wins(q.r) >= 5],
  ['cg-all', 'Every Game in Town', `Win all ${all} Custom Games`, 'go-crowns', q => wins(q.r) >= all],
  ['cg-hard', 'Against the Best', 'Beat computer players on Hard', 'crit', q => q.won && q.g.skill === 'hard' && q.S.who.some(w => w.bot && w.team !== q.me.team)],
  ['cg-barracks', 'Open Gates', 'Win Barracks War within 12 minutes', 'infantry', at('barracks', q => q.time < 720)],
  ['cg-roads', 'Still Standing', 'Win Three Roads without falling once', 'shield', at('roads', q => q.me.falls === 0)],
  ['cg-lanes', 'Nobody Passes', 'Win Hero Lanes with nothing getting past you', 'guardians', at('lanes', q => q.me.leaks === 0)],
  ['cg-clash', 'Quick Work', 'Win Castle Clash within 12 minutes', 'builder', at('clash', q => q.time < 720)],
  ['cg-tug', 'Straight Through', 'Win Tug of War within 8 minutes', 'rush', at('tug', q => q.time < 480)],
  ['cg-duel', 'Last One Building', 'Win a Tower Duel of six', 'defense', at('duel', q => q.S.who.length >= 6)],
  ['cg-ships', 'Legend of the Sea', 'Win Ship Battles in the Night Raven or the Dragon Ship', 'ev-pirates', at('ships', q => /raven|dragon/.test(q.me.ship))],
  ['cg-watch', 'Safe Harbor', 'Win Harbor Watch on Hard', 'speed', at('watch', q => q.g.danger === 'hard')],
  ['cg-stand', 'Not a Hair Harmed', 'Win Last Stand with the king at 90% health or more', 'general', at('stand', q => q.S.king >= 90)],
  ['cg-defence', 'Thirty and Counting', 'Reach wave 30 in Tower Defence', 'arrows', q => q.id === 'defence' && q.S.wave >= 30],
  ['cg-arena', 'Clean Sweep', 'Win a Hero Arena and lose no round', 'claymore', at('arena', q => q.S.wins.every((n, t) => t === q.me.team || !n))],
  ['cg-hide', 'Nobody Found', 'Win Hide and Seek as a hider with nobody in the cage', 'ta-shadow', at('hide', q => q.me.role === 'hide' && q.S.free === q.S.of)],
  ['cg-hunt', 'Long Arm', 'Win Hide and Seek as a hunter', 'mark', at('hide', q => q.me.role === 'hunt')],
  ['cg-party', 'Life of the Party', 'Win four small games in one round of Party Games', 'ta-luck', q => q.id === 'party' && q.me.firsts >= 4],
];
export const earnedIn = q => MODE_FEATS.filter(f => { try { return f[4](q); } catch { return false; } });
