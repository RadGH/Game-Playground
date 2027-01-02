// Tower Defence on the page: towers to build, lives, and what comes next.
import { TOWERS } from '../../sim/modes/towers-data.js'; import { clock, n0 } from './look.js'; import { comingRow, leakShown, lifeBar, reachRings, towerCard, towerPanel, towerRows, towerShot, towerSound } from './towers.js'; import { LIVES } from '../../sim/modes/defence-data.js';
const open = h => h.st.map.mode.kind !== 'road', kinds = h => Object.keys(TOWERS).filter(k => k !== 'wall' || open(h));
export const defencePage = {
  calm: true, every: '', start: h => { h.g.draw.looks = towerShot; const S = h.g.scene, w = h.st.map.mode, l = w.ways[0], [x, y] = w.kind === 'road' ? l[Math.floor(l.length / 2)] : [0, 200]; S.jump(x, y); S.zoom(1.45); },
  tabs: h => [{ id: 'build', name: 'Towers', html: () => towerRows(h, kinds(h)) }],
  who: (h, u) => u.own === 14 ? 'Runs for your keep' : u.own === 15 && u.bld ? 'Keep them away from it' : null,
  clock: h => { const a = h.all; return a.next === undefined ? null : a.next < 0 ? ['Last wave', `${n0(a.left)} left`, true, 'Last'] : [a.wave ? `Wave ${a.wave}${a.of ? ` of ${a.of}` : ''}, next in` : 'First wave in', clock(a.next), a.next < 6, a.wave ? `Wave ${a.wave}` : 'First']; },
  sides: h => lifeBar(h, h.m.team, h.all.lives ?? LIVES, LIVES) + comingRow(h, h.all.coming),
  panel: (h, L) => towerPanel(h, L), pick: (h, L) => towerCard(h, L), cards: h => h.all.next > 2 ? [{ act: 'deal', cmd: { c: 'mode', k: 'call' }, pic: 'horn', text: 'Next wave now', tip: 'Calls the next wave at once. Everyone gets gold for the seconds that were left' }] : null,
  paint: (h, c, S) => reachRings(h, c, S),
  marks: (h, c, X, Y) => { if (!h.all.gates) return; c.fillStyle = '#ff4b3e'; c.strokeStyle = '#1a0603'; c.lineWidth = 3; for (const [x, y] of h.all.gates) { c.beginPath(); c.arc(Math.max(12, Math.min(372, X(x))), Math.max(12, Math.min(372, Y(y))), 8, 0, 7); c.stroke(); c.fill(); } },
  event: (h, e) => { if (e.type === 'leak') leakShown(h, e, true, 'They got through to your keep'); },
  sound: (A, e, st) => { if (e.type === 'wave') { A.play(e.boss ? 'hvf.horn' : 'arena.horn', e.boss ? .9 : .45, 0, 1500); return true; } if (e.type === 'leak') { A.play('bell.toll', .6, 0, 2500); return true; } return towerSound(A, e, st); },
  score: ['Towers', (h, p) => n0([...h.st.units.values()].filter(u => u.own === p.id && u.type.startsWith('t-') && u.type !== 't-wall-1').length)],
  end: [['Towers built', w => n0(w.built ?? 0)]], sums: S => [['Wave', S.of ? `${n0(S.wave)} of ${S.of}` : n0(S.wave)], ['Lives left', n0(S.lives)]], best: S => ({ name: 'Furthest wave', v: S.wave, show: v => n0(v) }),
};
