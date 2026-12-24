// Deepmark — playing together (round D6, co-op 1-4, one shared place per party in the classic way): the lobby screen
// (start a party, join one by its code, the parties you were in lately, your games.radgh.com account if you want one),
// the Party window in play (the code, the invite link, a QR code and a big QR to scan from across the room, who is in,
// the leader's Remove, Leave the party), the HUD's party frames with live Tabard portraits of each friend, the names over
// their heads, and the connection pill (the ping; "Reconnecting" while the line is down — the party keeps your hero for
// two minutes and a reload walks you straight back in).
//
// The leader chooses where the party goes: the town's cellar door, a zone's road end, a waystone, the world map — every one
// of those asks the room server (route()), which moves everyone at once (`place`); the others are told who decides.
// Solo play is untouched: none of this runs until you start or join a party.
//
//   const party = createParty(app, { screens, windows, setMode, title, create, go, saveHero, TOWN, D, starts })
//   party.lobby()  party.joinCode(code)  party.inRoom()  party.isLeader()  party.route(spec) → handled?  party.open()
//   party.update(dt)  (every frame in play)    party.respawn()
import { esc } from '../../../../uikit/js/windows.js';
import { fmt, hp as fmtHp } from '../../../../shared/format.js';
import { qrSvg, accountButton } from '../../../../shared/rgs-signin.js';
import { account } from '../../../../shared/rgs-account.js';
import { createNet, lastRoom } from './net.js';
import { cleanCode } from '../net/protocol.js';
import { classDef } from '../../../oathwild/js/rules/classes.js';
import { afterDescent } from '../rules/journey.js';
import { zoneOf, hubOf } from '../rules/zones.js';
import { bossLook } from './bossfight.js';
import { paint } from './portraits.js';

const RECENT_KEY = 'deepmark.recentParties';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 5400 ? `${fmt(Math.round(s / 60))} minutes ago` : s < 129600 ? `${fmt(Math.round(s / 3600))} hours ago` : `${fmt(Math.round(s / 86400))} days ago`; };

export function createParty(app, { screens, windows, setMode, title, create, go, saveHero, TOWN, D, starts }) {
  let net = null, room = null, busy = false, pending = null, status = '', joining = null, resuming = false;
  const look = bossLook(app);
  const inRoom = () => !!room && !!net?.code;
  const isLeader = () => inRoom() && room.leader === room.you;
  const leaderName = () => room?.members.find(m => m.id === room.leader)?.name || 'The leader';

  // ------------------------------------------------------------------ the line
  async function ticket() {
    try {
      const u = await Promise.race([account.user(), new Promise(r => setTimeout(() => r(null), 1500))]);
      return u ? await account.ticket('deepmark') : null;
    } catch { return null; }
  }
  function line() {
    if (net) return net;
    net = createNet({ getTicket: ticket, getChar: () => app.char });
    net.on('room', m => {
      const was = room; room = m;
      const lead = m.members.find(x => x.id === m.leader);
      remember(m.code, lead?.name);
      if (was && was.leader !== m.leader && m.leader === m.you) app.toast('You lead the party now: you choose where it goes.', 'good', 4200);
      for (const x of m.members) if (was && !was.members.some(y => y.id === x.id) && x.id !== m.you) { app.toast(`${x.name} joined the party.`, 'good', 3200); app.cue('quest.accept', { gain: 0.5 }); }
      for (const x of was?.members || []) if (!m.members.some(y => y.id === x.id)) app.toast(`${x.name} left the party.`, '', 3200);
      windows.find('party')?.render();
      if (app.mode === 'lobby') drawLobby();
    });
    net.on('place', m => { if (app.play?.placeNo === m.no && app.play?.remote?.myId === m.you) return; pending = m; run(); });   // (a rejoin can be told the same place twice)
    net.on('drops', m => app.play?.netDrops?.(m));
    net.on('gate', m => app.play?.gateNet?.(m));                // (round D16: a lever pulled, a bar lifted, a hidden door found)
    net.on('deep', m => app.play?.deepNet?.(m));                // (round D8: a depth's bar, its guardian, its end)
    net.on('boss', m => { if (m.k === 'start') look.start(m); else if (m.k === 'phase') look.phase(m); else if (m.k === 'over') look.over(); });
    net.on('left', m => { room = null; if (m.why === 'kicked') app.toast('The leader sent you out of the party. You carry on alone.', 'bad', 5000); solo(); });
    net.on('lost', () => { room = null; app.toast('The party had closed while you were away. You carry on alone.', 'bad', 5000); solo(); });
    net.on('err', m => { if (resuming) { resuming = false; app.toast(m.msg || 'Could not join that party.', 'bad', 4600); starts.home(); return; } status = m.msg || 'Refused.'; if (app.mode === 'lobby') drawLobby(); else app.toast(status, 'bad', 3600); joining = null; });
    net.on('state', () => { if (app.mode === 'lobby') drawLobby(); });
    return net;
  }
  /** Each place the room server announces, built here from its spec (one at a time; the newest wins). */
  async function run() {
    if (busy) return;
    busy = true;
    while (pending) { const m = pending; pending = null; await enter(m); }
    busy = false;
  }
  async function enter(m) {
    const char = app.char; if (!char) return;
    joining = null; resuming = false;
    if (app.play?.placeNo === m.no && app.play?.remote?.myId === m.you) return;
    // what leaving a dungeon means for this hero (the cleared mark, the lines) — the same as solo
    const prev = app.play?.S;
    const lines = prev?.kind === 'dungeon' ? afterDescent(char, TOWN, { cleared: prev.cleared, died: false, owner: prev.deep ? 'deep' : prev.owner }).lines : [];
    const spec = m.spec;
    const named = spec.kind === 'town' ? hubOf(D, spec.zone)?.name || 'Millbridge' : spec.kind === 'fields' ? zoneOf(D, spec.zone)?.name || 'The wilds' : spec.kind === 'deep' ? `Depth ${spec.depth}` : 'Going down';
    await go(char, { title: named, first: spec.kind === 'dungeon' || spec.kind === 'deep' ? 'Following the party down' : 'Following the party', worldSeed: m.worldSeed, net: { net, msg: m }, open: spec.open || null,
      start: say => starts[spec.kind](char, spec, say) });
    if (!app.play) return;
    app.toast(app.play.S.kind === 'dungeon' ? app.play.S.name : app.play.place.arriveWhy || app.play.S.name, 'place', 2600);
    for (const l of lines) app.toast(l, 'good', 4200);
  }
  /** Back to playing alone (left, kicked, or the party closed): Millbridge, your own world. */
  function solo() {
    room = null; pending = null;
    if (app.mode === 'play' || app.mode === 'loading') starts.home();
    else if (app.mode === 'lobby') drawLobby();
  }

  // ------------------------------------------------------------------ recent parties
  function remember(code, leader) {
    const list = store.get(RECENT_KEY, []).filter(r => r.code !== code);
    list.unshift({ code, leader: leader || null, at: Date.now() });
    store.set(RECENT_KEY, list.slice(0, 6));
  }

  // ------------------------------------------------------------------ the lobby screen
  function lobby() {
    setMode('lobby');
    status = '';
    line().connect().catch(() => { status = 'The party server cannot be reached right now. Solo play works as always.'; drawLobby(); });
    drawLobby();
  }
  function drawLobby() {
    if (app.mode !== 'lobby') return;
    const c = app.char || app.saved();
    const cls = c ? classDef(app.rules, c.dm.cls)?.name || c.dm.cls : '';
    const st = net?.state || 'closed';
    const recent = store.get(RECENT_KEY, []);
    const keep = screens.querySelector('[data-pa-f=code]')?.value || '';
    screens.innerHTML = `<section class="dm-screen dm-lobby">
      <header class="dm-create-head"><button type="button" class="dm-btn dm-small" data-pa="back">‹ Back</button><h2>Play with friends</h2><span class="dm-lobby-acct" data-pa-f="acct"></span></header>
      <div class="dm-lobby-body">
        <section class="dm-lobby-card dm-lobby-hero">
          <h3>Your hero</h3>
          ${c ? `<p><b>${esc(c.name)}</b> · level ${fmt(c.level)} ${esc(cls)}</p><p class="dm-dim">Up to four heroes share one world: the same town, the same dungeons, the monsters tougher for each friend. Your loot is your own — nobody else sees what drops for you.</p>`
    : '<p>Make a hero first: they come with you into every party.</p><button type="button" class="dm-btn dm-main" data-pa="newhero">New hero</button>'}
          <p class="dm-lobby-line dm-net-${st}"><i aria-hidden="true"></i>${st === 'open' ? `Connected${net?.rtt != null ? ` · ${fmt(net.rtt)} ms` : ''}` : st === 'connecting' ? 'Connecting to the party server…' : 'Not connected'}</p>
          ${status ? `<p class="dm-lobby-status" role="status">${esc(status)}</p>` : ''}
        </section>
        <section class="dm-lobby-card">
          <h3>Start a party</h3>
          <p class="dm-dim">You lead: friends join with the code, the link or the QR code, and you choose where the party goes.</p>
          <button type="button" class="dm-btn dm-main dm-big" data-pa="create"${c && st === 'open' && !joining ? '' : ' disabled'}>Start a party</button>
        </section>
        <section class="dm-lobby-card">
          <h3>Join a party</h3>
          <div class="dm-row dm-lobby-join"><input type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Party code" data-pa-f="code" value="${esc(keep)}"><button type="button" class="dm-btn dm-main" data-pa="join"${c && st === 'open' && !joining ? '' : ' disabled'}>Join</button></div>
          ${recent.length ? `<h4>Lately</h4><ul class="dm-lobby-recent">${recent.map(r => `<li><button type="button" class="dm-btn" data-pa="recent" data-code="${esc(r.code)}"${c && st === 'open' && !joining ? '' : ' disabled'}><b>${esc(r.code)}</b><span>${r.leader ? `${esc(r.leader)}'s party` : 'A party'} · ${esc(ago(r.at))}</span></button></li>`).join('')}</ul>` : '<p class="dm-dim">Parties you join show up here.</p>'}
        </section>
      </div></section>`;
    const slot = screens.querySelector('[data-pa-f=acct]');
    try { slot.append(accountButton({ game: 'deepmark', gameName: 'Deepmark' })); } catch { /* accounts are optional */ }
    if (!screens.querySelector('.dm-lobby :focus')) screens.querySelector(c ? '[data-pa=create]:not([disabled]), [data-pa=back]' : '[data-pa=newhero]')?.focus({ preventScroll: true });
  }
  async function start(kind, code = null) {
    const c = app.char || app.saved(); if (!c) return;
    app.char = c;
    status = kind === 'create' ? 'Starting a party…' : `Joining ${code}…`;
    joining = kind; drawLobby();
    try { await line().connect(); } catch { status = 'The party server cannot be reached right now.'; joining = null; drawLobby(); return; }
    saveHero();
    net.send(kind === 'create' ? { t: 'create', char: c } : { t: 'join', code, char: c });
  }
  screens.addEventListener('click', e => {
    const b = e.target.closest('[data-pa]'); if (!b || b.disabled) return;
    const a = b.dataset.pa;
    if (a === 'back') { net?.close(); net = null; title(); }
    else if (a === 'newhero') create();
    else if (a === 'create') start('create');
    else if (a === 'join') { const code = cleanCode(screens.querySelector('[data-pa-f=code]')?.value); if (!code) { status = 'A party code is four letters.'; drawLobby(); return; } start('join', code); }
    else if (a === 'recent') start('join', b.dataset.code);
  });
  screens.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('[data-pa-f=code]')) { e.preventDefault(); screens.querySelector('[data-pa=join]')?.click(); } });
  screens.addEventListener('input', e => { if (e.target.matches?.('[data-pa-f=code]')) e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });

  // ------------------------------------------------------------------ the Party window (in play)
  const inviteUrl = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('party', room.code); return u.href; };
  let qrFor = '', qrHtml = '';
  function open() {
    if (!inRoom()) return;
    windows.open({
      id: 'party', title: 'Party', size: 'narrow', cls: 'dm-partywin',
      render(body) {
        const link = inviteUrl();
        body.innerHTML = `<div class="dm-pw">
          <div class="dm-pw-code"><span>Party code</span><b>${esc(room.code)}</b></div>
          <div class="dm-pw-qr" data-pa-f="qr" aria-label="QR code to join">${qrFor === link ? qrHtml : '<span class="dm-dim">Making the QR code…</span>'}</div>
          <div class="dm-row dm-pw-link"><input type="text" readonly value="${esc(link)}" aria-label="Invite link" data-pa-f="link"><button type="button" class="dm-btn" data-pw="copy">Copy link</button></div>
          <button type="button" class="dm-btn" data-pw="bigqr">Big QR code</button>
          <h3>In the party (${fmt(room.members.length)} of 4)</h3>
          <ul class="dm-pw-list">${room.members.map(m => `<li class="${m.away ? 'dm-away' : ''}"><b>${esc(m.name)}</b><span>Level ${fmt(m.level)} ${esc(classDef(app.rules, m.cls)?.name || m.cls)}${m.id === room.leader ? ' · Leader' : ''}${m.id === room.you ? ' · You' : ''}${m.away ? ' · Reconnecting' : ''}${m.acct ? ` · signed in as ${esc(m.acct)}` : ''}</span>${isLeader() && m.id !== room.you ? `<button type="button" class="dm-btn dm-small" data-pw="kick" data-id="${esc(m.id)}">Remove</button>` : ''}</li>`).join('')}</ul>
          <p class="dm-dim">${isLeader() ? 'You lead: the doors, roads, waystones and the map take the whole party where you choose.' : `${esc(leaderName())} leads: they choose where the party goes.`} Your loot is your own.</p>
          <button type="button" class="dm-btn" data-pw="leave">Leave the party</button>
        </div>`;
        if (qrFor !== link) qrSvg(link).then(svg => { qrFor = link; qrHtml = svg; const q = body.querySelector('[data-pa-f=qr]'); if (q) q.innerHTML = svg; }).catch(() => { const q = body.querySelector('[data-pa-f=qr]'); if (q) q.textContent = 'The QR code could not be made — share the code or the link.'; });
      },
    });
  }
  function bigQr() {
    const link = inviteUrl();
    const el = document.createElement('div');
    el.className = 'dm-bigqr'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Big QR code');
    el.innerHTML = `<div class="dm-bigqr-card"><div class="dm-bigqr-img">${qrFor === link ? qrHtml : ''}</div><b>${esc(room.code)}</b><button type="button" class="dm-btn dm-main" data-pw="bigclose">Close</button></div>`;
    document.body.append(el);
    if (qrFor !== link) qrSvg(link).then(svg => { qrFor = link; qrHtml = svg; el.querySelector('.dm-bigqr-img').innerHTML = svg; }).catch(() => {});
    el.querySelector('button').focus();
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-pw]'); if (!b) return;
    const a = b.dataset.pw;
    if (a === 'copy') { const v = inviteUrl(); try { await navigator.clipboard.writeText(v); app.toast('Invite link copied.', 'good', 2000); } catch { const i = document.querySelector('[data-pa-f=link]'); i?.select(); app.toast('Select the link and copy it.', '', 2400); } }
    else if (a === 'bigqr') bigQr();
    else if (a === 'bigclose') b.closest('.dm-bigqr')?.remove();
    else if (a === 'kick') net?.send({ t: 'kick', id: b.dataset.id });
    else if (a === 'leave') { windows.closeAll(); net?.leave(); room = null; app.toast('You left the party. You carry on alone.', '', 3600); solo(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelector('.dm-bigqr')?.remove(); }, true);

  // ------------------------------------------------------------------ the leader's choices
  /** A way somewhere was used (a door, a road end, a waystone, the map). In a party only the leader's counts: it is sent to
   *  the room server (which moves everyone); anyone else is told who decides. → true when the party handled it. */
  function route(spec) {
    if (!inRoom()) return false;
    if (!isLeader()) { app.toast(`${leaderName()} leads the party: they choose where it goes.`, 'place', 3200); return true; }
    if (net.state !== 'open') { app.toast('Reconnecting to the party — try again in a moment.', 'bad', 3000); return true; }
    net.send({ t: 'go', kind: spec.kind, zone: spec.zone || 'millbridge', arrive: spec.arrive || '', open: spec.open || {}, ...(spec.depth ? { depth: spec.depth } : {}) });
    return true;
  }

  // ------------------------------------------------------------------ the HUD: connection pill, party frames, names
  const hud = document.getElementById('hud');
  const pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'dm-netpill'; pill.hidden = true; pill.setAttribute('aria-label', 'Party');
  pill.addEventListener('click', () => open());
  const tags = document.createElement('div'); tags.className = 'dm-heroes'; tags.setAttribute('aria-hidden', 'true');
  hud.append(pill, tags);
  const frames = new Map();             // member id → { el, pic, stamp }
  const tagEls = new Map();
  let pillKey = '';
  function update() {
    const P = app.play, on = inRoom() && app.mode === 'play' && !!P?.remote;
    pill.hidden = !on;
    const partyEl = hud.querySelector('[data-f=party]');
    if (!on) { if (partyEl && !partyEl.hidden) partyEl.hidden = true; tags.hidden = true; return; }
    // the pill: the code and the ping, or that the line is down
    const st = net.state, rtt = net.rtt ?? 0;
    const q = st !== 'open' ? 'down' : rtt > 220 ? 'slow' : rtt > 110 ? 'ok' : 'good';
    const key = `${room.code}|${st}|${Math.round(rtt / 5)}`;
    if (key !== pillKey) { pillKey = key; pill.className = `dm-netpill dm-net-${q}`; pill.innerHTML = `<i aria-hidden="true"></i><b>${esc(room.code)}</b><span>${st === 'open' ? `${fmt(rtt)} ms` : 'Reconnecting…'}</span>`; }
    // party frames: everyone but me, in join order
    partyEl.hidden = false; tags.hidden = false;
    const others = room.members.filter(m => m.id !== room.you);
    for (const [id, f] of frames) if (!others.some(m => m.id === id)) { f.el.remove(); frames.delete(id); }
    for (const m of others) {
      let f = frames.get(m.id);
      if (!f) {
        f = { el: document.createElement('section'), stamp: '' };
        f.el.className = 'dm-frame dm-pframe';
        f.el.innerHTML = '<canvas class="dm-pic" width="96" height="96"></canvas><div class="dm-fbody"><div class="dm-fname"><b></b><span></span></div><div class="dm-bar dm-hp"><i></i></div><div class="dm-bar dm-mp"><i></i></div></div>';
        partyEl.append(f.el); frames.set(m.id, f);
      }
      const u = P.S.units.get(m.id), mu = u?.u;
      const nm = f.el.querySelector('b'), lv = f.el.querySelector('.dm-fname span');
      if (nm.textContent !== m.name) nm.textContent = m.name;
      const lvT = m.away ? 'Reconnecting' : u?.downed ? 'Fallen' : `Level ${fmt(m.level)}${m.id === room.leader ? ' · Leader' : ''}`;
      if (lv.textContent !== lvT) lv.textContent = lvT;
      const hpW = `${Math.round(Math.max(0, Math.min(1, (u?.hp ?? 0) / Math.max(1, u?.mh || 1))) * 100)}%`, mpW = `${Math.round(Math.max(0, Math.min(1, (mu?.mp ?? 0) / Math.max(1, mu?.maxMp || 1))) * 100)}%`;
      const [hb, mb] = f.el.querySelectorAll('.dm-bar i');
      if (hb.style.width !== hpW) hb.style.width = hpW;
      if (mb.style.width !== mpW) mb.style.width = mpW;
      f.el.classList.toggle('dm-away', !!m.away || !u);
      f.el.classList.toggle('dm-fallen-f', !!u?.downed);
      // a live portrait of their real model: drawn again when their worn gear or look changes
      const a = P.actors.get(m.id), stamp = `${a?.gearKey || ''}|${!!a?.body}`;
      if (a?.body && stamp !== f.stamp) { const cv = app.portraits.of(`party:${m.id}`, a.body, { preset: 'party', expression: 'neutral' }, stamp); if (cv) { paint(f.el.querySelector('canvas'), cv); f.stamp = stamp; } }
      // their name over their head (hidden when they are off the screen or a window is open)
      let t = tagEls.get(m.id);
      if (!t) { t = document.createElement('b'); t.className = 'dm-hero-tag'; tags.append(t); tagEls.set(m.id, t); }
      if (t.textContent !== m.name) t.textContent = m.name;
      const A = a, h = (A?.height || 1.8) * (A?.baseScale || 1);
      const p = u ? P.cam.project(u.x, (u.y ?? 0) + h + 0.45, u.z) : { on: false };
      const show = p.on && !windows.count();
      if (t.hidden === show) t.hidden = !show;
      if (show) t.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    }
    for (const [id, t] of tagEls) if (!others.some(m => m.id === id)) { t.remove(); tagEls.delete(id); }
  }

  // a party the tab was in before a reload, or an invite link (?party=CODE): straight back in / straight in
  function resume(char) {
    const code = cleanCode(new URLSearchParams(location.search).get('party')) || lastRoom();
    if (!code || !char) return false;
    app.char = char;
    joining = 'join'; resuming = true;
    setMode('loading');
    screens.innerHTML = `<section class="dm-screen dm-loading"><div class="dm-load-card"><h2>Party ${esc(code)}</h2><p>Finding your friends</p><div class="dm-bar dm-loadbar"><i></i></div></div></section>`;
    line().connect().then(() => { if (!inRoom() && net.code !== code) net.send({ t: 'join', code, char }); }).catch(() => { joining = null; app.toast('The party server cannot be reached right now. You carry on alone.', 'bad', 4200); starts.home(); });
    return true;
  }

  return {
    lobby, open, route, update, resume, inRoom, isLeader, leaderName,
    respawn: () => app.play?.respawn(),
    get room() { return room; }, get net() { return net; },
    state: () => ({ inRoom: inRoom(), leader: isLeader(), code: room?.code || null, members: room?.members.map(m => ({ id: m.id, name: m.name, away: m.away })) || [], net: net ? { state: net.state, rtt: net.rtt, drops: net.drops } : null }),
  };
}
