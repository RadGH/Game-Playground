// The Leaderboard Kit review page: a practice game on the kit's in-memory leaderboard (fake.js). Nothing is sent and
// the name every game shares is not touched (keyPrefix). ?live=1 uses the real server instead (a dev API through
// localStorage['rgs.api'], see shared/BOARDS.md) — only for testing on this PC.
import { createWindows } from '../../uikit/js/windows.js';
import { createToasts } from '../../uikit/js/toast.js';
import { createPadNav, SHARED_LAYERS } from '../../uikit/js/nav.js';
import { createLeaderboard, attachUi, createFakeApi, kitIcon } from './index.js';

const GAME = 'lbdemo', PREFIX = 'lbkit.demo.';
const STAGES = [['stage-1', 'Camp'], ['stage-2', 'Workings'], ['stage-3', 'Pithead'], ['stage-4', 'Smelter'], ['stage-5', 'Crown station']];
const PAR = { 'stage-1': 90, 'stage-2': 240, 'stage-3': 480, 'stage-4': 900, 'stage-5': 1500 };
const live = new URLSearchParams(location.search).has('live');
const rules = { score: (board, s) => { const t10 = Math.round(s.time * 10); if (!(t10 > 0)) throw new Error('That time is not possible'); return { measures: { time: [-t10, s.lost], lost: [-s.lost, t10] }, detail: { time: t10 / 10, lost: s.lost } }; } };
const api = live ? undefined : createFakeApi({ rules, seed: 7, players: 26, boards: STAGES.map(([id]) => [GAME, id]), makeRun: (rnd, b) => ({ time: PAR[b] * (0.7 + rnd() * 0.9), lost: Math.floor(rnd() * rnd() * 30) }) });

const W = createWindows();
const toast = createToasts();
createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, keys: true, back: () => W.back() });
const lb = createLeaderboard({ game: GAME, gameName: 'the practice game', api, keyPrefix: PREFIX, better: (a, b) => a.time < b.time });
const ui = attachUi(lb, { windows: W, host: document.getElementById('ui'), toast: (t, k) => toast(t, k), signIn: api ? async () => api.signIn('TestPilot') : undefined });

const $ = id => document.getElementById(id);
const clock = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BEST = `${PREFIX}best`;
const bests = () => { try { return JSON.parse(localStorage.getItem(BEST) || '{}'); } catch { return {}; } };

$('rv-stage').innerHTML = STAGES.map(([id, n], i) => `<option value="${id}">${i + 1}. ${n}</option>`).join('');
$('rv-run').onclick = async () => {
  const id = $('rv-stage').value, time = Math.round(PAR[id] * (0.75 + Math.random() * 0.6) * 10) / 10, lost = Math.floor(Math.random() * 12);
  const b = bests(), mine = b[id] ||= {};
  if (!mine.time || time < mine.time.time) mine.time = { time, lost, at: Date.now() };
  if (!mine.lost || lost < mine.lost.lost || (lost === mine.lost.lost && time < mine.lost.time)) mine.lost = { time, lost, at: Date.now() };
  localStorage.setItem(BEST, JSON.stringify(b));
  $('rv-out').textContent = `Finished in ${clock(time)} with ${lost} ${lost === 1 ? 'lump' : 'lumps'} lost…`;
  const r = await lb.submit(id, { score: { time, lost }, version: 'demo' });
  $('rv-out').textContent = `Finished in ${clock(time)} with ${lost} lost: ${r.held ? 'kept on this device (not on the leaderboard)' : r.ok ? `#${r.ranks.time} of ${r.of.time} on time${r.improved.time ? ' (a new best)' : ''}` : r.queued ? 'waiting to be sent (offline)' : r.kept ? 'kept: no name picked' : r.message || 'not sent'}.`;
  state();
};

const label = id => { const i = STAGES.findIndex(s => s[0] === id); return { small: `Stage ${i + 1} of ${STAGES.length}`, big: STAGES[i][1] }; };
const step = (id, n) => STAGES[STAGES.findIndex(s => s[0] === id) + n]?.[0] || null;
const openBoard = id => ui.openBoard({
  id: id || $('rv-stage').value,
  nav: { label, step },
  measures: [
    { id: 'time', label: 'Time', ranked: 'Ranked by the quickest time, then the fewest lumps lost.', beat: (up, me) => `Beat <b>${esc(up.name)}</b>'s ${clock(up.detail?.time)} to move up (${clock(me.detail?.time - up.detail?.time)} quicker).` },
    { id: 'lost', label: 'Fewest lost', ranked: 'Ranked by the fewest lumps lost, then the quickest time.', beat: (up, me) => `Lose fewer than ${up.detail?.lost} (you lost ${me.detail?.lost}) to pass <b>${esc(up.name)}</b>.` },
  ],
  columns: [
    { label: 'Time', cell: e => clock(e.detail?.time), width: '72px' },
    { label: 'Lost', cell: e => String(e.detail?.lost ?? '–'), width: '52px' },
  ],
  device: sid => {
    const m = bests()[sid];
    if (!m) return '<p class="lb-empty">No runs on this stage on this device yet.</p>';
    return `<ul class="rv-dev"><li><small>Best time</small><b>${clock(m.time.time)}</b><em>${m.time.lost} lost</em></li><li><small>Fewest lost</small><b>${m.lost.lost}</b><em>${clock(m.lost.time)}</em></li></ul>`;
  },
  empty: () => 'No runs yet. Finish this stage to be the first.',
});
$('rv-board').onclick = () => openBoard();
$('rv-settings').onclick = () => W.open({ id: 'rv-settings', title: 'Settings', size: 'narrow', render(body) { body.innerHTML = '<p class="uk-dim">The game\'s own settings go here…</p><div class="rv-setpart"></div>'; ui.mountSettings(body.querySelector('.rv-setpart')); } });
$('rv-privacy').onclick = () => ui.openPrivacy();
$('rv-place').onchange = e => { ui.place = e.target.value; ui.hidePrompt(); ui.ask({ force: true }); };
$('rv-ask').onclick = () => ui.ask({ force: true });
$('rv-offline').onclick = e => { if (!api) return; api.offline = !api.offline; e.currentTarget.setAttribute('aria-pressed', String(api.offline)); e.currentTarget.textContent = api.offline ? 'Back online' : 'Go offline'; if (!api.offline) lb.board.flush().then(state); };
$('rv-signin').onclick = async e => { if (!api) return; if (api.known) api.signOut(); else api.signIn('TestPilot'); e.currentTarget.textContent = api.known ? 'Pretend to sign out' : 'Pretend to sign in'; await lb.signedIn(); state(); };
$('rv-reset').onclick = () => { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k); location.reload(); };
if (!api) for (const id of ['rv-signin', 'rv-offline']) $(id).disabled = true;

async function state() {
  const u = await lb.user();
  const words = { unset: 'Not asked yet', joined: 'Joined', declined: 'Said not now', left: 'Left' };
  $('rv-state').innerHTML = `<dt>Leaderboard</dt><dd>${kitIcon(lb.joined ? 'check' : 'device', 16)} ${words[lb.state]}${lb.consent.asked && lb.state === 'unset' ? ' (prompt shown)' : ''}</dd>
    <dt>Name</dt><dd>${u ? `${esc(u.username)} (signed in)` : esc(lb.name) || '—'}</dd>
    <dt>Waiting here</dt><dd>${lb.pending().length} ${lb.pending().length === 1 ? 'run' : 'runs'}</dd>
    <dt>Server</dt><dd>${api ? `practice, in this page${api.offline ? ' (offline)' : ''}` : 'the real one (?live)'}</dd>`;
}
lb.onChange(state);
ui.mountSettings($('rv-set'));
state();
window.__lb = { lb, ui, api, openBoard };
