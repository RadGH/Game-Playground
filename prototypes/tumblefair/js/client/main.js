// Tumblefair in the browser: one page for every device. A phone that joins is a player (it sees the game AND holds
// the controls); a TV or laptop can join as "the big screen" (it only watches). This file owns the screens — title,
// lobby, board, vote, minigame intro, results, final — and hands the 3D work to stage / lineup / boardview / play.
import { connect } from './net.js';
import { blockedOffline } from './offline.js';
import { createStage } from './stage.js';
import { createControls, isTouch } from './controls.js';
import { createLineup } from './lineup.js';
import { createBoardView, SPACE_LOOK } from './boardview.js';
import { createEventDock, ITEMS } from './boardevents.js';   // round 12: the board's live events
import { createPlay } from './play.js';
import { createLearn, howtoFor, ctlHtml } from './learn.js';            // Expansion 1 M3: practice in the intro + how-to lines
import { createComfort } from './comfort.js';                           // ... and comfort settings (bigger text, less motion)
import { loadAvatarData, portrait, costumes, RACES, RACE_NAMES } from './avatars.js';
import { SEASONS, seasonByDate, seasonName, inSeason, previewFromUrl } from '../shared/seasons.js';
import { winterWords } from './winter-words.js';
const PREVIEW = previewFromUrl(location.search);   // M6: ?holiday=winter previews a season (lobby row + costume try-on)
import { qrSvg, joinUrl } from './qr.js';
import { h, esc } from './gamehud.js';
import { createEditor } from './editor.js';
import { btnText } from './buttons.js';
import { createPadNav } from './padnav.js';
import { createSounds } from './sounds.js';
import { installFeedback } from './feedback.js';
import { createMyGames } from './mygames.js';
import { createPass } from './pass.js';                                 // Expansion 1 M7: the Fair Pass (stickers, level, daily challenge)
import { createChat } from './chat.js';                     // report #34 (2026-11-06): room chat beside the ☰              // round 10 (#28/#29): ☰ → My games
import { gameScoreText, awardText, finalScoreText, finalHowText, resultsKeyText } from './scoretext.js';   // round 10 (#21): what each number on the cards counts
import { SEATS, cleanCode, CODE_LENGTH, RATE_REASONS, FAVOUR } from '../shared/protocol.js';
import { tally, deviceKind } from './tally.js';
import { account } from '../../../../shared/rgs-account.js';          // games.radgh.com accounts (2026-10-23): optional
import { openSignIn, accountButton } from '../../../../shared/rgs-signin.js';
import { GAMES, gameIds } from '../games/metas.js';
import { KINDS, kindsOf, hasKind } from '../games/tags.js';
import { storyCardHtml, storyFinalLine, storyPoses } from './story.js';            // Expansion 1 M8: Story Night cards
import { installTooltips } from '../../../../shared/tooltip.js';   // QA pass 2026-11-16: one styled tooltip (lessons rule 9), never title=
import { ask } from '../../../../shared/dialog.js';                // ... and styled dialogs, never confirm() (rule 8)
import { createWhatsNew } from '../../../../shared/whats-new.js';    // 2026-10-24: the changelog (data/changelog.json)     // meta only: the rules stay on the server

installTooltips();
const $ = s => document.querySelector(s);
const screen = $('#screen'), hud = $('#hud'), toasts = $('#toasts');
const ART = new URL('../../assets/art/', import.meta.url).href;
const q = new URLSearchParams(location.search);
const S = { codeSmall: (() => { try { return !!localStorage.getItem('tumblefair.codeSmall'); } catch { return false; } })(), me: null, room: null, phase: null, pm: null, play: null, playP: null, board: null, boardP: null, modal: null, ends: 0, bd: { tickets: {}, ribbons: {}, pid: null, ask: null, rolled: null }, votes: {}, skips: [], asDisplay: q.get('display') === '1', err: '', rated: {}, pub: null };

await loadAvatarData();
const stage = createStage($('#view'));
const controls = createControls($('#controls'));
const lineup = createLineup(stage);
const sfx = createSounds();
// A signed-in player hands the server a one-time ticket in every hello (so a reconnect is still them); guests send none.
const net = connect({ getTicket: async () => (await account.user()) ? account.ticket('tumblefair') : null });
const BOARDS = Object.fromEntries(await Promise.all(['fairground', 'pier'].map(async id => [id, await (await fetch(new URL(`../../data/boards/${id}.json`, import.meta.url))).json()])));
window.tumblefair = { S, net, stage, lineup, controls, GAMES };
// game-eye (~/claude/game-eye, 2026-10-23): a small summary of what is going on, so Claude can play along and read the
// game without screenshots — phase, room, players, the board turn, and the minigame's own public state (trimmed).
window.gameEye = { state() {
  const r = S.room, gs = S.play?.state;
  let game = null; try { const j = gs ? JSON.stringify(gs) : ''; game = !gs ? null : j.length <= 3000 ? gs : { keys: Object.keys(gs), size: j.length, head: j.slice(0, 1500) }; } catch { game = '(unreadable)'; }
  return { phase: S.phase, me: S.me?.name, room: r ? { code: r.code, you: r.you, host: r.host, opts: r.opts, season: r.season, members: r.members.map(m => ({ pid: m.pid, name: m.name, seat: m.seat, display: !!m.display, on: m.on })) } : null,
    match: r?.match ? { mode: r.match.mode, round: r.match.round, rounds: r.match.rounds, points: r.match.points } : null,
    minigame: S.pm?.game || null, controls: S.pm?.game ? GAMES[S.pm.game]?.meta.controls || GAMES[S.pm.game]?.meta.kind : null,
    board: S.phase === 'board' ? { turn: S.bd.pid, sub: S.bd.sub, ask: S.bd.ask, tickets: S.bd.tickets, ribbons: S.bd.ribbons, bulletin: S.bd.mods, event: dock.kind, eventPlayers: dock.active && !dock.done ? dock.pids : [], cards: S.bd.items || {} } : null,
    gameState: game, modal: S.modal ? (S.modal.el?.className || 'modal') : null, err: S.err || null };
} };
/** The holiday look of the menus (round 6): body[data-season], plus a few bats crossing the sky at Halloween. */
function setSeason(id) {
  if (document.body.dataset.season === (id || '')) return;
  document.body.dataset.season = id || '';
  document.querySelector('.bats')?.remove();
  if (id === 'halloween') { const b = document.createElement('div'); b.className = 'bats'; b.innerHTML = '<i></i><i></i><i></i>'; document.body.append(b); }
  if (id === 'winter') { const b = document.createElement('div'); b.className = 'bats snowfall'; b.innerHTML = '<i></i>'.repeat(14); document.body.append(b); }   // M6: snowflakes (same layer rules as the bats)
}
setSeason(PREVIEW !== undefined ? (PREVIEW === 'off' ? null : PREVIEW) : seasonByDate());
const comfort = createComfort({ sfx: n => sfx(n), isHost: () => isHost(), inRoom: () => !!S.room, onOpen: (el, close) => { closeBigQr(); closeModal(); S.modal = { el, refresh: () => {} }; el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) S.modal = null; }); } });   // M3
const myGames = createMyGames({ net, games: GAMES, reasons: RATE_REASONS, sfx: n => sfx(n) });
const pass = createPass({ net, S, sfx: n => sfx(n), costumeName: id => costumes().find(c => c.id === id)?.name || id, season: () => S.room?.season || seasonByDate(), closeModal: () => closeModal() });   // M7
const fb = installFeedback({ stage, net, getS: () => S });            // for tests and the console; fb.open() = the form (round 7: "Tell us more")
tally('page_view', { device: deviceKind(), invite: !!q.get('code'), display: q.get('display') === '1' });

// ------------------------------------------------------------------ accounts (2026-10-23)
// Signing in is optional and never in the way: the title, the ☰ menu and the look editor carry a "Sign in" button.
// Signed in, the server keeps this player's character, coins and costumes on the ACCOUNT (any phone or PC); signed out
// it is the device's guest character, as before. The in-game name stays whatever the player typed.
const ACCT = { game: 'tumblefair', gameName: 'Tumblefair' };
async function syncAccount(u) {
  const want = u?.id || null, have = net.account?.id || null;
  if (want === have || net.status !== 'online') return;            // not online yet: the next hello carries the ticket
  const ticket = u ? await account.ticket('tumblefair') : null;
  if (u && !ticket) { toast("Couldn't reach your account just now — playing as a guest.", 'bad'); return; }
  net.signIn(ticket);
}
const acctTitle = accountButton({ ...ACCT, onChange: syncAccount });     // one element each, re-placed on every redraw
const acctEditor = accountButton(ACCT);
const ACCT_NOTE = {
  moved: 'Signed in. Your character, coins and costumes are saved to your account now.',
  kept: 'Signed in. Your account already had a character, so that one is in use. This device\'s guest character is kept for when you sign out.',
  failed: "Couldn't check your sign-in just now — playing as a guest.",
};
net.on('acct', m => { if (ACCT_NOTE[m.note]) toast(ACCT_NOTE[m.note], m.note === 'failed' ? 'bad' : ''); if (!m.account && S.wasSigned) { toast('Signed out — back to this device\'s guest character.'); } S.wasSigned = !!m.account; });
net.on('welcome', m => { if (ACCT_NOTE[m.note]) toast(ACCT_NOTE[m.note], m.note === 'failed' ? 'bad' : ''); S.wasSigned = !!m.account; });
window.tumblefairAccount = { account, openSignIn: () => openSignIn(ACCT), net: () => net.account };

// ------------------------------------------------------------------ helpers
const members = () => S.room?.members || [];
const mine = () => members().find(m => m.pid === S.room?.you) || null;
const seatOf = m => (m?.seat != null ? SEATS[m.seat] : null);
const isHost = () => S.room && (S.room.host === S.room.you || S.room.owner === S.room.you);   // a TV that owns the room may run it too
const tvOwner = () => !!S.room && S.room.owner != null && S.room.owner === S.room.you;
const seated = () => members().filter(m => m.seat != null).sort((a, b) => a.seat - b.seat);
const left = () => Math.max(0, Math.ceil((S.ends - performance.now()) / 1000));
// "What's new" (2026-10-24): one button element, re-placed on the title like the account pill; a dot while unread
const news = createWhatsNew({ url: new URL('../../data/changelog.json', import.meta.url), key: 'tumblefair', title: "What's new at the fair" });
const newsBtn = news.button({ label: "✨ What's new", className: 'btn small ghost' });
news.onUnread(n => { if (n && !S.newsToldFor) { S.newsToldFor = true; setTimeout(() => { if (!S.room) toast(`The fair was updated — tap ✨ What's new to see ${n > 1 ? `the ${n} updates` : 'what changed'}.`); }, 1500); } });
function toast(text, cls = '') { const e = h('div', 'toast ' + cls); e.textContent = text; toasts.append(e); setTimeout(() => e.classList.add('out'), 2600); setTimeout(() => e.remove(), 3100); }
const face = m => `<i class="face">${m?.look ? `<img src="${portrait(m)}" alt="">` : ''}</i>`;
// report #40: a seated player whose phone has gone is marked "away" (the board plays their turns until they are back,
// and after 2 minutes in a match they leave it)
const awayTag = m => (m.on === false && m.seat != null && !m.display ? '<em class="away" data-tip="Their phone has left the game">away</em>' : '');
// Expansion 1 M1: a computer fairgoer always wears a small CPU badge on its face (so it shows when the name is hidden)
const cpuTag = m => (m?.cpu ? `<em class="cpu-tag" data-tip="Computer player (${esc(CPU_SKILL[m.cpu] || m.cpu)})">CPU</em>` : '');
const CPU_SKILL = { family: 'Family', normal: 'Normal', tricky: 'Tricky' };
const chipOf = (m, extra = '') => { const s = seatOf(m), pb = pass.chipBits(m); return `<span class="chip${m.pid === S.room?.you ? ' me' : ''}${m.on === false ? ' off' : ''}${m.cpu ? ' cpu' : ''}" data-pid="${m.pid}"${pb.attr} ${s || pb.style ? `${s ? `data-shape="${s.shape}" ` : ''}style="${s ? `--seat:${s.color};--seat-dark:${s.dark};` : ''}${pb.style || ''}"` : ''}>${face(m)}${cpuTag(m)}${pb.html}<b class="nm">${esc(m.name)}</b>${awayTag(m)}${extra}</span>`; };
const DUCK = `<svg viewBox="0 0 64 56" class="duck-svg" aria-hidden="true"><ellipse cx="30" cy="38" rx="24" ry="14" fill="currentColor" stroke="#12222a" stroke-width="3"/><circle cx="44" cy="20" r="12" fill="currentColor" stroke="#12222a" stroke-width="3"/><path d="M54 20 l9 3 -9 4z" fill="#ff8a1a" stroke="#12222a" stroke-width="2"/><circle cx="47" cy="17" r="2.6" fill="#12222a"/><path d="M14 34 q10 -8 20 2" fill="none" stroke="#12222a" stroke-width="2.5" opacity=".5"/></svg>`;
const ICON = {
  ticket: '<svg class="ic" viewBox="0 0 24 24"><path fill="currentColor" d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/></svg>',
  ribbon: '<svg class="ic" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a7 7 0 0 1 4.5 12.4L18 22l-6-3-6 3 1.5-7.600A7 7 0 0 1 12 2z"/></svg>',
  coin: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/></svg>',
};
function setScreen(cls, html) { screen.className = cls; screen.innerHTML = html; delete screen.dataset.vote; }
function safeFor(kind) {
  const portraitMode = innerHeight > innerWidth;
  stage.setSafe(kind === 'arena' ? { top: 0.13, bottom: isTouch() ? (portraitMode ? 0.3 : 0.06) : 0.09, left: 0.03, right: 0.03 }
    : kind === 'board' ? (S.boardSafe || { top: 0.1, bottom: 0.18, left: 0.02, right: 0.02 })
    : kind === 'editor' ? (portraitMode ? { top: 0.07, bottom: 0.6, left: 0.06, right: 0.06 } : { top: 0.08, bottom: 0.06, left: 0.04, right: Math.min(0.62, 470 / innerWidth + 0.04) })
    // QA pass 2026-11-16: on a wide screen the title panel sits in the middle and hid your character behind it — stand
    // them in the free space to the left of the panel instead (a phone keeps them above it)
    : kind === 'home' && !portraitMode && innerWidth >= 900 ? { top: 0.2, bottom: 0.14, left: 0.04, right: Math.max(0.5, 1 - (innerWidth - 440) / 2 / innerWidth) }
    : kind === 'lobby' ? (portraitMode ? { top: 0.1, bottom: 0.62, left: 0.04, right: 0.04 } : { top: 0.16, bottom: 0.12, left: 0.04, right: 0.5 })
    : { top: 0.1, bottom: 0.5, left: 0.04, right: 0.04 });
}
addEventListener('resize', () => safeFor(S.modal?.editor ? 'editor' : S.safeKind || 'title'));
const setSafe = kind => { S.safeKind = kind; safeFor(S.modal?.editor ? 'editor' : kind); };   // the look editor keeps its framing while the lobby redraws

// ------------------------------------------------------------------ title
function showTitle() {
  S.phase = null; document.body.dataset.phase = ''; hud.innerHTML = ''; setSafe('home');
  lineup.show(true);
  if (S.me) lineup.sync([{ pid: 0, seat: 0, name: S.me.name, look: S.me.look, costume: S.me.costume }], { labels: false });
  const code = cleanCode(q.get('code') || '') || '';
  // someone new who opened an invite link: make a character first, then one tap joins (2026-10-20)
  // (S.inviting keeps this screen up after a name or look change marks the character as made)
  const invite = code && S.me && !S.asDisplay && (S.inviting || !S.me.ready);
  if (invite) {
    S.inviting = true;
    setScreen('title', `
    <img class="logo" src="${ART}logo.webp" alt="Tumblefair" onerror="this.replaceWith(Object.assign(document.createElement('h1'),{className:'logo-text',textContent:'TUMBLEFAIR'}))">
    <div class="panel title-panel invite">
      <h2>You're invited!</h2>
      <p class="note">Pick a name and a look for your character, then join room <b>${esc(code)}</b>.</p>
      <div class="name-head"><label for="name">Your name</label><span class="acct-slot"></span></div>
      <input id="name" class="name-input" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(S.me?.name || '')}">
      <button class="btn" data-act="edit">Change look</button>
      <input type="hidden" id="code" value="${code}"><input type="checkbox" id="as-display" hidden ${S.asDisplay ? 'checked' : ''}>
      <button class="btn big primary" data-act="join">Join the game</button>
      <button class="btn small ghost" data-act="home">Back to the main menu</button>
      <p class="err">${esc(S.err)}</p>
    </div>
    <p class="foot"><span class="net">${net.status === 'online' ? '' : 'connecting…'}</span></p>`);
    placeAcct();
    return;
  }
  setScreen('title', `
    <img class="logo" src="${ART}logo.webp" alt="Tumblefair" onerror="this.replaceWith(Object.assign(document.createElement('h1'),{className:'logo-text',textContent:'TUMBLEFAIR'}))">
    <div class="panel title-panel">
      <div class="name-head"><label for="name">Your name</label><span class="acct-slot"></span></div>
      <input id="name" class="name-input" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(S.me?.name || '')}">
      <div class="row"><button class="btn" data-act="edit">Change look</button><button class="btn" data-act="shop">Costumes <span class="coins">${ICON.coin}${S.me?.coins ?? 0}</span></button></div>
      <button class="btn big primary" data-act="host">Host a game</button>
      <button class="btn big" data-act="find">Find a game</button>
      <div class="join-row"><input id="code" maxlength="${CODE_LENGTH}" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${code}"><button class="btn big" data-act="join">Join</button></div>
      <input type="checkbox" id="as-display" hidden ${S.asDisplay ? 'checked' : ''}>
      <div class="row title-extras"><button class="btn" data-act="watch" data-tip="Watch a game on a TV, or sit one out">👀 Spectate</button><button class="btn" data-act="mygames" data-tip="Every minigame you've played, and your likes">⭐ My games</button><button class="btn" data-act="comfort" data-tip="Bigger text, less motion, practice">⚙️ Comfort</button></div>
      ${pass.titleHtml(S.me)}
      <p class="err">${esc(S.err)}</p>
    </div>
    <p class="foot"><span class="wn-slot"></span><span class="net">${net.status === 'online' ? '' : 'connecting…'}</span></p>`);
  placeAcct();
}
function placeAcct() { screen.querySelector('.acct-slot')?.append(acctTitle); screen.querySelector('.wn-slot')?.append(newsBtn); }
function saveName() { const n = $('#name')?.value.trim(); if (n && n !== S.me?.name) net.send({ t: 'profile', name: n }); }

// ------------------------------------------------------------------ lobby
// Expansion 1 M2: every mode and length says about how long it takes. The room works the minutes out from its own
// timers and the minigames' clocks (js/sim/match-time.js) and sends them as `est`; nothing here guesses.
const perGame = () => { const s = S.room?.est?.perGameS; return s ? `~${s < 90 ? 1 : Math.round(s / 60)} min a game` : ''; };
function modeMins(id) {
  const e = S.room?.est, o = S.room?.opts || {}; if (!e) return '';
  if (id === 'endless' || id === 'custom') return `no end · ${perGame()}`;
  if (id === 'story') { const b = e.story?.[o.rounds] ? o.rounds : 4; return e.story?.[b] ? `~${e.story[b]} min` : ''; }   // M8
  if (id === 'board' && o.goal) return e.goal?.[o.goal] ? `~${e.goal[o.goal]} min` : '';
  const r = id === 'golf' ? (e.golf[o.rounds] ? o.rounds : 9) : (e[id]?.[o.rounds] ? o.rounds : 4);
  return e[id]?.[r] ? `~${e[id][r]} min` : '';
}
/** The estimate for the options as they are now: "about 7 min" (or open-ended). `short` = for the Start button. */
function estLine(short = false) {
  const o = S.room?.opts || {}, e = S.room?.est; if (!e) return '';
  if (o.mode === 'endless' || o.mode === 'custom') return short ? 'no set end' : `No set end · ${perGame()}`;
  const m = o.mode === 'board' && o.goal ? e.goal?.[o.goal] : e[o.mode]?.[o.rounds];   // (story: e.story[beats])
  return m ? `about ${m} min` : '';
}
/** How far through the match: "Round 3 of 5 · ~6 min left" (the room sends what is left; we count down from it). */
function clockText() {
  const r = S.room?.match; if (!r) return '';
  const word = r.mode === 'golf' ? 'Hole' : r.mode === 'story' ? 'Chapter' : r.mode === 'custom' || r.mode === 'endless' ? 'Game' : 'Round';
  let t = `${word} ${r.round}${r.rounds ? ` of ${r.rounds}` : ''}${r.goal ? ` · first to ${r.goal}` : ''}`;
  if (typeof r.left === 'number') { const ms = r.left - (performance.now() - (S.leftAt || performance.now())); t += ms < 45000 ? ' · almost done' : ` · ~${Math.max(1, Math.round(ms / 60000))} min left`; }
  return t;
}
async function showLobby() {
  if (tvOwner() && !S.tvSettings) return showTvLobby();
  setSafe('lobby'); hud.innerHTML = '';
  lineup.show(true); lineup.setPoses({});
  lineup.sync(seated(), { me: S.room.you });
  const r = S.room, host = isHost(), me = mine(), n = seated().length;
  const modes = { board: ['Board Game', 'Roll dice round the board, buy ribbons, play a minigame every round.'], marathon: ['Minigame Marathon', 'No board. Vote, play, repeat. Most points wins.'], endless: ['The Fair Never Closes', 'Keep playing, harder and harder. Every 3 games you vote to go on or finish.'], custom: ['Custom', 'No board, no vote: the host picks every minigame from the list, and finishes when you like.'], golf: ['Golf', 'A round of golf: Mini golf on a course of 18 crazy holes, or Fairway on real-looking holes. Fewest strokes wins.'], story: ['Story Night', 'A story adventure: make choices for the party, play minigames that change what happens, save the fair together.'] };
  setScreen('lobby', `
    <div class="panel lobby-code${S.codeSmall ? ' small' : ''}">
      <div class="qr" id="qr"></div>
      <div class="code-txt"><span class="lbl">Join at <b>${esc(location.host)}</b> with code</span><div class="code">${r.code}</div><button class="btn small" data-act="copy">Copy invite link</button> <button class="btn small" data-act="bigqr" data-tip="Show the QR code full screen">Big QR</button></div>
      <button class="code-fold" data-act="fold" aria-label="${S.codeSmall ? 'Show the QR code' : 'Make this smaller'}">${S.codeSmall ? 'QR ▾' : '▴'}</button>
    </div>
    <div class="panel lobby-main">
      <h2>Players <small>${n} of 4</small></h2>
      <div class="members">${members().filter(m => !m.display).map(m => chipOf(m, `${m.pid === r.host ? '<em class="tagh">host</em>' : ''}${m.wait ? '<em class="tagh">waiting</em>' : ''}${m.pid !== r.you && !m.display ? (host ? `<button class="x" data-act="kick" data-pid="${m.pid}" data-tip="Remove">×</button>` : me?.seat != null && !m.cpu ? `<button class="x" data-act="votekick" data-pid="${m.pid}" data-tip="Vote to remove">×</button>` : '') : ''}`)).join('')}
        ${members().some(m => m.display) ? `<span class="chip tv">Big screen connected</span>` : ''}</div>
      ${me?.display ? `<p class="note">This screen is watching. Players join on their phones.</p>${tvOwner() ? '<button class="btn" data-act="tvview">Back to the big-screen view</button>' : ''}` : `<div class="row"><button class="btn" data-act="edit">Change look</button><button class="btn" data-act="shop">Costumes <span class="coins">${ICON.coin}${S.me?.coins ?? 0}</span></button></div>`}
      <h2>Game</h2>
      <div class="modes">${Object.entries(modes).map(([id, [t, d]]) => `<button class="mode${r.opts.mode === id ? ' on' : ''}" data-act="opt" data-key="mode" data-value="${id}" ${host ? '' : 'disabled'}><b>${t}</b><span>${d}</span><em class="mins">${esc(modeMins(id))}</em></button>`).join('')}</div>
      <p class="mode-desc">${esc(modes[r.opts.mode]?.[1] || '')}</p>
      ${r.opts.mode === 'board' ? `<div class="row opts"><span>Board</span>${Object.values(BOARDS).map(b => `<button class="pill${r.opts.board === b.id ? ' on' : ''}" data-act="opt" data-key="board" data-value="${b.id}" ${host ? '' : 'disabled'}>${esc(b.title)}</button>`).join('')}</div>
        <div class="row opts"><span>Moving</span>${[['dice', 'Roll a die'], ['cards', 'Move cards']].map(([v, t]) => `<button class="pill${(r.opts.moves || 'dice') === v ? ' on' : ''}" data-act="opt" data-key="moves" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}
        <span class="est">${r.opts.moves === 'cards' ? 'Hold 4 cards, play one, or take a mystery card from a rival' : 'Tap to roll 1 to 6'}</span></div>` : ''}
      ${r.opts.mode === 'board' ? `<div class="row opts"><span>Win by</span>${[0, 60, 100, 150, 200].map(v => `<button class="pill${(r.opts.goal || 0) === v ? ' on' : ''}" data-act="opt" data-key="goal" data-num="${v}" ${host ? '' : 'disabled'}>${v ? `First to ${v}` : 'Rounds'}${v && r.est?.goal?.[v] ? `<small class="mins">~${r.est.goal[v]} min</small>` : ''}</button>`).join('')}
        <span class="est">${r.opts.goal ? `First to ${r.opts.goal} tickets wins — a ribbon counts as 10. Longer games.` : 'Most ribbons after the last round'}</span></div>` : ''}
      ${r.opts.mode === 'golf' ? `<div class="row opts"><span>Course</span>${[['mini', '⛳ Mini golf'], ['fairway', '🏌️ Fairway']].map(([v, t]) => `<button class="pill${(r.opts.golf || 'mini') === v ? ' on' : ''}" data-act="opt" data-key="golf" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}
        <span class="est">${(r.opts.golf || 'mini') === 'mini' ? 'Putt round walls, ramps and windmills — some holes are shaped like letters and numbers' : 'Tee off, fairway, rough, bunkers and greens — go for a hole in one'}</span></div>` : ''}
      ${r.opts.mode === 'story' ? storyLobbyRows(r, host) : ''}
      ${r.opts.mode === 'endless' || r.opts.mode === 'custom' || r.opts.mode === 'story' || (r.opts.mode === 'board' && r.opts.goal) ? '' : `<div class="row opts"><span>${r.opts.mode === 'golf' ? 'Holes' : 'Rounds'}</span>${(r.opts.mode === 'golf' ? [3, 6, 9, 18] : [3, 4, 5, 6]).map(v => `<button class="pill${r.opts.rounds === v ? ' on' : ''}" data-act="opt" data-key="rounds" data-num="${v}" ${host ? '' : 'disabled'}>${v}${r.est?.[r.opts.mode]?.[v] ? `<small class="mins">~${r.est[r.opts.mode][v]} min</small>` : ''}</button>`).join('')}
        <span class="est">${esc(estLine())}</span></div>`}
      <div class="row opts"><span>Play as</span><button class="pill${!r.opts.teams ? ' on' : ''}" data-act="opt" data-key="teams" data-bool="0" ${host ? '' : 'disabled'}>Everyone for themselves</button><button class="pill${r.opts.teams ? ' on' : ''}" data-act="opt" data-key="teams" data-bool="1" ${host ? '' : 'disabled'}>Teams</button>
        ${r.opts.teams ? `<span class="est">${n === 3 ? 'Teams need 2 or 4 players' : 'Red &amp; Green vs Blue &amp; Pink'}</span>` : ''}</div>
      <div class="row opts"><span>Who can join</span><button class="pill${!r.opts.public ? ' on' : ''}" data-act="opt" data-key="public" data-bool="0" ${host ? '' : 'disabled'}>Invite only</button><button class="pill${r.opts.public ? ' on' : ''}" data-act="opt" data-key="public" data-bool="1" ${host ? '' : 'disabled'}>Public</button>
        <span class="est">${r.opts.public ? 'Listed in Find a game' : 'Only people with the code'}</span></div>
      ${['marathon', 'endless', 'board'].includes(r.opts.mode) ? `<div class="row opts"><span>Vote offers</span>${[['mix', 'One top-rated pick'], ['top', 'Top rated only'], ['fresh', 'Anything']].map(([v, t]) => `<button class="pill${(r.opts.votePick || 'mix') === v ? ' on' : ''}" data-act="opt" data-key="votePick" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}</div>
        ${(r.opts.votePick || 'mix') !== 'fresh' ? `<div class="row opts"><span>Favour</span><button class="pill${!r.opts.favour ? ' on' : ''}" data-act="opt" data-key="favour" data-value="" ${host ? '' : 'disabled'}>Most liked</button>${FAVOUR.map(([v, t]) => `<button class="pill${r.opts.favour === v ? ' on' : ''}" data-act="opt" data-key="favour" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}
          <span class="est">Picked from what players said they liked</span></div>` : ''}` : ''}
      ${(() => { const people = members().filter(m => m.seat != null && !m.cpu).length + members().filter(m => m.wait && !m.cpu).length, room = Math.max(0, 4 - people), cpus = members().filter(m => m.cpu).length;
        return `<div class="row opts cpu-row"><span>Computer players</span>${[0, 1, 2, 3].map(v => `<button class="pill${(r.opts.cpus || 0) === v ? ' on' : ''}" data-act="opt" data-key="cpus" data-num="${v}" ${host && v <= room ? '' : 'disabled'}>${v ? v : 'None'}</button>`).join('')}
        <span class="est">${cpus ? `${cpus} CPU fairgoer${cpus > 1 ? 's' : ''} fill${cpus > 1 ? '' : 's'} the empty seat${cpus > 1 ? 's' : ''} — anyone who joins takes one over` : 'Fill empty seats with computer players'}</span></div>
        ${(r.opts.cpus || 0) === 0 ? `<div class="row opts"><span>Rival when alone</span><button class="pill${r.opts.rivals !== false ? ' on' : ''}" data-act="opt" data-key="rivals" data-bool="1" ${host ? '' : 'disabled'}>On</button><button class="pill${r.opts.rivals === false ? ' on' : ''}" data-act="opt" data-key="rivals" data-bool="0" ${host ? '' : 'disabled'}>Off</button>
        <span class="est">${r.opts.rivals === false ? 'A player alone plays for a score, with no computer rival' : 'Some games give a player alone a computer rival'}</span></div>` : ''}
        ${(r.opts.cpus || 0) > 0 ? `<div class="row opts"><span>CPU skill</span>${[['family', 'Family'], ['normal', 'Normal'], ['tricky', 'Tricky']].map(([v, t]) => `<button class="pill${(r.opts.cpuSkill || 'normal') === v ? ' on' : ''}" data-act="opt" data-key="cpuSkill" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}
        <span class="est">${{ family: 'Easy to beat — good with kids', normal: 'About as good as a casual player', tricky: 'Sharp, but never perfect' }[r.opts.cpuSkill || 'normal']}</span></div>` : ''}`; })()}
      <div class="row opts"><span>Difficulty</span>${[['easy', 'Family'], ['normal', 'Normal'], ['hard', 'Tricky']].map(([v, t]) => `<button class="pill${r.opts.difficulty === v ? ' on' : ''}" data-act="opt" data-key="difficulty" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}</div>
      <div class="row opts timers-row"><span>Timers</span>${[['normal', 'Normal'], ['relaxed', 'Relaxed']].map(([v, t]) => `<button class="pill${(r.opts.timers || 'normal') === v ? ' on' : ''}" data-act="opt" data-key="timers" data-value="${v}" ${host ? '' : 'disabled'}>${t}</button>`).join('')}
        <span class="est">${r.opts.timers === 'relaxed' ? 'More time to vote, read the rules, practise and take a turn (games keep their own clock)' : 'Relaxed gives more time to vote, read and take a turn'}</span></div>
      ${PREVIEW !== undefined && host && r.opts.mode !== 'golf' ? `<div class="row opts"><span>Holiday preview</span>${[['auto', 'By the date'], ...SEASONS.map(x => [x.id, x.name]), ['off', 'Off']].map(([v, t]) => `<button class="pill${(r.opts.holiday || 'auto') === v ? ' on' : ''}" data-act="opt" data-key="holiday" data-value="${v}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${(r.season || r.dateSeason) && r.opts.mode !== 'golf' ? `<div class="row opts"><label class="check"><input type="checkbox" data-act="holidaymode" ${r.opts.holidayMode ? 'checked' : ''} ${host ? '' : 'disabled'}> <b>${esc(seasonName(r.season || r.dateSeason))} mode</b></label>
        <span class="est">${r.opts.holidayMode ? `Only ${esc(seasonName(r.season || r.dateSeason))} minigames` : `${esc(seasonName(r.season || r.dateSeason))} games are mixed in with the rest right now`}</span></div>` : ''}
      ${r.opts.mode === 'golf' ? '' : `<div class="row opts"><span>Minigames</span><button class="pill on" data-act="pool">${r.opts.pool?.length ? `${r.opts.pool.length} picked` : `All ${Object.values(GAMES).filter(g => inSeason(g.meta, r.season)).length}`}</button>${host ? '<span class="est">tap to choose</span>' : ''}</div>`}
      <div class="lobby-go${host ? '' : ' guest'}">${host ? `<div class="go-row"><button class="btn big quick" data-act="quick" data-tip="A board match sized to about ten minutes, started now">⚡ Quick Match<small>${r.est?.quick ? `${r.est.quick.rounds} rounds · ~${r.est.quick.min} min` : 'about 10 min'}</small></button><button class="btn big primary" data-act="start">${n < 2 ? 'Start (solo practice)' : 'Start the game'}<small>${esc(estLine(true))}</small></button></div>` : `<p class="note">${me?.wait ? 'The seats are full. You will join when one frees up.' : 'Waiting for the host to start…'}</p>`}
      ${me?.display ? '<button class="btn small" data-act="swap" data-to="play">Play instead</button>' : host ? '' : '<button class="btn small" data-act="swap" data-to="watch">Just watch instead</button>'}
      <button class="btn small ghost" data-act="leave">Leave</button></div>
    </div>`);
  qrSvg(joinUrl(r.code)).then(svg => { const e = $('#qr'); if (e) e.innerHTML = svg; }).catch(() => {});
}

// ------------------------------------------------------------------ the TV's own lobby (owner 2026-10-24)
// "Host a lobby on my TV and anyone can see the code or scan to join and play, and then go idle as the spectator TV
// screen." A TV that made the room shows a giant QR code + the code, who's in, and what's being set up; the first
// player to join runs the game from their phone. "Game settings" opens the normal lobby (for a TV with a controller).
function showTvLobby() {
  setSafe('lobby'); hud.innerHTML = '';
  lineup.show(true); lineup.setPoses({}); lineup.sync(seated(), { me: null });
  const r = S.room, players = members().filter(m => !m.display), host = members().find(m => m.pid === r.host);
  const modeName = { board: 'Board Game', marathon: 'Minigame Marathon', endless: 'The Fair Never Closes', custom: 'Custom', golf: 'Golf', story: 'Story Night' }[r.opts.mode] || r.opts.mode;
  setScreen('lobby tv-lobby', `
    <div class="tv-join panel"><div class="qr tv-qr" id="qr"></div>
      <div class="tv-text"><p class="tv-say">Scan to join</p><p class="tv-code">${esc(r.code)}</p><p class="tv-at">or open <b>${esc(location.host)}</b> and type the code</p>
      <p class="tv-mode">${esc(modeName)}${r.opts.public ? ' · Public' : ' · Invite only'}</p></div></div>
    <div class="tv-side panel"><h2>Players <small>${players.length} of 4</small></h2>
      <div class="members">${players.map(m => chipOf(m, m.pid === r.host ? '<em class="tagh">host</em>' : '')).join('') || '<p class="note">Nobody yet — scan the code with your phone.</p>'}</div>
      <p class="tv-status">${r.guestHost === false ? 'Set up the game here when everyone is in.' : host ? `${esc(host.name)} is setting up the game on their phone…` : 'The first player to join sets up the game.'}</p>
      <div class="row"><button class="btn ${r.guestHost === false ? 'big primary' : 'small'}" data-act="tvsettings">${r.guestHost === false ? 'Set up the game' : 'Game settings'}</button><button class="btn small ghost" data-act="leave">Close the room</button></div></div>`);
  qrSvg(joinUrl(r.code)).then(svg => { const e = $('#qr'); if (e) e.innerHTML = svg; }).catch(() => {});
}

// ------------------------------------------------------------------ match HUD (scores along the top)
function drawHud() {
  const r = S.room; document.body.classList.toggle('has-clock', !!r?.match && ['vote', 'results', 'pick', 'continue', 'story'].includes(S.phase));
  if (!r?.match || S.phase === 'game' || S.phase === 'intro' || S.phase === 'lobby') { hud.innerHTML = ''; return; }
  const board = r.match.mode === 'board';
  const teams = S.teams ? `<span class="teams">${S.teams.map(t => `<b class="team t${t.team}">${esc(t.name)}: ${board ? `${t.ribbons} ribbons` : `${t.points} pts`}</b>`).join('')}</span>` : '';
  if (board && S.phase === 'board') {
    // round 12 (owner's phone screenshots): ONE row that never wraps — a face, tickets over ribbons, the player whose
    // turn it is lit up; the round number moved down beside the bulletin tag so the strip has the width
    hud.innerHTML = `<div class="match-bar board-strip">${teams}<div class="strip">${seated().map(m => chipOf(m, `<span class="sc2"><em class="sc tk">${ICON.ticket}${S.bd.tickets[m.pid] ?? 0}</em><em class="sc rb">${ICON.ribbon}${S.bd.ribbons[m.pid] ?? 0}</em></span>${(S.bd.items?.[m.pid] || []).length ? `<i class="cardn" data-tip="Prize cards">${S.bd.items[m.pid].length}</i>` : ''}`)).join('')}</div></div>`;
    const on = S.bd.pid != null && hud.querySelector(`[data-pid="${S.bd.pid}"]`); if (on) { on.classList.add('turn'); on.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
    return;
  }
  // Expansion 1 M2: the round and the time left sit on their own row UNDER the bar (never a pill in the top bar)
  hud.innerHTML = `<div class="match-bar">${teams}${seated().map(m => chipOf(m, board
    ? `<em class="sc tk">${ICON.ticket}${S.bd.tickets[m.pid] ?? 0}</em><em class="sc rb">${ICON.ribbon}${S.bd.ribbons[m.pid] ?? 0}</em>` : `<em class="sc">${r.match.points[m.pid] ?? 0} ${r.match.mode === 'story' ? '★' : 'pts'}</em>`)).join('')}</div>
    ${S.phase === 'final' || S.phase === 'bonus' ? '' : `<div class="match-clock">${esc(clockText())}</div>`}`;
  if (board && S.bd.pid != null) hud.querySelector(`[data-pid="${S.bd.pid}"]`)?.classList.add('turn');
}

// ------------------------------------------------------------------ board
// Round 12 (2026-10-24, owner: "more interactive… better presentation and pacing"): nothing covers the board any more.
// Top: the one-row score strip, then a row with the round, the bulletin tag and the die. Bottom: a two-line ticker of
// what just happened, and under it the live event card (js/client/boardevents.js), the "your turn" buttons, or whose
// turn it is. Results also pop up over the pieces (boardview.js). The ticker and the score strip change when the board
// PLAYS a result (boardview's onPlay), not when the message arrives, so a "+3" never shows before the piece gets there.
const nameOf = p => members().find(m => m.pid === p)?.name || 'Player';
const dock = createEventDock({ me: () => S.room?.you, nameOf, faceOf: p => face(members().find(m => m.pid === p)), send: i => net.send({ t: 'choose', i }), sfx: n => sfx(n) });
async function ensureBoard() {
  const id = BOARDS[S.room?.match?.boardId] ? S.room.match.boardId : 'fairground';
  if (S.board && S.board.id !== id) dropBoard();
  if (!S.board && !S.boardP) S.boardP = createBoardView({ stage, season: S.room?.season || null, def: BOARDS[id], members, me: S.room.you, assetBase: ART, onPlay: playedBoard }).then(b => { b.id = id; S.board = b; S.boardP = null; if (S.room?.match?.board) b.sync(S.room.match.board); return b; });
  return S.board || S.boardP;
}
function dropBoard() { S.board?.dispose(); S.board = null; dock.clear(); }
/** One line on the ticker (the newest on the bottom; two lines at most). */
function feed(text, pid = null, cls = '') {
  if (!text) return;
  if (S.room?.season === 'winter') text = winterWords(text);       // M6: "Splat" -> a snowdrift on the winter board
  const f = S.bd.feed || (S.bd.feed = []); f.push({ text, pid, cls, n: (S.bd.feedN = (S.bd.feedN || 0) + 1) }); while (f.length > 2) f.shift();
}
function showBoard() {
  setSafe('board'); lineup.show(false);
  const b = S.bd, turn = members().find(m => m.pid === b.pid), my = b.pid === S.room.you, r = S.room.match;
  let body = '';
  const items = (b.items?.[S.room.you] || []).map((id, i) => `<button class="pcard" data-act="item" data-i="${i}" data-tip="${esc(ITEMS[id]?.text || '')}"><b>${esc(ITEMS[id]?.name || id)}</b><small>${esc(ITEMS[id]?.short || '')}</small></button>`).join('');
  if (dock.active) body = '';
  else if (b.ask && my) body = `<div class="panel ask"><h3>${b.ask.kind === 'booth' ? 'Prize Booth' : 'Crossroads'}</h3><div class="row">${b.ask.options.map((o, i) => `<button class="btn big${i === 0 ? ' primary' : ''}" data-act="choose" data-i="${i}">${esc(o)}</button>`).join('')}</div></div>`;
  else if (b.ask) body = `<div class="turnline">${face(turn)}<b>${esc(turn?.name || '')}</b> is choosing a way…</div>`;
  else if (b.sub === 'roll' && my && S.bd.hands) { const hand = S.bd.hands[S.room.you] || []; body = `<div class="panel ask hand cta"><h3>Your turn! Play a move card</h3>${items ? `<div class="row pcards">${items}</div>` : ''}<div class="row cards">${hand.map((n, i) => `<button class="mcard" data-act="card" data-i="${i}" aria-label="Move ${n}"><b>${n}</b><small>${n === 1 ? 'space' : 'spaces'}</small></button>`).join('')}<button class="mcard mystery" data-act="card" data-i="-1" aria-label="A mystery card from a rival"><b>?</b><small>a rival's</small></button></div></div>`; }
  else if (b.sub === 'roll' && my) body = `<div class="cta">${items ? `<div class="row pcards"><span>Play a card first?</span>${items}</div>` : ''}<button class="btn huge primary roll" data-act="roll">Your turn! ROLL</button></div>`;
  else if (b.sub === 'roll') body = `<div class="turnline">${face(turn)}<b>${esc(turn?.name || '')}'s turn</b></div>`;
  const dice = b.dice ? `<div class="bdie two">${b.dice.map(n => `<i class="${b.boost === 'gold' ? 'gold' : 'sticky'}">${n}</i>`).join('')}</div>` : b.rolled ? `<div class="bdie"><i>${b.rolled}</i></div>` : '';
  const bull = b.bulletin ? `<div class="bulletin"><small>FAIR BULLETIN · Round ${b.bulletin.round}</small><h2>${esc(b.bulletin.short || b.bulletin.title)}</h2><p><b>${esc(b.bulletin.title)}</b> ${esc(b.bulletin.text)}</p></div>` : '';
  const round = r ? `<span class="round match-clock-pill">${esc(clockText())}</span>` : '';   // M2: "Round 3 of 5 · ~6 min left" (the row under the score strip)
  const mod = b.mods ? `<button class="mods" data-act="bulletin" data-tip="What this round's bulletin does">${esc(b.mods)} <i>ⓘ</i></button>` : '';
  const tick = (b.feed || []).map((f, i, all) => `<p class="${f.cls}${i === all.length - 1 ? ' new' : ''}" data-n="${f.n}">${f.pid != null ? face(members().find(m => m.pid === f.pid)) : ''}<span>${esc(f.text)}</span></p>`).join('');
  setScreen('board', `<div class="board-sub">${round}${mod}</div>${dice}${bull}<div class="board-foot">${tick && !dock.active ? `<div class="ticker">${tick}</div>` : ''}<div class="foot-main">${body}</div></div>`);
  if (dock.active) screen.querySelector('.foot-main').append(dock.el);
  // the camera frames the board in whatever the foot leaves free (it grows for an event, shrinks for a banner)
  const foot = screen.querySelector('.board-foot'), top = 0.1;
  if (foot) { const hgt = foot.getBoundingClientRect().height + 12; S.boardSafe = { top, bottom: Math.min(0.55, Math.max(0.1, hgt / innerHeight)), left: 0.02, right: 0.02 }; stage.setSafe(S.boardSafe); }
  drawHud();
}
/** The board view has just played a result: now the ticker and the score strip may show it. */
function playedBoard(ev) {
  const b = S.bd;
  if (ev.tickets && typeof ev.tickets === 'object') Object.assign(b.tickets, ev.tickets);
  if (ev.ribbons && typeof ev.ribbons === 'object') Object.assign(b.ribbons, ev.ribbons);
  if (ev.ev === 'fx' && ev.text && !['duel', 'striker', 'chance', 'shell', 'pact', 'crowd', 'fortune', 'duck', 'duckpond'].includes(ev.kind)) {
    feed(ev.text, ev.pid, (ev.d ?? 0) < 0 || ev.kind === 'pit' || ev.kind === 'trap' ? 'bad' : (ev.d ?? 0) > 0 || ev.kind === 'ribbon' ? 'good' : '');
    sfx(ev.kind === 'ribbon' ? 'win' : ev.kind === 'trap' ? 'trap' : (ev.d ?? 0) < 0 || ev.kind === 'pit' ? 'bad' : 'good');
  }
  if (ev.ev === 'item' && ev.text) feed(ev.text, ev.pid, 'good');
  if (S.phase === 'board') showBoard();
}
function onBoard(ev) {
  const b = S.bd;
  S.board?.event(ev);
  dock.onEvent(ev);
  if (ev.ev === 'bulletin') {
    b.bulletin = { title: ev.title, short: ev.short, text: ev.text, round: ev.round }; b.mods = ev.id === 'quiet' ? '' : (ev.short || ev.title.replace(/!$/, '')); b.modsInfo = b.bulletin;
    if (ev.items) b.items = ev.items;
    Object.assign(b.tickets, ev.tickets || {}); Object.assign(b.ribbons, ev.ribbons || {}); b.feed = []; sfx('open');
    setTimeout(() => { if (S.bd.bulletin?.title === ev.title) { S.bd.bulletin = null; if (S.phase === 'board') showBoard(); } }, 2500);
  }
  if (ev.items) b.items = ev.items;
  if (ev.hands) b.hands = ev.hands;
  if (ev.ev === 'turn') { dock.clear(); b.bulletin = null; b.dice = null; b.boost = null; b.pid = ev.pid; b.sub = 'roll'; b.ask = null; b.rolled = null; if (ev.pid === S.room?.you) { sfx('turn'); navigator.vibrate?.(60); } }
  if (ev.ev === 'rolled') { b.sub = 'move'; b.rolled = ev.n; b.dice = ev.dice || null; b.boost = ev.boost || null; sfx('dice');
    if (ev.card != null) feed(ev.from != null ? `${nameOf(ev.pid)} draws a mystery card from ${nameOf(ev.from)}: ${ev.card}!` : `${nameOf(ev.pid)} plays a ${ev.card}`, ev.pid); }
  if (ev.ev === 'step') { b.tickets[ev.pid] = ev.tickets; setTimeout(() => { if (S.bd.sub !== 'roll') { S.bd.rolled = null; S.bd.dice = null; } if (S.phase === 'board') showBoard(); }, ev.ms + 300); if (ev.lap) feed(`${nameOf(ev.pid)} passes the gate: +5 tickets`, ev.pid, 'good'); }
  if (ev.ev === 'ask' && ev.kind !== 'duck') { b.ask = { kind: ev.kind, options: ev.options }; b.sub = 'ask'; }
  if (ev.ev === 'ask' && ev.kind === 'duck') b.sub = 'event';
  if (ev.ev === 'chose') { b.ask = null; b.sub = 'move'; }
  if (ev.ev === 'event') { b.sub = 'event'; b.rolled = null; b.dice = null; }
  if (ev.ev === 'fx') {
    b.sub = 'fx';
    if (!S.board) playedBoard(ev);                                  // (no board view yet: show it now)
    if (ev.text && ['duel', 'striker', 'chance', 'shell', 'pact', 'crowd', 'fortune', 'duck'].includes(ev.kind)) {
      if (ev.tickets) Object.assign(b.tickets, ev.tickets); if (ev.ribbons) Object.assign(b.ribbons, ev.ribbons);
      feed(ev.text, ev.pid, (ev.d ?? 0) < 0 ? 'bad' : 'good'); sfx((ev.d ?? 0) < 0 ? 'bad' : 'good');
    }
  }
  if (S.phase === 'board') showBoard();
}

// ------------------------------------------------------------------ vote / intro / results / final
function card(id, extra = '') { const m = GAMES[id].meta; return `<span class="gcard"><img src="${ART}${m.card}.webp" alt="" onerror="this.style.visibility='hidden'"><b>${esc(m.title)}</b><span>${esc(m.blurb)}</span>${extra}</span>`; }
const voteDots = i => Object.entries(S.votes).filter(([, v]) => v === i).map(([pid]) => { const m = members().find(x => x.pid === +pid); return m ? `<i class="dot" style="background:${seatOf(m)?.color}"></i>` : ''; }).join('');
function showVote() {
  setSafe('title'); const pm = S.pm, me = mine(), can = me?.seat != null;
  // a vote arriving only changes the highlight and the dots, in place: rebuilding the screen reloaded every picture
  // and reset the scroll, so the cards jumped about each time anyone tapped (owner, 2026-10-22)
  const cards = screen.classList.contains('vote') && screen.querySelectorAll('.vote-card');
  if (cards && cards.length === pm.options.length && screen.dataset.vote === pm.options.join()) {
    cards.forEach((c, i) => { c.classList.toggle('mine', S.votes[S.room.you] === i); c.classList.toggle('won', S.voted === i); const w = c.querySelector('.who'); if (w) w.innerHTML = voteDots(i); });
    return;
  }
  setScreen('vote', `<h1 class="shout">Vote for the next game!</h1>
    <div class="vote-cards">${pm.options.map((id, i) => `<button class="vote-card${S.votes[S.room.you] === i ? ' mine' : ''}${S.voted === i ? ' won' : ''}" data-act="vote" data-i="${i}" ${can ? '' : 'disabled'}>${card(id, `${voteBadge(pm, id)}<u class="who">${voteDots(i)}</u>`)}</button>`).join('')}</div>
    <p class="note">${can ? 'Tap a card.' : 'Watching.'} <b class="count">${left()}</b></p>
    ${S.lastGame && !S.rated[S.lastGame] ? rateBox(S.lastGame, true) : ''}`);
  screen.dataset.vote = pm.options.join();
  drawHud();
}
/** Custom mode (round 10): the host picks the next minigame; everyone else watches the list. */
function showPick() {
  setSafe('title'); const pm = S.pm, host = isHost();
  const by = (S.pickKind || ''), list = pm.options.filter(id => GAMES[id] && (!by || hasKind(id, by)));
  const kinds = Object.keys(KINDS).filter(k => pm.options.some(id => hasKind(id, k)));
  setScreen('vote pick', `<h1 class="shout">${host ? 'Pick the next game' : 'The host is picking…'}</h1>
    ${host ? `<div class="row kind-chips"><button class="pill${by ? '' : ' on'}" data-act="pickkind" data-k="">All</button>${kinds.map(k => `<button class="pill${by === k ? ' on' : ''}" data-act="pickkind" data-k="${k}">${esc(KINDS[k])}</button>`).join('')}</div>` : ''}
    <div class="pool-grid pick-grid">${list.map(id => { const m = GAMES[id].meta, again = S.room.match?.played?.includes?.(id); return `<button class="pool-g${again ? ' asleep' : ''}" data-act="pickgame" data-id="${id}" ${host ? '' : 'disabled'}><img src="${ART}${m.card}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><b>${esc(m.title)}</b><small>${esc(kindsOf(id).map(k => KINDS[k]).join(' · ') || (m.tags || []).join(', '))}</small>${freshTag(S.room?.fresh?.[id])}</button>`; }).join('')}</div>
    ${host ? `<div class="row"><button class="btn big" data-act="pickgame" data-id="finish">Finish and see who won</button></div>` : '<p class="note">Get ready — any moment now.</p>'}
    ${S.lastGame && !S.rated[S.lastGame] ? rateBox(S.lastGame, true) : ''}`);
  drawHud();
}
/** Round 10: the top-rated slot's ribbon and every rated card's 👍 share (everyone's ratings, all rooms). */
const BADGE = { top: '⭐ Top rated', funny: '😂 Funniest', close: '🔥 Most competitive', teamwork: '🤝 Best teamwork', skill: '🎯 Most skillful', chill: '🌿 Most relaxing' };
function voteBadge(pm, id) {
  const b = pm.labels?.[id], pct = pm.rating?.[id];
  return `${b ? `<em class="vote-badge">${esc(BADGE[b] || BADGE.top)}</em>` : ''}${pct != null ? `<small class="vote-pct">👍 ${pct}%</small>` : ''}${freshTag(pm.fresh?.[id] || S.room?.fresh?.[id])}`;
}
/** Round 12: ✨ New / 🔧 Updated for a game that just arrived or changed (js/games/fresh.js; the server decides). */
const freshTag = f => f ? `<em class="fresh-tag ${f}">${f === 'new' ? '✨ New' : '🔧 Updated'}</em>` : '';
function showContinue() {
  setSafe('title'); const me = mine(), can = me?.seat != null, mineV = S.votes[S.room.you];
  const count = i => Object.values(S.votes).filter(v => v === i).length;
  setScreen('vote', `<h1 class="shout">Keep the fair open?</h1>
    <div class="panel continue-card"><p class="blurb">${S.room.match.round} games played. The next ones are ${S.room.match.round >= 6 ? 'hard' : 'trickier'}.</p>
      <div class="row">${['Keep playing!', 'Finish now'].map((t, i) => `<button class="btn big${i === 0 ? ' primary' : ''}${mineV === i ? ' mine' : ''}" data-act="vote" data-i="${i}" ${can ? '' : 'disabled'}>${t} <small>(${count(i)})</small></button>`).join('')}</div>
      <p class="note">A tie keeps it open. <b class="count">${left()}</b></p></div>`);
  drawHud();
}
function showIntro() {
  const pm = S.pm, m = GAMES[pm.game].meta, me = mine(), can = me?.seat != null && pm.players.some(p => p.pid === me.pid);
  const ho = howtoFor(pm.game, m);   // M3: one goal line + one controls line with pictures of the controls (js/games/howto.js)
  const ready = can ? `<button class="btn big primary" data-act="skip">${S.skips.includes(me.pid) ? 'Ready ✓' : "I'm ready"}</button>` : '';
  const count = `Starts when everyone is ready (or in <b class="count">${left()}</b>) · ${S.skips.length}/${pm.players.length} ready`;
  if (can && learn.small) { setScreen('intro small', learn.smallBar(m.title, ready.replace('btn big', 'btn'), `<b class="count">${left()}</b> · ${S.skips.length}/${pm.players.length} ready`)); hud.innerHTML = ''; return; }
  setScreen('intro', `<div class="panel intro-card"><img src="${ART}${m.card}.webp" alt="" onerror="this.remove()">
    ${pm.season && !m.season ? `<p class="season-ribbon ${esc(pm.season)}">${esc(seasonName(pm.season))} edition</p>` : ''}<h1 class="shout">${esc(m.title)}</h1>
    <p class="goal-line">${esc(ho.goal)}</p><p class="ctl-line">${ctlHtml(m, ho.ctl)}</p>
    <details class="more-rules"><summary>More rules</summary><p class="blurb">${esc(m.blurb)}</p><ul>${m.how.map(l => `<li>${btnText(esc(l), m.controls, { html: true })}</li>`).join('')}</ul></details>
    ${learn.cardNote(can)}${pm.difficulty && S.room.match?.mode === 'endless' ? `<p class="note">Difficulty: <b>${esc(pm.difficulty)}</b></p>` : ''}
    ${can ? ready : `<p class="note">${esc(watchNote())}</p>`}
    <p class="note">${count}</p>${S.room?.match ? `<p class="note match-clock-note">${esc(clockText())}</p>` : ''}</div>`);
  hud.innerHTML = '';
}
/** Report #52: what someone without a seat in this minigame is told (in a solo practice: that they will not wait long). */
function watchNote() {
  const r = S.room, me = mine();
  if (!r?.match?.solo || me?.seat != null || me?.display) return 'Watching this one.';
  const host = members().find(m => m.pid === r.host);
  return `${host && host.pid !== r.you ? host.name : 'Someone'} is practising alone. When this minigame ends you both go back to the lobby to play together.`;
}
function showResults() {
  const pm = S.pm, m = GAMES[pm.game].meta, me = mine();
  let place = 0; const rows = [];
  for (const g of pm.result.order) { for (const pid of g) { const mem = members().find(x => x.pid === pid); if (mem) rows.push(`<li class="p${place + 1}"><span class="pl">${pm.result.coop ? '' : ['1st', '2nd', '3rd', '4th'][place]}</span>${chipOf(mem)}<span class="score">${esc(gameScoreText(pm.result.scores?.[pid], pm.result.unit))}</span><span class="award">${pm.golf ? esc(`${pm.golf.totals?.[pid] ?? 0} total`) : `${pm.unit === 'tickets' ? ICON.ticket : ''}${esc(awardText(pm.award[pid], pm.unit))}`}</span></li>`); } place += g.length; }
  setScreen('results', `<div class="panel results-card"><h1 class="shout">${esc(m.title)}</h1>
    ${pm.result.coop ? `<p class="blurb">${pm.result.coop.success ? 'You did it together!' : 'So close. Better luck next time!'}</p>` : ''}
    ${pm.mul > 1 ? `<p class="blurb double">Double Prize Day: tickets x${pm.mul}!</p>` : ''}
    <p class="note places-key">${pm.golf ? `Strokes on this hole · total for the round (hole ${pm.round} of ${pm.golf.holes})` : esc(resultsKeyText(pm.unit))}</p><ol class="places">${rows.join('')}</ol>
    ${pm.teams ? `<p class="team-line">${pm.teams.map(t => `<b class="team t${t.team}">${esc(t.name)} ${pm.unit === 'tickets' ? t.tickets + ' tickets' : t.points + ' pts'}</b>`).join(' ')}</p>` : ''}
    ${rateBox(pm.game)}
    ${me?.seat != null ? `<button class="btn big primary" data-act="skip">${S.skips.includes(me.pid) ? 'Ready ✓' : 'Continue'}</button>` : ''}<p class="note">Next in <b class="count">${left()}</b></p></div>`);
  drawHud();
}
// ------------------------------------------------------------------ rating a minigame (round 7, owner 2026-10-22)
// "Players rate minigames after playing them … we can use that data later to weed out the unfun ones or prioritise the
// good ones." 👍 / 👎, then any of a few reasons, then "Tell us more" (the ! form, already about this game). It shows on
// the results card, and again on the next vote screen if it was skipped. Only someone who PLAYED it is asked.
const playedIt = id => { const me = mine(); return !!me && me.seat != null && (S.playedIds || []).includes(id); };
function rateBox(id, small = false) {
  if (!id || !GAMES[id] || !playedIt(id)) return '';
  const r = S.rated[id], title = esc(GAMES[id].meta.title);
  if (!r) return `<div class="rate${small ? ' small' : ''}" data-game="${id}"><span class="q">${small ? `How was <b>${title}</b>?` : 'Did you like this one?'}</span>
    <button class="btn thumb up" data-act="rate" data-v="1" aria-label="I liked it">👍</button><button class="btn thumb down" data-act="rate" data-v="-1" aria-label="Not for me">👎</button></div>`;
  const list = r.v > 0 ? RATE_REASONS.up : RATE_REASONS.down;
  return `<div class="rate done${small ? ' small' : ''}" data-game="${id}"><span class="q">${r.v > 0 ? '👍 Thanks! What was good?' : '👎 Thanks! What was wrong?'}</span>
    <div class="why">${list.map(([k, t]) => `<button class="pill${r.why.includes(k) ? ' on' : ''}" data-act="reason" data-k="${k}">${esc(t)}</button>`).join('')}</div>
    <div class="row"><button class="btn small ghost" data-act="rechoose">${r.v > 0 ? 'Change to 👎' : 'Change to 👍'}</button><button class="btn small" data-act="tellmore">Tell us more</button></div></div>`;
}
let rateTimer = 0;
function sendRate(id) { clearTimeout(rateTimer); rateTimer = setTimeout(() => { const r = S.rated[id]; if (r) net.send({ t: 'rate', game: id, v: r.v, why: r.why.join(',') }); }, 500); }
function redrawRate(id) { for (const el of document.querySelectorAll(`.rate[data-game="${id}"]`)) { const small = el.classList.contains('small'); el.outerHTML = rateBox(id, small) || ''; } }
/** The closing ceremony (board mode): two bonus ribbons, revealed one at a time. */
function showBonus() {
  const pm = S.pm; setSafe('lobby'); dropBoard(); lineup.show(true);
  const order = seated();
  lineup.sync(order, { me: S.room.you });
  const me = mine();
  const rows = pm.awards.map((a, i) => `<li class="award-row" style="animation-delay:${1.2 + i * 3}s"><span class="ribbon-badge">${ICON.ribbon}</span><span><b>${esc(a.title)}</b><small>${esc(a.text)} (${a.value})</small></span><span class="who">${a.pids.map(p => { const m = members().find(x => x.pid === p); return m ? chipOf(m) : ''; }).join('')}</span></li>`).join('');
  setScreen('final', `<div class="panel final-card bonus-card"><h1 class="shout">Bonus Ribbons!</h1><p class="note">The fair is closing. The judges have two more ribbons to hand out…</p><ol class="awards">${rows}</ol>
    ${me?.seat != null ? `<button class="btn big primary" data-act="skip">${S.skips.includes(me.pid) ? 'Ready ✓' : 'Continue'}</button>` : ''}<p class="note">Results in <b class="count">${left()}</b></p></div>`);
  pm.awards.forEach((a, i) => setTimeout(() => { if (S.phase !== 'bonus') return; sfx('win'); lineup.setPoses?.(Object.fromEntries(seated().map(m => [m.pid, a.pids.includes(m.pid) ? 'cheer' : 'clap']))); }, 1200 + i * 3000));
  hud.innerHTML = '';
}
function showFinal() {
  const pm = S.pm, me = mine(); setSafe('lobby'); dropBoard();
  lineup.show(true);
  const order = pm.standings.map(r => members().find(m => m.pid === r.pid)).filter(Boolean);
  lineup.sync(order, { me: S.room.you }).then(() => lineup.setPoses(Object.fromEntries(pm.standings.map(r => [r.pid, r.place === 1 ? 'cheer' : r.place === pm.standings.length && pm.standings.length > 2 ? 'sitGround' : 'clap']))));
  const win = pm.standings.filter(r => r.place === 1).map(r => members().find(m => m.pid === r.pid)?.name).filter(Boolean);
  const teamWin = pm.teams && pm.teams.filter(t => t.place === 1);
  const head = teamWin ? (teamWin.length > 1 ? "It's a draw!" : `Team ${teamWin[0].name} wins!`) : pm.standings.length > 1 ? `${win.join(' & ')} win${win.length > 1 ? '' : 's'}!` : 'Nice run!';
  setScreen('final', `<div class="panel final-card"><h1 class="shout">${esc(head)}</h1>
    ${pm.teams ? `<p class="team-line">${pm.teams.map(t => `<b class="team t${t.team}">${esc(t.name)} ${pm.mode === 'board' ? `${t.ribbons} ribbons · ${t.tickets} tickets` : `${t.points} pts`}</b>`).join(' ')}</p>` : ''}
    <ol class="places">${pm.standings.map(r => { const mem = members().find(m => m.pid === r.pid); return mem ? `<li class="p${r.place}"><span class="pl">${['1st', '2nd', '3rd', '4th'][r.place - 1]}</span>${chipOf(mem)}<span class="score">${esc(finalScoreText(r, pm.mode))}</span><span class="award">+${pm.payout[r.pid] ?? 0} ${ICON.coin}coins</span></li>` : ''; }).join('')}</ol>
    <p class="note places-key">${esc(finalHowText(pm.mode, S.room?.match?.goal || 0))}</p>
    ${pm.story ? `<p class="story-line">${esc(storyFinalLine(pm.story, nameOf))}</p>` : ''}
    ${pm.reel?.length ? `<ol class="reel">${pm.reel.map((c, i) => `<li class="reel-card" style="animation-delay:${0.4 + i * 0.5}s" data-id="${esc(c.id)}"><i aria-hidden="true">${esc(c.icon || '★')}</i><span><b>${esc(c.title)}</b> ${esc(c.text)}</span></li>`).join('')}</ol>` : ''}
    ${me?.seat != null ? `<div class="row final-go"><button class="btn big primary" data-act="again">Play again</button><button class="btn big" data-act="skip">${S.skips.includes(me.pid) ? 'Ready ✓' : 'Lobby'}</button></div>` : ''}
    <p class="note again-line"></p>
    <p class="note">Coins buy costumes. They never help you win. Lobby in <b class="count">${left()}</b></p></div>`);
  drawAgain();
  hud.innerHTML = ''; sfx('win');
}

/** Expansion 1 M2: who has tapped Play again (the host's tap starts it; so does everyone's). */
function drawAgain() {
  const el = screen.querySelector('.again-line'), btn = screen.querySelector('[data-act="again"]'); if (!el) return;
  const want = S.room?.again || [], me = S.room?.you, host = isHost();
  const names = want.map(p => members().find(m => m.pid === p)?.name).filter(Boolean);
  el.textContent = names.length ? `${names.join(', ')} ${names.length > 1 ? 'want' : 'wants'} to play again${host ? ' — tap Play again to start' : ' — waiting for the host'}` : host ? 'Play again starts the same game with the same players and settings.' : '';
  if (btn && want.includes(me) && !host) { btn.textContent = 'Asked ✓'; btn.disabled = true; }
}

// ------------------------------------------------------------------ Story Night (Expansion 1, M8)
// The card itself is drawn by js/client/story.js; picks are data-act="vote", Next is data-act="skip" (the room sends
// both to the story while the phase is 'story'). A tap only changes the dots and highlights (`soft`), so the card does
// not jump; a new card animates in.
const STORY_ARC_NAMES = { random: '🎲 Surprise me', 'runaway-carousel': '🎠 Runaway Carousel', 'hall-of-mirrors': '🪞 Hall of Mirrors', 'lost-prize-pony': '🦄 Lost Prize Pony', 'balloon-getaway': '🎈 Balloon Getaway', 'midnight-big-top': '🎪 Midnight Big Top' };
function storyLobbyRows(r, host) {
  const len = [3, 4, 5].includes(r.opts.rounds) ? r.opts.rounds : 4;
  return `<div class="row opts"><span>Story</span><span class="story-arcs">${Object.entries(STORY_ARC_NAMES).map(([v, t]) => `<button class="pill${(r.opts.arc || 'random') === v ? ' on' : ''}" data-act="opt" data-key="arc" data-value="${v}" ${host ? '' : 'disabled'}>${esc(t)}</button>`).join('')}</span></div>
    <div class="row opts"><span>Length</span>${[[3, 'Short'], [4, 'Normal'], [5, 'Long']].map(([v, t]) => `<button class="pill${len === v ? ' on' : ''}" data-act="opt" data-key="rounds" data-num="${v}" ${host ? '' : 'disabled'}>${t}${r.est?.story?.[v] ? `<small class="mins">~${r.est.story[v]} min</small>` : ''}</button>`).join('')}
    <span class="est">${len} chapters, a minigame in each, then the big finale</span></div>`;
}
function showStory(soft = false) {
  const pm = S.pm, card = pm?.card; if (!card) return;
  const me = mine(), v = S.storyV || {};
  const html = storyCardHtml(card, { esc, chipOf, member: pid => members().find(m => m.pid === pid), me: S.room?.you ?? null, seated: me?.seat != null, left: left(), votes: v.votes, ready: v.ready, pick: v.pick, seatColor: pid => seatOf(members().find(m => m.pid === pid))?.color || '#888' });
  const el = screen.querySelector('.story-card');
  if (soft && el && +el.dataset.n === card.n) { const t = document.createElement('div'); t.innerHTML = html; el.replaceChildren(...t.firstElementChild.childNodes); return; }
  setSafe('title'); lineup.show(true);
  lineup.sync(seated(), { me: S.room?.you }).then(() => { if (S.phase === 'story' && S.pm?.card === card) lineup.setPoses?.(storyPoses(card, seated().map(m => m.pid))); });
  setScreen('story', html);
  if (card.stars) sfx('coins');
  drawHud();
}

// ------------------------------------------------------------------ phases
function dropPlay() { learn.drop(); const p = S.play; S.play = null; S.playP = null; p?.dispose(); $('#game-ui').innerHTML = ''; controls.set(null); }
/** Build the real minigame for an intro (behind the card) and start it if the game has already begun. */
async function buildPlay(pm) {
  if (!pm || S.introPm !== pm || (S.phase !== 'intro' && S.phase !== 'game')) return;
  S.playP = createPlay({ stage, net, controls, intro: pm, members, me: mine()?.seat != null ? S.room.you : null, uiRoot: $('#game-ui'), sfx });
  const mine2 = S.playP;
  const play = await mine2;
  if (S.playP !== mine2) { play.dispose(); return; }
  S.play = play;
  if (S.phase === 'game') { setScreen('playing', ''); play.start(); }
}
const learn = createLearn({ stage, controls, members, uiRoot: $('#game-ui'), sfx: n => sfx(n), buildReal: () => buildPlay(S.introPm), redraw: () => { if (S.phase === 'intro') showIntro(); }, endsAt: () => S.ends });
window.tumblefairLearn = learn;                                      // specs
async function onPhase(pm) {
  const prev = S.phase;
  S.log = [...(S.log || []).slice(-30), `${Math.round(performance.now())} ${pm.phase}${pm.game ? ' ' + pm.game : ''}${pm.resume ? ' resume' : ''}`];   // recent phases, for tests and bug reports
  if ((prev === 'final' || prev === 'bonus') && pm.phase !== 'lobby' && pm.phase !== 'final') { S.teams = null; S.bd = { tickets: { ...(S.room?.match?.board?.tickets || {}) }, ribbons: { ...(S.room?.match?.board?.ribbons || {}) }, pid: null, ask: null, rolled: null }; dropBoard(); }   // M2: Play again went straight into a new match
  S.pm = pm; S.phase = pm.phase; S.ends = performance.now() + (pm.ms || 0); S.skips = [];
  document.body.dataset.phase = pm.phase;
  // round 7: which minigames THIS player played here (only they are asked to rate one), and the latest of them
  if (pm.phase === 'intro' && pm.game && pm.players?.some(p => p.pid === S.room?.you)) { S.playedIds = [...new Set([...(S.playedIds || []), pm.game])]; S.lastGame = pm.game; }
  if (pm.phase === 'results' && pm.game && !pm.resume) tally('minigame_done', { game: pm.game });
  if (pm.phase !== 'game' && pm.phase !== 'results' && pm.phase !== 'intro') dropPlay();
  switch (pm.phase) {
    case 'lobby': S.teams = null; dropBoard(); S.bd = { tickets: {}, ribbons: {}, pid: null, ask: null, rolled: null }; showLobby(); break;
    case 'board': await ensureBoard(); if (S.phase !== 'board') return; S.board.show?.(); if (S.bd.pid != null) S.board.look(S.bd.pid); showBoard(); break;
    case 'continue': S.votes = pm.votes || {}; lineup.show(false); showContinue(); sfx('open'); break;
    case 'vote': S.votes = pm.votes || {}; S.voted = null; lineup.show(false); if (S.room.match.mode === 'board') await ensureBoard(); showVote(); sfx('open'); break;
    case 'intro': {
      dropPlay(); dropBoard(); lineup.show(false); setSafe(GAMES[pm.game].meta.kind === 'arena' ? 'arena' : 'title');
      S.introPm = pm;
      // M3: a player practises in their own copy of the game while the card is up; the real game is built when that ends
      if (!pm.resume && mine()?.seat != null && pm.players.some(p => p.pid === S.room.you) && comfort.practice) { showIntro(); learn.begin(pm, S.room.you, GAMES[pm.game].meta); break; }
      if (!pm.resume) showIntro();
      await buildPlay(pm);
      break;
    }
    case 'game': if (learn.practising) learn.end(); setScreen('playing', ''); hud.innerHTML = ''; if (S.play) S.play.start(); sfx('go'); break;
    case 'results': controls.set(null); S.teams = pm.teams || null; showResults(); sfx('open'); break;
    case 'bonus': showBonus(); break;
    case 'pick': lineup.show(false); showPick(); sfx('open'); break;
    case 'final': showFinal(); break;
    case 'story': S.storyV = { votes: pm.votes || {}, ready: pm.ready || [], pick: null }; dropBoard(); showStory(); sfx('open'); break;   // M8
  }
  if (prev !== pm.phase) drawHud();
}

// ------------------------------------------------------------------ network
net.on('status', s => { document.body.dataset.net = s; const e = $('.foot .net'); if (e) e.textContent = s === 'online' ? '' : 'connecting…'; });
// an invite link (?code=ABCD) joins at once — unless this phone has never made a character: then showTitle() asks for a
// name and a look first, and its Join button joins (a big screen, ?display=1, never needs a character)
const onWelcome = m => { S.me = m; if (!S.room) { showTitle(); const code = cleanCode(q.get('code') || ''); if (code && !S.tried && (m.ready || S.asDisplay)) { S.tried = true; net.join(code, S.asDisplay); } } };
net.on('welcome', onWelcome);
if (net.me) onWelcome(net.me);                      // the hello was answered while the page was still loading its data
net.on('me', () => { S.me = net.me; if (!S.room) showTitle(); else if (S.phase === 'lobby') showLobby(); S.modal?.refresh?.(); });
net.on('wallet', () => { S.me = net.me; });
net.on('room', r => {
  setSeason((r.match?.mode ?? r.opts?.mode) === 'golf' ? null : (r.season ?? r.dateSeason ?? null));   // no Halloween menus in Golf mode (owner)
  // a host's last minigame list comes back with them (round 5)
  if (PREVIEW !== undefined && r.phase === 'lobby' && r.host === r.you && S.previewFor !== r.code) { S.previewFor = r.code; net.send({ t: 'opt', key: 'holiday', value: PREVIEW }); }   // M6 preview
  if (r.phase === 'lobby' && r.host === r.you && S.poolFor !== r.code) { S.poolFor = r.code; try { const v = JSON.parse(localStorage.getItem('tumblefair.pool') || '[]').filter(id => GAMES[id]); if (v.length && !r.opts.pool?.length) net.send({ t: 'opt', key: 'pool', value: v }); } catch {} }
  const first = !S.room; S.room = r; S.leftAt = performance.now();   // M2: the match clock counts down from here
  if (r.match?.board) { Object.assign(S.bd.tickets, r.match.board.tickets); Object.assign(S.bd.ribbons, r.match.board.ribbons); S.bd.pid = r.match.board.pid; S.bd.mods = r.match.board.bulletin && r.match.board.bulletin.id !== 'quiet' ? (r.match.board.bulletin.short || r.match.board.bulletin.title.replace(/!$/, '')) : ''; if (r.match.board.bulletin) S.bd.modsInfo = { title: r.match.board.bulletin.title, short: r.match.board.bulletin.short, text: r.match.board.bulletin.text, round: r.match.board.bulletin.round ?? r.match.round }; if (r.match.board.items) S.bd.items = r.match.board.items; S.bd.sub = S.bd.sub || r.match.board.sub; if (r.match.board.hands) S.bd.hands = r.match.board.hands; if (r.match.board.ask && !S.bd.ask) S.bd.ask = r.match.board.ask; S.board?.sync(r.match.board); }
  if (first) { history.replaceState(null, '', `?code=${r.code}${S.asDisplay ? '&display=1' : ''}`); if (r.phase === 'lobby') onPhase({ phase: 'lobby' }); }
  else if (r.phase === 'lobby' && S.phase === 'lobby') showLobby();
  else { drawHud(); if (S.phase === 'final') drawAgain(); }
});
net.on('phase', onPhase);
window.tumblefair.onPhase = onPhase;   // M8 tests: draw a phase message the way the server's would be drawn (tests/story.spec.js)
net.on('sv', m => { S.storyV = { votes: m.votes || {}, ready: m.ready || [], pick: m.pick ?? S.storyV?.pick ?? null }; if (S.phase === 'story') showStory(true); });   // M8: picks / Next taps on a story card
/** Round 10 (#26): a vote to remove someone shows on every other player's screen until it passes or runs out. */
function drawKickVote() {
  let bar = document.getElementById('kickbar');
  const kv = S.room?.kickVote, me = mine(), target = kv && members().find(m => m.pid === kv.target);
  if (!kv || !target || kv.target === S.room.you || me?.seat == null) { bar?.remove(); return; }
  if (!bar) { bar = h('div', 'kickbar'); bar.id = 'kickbar'; bar.addEventListener('click', e => { const b = e.target.closest('[data-act="votekick"]'); if (b) net.send({ t: 'votekick', pid: +b.dataset.pid }); }); document.body.append(bar); }
  const yes = kv.yes.includes(S.room.you);
  bar.innerHTML = `<span>Remove <b>${esc(target.name)}</b> from the room? ${kv.yes.length}/${kv.need} votes</span>${yes ? '<em>You voted yes</em>' : `<button class="btn small" data-act="votekick" data-pid="${target.pid}">Yes, remove</button>`}`;
}
net.on('room', () => drawKickVote());
/** Report #52: someone joined while the host practises alone — the host can stop now (it also stops by itself after
 *  this minigame) so everyone starts the group game from the lobby together. */
function drawSoloBar() {
  let bar = document.getElementById('solobar');
  const r = S.room, joined = r?.match?.solo && isHost() ? members().filter(m => m.wait && !m.cpu) : [];
  const waitingMe = !!r?.match?.solo && !!mine()?.wait;                 // ... and the one waiting is told why they wait
  if ((!joined.length && !waitingMe) || S.phase === 'final' || S.phase === 'lobby' || !r) { bar?.remove(); S.soloSeen = null; return; }
  // the host's bar sits over the game, so it shows for a few seconds each time someone new joins (× closes it sooner;
  // the ☰ menu keeps "Stop practising"); the one waiting keeps theirs, they are only watching
  const key = joined.map(m => m.pid).join(',');
  if (!waitingMe && S.soloSeen !== key) { S.soloSeen = key; S.soloUntil = performance.now() + 12000; clearTimeout(S.soloTimer); S.soloTimer = setTimeout(drawSoloBar, 12100); }
  if (!waitingMe && performance.now() > S.soloUntil) { bar?.remove(); return; }
  if (!bar) { bar = h('div', 'solobar'); bar.id = 'solobar'; bar.addEventListener('click', e => { if (e.target.closest('[data-act="soloend"]')) { sfx('tap'); net.send({ t: 'end' }); } else if (e.target.closest('[data-act="soloclose"]')) { S.soloUntil = 0; bar.remove(); } }); document.body.append(bar); }
  const who = !joined.length ? '' : joined.length === 1 ? esc(joined[0].name) + ' wants' : joined.length + ' players want';
  const html = waitingMe ? `<span>${esc(watchNote())}</span>` : `<span><b>${who}</b> to play. Practice ends after this minigame.</span><button class="btn small primary" data-act="soloend">Stop now — play together</button><button class="btn small solo-x" data-act="soloclose" aria-label="Close">×</button>`;
  if (bar.dataset.html !== html) { bar.dataset.html = html; bar.innerHTML = html; }
}
net.on('room', () => drawSoloBar());
net.on('left', () => {
  S.room = null; S.inviting = false; dropPlay(); dropBoard(); history.replaceState(null, '', location.pathname); q.delete('code');
  const sw = S.swapTo; S.swapTo = null;
  if (sw) { S.asDisplay = sw.watch; net.join(sw.code, sw.watch); return; }       // "Just watch instead" / "Play instead": rejoin the same room the other way
  showTitle();
});
net.on('kicked', m => { S.room = null; dropPlay(); dropBoard(); S.err = m?.why === 'vote' ? 'The other players voted you out of the room.' : m?.why === 'elsewhere' ? 'You opened this game in another window or on another device, so this one left the room. Carry on over there.' : 'You were removed from the room.'; showTitle(); });
net.on('err', m => { if (!S.room) { S.err = m.msg; showTitle(); } else toast(m.msg, 'bad'); });
net.on('bd', onBoard);
net.on('votes', m => { S.votes = m.votes; if (S.phase === 'vote') showVote(); else if (S.phase === 'continue') showContinue(); });
net.on('voted', m => { S.voted = m.pick; if (S.phase === 'vote') showVote(); sfx('good'); });
net.on('skips', m => { S.skips = m.pids; if (S.phase === 'intro') showIntro(); else if (S.phase === 'results') showResults(); });
net.on('s', m => S.play?.snap(m));
net.on('ge', m => S.play?.event(m));
net.on('gp', m => { if (S.play) S.play.priv(m.d); else S.playP?.then(p => p.priv(m.d)); });
net.on('emote', m => lineup.play(m.pid, m.e, 1500));
net.on('rated', m => { if (!S.rated[m.game]) S.rated[m.game] = { v: m.v, why: m.why || [] }; });
net.on('rooms', m => { S.pub = m.list || []; S.modal?.drawFind?.(); });

// ------------------------------------------------------------------ taps
screen.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || blockedOffline(net.status, b.dataset.act)) return;
  sfx.unlock(); sfx('tap');
  const act = b.dataset.act;
  switch (act) {
    case 'host': saveName(); S.err = ''; S.asDisplay = false; net.create(); tally('host_game', { device: deviceKind() }); break;
    case 'join': { saveName(); if (S.me && !S.me.ready) { net.send({ t: 'profile', name: $('#name')?.value.trim() || S.me.name }); S.me.ready = true; } const code = cleanCode($('#code').value); if (!code) { S.err = `The code is ${CODE_LENGTH} letters.`; showTitle(); break; } S.err = ''; S.asDisplay = $('#as-display').checked; net.join(code, S.asDisplay); tally('join_game', { via: S.inviting ? 'invite' : 'code', display: S.asDisplay }); break; }
    case 'leave': net.leave(); break;
    case 'watch': saveName(); openWatch(); break;
    case 'tvsettings': S.tvSettings = true; showLobby(); break;
    case 'tvview': S.tvSettings = false; showLobby(); break;
    case 'home': S.inviting = false; S.err = ''; q.delete('code'); history.replaceState(null, '', location.pathname); showTitle(); break;
    case 'swap': {
      const watch = b.dataset.to === 'watch';
      if (watch && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again: you will watch, not play'; break; }
      S.swapTo = { code: S.room.code, watch }; net.leave(); tally('swap_seat', { to: watch ? 'watch' : 'play' }); break;
    }
    case 'bulletin': { const i = S.bd.modsInfo; if (i) { S.bd.bulletin = i; showBoard(); setTimeout(() => { if (S.bd.bulletin === i) { S.bd.bulletin = null; if (S.phase === 'board') showBoard(); } }, 5000); } break; }
    case 'fold': S.codeSmall = !S.codeSmall; try { localStorage.setItem('tumblefair.codeSmall', S.codeSmall ? '1' : ''); } catch { /* private mode */ } showLobby(); break;
    case 'bigqr': showBigQr(); break;
    case 'copy': navigator.clipboard?.writeText(joinUrl(S.room.code)).then(() => toast('Invite link copied'), () => toast(joinUrl(S.room.code))) ?? toast(joinUrl(S.room.code)); break;
    case 'opt': net.send({ t: 'opt', key: b.dataset.key, value: b.dataset.num ? +b.dataset.num : b.dataset.bool ? b.dataset.bool === '1' : b.dataset.value }); if (b.dataset.key === 'public' && b.dataset.bool === '1') tally('make_public'); break;
    case 'start': net.send({ t: 'start' }); tally('start_match', { mode: S.room?.opts.mode, players: seated().length, public: !!S.room?.opts.public }); break;
    case 'quick': net.send({ t: 'quick' }); tally('quick_match', { players: seated().length }); break;   // Expansion 1 M2
    case 'again': net.send({ t: 'again' }); tally('play_again', { players: seated().length }); b.disabled = !isHost(); break;
    case 'kick': net.send({ t: 'kick', pid: +b.dataset.pid }); break;
    case 'votekick': net.send({ t: 'votekick', pid: +b.dataset.pid }); break;
    case 'mygames': myGames.open(); break;
    case 'comfort': comfort.open(); break;
    case 'pass': saveName(); pass.open(); tally('open_pass'); break;   // M7
    case 'holidaymode': net.send({ t: 'opt', key: 'holidayMode', value: !!b.checked }); break;
    case 'pickgame': net.send({ t: 'pick', id: b.dataset.id }); break;
    case 'pickkind': S.pickKind = b.dataset.k; showPick(); break;
    case 'roll': net.send({ t: 'roll' }); S.bd.sub = 'move'; showBoard(); break;
    case 'card': net.send({ t: 'card', i: +b.dataset.i }); S.bd.sub = 'move'; showBoard(); break;
    case 'choose': net.send({ t: 'choose', i: +b.dataset.i }); S.bd.ask = null; showBoard(); break;
    case 'item': net.send({ t: 'choose', i: +b.dataset.i }); break;                    // round 12: a prize card, before rolling
    case 'vote': net.send({ t: 'vote', i: +b.dataset.i }); break;
    case 'skip': net.send({ t: 'skip' }); if (S.phase === 'intro') learn.end(); break;
    case 'edit': saveName(); openEditor(); tally('open_editor'); break;
    case 'shop': saveName(); openShop(); tally('open_shop'); break;
    case 'pool': openPool(); break;
    case 'find': saveName(); openFind(); break;
    case 'rate': case 'rechoose': {
      const id = b.closest('.rate')?.dataset.game; if (!id) break;
      const v = act === 'rate' ? +b.dataset.v : -(S.rated[id]?.v || 1);
      S.rated[id] = { v, why: [] }; sendRate(id); redrawRate(id); tally('rate', { game: id, v: v > 0 ? 'up' : 'down' }); sfx('good'); break;
    }
    case 'reason': {
      const id = b.closest('.rate')?.dataset.game, r = id && S.rated[id]; if (!r) break;
      const k = b.dataset.k; r.why = r.why.includes(k) ? r.why.filter(x => x !== k) : [...r.why, k].slice(-4);
      sendRate(id); redrawRate(id); break;
    }
    case 'tellmore': {
      const id = b.closest('.rate')?.dataset.game; if (!id) break;
      const r = S.rated[id], title = GAMES[id]?.meta.title || id;
      fb.open({ kind: 'idea', text: `About ${title}${r ? ` (${r.v > 0 ? '👍' : '👎'}${r.why.length ? ' ' + r.why.join(', ') : ''})` : ''}: `, about: { game: id, rating: r || null }, noPicture: true });
      tally('rate_more', { game: id }); break;
    }
  }
});
screen.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') $('[data-act="join"]')?.click(); if (e.key === 'Enter' && e.target.id === 'name') e.target.blur(); });
screen.addEventListener('change', e => { if (e.target.id === 'name') saveName(); });
addEventListener('pointerdown', () => sfx.unlock(), { once: true });

// ------------------------------------------------------------------ look editor and costume shop (modals)
function closeModal() { const wasEditor = S.modal?.editor; S.modal?.onClose?.(); S.modal?.el.remove(); S.modal = null; if (wasEditor) { document.body.classList.remove('editing'); lineup.focus(null); safeFor(S.safeKind || 'title'); } }
function openEditor() {
  closeModal();
  const ed = createEditor({ look: S.me.look, races: RACES, raceNames: RACE_NAMES, onChange: look => net.send({ t: 'profile', look }), onClose: closeModal, account: acctEditor });
  document.body.append(ed.el); S.modal = ed; ed.editor = true;
  document.body.classList.add('editing'); lineup.focus(S.room ? S.room.you : 0); safeFor('editor');
}
/** The costume shop (round 6): a side panel like the look editor, with your character framed beside it. Tap any costume
 *  to TRY IT ON (only on this screen: nobody else sees it), then Wear it if you own it or Buy it if you can afford it.
 *  Browsing the expensive ones is the point (owner 2026-10-22: "so I can at least browse the future options"). */
function openShop() {
  closeModal();
  const el = h('div', 'modal side shop');
  let sel = S.me.costume;
  const me = () => (S.room ? S.room.you : 0);
  const preview = id => lineup.preview(me(), id === S.me.costume ? null : id);
  const draw = () => {
    const c = costumes().find(x => x.id === sel) || costumes()[0], own = S.me.owned.includes(c.id), on = S.me.costume === c.id;
    const act = on ? '<button class="btn big" disabled>Wearing it</button>'
      : own ? `<button class="btn big primary" data-wear="1">Wear ${esc(c.name)}</button>`
      : c.pass ? `<button class="btn big" data-passopen="1">Unlocks at Fair Pass level ${c.pass}</button>`   // M7
      : S.me.coins >= c.price ? `<button class="btn big primary" data-buy="1">Buy for ${ICON.coin}${c.price}</button>`
      : `<button class="btn big" disabled>${ICON.coin}${c.price - S.me.coins} more coins needed</button>`;
    el.innerHTML = `<div class="panel sheet">
      <div class="row head"><h2>Costumes <span class="coins">${ICON.coin}${S.me.coins}</span></h2><button class="btn small primary" data-close="1">Done</button></div>
      <div class="shop-sel"><b>${esc(c.name)}</b><span>${on ? 'You are wearing this.' : own ? 'Yours. Tap Wear to put it on.' : c.pass ? `Trying it on. A Fair Pass reward: reach level ${c.pass} by playing.` : `Trying it on. Costs ${c.price} coins.`}</span>${act}</div>
      <p class="note">Tap any costume to try it on. Costumes are only for show; win coins by finishing matches.</p>
      <div class="costumes">${costumes().filter(x => inSeason(x, seasonByDate()) || (PREVIEW && x.season === PREVIEW)).sort((a, b) => !!b.season - !!a.season).map(x => { const o = S.me.owned.includes(x.id), w = S.me.costume === x.id; return `<button class="costume${w ? ' on' : ''}${o ? ' own' : ''}${x.id === sel ? ' sel' : ''}" data-id="${x.id}" ${!o && (x.pass || S.me.coins < x.price) ? 'data-poor="1"' : ''}><img src="${portrait({ look: S.me.look, costume: x.id })}" alt="">${x.tag ? `<i class="tag t-${esc(x.tag.toLowerCase())}">${esc(x.tag)}</i>` : ''}<b>${esc(x.name)}</b><span>${w ? 'Wearing' : o ? 'Owned' : x.pass ? `🎟️ Lv ${x.pass}` : `${ICON.coin}${x.price}`}</span></button>`; }).join('')}</div>
      </div>`;
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return closeModal();
    const c = costumes().find(x => x.id === sel);
    if (e.target.closest('[data-wear]')) { net.send({ t: 'equip', id: c.id }); sfx('good'); return; }
    if (e.target.closest('[data-passopen]')) { pass.open(); return; }   // M7
    if (e.target.closest('[data-buy]')) { ask({ title: `Buy ${c.name}?`, text: `It costs ${c.price} coins. You have ${S.me.coins}.`, ok: 'Buy it' }).then(yes => { if (yes) { net.send({ t: 'buy', id: c.id }); net.send({ t: 'equip', id: c.id }); sfx('coins'); tally('buy_costume', { id: c.id }); } }); return; }
    const b = e.target.closest('.costume'); if (!b) return;
    sel = b.dataset.id; preview(sel); sfx('tap');
    const y = el.scrollTop; draw(); el.scrollTop = y;
  });
  draw(); document.body.append(el);
  S.modal = { el, refresh: () => { const y = el.scrollTop; draw(); el.scrollTop = y; preview(sel); }, editor: true, onClose: () => lineup.preview(me(), null) };
  document.body.classList.add('editing'); lineup.focus(me()); safeFor('editor');
}

/** The host picks which minigames can come up (round 5). Nothing ticked = every game. Remembered on this phone. */
const TAG_NAMES = { holiday: 'Holidays', action: 'Action', puzzle: 'Puzzle', social: 'Talk & vote', chance: 'Luck', coop: 'Team up' };
function openPool() {
  closeModal();
  const host = isHost(), el = h('div', 'modal pool');
  let pick = new Set(S.room.opts.pool?.length ? S.room.opts.pool : Object.keys(GAMES));
  const send = () => { const all = pick.size === Object.keys(GAMES).length; const v = all ? [] : [...pick]; net.send({ t: 'opt', key: 'pool', value: v }); try { localStorage.setItem('tumblefair.pool', JSON.stringify(v)); } catch {} };
  const draw = () => {
    const groups = { holiday: [] };
    for (const [id, g] of Object.entries(GAMES)) { const t = g.meta.season ? 'holiday' : g.meta.tags?.[0] || 'action'; (groups[t] ||= []).push([id, g.meta]); }
    if (!groups.holiday.length) delete groups.holiday;
    const season = S.room.season, kind = S.poolKind || '';
    if (kind) for (const t of Object.keys(groups)) { groups[t] = groups[t].filter(([id]) => hasKind(id, kind)); if (!groups[t].length) delete groups[t]; }
    el.innerHTML = `<div class="panel"><h2>Minigames <small>${pick.size} of ${Object.keys(GAMES).length}</small></h2>
      <div class="row pool-filter"><span class="note">Show:</span><button class="pill${kind ? '' : ' on'}" data-kind="">Every kind</button>${Object.entries(KINDS).map(([k, n]) => `<button class="pill${kind === k ? ' on' : ''}" data-kind="${k}">${esc(n)}</button>`).join('')}</div>
      ${host && kind ? `<div class="row"><button class="btn small" data-only-kind="${kind}">Tick only ${esc(KINDS[kind])}</button><button class="btn small" data-add-kind="${kind}">Tick all ${esc(KINDS[kind])} too</button></div>` : ''}
      <p class="note">${host ? 'Untick the games you do not want tonight. The vote only offers ticked games that fit the number of players.' : 'Only the host can change this.'}</p>
      ${host ? `<div class="row"><button class="btn small" data-all="1">All</button><button class="btn small" data-all="0">None</button>${Object.entries(TAG_NAMES).map(([t, n]) => `<button class="btn small" data-tag="${t}">Only ${n}</button>`).join('')}</div>` : ''}
      ${Object.entries(groups).map(([t, list]) => `<h3>${esc(TAG_NAMES[t] || t)}</h3>${t === 'holiday' ? `<p class="note">${season ? `On now: ${esc(seasonName(season))}.` : 'Off right now.'} Holiday games only come up while their holiday is on. Tick the holiday mode box in the lobby to play nothing else.</p>` : ''}<div class="pool-grid">${list.sort((a, b) => a[1].title.localeCompare(b[1].title)).map(([id, m]) => `<button class="pool-g${pick.has(id) ? ' on' : ''}${m.season && m.season !== season ? ' asleep' : ''}" data-id="${id}" ${host ? '' : 'disabled'}><img src="${ART}${m.card}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><b>${esc(m.title)}</b><small>${m.season && m.season !== season ? `${esc(seasonName(m.season))} only` : `${m.min === m.max ? m.min : `${m.min}–${m.max}`} players`}</small><i class="tick">${pick.has(id) ? '✓' : ''}</i>${freshTag(S.room?.fresh?.[id])}</button>`).join('')}</div>`).join('')}
      <button class="btn big primary" data-close="1">Done</button></div>`;
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || e.target === el) { if (host && !pick.size) { toast('Pick at least one game (or tap All).', 'bad'); return; } return closeModal(); }
    const kb = e.target.closest('[data-kind]');
    if (kb) { S.poolKind = kb.dataset.kind; const y = el.scrollTop; draw(); el.scrollTop = y; return; }
    if (!host) return;
    const a = e.target.closest('[data-all]'), t = e.target.closest('[data-tag]'), g = e.target.closest('.pool-g'), ok = e.target.closest('[data-only-kind]'), ak = e.target.closest('[data-add-kind]');
    if (ok) pick = new Set(Object.keys(GAMES).filter(id => hasKind(id, ok.dataset.onlyKind)));
    else if (ak) for (const id of Object.keys(GAMES)) { if (hasKind(id, ak.dataset.addKind)) pick.add(id); }
    else if (a) pick = new Set(a.dataset.all === '1' ? Object.keys(GAMES) : []);
    else if (t) pick = new Set(Object.keys(GAMES).filter(id => GAMES[id].meta.tags?.includes(t.dataset.tag)));
    else if (g) { if (pick.has(g.dataset.id)) pick.delete(g.dataset.id); else pick.add(g.dataset.id); }
    else return;
    if (pick.size) send();
    const y = el.scrollTop; draw(); el.scrollTop = y;
  });
  draw(); document.body.append(el); S.modal = { el, refresh: () => {} };
}

// ------------------------------------------------------------------ Find a game (round 7, owner 2026-10-22)
// "A public lobby system to help people find games." A host flips the lobby to Public; this list shows every public
// room — lobbies with a free seat first — and one tap joins. It asks the server again every three seconds while open.
function openFind() {
  closeModal();
  const el = h('div', 'modal find');
  let poll = 0;
  const modeName = { board: 'Board Game', marathon: 'Minigame Marathon', endless: 'Endless', custom: 'Custom', golf: 'Golf', story: 'Story Night' };
  function draw() {
    const list = S.pub;
    el.innerHTML = `<div class="panel"><div class="row head"><h2>Find a game</h2><span class="grow"></span><button class="btn small" data-x="1">Close</button></div>
      ${list == null ? '<p class="note">Looking…</p>' : !list.length ? `<p class="note">No public games right now. Host one and set it to <b>Public</b> — it shows up here for everyone.</p>` : `<ul class="pub-list">${list.map(r => {
        const full = r.players >= r.seats, playing = r.phase !== 'lobby';
        return `<li><span class="who"><b>${esc(r.host)}'s game</b><span>${esc(modeName[r.mode] || r.mode)}${playing ? ` · playing${r.rounds ? `, round ${r.round} of ${r.rounds}` : ''}` : ''}</span></span>
          <span class="seats">${r.players}/${r.seats}</span>
          <button class="btn${!full && !playing ? ' primary' : ''}" data-pub="${esc(r.code)}">${full ? 'Watch' : playing ? 'Join next game' : 'Join'}</button></li>`; }).join('')}</ul>`}
      <p class="note small">Games you join here can see your name and character.</p></div>`;
  }
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-x]')) { closeModal(); return; }
    const j = e.target.closest('[data-pub]'); if (!j) return;
    const code = cleanCode(j.dataset.pub); if (!code) return;
    if (S.me && !S.me.ready) { net.send({ t: 'profile', name: $('#name')?.value.trim() || S.me.name }); S.me.ready = true; }
    S.err = ''; S.asDisplay = false; closeModal(); net.join(code, false); tally('join_game', { via: 'public' });
  });
  draw(); document.body.append(el);
  S.pub = null; net.send({ t: 'rooms' }); poll = setInterval(() => net.send({ t: 'rooms' }), 3000);
  S.modal = { el, refresh: () => {}, drawFind: draw, onClose: () => clearInterval(poll) };
  tally('find_game');
}

// ------------------------------------------------------------------ Just watch (owner 2026-10-22)
// "Instead of 'this is a big screen' … just people choose to be spectators, with a popup to confirm explaining they can't
// participate." The same thing as the old big-screen join (a TV is simply someone watching), asked as a choice.
function openWatch() {
  closeModal();
  const code = cleanCode($('#code')?.value || q.get('code') || '');
  const el = h('div', 'modal watch');
  el.innerHTML = `<div class="panel"><h2>Spectate</h2>
    <h3>Host on this screen</h3>
    <p class="note">For a TV: this screen shows a big QR code, everyone joins on their phones, and the first to join sets up the game. This screen just watches.</p>
    <label class="check"><input type="checkbox" id="tv-guesthost" ${(() => { try { return localStorage.getItem('tumblefair.tvGuestHost') === '0' ? '' : 'checked'; } catch { return 'checked'; } })()}> The first player to join runs the game (untick if this screen has a controller or keyboard and you want to set it up here)</label>
    <div class="row"><button class="btn big primary" id="tv-local">📺 Host — invite only</button><button class="btn big" id="tv-public">📺 Host — public</button></div>
    <h3>Or watch a friend's game</h3>
    <p class="note">You'll see the board and every minigame, but <b>you won't play</b>. Want to play after all? Tap <b>Play instead</b> in the lobby.</p>
    <label class="field"><span>Room code</span><input id="watch-code" maxlength="${CODE_LENGTH}" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}"></label>
    <p class="err" id="watch-err"></p>
    <div class="row"><button class="btn" data-x="1">Cancel</button><button class="btn big primary" id="watch-go">Watch</button></div></div>`;
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-x]')) { closeModal(); return; }
    const tv = e.target.closest('#tv-local, #tv-public');
    if (tv) { const gh = !!el.querySelector('#tv-guesthost')?.checked; try { localStorage.setItem('tumblefair.tvGuestHost', gh ? '1' : '0'); } catch {} S.err = ''; S.asDisplay = true; S.tvSettings = false; closeModal(); net.create({ display: true, public: tv.id === 'tv-public', guestHost: gh }); tally('host_game', { device: deviceKind(), tv: true, public: tv.id === 'tv-public' }); return; }
    if (!e.target.closest('#watch-go')) return;
    const c = cleanCode(el.querySelector('#watch-code').value);
    if (!c) { el.querySelector('#watch-err').textContent = `The code is ${CODE_LENGTH} letters.`; return; }
    S.err = ''; S.asDisplay = true; closeModal(); net.join(c, true); tally('join_game', { via: 'code', display: true });
  });
  document.body.append(el); S.modal = { el, refresh: () => {} };
  if (!code) el.querySelector('#watch-code').focus();
}

// ------------------------------------------------------------------ the menu button (2026-10-22, a player's report)
// "There needs to be a reliable menu button to get back to the main menu, including this screen [a minigame] and the
// invite QR screen." One ☰ next to the ! on every screen except the title (which IS the main menu).
const menuBtn = h('button', 'menu-btn', '☰'); menuBtn.type = 'button'; menuBtn.dataset.tip = 'Menu'; menuBtn.setAttribute('aria-label', 'Menu'); menuBtn.hidden = true;
menuBtn.onclick = () => openMenu(); document.body.append(menuBtn);
function openMenu() {
  closeBigQr(); closeModal();
  const inRoom = !!S.room, playing = inRoom && S.phase && S.phase !== 'lobby';
  const el = h('div', 'modal menu-sheet');
  el.innerHTML = `<div class="panel"><h2>Menu</h2>
    <button class="btn big primary" data-m="close">Back to ${playing ? 'the game' : inRoom ? 'the lobby' : 'the fair'}</button>
    ${inRoom ? '<button class="btn big" data-m="qr">Invite people (QR code)</button>' : ''}
    <button class="btn big" data-m="mygames">My games</button>
    <button class="btn big" data-m="pass">🎟️ Fair Pass${S.me?.pass ? ` · Lv ${S.me.pass.level}` : ''}</button>
    <button class="btn big" data-m="news">✨ What's new</button>
    <button class="btn big" data-m="comfort">⚙️ Comfort (text, motion, practice)</button>
    <button class="btn big" data-m="fb">Report a bug or idea</button>
    ${account.known ? `<button class="btn big" data-m="signout">Sign out (${esc(account.known.username || account.known.name || 'account')})</button>` : '<button class="btn big" data-m="signin">Sign in (optional)</button>'}
    ${playing && isHost() ? `<button class="btn big" data-m="end">${S.room?.match?.solo ? 'Stop practising — back to the lobby' : 'End the match — everyone back to the lobby'}</button>` : ''}
    <button class="btn big danger" data-m="home">${inRoom ? 'Leave to the main menu' : 'Main menu'}</button>
    ${inRoom && net.status === 'online' ? `<p class="menu-net"><i class="netq ${netq.className.split(' ')[1] || 'good'}"></i>Connection: ${netText()} round trip</p>` : ''}</div>`;
  el.addEventListener('click', e => {
    if (e.target === el) { closeModal(); return; }
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    sfx('tap');
    if (m === 'close') closeModal();
    else if (m === 'qr') { closeModal(); showBigQr(); }
    else if (m === 'fb') { closeModal(); fb.open({ kind: 'idea' }); }
    else if (m === 'mygames') { closeModal(); myGames.open(); }
    else if (m === 'pass') { closeModal(); pass.open(); }
    else if (m === 'news') { closeModal(); news.open(); }
    else if (m === 'comfort') { closeModal(); comfort.open(); }
    else if (m === 'signin') { closeModal(); openSignIn(ACCT); }
    else if (m === 'signout') { closeModal(); account.signOut(); }
    else if (m === 'end') {                      // report #52: the host ends the match (a solo practice most often) for everyone
      const b = e.target.closest('[data-m]');
      if (!S.room?.match?.solo && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to end the match for everyone'; return; }
      closeModal(); tally('menu_end', { phase: S.phase || '' }); net.send({ t: 'end' });
    }
    else if (m === 'home') {
      const b = e.target.closest('[data-m]');
      if (inRoom && playing && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to leave this game'; return; }
      closeModal(); tally('menu_leave', { phase: S.phase || 'title' });
      if (inRoom) net.leave(); else { S.inviting = false; q.delete('code'); history.replaceState(null, '', location.pathname); showTitle(); }
    }
  });
  document.body.append(el); S.modal = { el, refresh: () => {} };
}
function drawMenuBtn() { menuBtn.hidden = !(S.room || S.inviting); chat.show(!!S.room); }

// ------------------------------------------------------------------ chat (report #34, 2026-11-06)
const chat = createChat({ net, members, me: () => S.room?.you, faceSrc: m => (m?.look ? portrait(m) : null), seatOf, sfx: n => sfx(n),
  openSheet: (el, onClose) => { closeBigQr(); closeModal(); document.body.append(el); S.modal = { el, onClose, refresh: () => {} }; setTimeout(() => { if (!isTouch()) el.querySelector('.chat-input')?.focus(); }, 0); },
  closeSheet: () => closeModal() });
net.on('chat', m => { chat.onChat(m); lineup.play(m.pid, 'wave', 1200); });
net.on('chatlog', m => chat.onLog(m));
window.tumblefairChat = chat;                                       // specs

// ------------------------------------------------------------------ the big QR code (owner 2026-10-22)
// "Add a QR code button to join from. Useful with a TV and several people on phones." A full-screen code anyone in the
// room can read from the sofa — in the lobby, and mid-match too (a late joiner watches, then gets a seat at the next
// minigame). The corner button shows on the big screen and on a computer the whole time (a phone uses the lobby's own Big QR button).
const qrBtn = h('button', 'qr-btn', 'QR'); qrBtn.type = 'button'; qrBtn.dataset.tip = 'Show a QR code to join this game'; qrBtn.setAttribute('aria-label', 'Show a QR code to join this game'); qrBtn.hidden = true;
qrBtn.onclick = () => showBigQr(); document.body.append(qrBtn);
let bigQr = null;
function showBigQr() {
  if (!S.room?.code) return;
  bigQr?.remove();
  const code = S.room.code, el = h('div', 'qr-big', `<div class="qr-card"><div class="qr-pic"></div><p class="qr-say">Scan to join</p>
    <p class="qr-code">${esc(code)}</p><p class="qr-at">or open <b>${esc(location.host)}</b> and type the code</p><button class="btn big qr-x" type="button">Close</button></div>`);
  el.addEventListener('click', () => closeBigQr());
  document.body.append(el); bigQr = el;
  qrSvg(joinUrl(code)).then(svg => { const e = el.querySelector('.qr-pic'); if (e) e.innerHTML = svg; }).catch(() => { const e = el.querySelector('.qr-pic'); if (e) e.textContent = 'The QR code could not be drawn — use the code below.'; });
}
function closeBigQr() { bigQr?.remove(); bigQr = null; }
addEventListener('keydown', e => { if (e.key === 'Escape' && bigQr) closeBigQr(); });
// a controller walks every menu (report #14): A presses, B closes the top sheet; an arena minigame keeps the pad to itself
createPadNav({ busy: () => !!controls.shown, back: () => {
  if (bigQr) return closeBigQr();
  const top = [...document.querySelectorAll('.modal')].pop();
  const x = top?.querySelector('[data-close], [data-x], [data-m="close"], .fb-cancel, .x-close, .gdlg-cancel');
  if (x) return x.click();
  if (top && S.modal?.el === top) return closeModal();
} });
function drawQrBtn() {
  const inRoom = !!S.room?.code && net.status === 'online';
  qrBtn.hidden = !(inRoom && (mine()?.display || !isTouch()));      // a phone's lobby has its own Big QR button (round 8: the corner holds ☰ and ! now)
  if (!S.room && bigQr) closeBigQr();
}
window.tumblefairQr = { show: () => showBigQr(), close: () => closeBigQr(), get open() { return !!bigQr; }, get button() { return !qrBtn.hidden; } };      // specs

// ------------------------------------------------------------------ the frame loop
let lastT = performance.now(), lastCount = -1, netAt = 0, qrAt = 0;
// The connection readout (round 4): the round trip to the server and how uneven it is, in the corner during a match,
// so "it lags" can be told apart from "this phone's line is bad". Green under 80 ms, amber under 160, red above.
// Round 12 (owner's phone screenshots): the "● 33 ms" pill sat ON the rightmost player card of every game's score bar.
// It is now only a coloured dot on the ☰ button's corner (green / amber / red, so a bad line still shows at a glance);
// the numbers are inside the ☰ menu (netText()).
const netq = h('i', 'netq'); netq.setAttribute('aria-hidden', 'true'); menuBtn.append(netq);
function netText() {
  const j = S.play?.net?.().jitter ?? 0;
  return `${net.ping} ms${j > 25 ? ` ±${Math.round(j)}` : ''}`;
}
function drawNet(t) {
  if (t - netAt < 1000) return; netAt = t;
  const on = !!S.room && S.phase && S.phase !== 'lobby' && net.status === 'online';
  netq.hidden = !on; if (!on) return;
  const j = S.play?.net?.().jitter ?? 0, ms = net.ping + Math.round(j), q = ms < 80 ? 'good' : ms < 160 ? 'ok' : 'bad';
  netq.className = 'netq ' + q; netq.textContent = '';
  menuBtn.dataset.tip = `Menu · connection ${netText()}`;
}
function frame(t) {
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  lineup.frame(dt); S.board?.frame(dt); S.play?.frame(dt); learn.frame(dt);
  stage.render(dt);
  drawNet(t);
  if (t - qrAt > 500) { qrAt = t; drawQrBtn(); drawMenuBtn(); }
  const c = left(); if (c !== lastCount) { lastCount = c; for (const e of document.querySelectorAll('.count')) e.textContent = c; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
$('#boot').remove();
// iOS ignores user-scalable=no: stop pinch and double-tap zoom ourselves (same as Thousandvale's phone layout)
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => e.preventDefault());
let lastTouch = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouch < 320 && !e.target.closest('input, textarea')) e.preventDefault(); lastTouch = n; }, { passive: false });
