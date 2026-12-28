// Far Wilds C1 — the bounty-board leaderboard (Leaderboard Kit, leaderboardkit/; owner-accepted "bounty-board
// leaderboard"). Nothing goes up until the player joins: the kit's corner card asks once, after the first board run
// (the first bounty handed in, or a new farthest point), and Join stays on the board screen and in Settings.
//
// Four boards, each one best run per player (the hero's best so far, with the hero's play time as the tie-break —
// whoever got there in less time ranks higher):
//   farthest        the farthest from Hearthstead you have stood (metres)
//   monster-level   the highest-level monster you have beaten
//   bounties        bounties handed in
//   dragons         dragons slain
// A run goes up when one of these beats its best (checked every few seconds, at most one send a board a minute).
// The server's rule is rads-game-server api/src/boards.js "farwilds" (it checks each number is possible).
//
//   const FB = createBoards(app)   FB.note(kind, value)   FB.open(id?)   FB.mountSettings(el)   FB.openPrivacy()   FB.state()
import { createLeaderboard } from '../../../../leaderboardkit/js/kit.js';
import { attachUi } from '../../../../leaderboardkit/js/ui.js';
import { fmt } from '../../../../shared/format.js';
import { icon, hasIcon } from './icons.js';
import { BOARDS, betterRun, runOf, isBoard, isSeasonBoard } from '../rules/boards.js';

const NAMES = {
  farthest: { big: 'Farthest from home', small: 'How far from Hearthstead a hero has stood', rank: 'the farthest point from Hearthstead', group: 'far' },
  'monster-level': { big: 'Toughest monster beaten', small: 'The highest-level monster a hero has beaten', rank: 'the highest monster level beaten', group: 'far' },
  bounties: { big: 'Bounties done', small: 'Bounties handed in at any board', rank: 'bounties handed in', group: 'deeds' },
  dragons: { big: 'Dragons slain', small: 'Every dragon counts, young or old', rank: 'dragons slain', group: 'deeds' },
};
// C2: the season's board (one a month)
const nameOf = id => NAMES[id] || (isSeasonBoard(id) ? { big: 'Season points', small: `Points this season (${id.slice(7)})`, rank: 'season points', group: 'season' } : NAMES.farthest);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => fmt(Math.round(v || 0));
export const km = m => (m >= 1000 ? `${fmt(m / 1000, { decimals: 1 })} km` : `${n0(m)} m`);
const clock = s => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`; };
const valueText = (id, v) => (id === 'farthest' ? km(v) : id === 'monster-level' ? `Level ${n0(v)}` : isSeasonBoard(id) ? `${n0(v)} pts` : n0(v));

export function createBoards(app) {
  const fw = () => app.char?.fw;
  const lb = createLeaderboard({ game: 'farwilds', gameName: 'Far Wilds', legacy: () => false, better: betterRun });
  const ui = attachUi(lb, {
    windows: app.windows, icon: (n, s) => icon(n, s), hasIcon, toast: (t, k) => app.toast(t, k, 3200), host: document.getElementById('hud') || document.body, place: 'top-right',
    tick: () => app.cue?.('ui.click'),
    // never over a window or the map, never in a fight; under the corner buttons and the minimap
    canShow: () => { if (app.mode !== 'play' || app.windows.count() > 0 || app.mapOpen?.() || inFight() || !earned()) return false; document.documentElement.style.setProperty('--lb-prompt-top', `${innerWidth < 700 ? 196 : 210}px`); return true; },
    hint: () => (app.controls?.state?.device === 'pad' ? 'Controller: join any time from ☰ → Settings.' : ''),
  });
  const sentAt = {};
  /** the card waits for a run worth showing: out of the Greenfold, a bounty or a dragon */
  const earned = () => { const f = fw(); return (f?.bestRing || 0) >= 1 || (f?.deeds?.bounties || 0) >= 1 || (f?.deeds?.dragons || 0) >= 1; };
  /** a hostile monster within 25 m: no card now */
  function inFight() { const P = app.play; if (!P) return false; for (const u of P.world.units.values()) if (u.kind === 'monster' && u.alive !== false && Math.hypot(u.x - P.hero.x, u.z - P.hero.z) < 25) return true; return false; }
  /** The hero's bests (kept with the hero) and this device's best on each board (any hero). */
  const bests = () => { const f = fw(); return f ? (f.boards ||= {}) : {}; };
  const deviceBests = () => { try { return JSON.parse(localStorage.getItem('farwilds.bests') || '{}') || {}; } catch { return {}; } };
  function keepDevice(id, run) {
    const all = deviceBests(), b = all[id];
    if (!b || betterRun(run, b)) { all[id] = run; try { localStorage.setItem('farwilds.bests', JSON.stringify(all)); } catch { /* blocked storage */ } }
  }
  const seconds = () => Math.round((app.playedSeconds?.() || 0));

  /** A new value for one board: kept if it beats the hero's best, sent (or held until joined) at most once a minute. */
  function note(id, value, force = false) {
    if (!isBoard(id) || !(value > 0)) return;
    const B = bests(), v = Math.floor(value);
    if (!force && (B[id]?.value || 0) >= v) return;
    const c = app.char, f = fw();
    const run = runOf(id, v, { seconds: seconds(), level: c.level, ring: f?.bestRing || 0, cls: f?.cls || '' });
    B[id] = run; keepDevice(id, run);
    const now = Date.now();
    if (!force && now - (sentAt[id] || 0) < 60000) { (B._wait ||= {})[id] = true; return; }
    send(id, run);
  }
  function send(id, run) {
    sentAt[id] = Date.now();
    if (bests()._wait) delete bests()._wait[id];
    lb.submit(id, { score: run, version: isSeasonBoard(id) ? 'c2' : 'c1' }).then(r => { if (r?.refused) console.warn('[farwilds] leaderboard:', r.message); }).catch(() => {});
  }
  /** Runs that waited out their minute go now (called from the save). */
  function flush() { const W = bests()._wait || {}; for (const id of Object.keys(W)) if (Date.now() - (sentAt[id] || 0) >= 60000 && bests()[id]) send(id, bests()[id]); }

  const MEASURE = id => [{ id: 'best', label: 'Best', ranked: `Ranked by ${nameOf(id).rank}, then by who got there in less play time.`, beat: (up, me) => `Beat <b>${esc(up.name)}</b>'s ${esc(valueText(id, up.detail?.value))} to move up${me ? ` (${esc(valueText(id, (up.detail?.value || 0) - (me.detail?.value || 0)))} more)` : ''}.` }];
  const COLS = id => [
    { label: nameOf(id).big.split(' ')[0], cell: e => esc(valueText(id, e.detail?.value)), width: '84px' },
    { label: 'Hero level', cell: e => n0(e.detail?.level), width: '64px', sub: 'level' },
    { label: 'Played', cell: e => clock(e.detail?.seconds), width: '80px', narrow: true },
  ];
  function open(id0 = null) {
    const pref = app.boardPrefs ||= { where: 'global', by: 'best', verified: false };
    return ui.openBoard({
      id: isBoard(id0) ? id0 : 'farthest', prefs: pref, cls: 'fw-lboard',
      nav: {
        groups: [['far', `${icon('map', 15)} How far`], ['deeds', `${icon('board', 15)} Deeds`], ...(app.seasons ? [['season', `${icon('spark', 15)} Season`]] : [])],
        groupOf: id => nameOf(id).group,
        enter: g => (g === 'deeds' ? 'bounties' : g === 'season' && app.seasons ? app.seasons.boardId : 'farthest'),
        label: id => ({ small: nameOf(id).small, big: nameOf(id).big }),
        step: (id, n) => { const all = [...BOARDS, ...(app.seasons ? [app.seasons.boardId] : [])], L = all.filter(b => nameOf(b).group === nameOf(id).group), i = L.indexOf(id) + n; return L[i] || null; },
      },
      measures: MEASURE, columns: COLS,
      empty: (id, { verified }) => (verified ? 'No verified heroes yet. Sign in and play to be the first.' : 'Nobody is on this board yet.'),
      note: id => `${MEASURE(id)[0].ranked} One best run each: a hero's best, sent once you join.`,
      device: id => {
        const b = deviceBests()[id], h = bests()[id];
        if (!b) return `<p class="lb-empty">Nothing on this device yet: ${esc(id === 'farthest' ? 'walk out from Hearthstead.' : id === 'monster-level' ? 'beat a monster.' : id === 'bounties' ? 'hand in a bounty.' : isSeasonBoard(id) ? 'earn season points (☰ → Season).' : 'slay a dragon.')}</p>`;
        return `<ul class="fw-bdev"><li><small>Best on this device</small><b>${esc(valueText(id, b.value))}</b><em>hero level ${n0(b.level)} · ${clock(b.seconds)} played</em></li>${h ? `<li><small>${esc(app.char?.name || 'This hero')}</small><b>${esc(valueText(id, h.value))}</b><em>${clock(h.seconds)} played</em></li>` : ''}</ul>`;
      },
    });
  }
  return {
    lb, ui, note, flush, open,
    mountSettings: el => ui.mountSettings(el),
    openPrivacy: () => ui.openPrivacy(),
    state: () => ({ joined: lb.joined, answer: lb.state, bests: { ...bests() }, device: deviceBests() }),
  };
}
