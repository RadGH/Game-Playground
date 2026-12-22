// Crownmarch — playing together (R4): the lobby (your name and role, your games to carry on, a game by its code, the open
// games, a new game with its settings), the Players window in play (the code, the invite link and its QR code, who is in
// and how they are, a chat line and a mark on everyone's map; helping each other: hiring a hero and his pay, food, trade
// points, letting a friend command your people; the host's tools: pause, save now, public or not, the caretaker, the
// difficulty, bot players, sending someone out, ending the game), the connection pill and the room's messages.
// Solo play is untouched: none of this runs until you choose Play together (or open an invite link).
//
//   const T = createTogether(app, { screens, windows, toast, ask, title, startOnline, rules })
//   T.lobby()   T.joinCode(code)   T.open(tab)   T.update(dt)   T.active   T.room   T.net
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { qrSvg, accountButton } from '../../../../shared/rgs-signin.js';
import { account } from '../../../../shared/rgs-account.js';
import { createNet, rememberGame, rememberedGames } from './net.js';
import { createNetLink } from './net-link.js';
import { cleanCode, ROLES, SEAT_TEAMS, ALLY_MARKS, MINE_MARK } from '../net/protocol.js';
import { PACE_TEXT } from './session-ui.js';

const PREF_KEY = 'crownmarch.together';
const prefs = (() => { try { return { name: '', role: 'both', ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { return { name: '', role: 'both' }; } })();
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* private window */ } };
export const ROLE_TEXT = {
  both: ['Empire and hero', 'Your own town and your own hero (one of seven classes), side by side.'],
  empire: ['Empire', 'A town, its people and its army, no hero. Hire a friend\'s hero with part of your gold.'],
  hero: ['Hero', 'A hero alone, no town (one of seven classes), who levels up on the March. Empires can hire you; you get trade points to give or keep.'],
};
const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 5400 ? `${fmt(Math.round(s / 60))} minutes ago` : s < 129600 ? `${fmt(Math.round(s / 3600))} hours ago` : `${fmt(Math.round(s / 86400))} days ago`; };
const played = s => (s < 3600 ? `${fmt(Math.max(1, Math.round(s / 60)))} min played` : `${fmt(Math.round(s / 360) / 10)} h played`);
const inviteLink = code => `${location.origin}${location.pathname}?join=${code}`;
/** R10: what the helper does (server: js/sim/bot.js careThink) and what "waits" means, in a line. */
const CARE_LINE = {
  bot: 'After a minute away a helper keeps the town going: fed and content, repaired, lost buildings laid again, defended, and workers and soldiers trained back to the number you left. It starts no age or research and keeps half your store.',
  idle: 'Their town stands still until they come back: nobody works it (the war bands still come).',
};

export function createTogether(app, { screens, windows, toast, ask, title, startOnline, rules }) {
  let acctEl = null, net = null, link = null, room = null, status = '', busy = false, games = null, mine = null, qrFor = null, qrHtml = '', lastRoomCode = null;
  const chat = [];
  let coopSig = '';
  /** The town numbers came in: the Help window redraws when its numbers changed (a hire, the pay, gifts, food). */
  function onEmp(e) {
    const sig = JSON.stringify([e?.coop, Math.floor((e?.food || 0) / 100)]);
    if (sig !== coopSig) { coopSig = sig; const w = windows.find('players'); if (w && w.tab === 'help') w.render(); }
  }
  const T = { get active() { return !!room && app.online; }, get room() { return room; }, get net() { return net; }, get link() { return link; }, lobby, joinCode, open, update, leave, onEmp };
  const DIFF = rules.difficulty.levels.map(l => l.name);

  // ------------------------------------------------------------------ the line
  async function ticket() { try { const u = await Promise.race([account.user(), new Promise(r => setTimeout(() => r(null), 1200))]); return u ? await account.ticket('crownmarch') : null; } catch { return null; } }
  function line() {
    if (net) return net;
    net = createNet({ getTicket: ticket });
    net.on('state', () => { if (app.mode === 'lobby') draw(); pill(); });
    net.on('open', () => { if (app.mode === 'lobby') { net.send({ t: 'games' }); net.send({ t: 'mine', codes: rememberedGames().map(g => g.code) }); } });
    net.on('games', m => { games = m.list; if (app.mode === 'lobby') draw(); });
    net.on('mine', m => { mine = m.list; if (app.mode === 'lobby') draw(); });
    net.on('err', m => {
      busy = false;
      if (m.code === 'version') { status = m.msg; if (app.mode === 'lobby') draw(); else ended('This page is out of date', 'The game was updated: reload the page to carry on playing together.', true); return; }
      if (app.mode === 'lobby' || app.mode === 'title' || app.mode === 'boot') { status = m.msg || 'Refused.'; lobby(); }
      else toast(m.msg || 'Refused.', 'bad', 4200);
    });
    net.on('room', m => {
      const first = !room || room.code !== m.code;
      const was = room; room = m;
      rememberGame(m.code, m.name);
      if (first) enter(m);
      else if (was && was.host !== m.host && m.host === m.you) toast('You are the host now: the host\'s tools are in Players.', 'good', 5000);
      for (const s of m.seats) { const o = was?.seats.find(x => x.seat === s.seat); if (was && s.seat !== m.you && !s.bot && s.online && !o?.online) toast(`${s.name} is here.`, 'good', 3000); if (was && s.seat !== m.you && !s.bot && o?.online && !s.online) toast(`${s.name} has left: their town carries on${m.care === 'bot' ? ', looked after' : ''}.`, 'info', 3500); }
      windows.find('players')?.render();
      pill();
    });
    net.on('full', m => {
      // back in (a new page, a dropped line, a server restart): the towns as they stand now
      const ids = new Set(m.ev.filter(e => e.t === 'b+').map(e => e.b.id));
      for (const b of [...app.town.buildings.values()]) if (!ids.has(b.id)) app.tv.event({ t: 'b-', id: b.id });
    });
    net.on('chat', m => { chat.push(m); if (chat.length > 40) chat.shift(); windows.find('players')?.render(); if (m.seat !== room?.you) toast(`${m.name}: ${m.text}`, 'info', 5000, 'chat' + m.seat); });
    net.on('mark', m => { app.minimap?.ping(m.x, m.z, m.seat === room?.you ? MINE_MARK : ALLY_MARKS[m.seat % ALLY_MARKS.length]); if (m.seat !== room?.you) toast(`${m.name} marked the map.`, 'info', 2500, 'mark'); });
    net.on('say', m => toast(m.text, 'info', 4000));
    net.on('saved', () => toast('The game is saved.', 'good', 2500));
    net.on('kicked', () => { room = null; ended('The host sent you out of this game', 'You can play another game, or alone.'); });
    net.on('ended', m => { room = null; if (m.why === 'crash') return; ended('The host ended this game', 'Thanks for playing together. The world is closed now.'); });
    // R10: back after a minute or more away: what happened meanwhile (after the world has come in)
    net.on('away', m => setTimeout(() => { if (app.mode === 'play') app.session?.away(m); }, 900));
    net.on('restart', () => { toast('The server is restarting: you will be back in a moment, where you were.', 'info', 6000); });
    net.on('rtt', () => pill());
    net.on('close', () => pill());
    return net;
  }

  // ------------------------------------------------------------------ the lobby screen
  function lobby() {
    if (app.mode === 'play' && app.online) return;
    app.setMode('lobby');
    line().connect().then(() => { net.send({ t: 'games' }); net.send({ t: 'mine', codes: rememberedGames().map(g => g.code) }); }).catch(() => { status = 'The game server cannot be reached right now. Solo play works as always.'; draw(); });
    draw();
  }
  function draw() {
    if (app.mode !== 'lobby') return;
    const st = net?.state || 'closed', ok = st === 'open' && !busy;
    const keep = screens.querySelector('[data-tg-f=code]')?.value || '';
    const roleBtns = ROLES.map(r => `<button type="button" class="cm-btn cm-small${prefs.role === r ? ' cm-on' : ''}" data-tg="role" data-v="${r}" aria-pressed="${prefs.role === r}">${esc(ROLE_TEXT[r][0])}</button>`).join('');
    const cardOf = (g, act, label) => `<li class="cm-tg-game"><div class="cm-tg-gtop"><b>${esc(g.name)}</b><span class="cm-tg-code">${esc(g.code)}</span></div>
      <p class="cm-dim">${g.you ? `You: ${esc(g.you.name)} · ${esc(ROLE_TEXT[g.you.role]?.[0] || '')} · ` : ''}${fmt(g.players)} here now · ${fmt(g.seats)} ${g.seats === 1 ? 'seat' : 'seats'}${g.bots ? ` (${fmt(g.bots)} ${g.bots === 1 ? 'bot' : 'bots'})` : ''}</p>
      <p class="cm-dim">Day ${fmt(g.day || 1)} · ${g.age ? `age ${fmt(g.age)} · ` : ''}${played(g.time || 0)} · last played ${esc(ago(g.lastActive))}${g.pace && g.pace !== 'map' ? ` · ${esc(PACE_TEXT[g.pace]?.[0].toLowerCase() || '')}` : ''}${g.won ? ' · the Iron Regent has fallen' : ''}${!g.players ? ' · waiting for its players (its clock is stopped)' : ''}</p>
      ${g.names?.length ? `<p class="cm-dim">${esc(g.names.join(', '))}</p>` : ''}
      <button type="button" class="cm-btn${act === 'resume' ? ' cm-primary' : ''}" data-tg="${act}" data-code="${esc(g.code)}"${ok ? '' : ' disabled'}>${esc(label)}</button></li>`;
    screens.innerHTML = `<section class="cm-screen cm-lobby" aria-label="Play together">
      <header class="cm-lobby-head"><button type="button" class="cm-btn" data-tg="back">‹ Back</button><h2>Play together</h2><span class="cm-lobby-acct" data-tg-f="acct"></span></header>
      <div class="cm-lobby-body">
        <section class="cm-lobby-card cm-lobby-you">
          <h3>You</h3>
          <label class="cm-field"><span>Your name</span><input type="text" maxlength="20" autocomplete="nickname" spellcheck="false" data-tg-f="name" value="${esc(prefs.name)}" placeholder="A name the others see"></label>
          <div class="cm-field"><span>Play as</span><div class="cm-seg">${roleBtns}</div><small class="cm-dim">${esc(ROLE_TEXT[prefs.role][1])}</small></div>
          ${prefs.role !== 'empire' ? `<div class="cm-field"><span>Your hero (a new seat)</span><button type="button" class="cm-btn cm-small" data-tg="hero">${esc(heroPickText())}</button></div>` : ''}
          <p class="cm-net-line cm-net-${st}"><i aria-hidden="true"></i>${st === 'open' ? `Connected${net?.rtt != null ? ` · ${fmt(net.rtt)} ms` : ''}${net?.account ? ` · signed in as ${esc(net.account)}` : ''}` : st === 'connecting' ? 'Connecting to the game server…' : 'Not connected'}</p>
          ${status ? `<p class="cm-lobby-status" role="status">${esc(status)}</p>` : ''}
        </section>
        <section class="cm-lobby-card">
          <h3>Your games</h3>
          ${mine?.length ? `<ul class="cm-tg-list">${mine.map(g => cardOf(g, 'resume', 'Carry on')).join('')}</ul>` : `<p class="cm-dim">${mine ? 'Games you play show up here, to carry on later from this device — or from any device when you are signed in.' : 'Looking for your games…'}</p>`}
        </section>
        <section class="cm-lobby-card">
          <h3>Join a game</h3>
          <div class="cm-tg-join"><input type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Game code" data-tg-f="code" value="${esc(keep)}"><button type="button" class="cm-btn cm-primary" data-tg="join"${ok ? '' : ' disabled'}>Join</button></div>
          <h4>Open games</h4>
          ${games?.length ? `<ul class="cm-tg-list">${games.filter(g => !mine?.some(x => x.code === g.code)).map(g => cardOf(g, 'pick', 'Join')).join('') || '<li class="cm-dim">You are in every open game already (Your games).</li>'}</ul>` : `<p class="cm-dim">${games ? 'No open games right now: start one, or ask a friend for their code.' : 'Looking for open games…'}</p>`}
        </section>
        <section class="cm-lobby-card">
          <h3>Start a new game</h3>
          <p class="cm-dim">You host: friends join with its code, the link or the QR code — any number of them, now or later. The world is kept on the server: carry on any time.</p>
          <button type="button" class="cm-btn cm-primary cm-big" data-tg="new"${ok ? '' : ' disabled'}><b>New game</b><small>Name, open or private, bot players</small></button>
        </section>
      </div></section>`;
    // (one account button, kept across redraws: signing in counts from the next connection — Carry on finds your seats then)
    try { acctEl ||= accountButton({ game: 'crownmarch', gameName: 'Crownmarch' }); screens.querySelector('[data-tg-f=acct]').append(acctEl); } catch { /* accounts are optional */ }
    if (!screens.querySelector('.cm-lobby :focus')) screens.querySelector('[data-tg=resume]:not([disabled]), [data-tg=new]:not([disabled]), [data-tg=back]')?.focus({ preventScroll: true });
  }
  function newGameWin() {
    const o = { name: prefs.gameName || (prefs.name ? `${prefs.name}’s March` : 'My March'), public: true, bots: 0, botRole: 'both', care: 'bot', pace: 'map', difficulty: 2 };
    windows.open({ id: 'newgame', title: 'New game', size: 'narrow', cls: 'cm-tgwin', render(body) {
      const seg = (k, opts) => `<div class="cm-seg">${opts.map(([v, t]) => `<button type="button" class="cm-btn cm-small${o[k] === v ? ' cm-on' : ''}" data-ng="${k}" data-v="${v}" aria-pressed="${o[k] === v}">${esc(t)}</button>`).join('')}</div>`;
      body.innerHTML = `<div class="cm-set">
        <label class="cm-field"><span>Name of the game</span><input type="text" maxlength="24" data-ng-f="name" value="${esc(o.name)}"></label>
        <div class="cm-field"><span>Who can join</span>${seg('public', [[true, 'Anyone (in Open games)'], [false, 'Only with the code']])}</div>
        <div class="cm-field"><span>Bot players</span><div class="cm-step"><button type="button" class="cm-btn" data-ng="bots" data-v="-1" aria-label="Fewer bots">−</button><output>${fmt(o.bots)}</output><button type="button" class="cm-btn" data-ng="bots" data-v="1" aria-label="More bots">+</button></div>
          <small class="cm-dim">${o.bots ? 'Bots build their own towns and fight beside you. A friend who joins later may take a bot\'s seat.' : 'No bots: only people play. The host can add bots later.'}</small>
          ${o.bots ? seg('botRole', ROLES.map(r => [r, ROLE_TEXT[r][0]])) : ''}</div>
        <div class="cm-field"><span>When a player leaves</span>${seg('care', [['bot', 'A helper keeps it going'], ['idle', 'The town waits']])}<small class="cm-dim">${o.care === 'bot' ? CARE_LINE.bot : CARE_LINE.idle}</small></div>
        <div class="cm-field"><span>Pace</span>${app.session.paceChoice(o.pace, 'ng')}${app.session.paceTable(o.pace, 1 + o.bots, o.difficulty)}</div>
        <div class="cm-field"><span>Difficulty (your vote)</span>${(() => { const L = app.keepUI?.levelText(o.difficulty); return `<button type="button" class="cm-btn cm-dk-pick" data-ng="diff"><b>${esc(L?.name || DIFF[o.difficulty])}</b><small>${esc(L?.line || '')}</small><i>Change</i></button>`; })()}<small class="cm-dim">Friends who join in the game's first minute vote too: the average, rounded down.</small></div>
        <button type="button" class="cm-btn cm-primary cm-big" data-ng="go"><b>Start the game</b><small>As ${esc(ROLE_TEXT[prefs.role][0].toLowerCase())}</small></button>
      </div>`;
      body.oninput = e => { const f = e.target.dataset.ngF; if (f === 'name') o.name = e.target.value; if (f === 'difficulty') o.difficulty = +e.target.value; };
      body.onchange = body.oninput;
      body.onclick = e => {
        const b = e.target.closest('[data-ng]'); if (!b) return;
        const k = b.dataset.ng, v = b.dataset.v;
        if (k === 'go') { prefs.gameName = o.name; savePrefs(); windows.closeAll(); start({ t: 'create', name: o.name, public: o.public, bots: o.bots, botRole: o.botRole, care: o.care, pace: o.pace, difficulty: o.difficulty }); return; }
        if (k === 'diff') { const ng = windows.find('newgame'); if (ng) ng.el.style.visibility = 'hidden'; app.keepUI?.difficulty({ current: o.difficulty, mode: 'host' }).then(lv => { if (ng) ng.el.style.visibility = ''; if (lv != null) o.difficulty = lv; windows.find('newgame')?.render(); setTimeout(() => document.querySelector('[data-ng=diff]')?.focus({ preventScroll: true }), 30); }); return; }
        if (k === 'bots') o.bots = Math.max(0, Math.min(15, o.bots + +v));
        else o[k] = v === 'true' ? true : v === 'false' ? false : v;
        windows.find('newgame').render();
      };
    } });
  }
  /** R6: the hero a new seat gets (chosen in the hero chooser, kept on this device). */
  function heroPick() { try { const s = JSON.parse(localStorage.getItem('crownmarch.hero') || 'null'); if (s?.cls) return s; } catch { /* private */ } return { cls: 'warrior', type: 'freelancer' }; }
  function heroPickText() { const p = heroPick(), H = app.heroes; return H ? `${H.classes[p.cls]?.name || 'Warrior'} · ${H.types[p.type]?.name || 'Freelancer'} — change` : 'Choose'; }
  function readYou() { const n = screens.querySelector('[data-tg-f=name]'); if (n) { prefs.name = n.value.trim().slice(0, 20); savePrefs(); } }
  async function start(msg) {
    readYou();
    busy = true; status = msg.t === 'create' ? 'Starting the game…' : `Joining ${msg.code}…`; draw();
    try { await line().connect(); } catch { busy = false; status = 'The game server cannot be reached right now.'; draw(); return; }
    const hp0 = heroPick();
    net.joinAs = { pname: prefs.name || undefined, role: prefs.role, cls: hp0.cls, way: hp0.type };
    net.send({ ...msg, pname: prefs.name || undefined, role: prefs.role, cls: hp0.cls, way: hp0.type });
  }
  function joinCode(code, take = null) { const c = cleanCode(code); if (!c) { status = 'A game code is four letters.'; lobby(); return; } if (app.mode !== 'lobby') lobby(); start({ t: 'join', code: c, ...(take != null ? { take } : {}) }); }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tg]'); if (!b || b.disabled) return;
    const k = b.dataset.tg;
    if (k === 'back') { net?.close(); net = null; title(); }
    else if (k === 'role') { readYou(); prefs.role = b.dataset.v; savePrefs(); draw(); }
    else if (k === 'hero') { readYou(); app.heroUI?.choose({ heading: 'Your hero in games together' }).then(() => draw()); }
    else if (k === 'new') { readYou(); newGameWin(); }
    else if (k === 'join') joinCode(screens.querySelector('[data-tg-f=code]')?.value || '');
    else if (k === 'resume' || k === 'pick') joinCode(b.dataset.code);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('[data-tg-f=code]')) joinCode(e.target.value); });

  // ------------------------------------------------------------------ in the game
  function enter(m) {
    busy = false; status = '';
    // a page that played solo first starts afresh (its own town would mix with the room's)
    if (app.played && !app.online) { location.href = `${location.pathname}?join=${m.code}`; return; }
    if (!link || lastRoomCode !== m.code) {
      link?.terminate();
      link = createNetLink(net, app.M.grid);
      app.units.useLink(link, { stepMs: 100 });
      lastRoomCode = m.code;
    }
    app.online = T;
    app.seat = m.you;
    app.blips = () => link?.blips || [];
    startOnline(m);
    history.replaceState(null, '', `${location.pathname}?join=${m.code}`);
  }
  function leave() {
    net?.close(); net = null; room = null; app.online = null;
    location.href = location.pathname;         // the solo world is the page's own: a fresh page
  }
  /** Where your camera looks: the room sends you the units round it (and all of yours). */
  let viewT = 0, sentView = null;
  function update(dt) {
    if (!T.active || net?.state !== 'open') return;
    viewT += dt;
    if (viewT < 0.25) return;
    viewT = 0;
    const c = app.cam, r = Math.round(Math.min(420, Math.max(60, c.dist * (innerWidth < innerHeight ? 2.6 : 2.2) + 30)));
    if (!sentView || Math.hypot(c.x - sentView.x, c.z - sentView.z) > 6 || Math.abs(r - sentView.r) > 8) { sentView = { x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10, r }; net.send({ t: 'view', ...sentView }); }
  }
  /** The connection pill in play: the ping, or "Reconnecting". */
  function pill() {
    for (const el of document.querySelectorAll('.cm-net-pill')) pill1(el);
  }
  function pill1(el) {
    el.hidden = !T.active;
    if (!T.active) return;
    const st = net?.state;
    const here = room ? room.seats.filter(s => s.online && !s.bot).length : 0;
    const tool = el.classList.contains('cm-net-tool');
    el.className = `cm-btn cm-net-pill${tool ? ' cm-net-tool cm-tool' : ''} cm-net-${st}${room?.paused ? ' cm-paused' : ''}`;
    el.innerHTML = `<i aria-hidden="true"></i><span>${st === 'open' ? `${fmt(here)} here${net.rtt != null ? ` · ${fmt(net.rtt)} ms` : ''}` : 'Reconnecting…'}</span>${room?.paused ? '<b>Paused</b>' : ''}`;
    el.setAttribute('aria-label', `Players: ${here} here${room?.paused ? ', the game is paused' : ''}`);
  }
  function ended(head, text, reload = false) {
    windows.closeAll();
    app.setMode('end');
    document.querySelector('#hud').hidden = true;
    screens.innerHTML = `<section class="cm-screen cm-lobby cm-tg-ended"><div class="cm-lobby-body"><section class="cm-lobby-card"><h3>${esc(head)}</h3><p>${esc(text)}</p>
      <button type="button" class="cm-btn cm-primary" data-tg-end="${reload ? 'reload' : 'title'}">${reload ? 'Reload the page' : 'Back to the title'}</button></section></div></section>`;
    screens.querySelector('[data-tg-end]').onclick = ev => { if (ev.target.dataset.tgEnd === 'reload') location.reload(); else { location.href = location.pathname; } };
    screens.querySelector('[data-tg-end]').focus();
  }

  // ------------------------------------------------------------------ the Players window
  function open(tab = 'players') {
    if (!T.active) return;
    windows.open({ id: 'players', title: room?.name || 'Players', size: 'wide', cls: 'cm-tgwin', tab,
      tabs: () => [{ id: 'players', label: 'Players' }, { id: 'help', label: 'Help each other' }, ...(room?.host === room?.you ? [{ id: 'host', label: 'Host' }] : [])],
      render(body, t) {
        if (!room) { body.innerHTML = '<p class="cm-dim">Not in a game.</p>'; return; }
        body.innerHTML = t === 'help' ? helpTab() : t === 'host' ? hostTab() : playersTab();
        if (t === 'players') { const q = body.querySelector('[data-tg-f=qr]'); const lnk = inviteLink(room.code); if (qrFor === lnk) q.innerHTML = qrHtml; else qrSvg(lnk).then(svg => { qrFor = lnk; qrHtml = svg; const el = body.querySelector('[data-tg-f=qr]'); if (el) el.innerHTML = svg; }).catch(() => { const el = body.querySelector('[data-tg-f=qr]'); if (el) el.textContent = 'The QR code could not be made: share the code or the link.'; }); }
      } });
  }
  const you = () => room?.seats.find(s => s.seat === room.you);
  const seatChip = s => `<i class="cm-tg-sw" style="background:${s.seat === room.you ? MINE_MARK : ALLY_MARKS[s.seat % ALLY_MARKS.length]}" aria-hidden="true"></i>`;
  function playersTab() {
    const lnk = inviteLink(room.code);
    const rows = room.seats.map(s => {
      const state = s.bot ? 'Bot player' : s.kicked ? 'Sent out' : s.online ? 'Here' : s.care ? 'Away · looked after' : 'Away';
      return `<li class="cm-tg-seat${s.online ? ' cm-on' : ''}">${seatChip(s)}<div><b>${esc(s.name)}${s.seat === room.you ? ' (you)' : ''}${s.seat === room.host ? ' · host' : ''}</b><small>${esc(ROLE_TEXT[s.role]?.[0] || s.role)} · ${esc(state)}</small></div></li>`;
    }).join('');
    return `<div class="cm-tg">
      <section class="cm-tg-sec cm-tg-invite"><h3>Invite <span class="cm-tg-code cm-tg-bigcode">${esc(room.code)}</span></h3>
        <div class="cm-tg-inv"><div class="cm-tg-qr" data-tg-f="qr" aria-label="QR code of the invite link"></div>
        <div class="cm-tg-invtext"><p>Friends join with the code <b>${esc(room.code)}</b> (Play together → Join a game), by scanning the QR code, or with the link:</p>
        <p class="cm-tg-link">${esc(lnk)}</p><div class="cm-seg"><button type="button" class="cm-btn cm-small" data-tp="copy">Copy the link</button><button type="button" class="cm-btn cm-small" data-tp="bigqr">Show the QR code big</button></div>
        <p class="cm-dim">${room.public ? 'This game is in Open games: anyone can join.' : 'Only people with the code can join.'} No limit on players.</p></div></div></section>
      <section class="cm-tg-sec"><h3>Players <span class="cm-dim">${fmt(room.seats.filter(s => s.online && !s.bot).length)} here · ${fmt(room.seats.length)} seats</span></h3><ul class="cm-tg-seats">${rows}</ul>
        <p class="cm-dim">A player who leaves keeps their seat: they come back to the same town, army and hero (from another device too, when signed in).</p></section>
      <section class="cm-tg-sec"><h3>Talk</h3><ol class="cm-tg-chat" aria-live="polite">${chat.slice(-12).map(c => `<li><b>${esc(c.name)}:</b> ${esc(c.text)}</li>`).join('') || '<li class="cm-dim">Nothing said yet.</li>'}</ol>
        <div class="cm-tg-say"><input type="text" maxlength="140" placeholder="Say something to everyone" aria-label="Say something" data-tg-f="chat"><button type="button" class="cm-btn cm-small" data-tp="say">Say</button><button type="button" class="cm-btn cm-small" data-tp="mark">Mark where I look</button></div></section>
      <div class="cm-seg"><button type="button" class="cm-btn" data-tp="leave">Leave the game</button></div>
    </div>`;
  }
  function helpTab() {
    const me = you(), e = app.empire || {}, co = e.coop || {};
    const others = room.seats.filter(s => s.seat !== room.you && !s.kicked);
    const heroes = others.filter(s => s.role !== 'empire'), empires = others.filter(s => s.role !== 'hero');
    const isEmpire = me && me.role !== 'hero';
    const pick = (k, list) => list.length ? `<select data-tg-f="${k}">${list.map(s => `<option value="${s.seat}">${esc(s.name)}</option>`).join('')}</select>` : '<span class="cm-dim">nobody yet</span>';
    const hire = co.hire;
    const hireHtml = !isEmpire ? '<p class="cm-dim">Only an empire hires a hero.</p>'
      : hire ? `<p>You pay <b>${esc(room.seats.find(s => s.seat === hire.hero)?.name || 'your hero')}</b> <b>${fmt(hire.pay)}%</b> of your gold income.</p>
          <div class="cm-tp-row"><span class="cm-tp-lab">Pay<small>Every 50 s they get experience and, from 25%, trade points. Next pay in ${fmt(Math.max(0, 10 - (hire.ticks || 0)) * 5)} s: ${fmt(hire.xp || 0)} experience, ${fmt(hire.tp || 0)} trade points banked.</small></span>
          <div class="cm-step"><button type="button" class="cm-btn" data-tp="pay" data-v="-1" aria-label="Pay less">−</button><output>${fmt(hire.pay)}%</output><button type="button" class="cm-btn" data-tp="pay" data-v="1" aria-label="Pay more">+</button></div></div>
          <button type="button" class="cm-btn cm-small" data-tp="fire">Let them go</button>`
        : `<p class="cm-dim">A hero you hire gets a share of your gold income every 50 s as experience (and trade points from 25%). Pay starts at 5%.</p><div class="cm-tg-give">${pick('hireWho', heroes)}<button type="button" class="cm-btn cm-small" data-tp="hire"${heroes.length ? '' : ' disabled'}>Hire</button></div>`;
    const paidBy = (co.paidBy || []).map(p => `${esc(room.seats.find(s => s.seat === p.seat)?.name || '?')} (${fmt(p.pay)}%)`).join(', ');
    const amounts = [500, 2000, 10000];
    return `<div class="cm-tg">
      <section class="cm-tg-sec"><h3>Hire a hero</h3>${done.hire ? `<p class="cm-good" role="status">${esc(done.hire)}</p>` : ''}${hireHtml}${paidBy ? `<p class="cm-good">Paying your hero: ${paidBy}.</p>` : ''}</section>
      <section class="cm-tg-sec"><h3>Give food <span class="cm-dim">${isEmpire ? `you have ${fmt(Math.floor(e.food || 0))}` : ''}</span></h3>
        ${isEmpire ? `<div class="cm-tg-give">${pick('foodTo', empires)}${amounts.map(n => `<button type="button" class="cm-btn cm-small" data-tp="food" data-v="${n}"${empires.length && (e.food || 0) >= n ? '' : ' disabled'}>${fmt(n)}</button>`).join('')}</div><p class="cm-dim">Food goes to another empire: a starving town loses soldiers and goodwill.</p>${done.food ? `<p class="cm-good" role="status">${esc(done.food)}</p>` : ''}` : '<p class="cm-dim">A hero has no food to give.</p>'}</section>
      <section class="cm-tg-sec"><h3>Give trade points <span class="cm-dim">you have ${fmt(co.tp || 0)}</span></h3>
        <div class="cm-tg-give">${pick('tpTo', heroes)}${[5, 25, 100].map(n => `<button type="button" class="cm-btn cm-small" data-tp="tp" data-v="${n}"${heroes.length && (co.tp || 0) >= n ? '' : ' disabled'}>${fmt(n)}</button>`).join('')}</div><p class="cm-dim">Trade points go to a hero player: heroes buy gear with them (the hero shops come later).</p>${done.tp ? `<p class="cm-good" role="status">${esc(done.tp)}</p>` : ''}</section>
      <section class="cm-tg-sec"><h3>Share command</h3><p class="cm-dim">Let a friend choose and order your people and use your buildings, while you are away or to fight as one army.</p>
        <ul class="cm-tg-seats">${others.filter(s => !s.bot).map(s => { const on = (co.shares || []).includes(s.seat); return `<li class="cm-tg-seat">${seatChip(s)}<div><b>${esc(s.name)}</b><small>${on ? 'Can command yours' : 'Commands only their own'}</small></div><button type="button" class="cm-btn cm-small${on ? ' cm-on' : ''}" data-tp="share" data-v="${s.seat}" aria-pressed="${on}">${on ? 'Take it back' : 'Let them'}</button></li>`; }).join('') || '<li class="cm-dim">Nobody else here yet.</li>'}</ul>
        ${done.share ? `<p class="cm-good" role="status">${esc(done.share)}</p>` : ''}
        ${(co.sharedWithMe || []).length ? `<p class="cm-good">You may command: ${(co.sharedWithMe || []).map(s => esc(room.seats.find(x => x.seat === s)?.name || '?')).join(', ')}.</p>` : ''}</section>
    </div>`;
  }
  function hostTab() {
    const seg = (k, opts, cur) => `<div class="cm-seg">${opts.map(([v, t]) => `<button type="button" class="cm-btn cm-small${cur === v ? ' cm-on' : ''}" data-tp="opt" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}">${esc(t)}</button>`).join('')}</div>`;
    const people = room.seats.filter(s => s.seat !== room.you && !s.kicked);
    return `<div class="cm-tg">
      <section class="cm-tg-sec"><h3>The game</h3>
        <div class="cm-seg"><button type="button" class="cm-btn${room.paused ? ' cm-on' : ''}" data-tp="pause">${room.paused ? 'Carry on' : 'Pause for everyone'}</button><button type="button" class="cm-btn" data-tp="save">Save now</button></div>
        <p class="cm-dim">It also saves itself every 30 s, and when the last player leaves.</p>
        <div class="cm-field"><span>Who can join</span>${seg('public', [[true, 'Anyone'], [false, 'Only with the code']], room.public)}</div>
        <div class="cm-field"><span>When a player leaves</span>${seg('care', [['bot', 'A helper keeps it going'], ['idle', 'The town waits']], room.care)}<small class="cm-dim">${room.care === 'bot' ? CARE_LINE.bot : CARE_LINE.idle}</small></div>
        <div class="cm-field"><span>Pace</span>${seg('pace', Object.entries(PACE_TEXT).map(([k, t]) => [k, t[0]]), room.pace || 'map')}${app.session.paceTable(room.pace || 'map', room.seats.filter(s => !s.kicked).length, room.difficulty)}</div>
        <div class="cm-field"><span>Difficulty</span><select data-tg-f="diff">${DIFF.map((d, i) => `<option value="${i}"${room.difficulty === i ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div></section>
      <section class="cm-tg-sec"><h3>Bot players</h3><div class="cm-seg">${ROLES.map(r => `<button type="button" class="cm-btn cm-small" data-tp="addbot" data-v="${r}">Add a bot: ${esc(ROLE_TEXT[r][0].toLowerCase())}</button>`).join('')}</div>
        <p class="cm-dim">A bot builds its own town and fights. Removing one leaves its seat empty for a friend to take.</p></section>
      <section class="cm-tg-sec"><h3>Players</h3><ul class="cm-tg-seats">${people.map(s => `<li class="cm-tg-seat">${seatChip(s)}<div><b>${esc(s.name)}</b><small>${s.bot ? 'Bot player' : s.online ? 'Here' : 'Away'}</small></div>${s.bot ? `<button type="button" class="cm-btn cm-small" data-tp="rmbot" data-v="${s.seat}">Remove the bot</button>` : `<button type="button" class="cm-btn cm-small" data-tp="kick" data-v="${s.seat}">Send out</button>`}</li>`).join('') || '<li class="cm-dim">Nobody else yet.</li>'}</ul></section>
      <section class="cm-tg-sec"><h3>End the game</h3><p class="cm-dim">Closes the world for everyone, for good.</p><button type="button" class="cm-btn" data-tp="end">End the game</button></section>
    </div>`;
  }
  // what you just did, said in its section (a gift is small on screen: the line says it plainly)
  const done = {};
  const nameAt = s => room?.seats.find(x => x.seat === s)?.name || 'them';
  async function coop(msg) {
    const r = await net.ask({ t: 'coop', msg });
    if (r && !r.ok) toast(r.reason, 'bad');
    else if (r?.ok) {
      if (msg.t === 'giveFood') done.food = `You gave ${nameAt(msg.to)} ${fmt(msg.n)} food.`;
      if (msg.t === 'giveTp') done.tp = `You gave ${nameAt(msg.to)} ${fmt(msg.n)} trade points.`;
      if (msg.t === 'share') done.share = msg.on ? `${nameAt(msg.to)} can command your people now.` : `${nameAt(msg.to)} commands only their own again.`;
      if (msg.t === 'hire') done.hire = `You hired ${nameAt(msg.hero)}.`;
    }
    windows.find('players')?.render(); setTimeout(() => windows.find('players')?.render(), 600);
    return r;
  }
  const sel = k => +(document.querySelector(`[data-tg-f=${k}]`)?.value ?? -1);
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-tp]'); if (!b || b.disabled || !T.active) return;
    const k = b.dataset.tp, v = b.dataset.v;
    if (k === 'copy') { try { await navigator.clipboard.writeText(inviteLink(room.code)); toast('The invite link is copied.', 'good', 2500); } catch { toast(`The link: ${inviteLink(room.code)}`, 'info', 8000); } }
    else if (k === 'bigqr') bigQr();
    else if (k === 'say') { const i = document.querySelector('[data-tg-f=chat]'); const t = i?.value.trim(); if (t) { net.send({ t: 'chat', text: t.slice(0, 140) }); i.value = ''; } }
    else if (k === 'mark') { net.send({ t: 'mark', x: app.cam.x, z: app.cam.z }); windows.closeAll(); }
    else if (k === 'leave') { if (await ask({ title: 'Leave the game?', text: 'Your seat stays yours: come back any time from Play together → Your games.', ok: 'Leave' })) leave(); }
    else if (k === 'hire') coop({ t: 'hire', hero: sel('hireWho') });
    else if (k === 'fire') coop({ t: 'fire' });
    else if (k === 'pay') coop({ t: 'pay', by: +v * 5 });
    else if (k === 'food') coop({ t: 'giveFood', to: sel('foodTo'), n: +v });
    else if (k === 'tp') coop({ t: 'giveTp', to: sel('tpTo'), n: +v });
    else if (k === 'share') { const on = b.getAttribute('aria-pressed') !== 'true'; coop({ t: 'share', to: +v, on }); }
    else if (k === 'pause') net.send({ t: 'pause', on: !room.paused });
    else if (k === 'save') net.send({ t: 'save' });
    else if (k === 'opt') net.send({ t: 'opt', key: b.dataset.k, value: v === 'true' ? true : v === 'false' ? false : v });
    else if (k === 'addbot') net.send({ t: 'bot', add: v });
    else if (k === 'rmbot') net.send({ t: 'bot', remove: +v });
    else if (k === 'kick') { const s = room.seats.find(x => x.seat === +v); if (await ask({ title: `Send ${s?.name || 'them'} out?`, text: 'They cannot come back to this game. Their town carries on (looked after if the room says so).', ok: 'Send out', danger: true })) net.send({ t: 'kick', seat: +v }); }
    else if (k === 'end') { if (await ask({ title: 'End the game for everyone?', text: 'The world closes for good: nobody can carry it on.', ok: 'End the game', danger: true })) net.send({ t: 'end' }); }
  });
  document.addEventListener('change', e => { if (e.target.matches?.('[data-tg-f=diff]') && T.active) net.send({ t: 'opt', key: 'difficulty', value: +e.target.value }); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('[data-tg-f=chat]')) document.querySelector('[data-tp=say]')?.click(); });
  function bigQr() {
    const el = document.createElement('div');
    el.className = 'cm-bigqr'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'QR code to join');
    el.innerHTML = `<div class="cm-bigqr-card"><div class="cm-bigqr-img">${qrHtml}</div><p>Scan to join <b>${esc(room.name)}</b> · code <b>${esc(room.code)}</b></p><button type="button" class="cm-btn cm-primary">Close</button></div>`;
    document.body.append(el);
    const close = () => el.remove();
    el.querySelector('button').onclick = close; el.onclick = ev => { if (ev.target === el) close(); };
    el.querySelector('button').focus();
  }
  return T;
}
