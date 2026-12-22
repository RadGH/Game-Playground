// Railbloom — playing together, the page side: the title's Play together screen (your name; join with a code; your
// regions to go back to; the open regions; Host a region — a new map or a save from this device, money shared or
// separate, who sets the speed, public or invite only, how many players), the in-game Players window (the code, the
// invite link and its QR code, everyone with their colour and money, Gift money, Let them build on all my land, the
// host's tools, Leave), the room's messages as toasts, and others' pointers drawn faintly in their colour.
// Solo is untouched: nothing here runs until you choose Play together or open an invite link (?join=CODE).
//
//   const T = createTogether(app)   T.openLobby()   T.openPlayers()   T.join(code)   T.leave()   T.active   T.host
// Needs from the page: app.mirror, app.windows, app.toast, app.T, app.D, app.saves, app.host (solo), app.pid, app.view,
// app.play(), app.title(), app.buildWorld(keepCamera), app.setSpeed.
import * as THREE from 'three';
import { icon } from './icons.js';
import { money } from './hud.js';
import { fmt } from '../../../../shared/format.js';
import { ask } from '../../../../shared/dialog.js';
import { qrSvg } from '../../../../shared/rgs-signin.js';
import { account } from '../../../../shared/rgs-account.js';
import { createRemoteHost, cleanCode, cleanName, MAX_SEATS } from '../client/net-host.js';
import { generateRegion, MAP_KINDS, N, LAND, WATER, PARCEL } from '../sim/worldgen.js';
import { groundY } from '../render/units.js';
import { makeCanvas } from '../render/canvas.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PREF_KEY = 'railbloom.together';
const prefs = (() => { try { return { name: '', shared: false, speedBy: 'host', public: false, seats: 4, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { return { name: '', shared: false, speedBy: 'host', public: false, seats: 4 }; } })();
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* private window */ } };
const inviteLink = code => `${location.origin}${location.pathname}?join=${code}`;
const ago = t => { const s = Math.max(0, (Date.now() - (t || 0)) / 1000); return s < 90 ? 'just now' : s < 5400 ? `${fmt(Math.round(s / 60))} minutes ago` : s < 129600 ? `${fmt(Math.round(s / 3600))} hours ago` : `${fmt(Math.round(s / 86400))} days ago`; };
const KIND_NAME = Object.fromEntries(MAP_KINDS.map(k => [k.id, k.name]));
const GIFTS = [10000, 50000, 100000];

export function createTogether(app) {
  let remote = null, status = '', busy = false, games = null, mine = null, qrOpen = false, qrFor = null, qrHtml = '', lostToast = false;
  const gift = {};                          // pid → the amount typed in its Gift box
  const T = {
    get active() { return app.host?.kind === 'remote'; },
    get host() { return remote; },
    openLobby, openPlayers, join, leave,
  };

  // ------------------------------------------------------------------ the line to the room server
  async function ticket() { try { const u = await Promise.race([account.user(), new Promise(r => setTimeout(() => r(null), 1200))]); return u ? await account.ticket('railbloom') : null; } catch { return null; } }
  function line() {
    if (remote) return remote;
    remote = createRemoteHost({ data: app.D, tuning: app.T, getTicket: ticket,
      onSnap: (s, how) => { app.mirror.applySnap(s); app.buildWorld?.(!!how?.rejoin); if (how?.rejoin) { app.toast('Back in the region', 'good', 2500); lostToast = false; } },
      onChanges: (c) => app.mirror.applyChanges(c),
      onError: (why) => { console.error('room', why); app.toast('The room sent something this page could not read — see Report a bug', 'bad'); },
      onRoom,
    });
    remote.on('say', m => { if (T.active && m.pid !== remote.pid) app.toast(m.text, m.kind === 'leave' || m.kind === 'kick' ? 'info' : 'good', 3500); });
    remote.on('refused', m => app.toast(m.why, 'bad'));
    remote.on('err', m => {
      busy = false;
      if (app.mode === 'lobby' || app.mode === 'host') { status = m.msg || 'The room said no.'; drawLobby(); }
      else if (T.active) app.toast(m.msg || 'The room said no.', 'bad', 4000);
    });
    remote.on('games', m => { games = m.list; if (app.mode === 'lobby') drawLobby(); });
    remote.on('mine', m => { mine = m.list; if (app.mode === 'lobby') drawLobby(); });
    remote.on('state', s => {
      if (app.mode === 'lobby') drawLobby();
      if (T.active && s === 'closed' && !lostToast) { lostToast = true; app.toast('Connection lost — getting you back in…', 'bad', 4000); }
      app.windows.find('players')?.render();
    });
    remote.on('restart', () => { if (T.active) app.toast('The server is restarting — you will be back in a moment, where you were', 'info', 5000); });
    remote.on('kicked', () => { if (!T.active) return; back(); app.toast('The host removed you from that region', 'bad', 5000); });
    remote.on('cur', onCursor);
    app.mirror.on('event', e => {
      if (!T.active || e.kind !== 'gift') return;
      const M = app.mirror;
      if (e.to === app.pid) app.toast(`${M.players[e.pid]?.name || 'A player'} gave you ${money(e.amount)}`, 'good', 4000);
    });
    return remote;
  }
  function onRoom(m, was) {
    app.pid = m.you;
    if (T.active) {
      app.speed = m.speed; app.hud?.refresh();
      if (was && was.host !== m.host && m.host === m.you) app.toast('You are the host now: the host\'s tools are in Players', 'good', 4500);
      for (const p of was?.players || []) if (!m.players.some(q => q.pid === p.pid)) dropCursor(p.pid);
      for (const p of m.players) if (!p.online) dropCursor(p.pid);
    }
    app.windows.find('players')?.render();
  }

  /** The room's region has come: the page swaps its solo host for the room and plays. */
  function entered() {
    busy = false; status = '';
    if (app.host?.kind !== 'remote') app.local = app.host;
    app.local?.setSpeed?.(0);
    app.host = remote;
    app.pid = remote.pid;
    const r = remote.room();
    app.regionName = r?.name || 'A shared region';
    app.saveSlot = null;
    app.speed = r?.speed || 0;
    if (history.replaceState && location.search.includes('join=')) history.replaceState(null, '', location.pathname);
    app.play();
    startCursors();
  }
  /** Out of the room (Leave, removed): the solo host again, the last solo region behind the title. */
  async function back() {
    stopCursors();
    if (remote) remote.leave();
    if (app.local) app.host = app.local;
    app.pid = 'p1'; app.speed = 0;
    app.windows.find('players')?.close();
    const latest = app.saves.latest();
    const data = latest ? await app.saves.read(latest.slot) : null;
    if (data) { await app.host.load(data); app.saveSlot = latest.slot; app.regionName = latest.name; }
    else await app.host.newGame({ seed: (Math.floor(Date.now() / 86400000) * 7919) % 100000 + 1, kind: 'valley' });
    app.title();
  }
  async function leave() { await back(); }

  const myName = () => cleanName(prefs.name, 24) || 'Mayor';
  async function join(code) {
    const c = cleanCode(code);
    if (!c) { status = 'A region code is four letters.'; if (app.mode === 'lobby') drawLobby(); else app.toast(status, 'bad'); return false; }
    busy = true; status = `Joining ${c}…`; if (app.mode === 'lobby') drawLobby();
    const r = await line().join(c, { pname: myName() });
    if (!r.ok) {
      busy = false; status = r.why;
      if (app.mode === 'lobby') drawLobby(); else { openLobby(); }
      return false;
    }
    entered();
    return true;
  }

  // ------------------------------------------------------------------ the lobby (title → Play together)
  function openLobby() {
    app.mode = 'lobby'; document.body.dataset.mode = 'title';
    status = status || '';
    line().connect().then(() => { remote.list(); remote.mine(); }).catch(() => { status = 'The game server cannot be reached right now. Solo play works as always.'; drawLobby(); });
    drawLobby();
  }
  function drawLobby() {
    if (app.mode !== 'lobby') return;
    const el = document.getElementById('screens');
    const st = remote?.state || 'closed', ok = st === 'open' && !busy;
    const keep = el.querySelector('[data-tg-code]')?.value || '';
    const card = (g, act, label) => `<li class="rb-tg-game">
        <div class="rb-tg-gtop"><b>${esc(g.name)}</b><span class="rb-tg-codechip">${esc(g.code)}</span></div>
        <small>${g.you ? `You: ${esc(g.you.name)} · ` : ''}${fmt(g.players)} here now · ${fmt(g.claimed || g.names?.length || 0)} of ${fmt(g.seats)} players · ${g.shared ? 'shared purse' : 'own money each'}</small>
        <small>${esc(KIND_NAME[g.kind] || 'Region')} · ${fmt(g.towns)} ${g.towns === 1 ? 'town' : 'towns'} · ${fmt(g.pop)} people · year ${fmt(Math.floor((g.day || 0) / 360) + 1)} · ${esc(ago(g.lastActive))}</small>
        ${g.names?.length ? `<small>${esc(g.names.join(', '))}</small>` : ''}
        <button class="rb-btn rb-small ${act === 'rejoin' ? 'rb-primary' : ''}" data-tg="${act}" data-code="${esc(g.code)}" ${ok ? '' : 'disabled'}>${icon(act === 'rejoin' ? 'play' : 'user-plus', 16)}${esc(label)}</button></li>`;
    el.innerHTML = `<div class="rb-tg-screen"><div class="rb-tg-in">
      <div class="rb-tg-head"><button class="rb-btn rb-small" data-tg="back">${icon('chevron-left', 18)}Back</button><h2>${icon('users', 24)}Play together</h2></div>
      <p class="rb-tg-net rb-tg-net-${st}"><i aria-hidden="true"></i>${st === 'open' ? `Connected${remote?.rtt != null ? ` · ${fmt(remote.rtt)} ms` : ''}${remote?.account ? ` · signed in as ${esc(remote.account)}` : ''}` : st === 'connecting' ? 'Connecting to the game server…' : 'Not connected'}</p>
      ${status ? `<p class="rb-tg-status" role="status">${esc(status)}</p>` : ''}
      <div class="rb-tg-cols">
        <section class="rb-tg-card">
          <div class="rb-field"><label for="rb-tg-name">Your name</label><input id="rb-tg-name" class="rb-input" data-tg-name maxlength="20" autocomplete="nickname" spellcheck="false" placeholder="The name the others see" value="${esc(prefs.name)}"></div>
          <div class="rb-field"><label for="rb-tg-code">Join with a code</label>
            <div class="rb-tg-row"><input id="rb-tg-code" class="rb-input rb-tg-codein" data-tg-code maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD" value="${esc(keep)}"><button class="rb-btn rb-primary" data-tg="join" ${ok ? '' : 'disabled'}>${icon('user-plus', 18)}Join</button></div>
            <small class="rb-note">Four letters from the host's Players window, or open their invite link.</small></div>
          <button class="rb-btn rb-block rb-tg-hostbtn" data-tg="host" ${st === 'open' ? '' : 'disabled'}>${icon('sparkles', 18)}Host a region</button>
        </section>
        <section class="rb-tg-card">
          ${mine?.length ? `<div class="rb-h3">${icon('star', 16)}Your regions</div><ul class="rb-tg-games">${mine.map(g => card(g, 'rejoin', 'Go back in')).join('')}</ul>` : ''}
          <div class="rb-h3 rb-tg-h3row"><span>${icon('globe', 16)}Open regions</span><button class="rb-btn rb-small" data-tg="refresh" ${st === 'open' ? '' : 'disabled'}>${icon('repeat-2', 16)}Refresh</button></div>
          ${games == null ? '<p class="rb-note">Looking…</p>' : games.length ? `<ul class="rb-tg-games">${games.map(g => card(g, 'join-open', 'Join')).join('')}</ul>` : '<p class="rb-note">No open regions right now. Host one — public regions show here for everyone.</p>'}
        </section>
      </div></div></div>`;
    const nameIn = el.querySelector('[data-tg-name]'), codeIn = el.querySelector('[data-tg-code]');
    nameIn.oninput = () => { prefs.name = nameIn.value; savePrefs(); };
    codeIn.oninput = () => { const v = codeIn.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (v !== codeIn.value) codeIn.value = v; };
    codeIn.onkeydown = e => { if (e.key === 'Enter') join(codeIn.value); };
    el.onclick = e => {
      const b = e.target.closest('[data-tg]'); if (!b || b.disabled) return;
      const t = b.dataset.tg;
      if (t === 'back') { status = ''; app.title(); }
      else if (t === 'join') join(codeIn.value);
      else if (t === 'rejoin' || t === 'join-open') join(b.dataset.code);
      else if (t === 'refresh') { games = null; drawLobby(); remote.list(); remote.mine(); }
      else if (t === 'host') openHost();
    };
  }

  // ------------------------------------------------------------------ Host a region
  function openHost() {
    app.mode = 'host';
    const saves = app.saves.list();
    const st = { from: 'new', slot: saves[0]?.slot || null, kind: 'valley', seed: Math.floor(Math.random() * 99999) + 1, name: '' };
    const el = document.getElementById('screens');
    const seg = (key, opts) => `<div class="rb-seg">${opts.map(([v, n]) => `<button data-o="${key}" data-v="${v}" aria-pressed="${String(prefs[key]) === String(v)}">${n}</button>`).join('')}</div>`;
    const draw = () => {
      el.innerHTML = `<div class="rb-new"><div class="rb-new-in">
        <h2>${icon('users', 24)}Host a region</h2>
        ${status ? `<p class="rb-tg-status" role="status">${esc(status)}</p>` : ''}
        <div class="rb-new-grid">
          <div>
            <div class="rb-field"><label>Start from</label><div class="rb-seg"><button data-from="new" aria-pressed="${st.from === 'new'}">A new map</button><button data-from="save" aria-pressed="${st.from === 'save'}" ${saves.length ? '' : 'disabled'}>A save on this device</button></div></div>
            ${st.from === 'new' ? `<div class="rb-new-map rb-tg-map"><canvas width="512" height="512" data-map></canvas><div class="rb-new-seed"><button class="rb-btn rb-small" data-reroll>${icon('repeat-2', 16)}Another map</button></div></div>`
              : `<div class="rb-list rb-tg-saves">${saves.map(s => `<label class="rb-li"><input type="radio" name="rb-tg-save" value="${esc(s.slot)}" ${s.slot === st.slot ? 'checked' : ''}><span class="rb-grow"><b>${esc(s.name)}</b><small>${esc(s.when || '')} · ${fmt(s.pop || 0)} people · ${fmt(s.towns || 0)} towns</small></span></label>`).join('')}</div>`}
          </div>
          <div>
            ${st.from === 'new' ? `<div class="rb-kinds">${MAP_KINDS.map(k => `<button class="rb-kind" data-kind="${k.id}" aria-pressed="${k.id === st.kind}"><b>${k.name}</b><span>${k.blurb}</span></button>`).join('')}</div>
              <div class="rb-field"><label for="rb-tg-seed">Map number</label><input id="rb-tg-seed" class="rb-input" inputmode="numeric" value="${st.seed}"></div>` : ''}
            <div class="rb-field"><label for="rb-tg-rname">Region name</label><input id="rb-tg-rname" class="rb-input" data-rname maxlength="28" placeholder="A shared region" value="${esc(st.name)}"></div>
            <div class="rb-field"><label>Money</label>${seg('shared', [[false, 'Own money each'], [true, 'One shared purse']])}<small class="rb-note">${prefs.shared ? 'Everyone spends from one purse; every town\'s taxes fill it.' : 'Each player starts with their own money and can gift it to the others.'}</small></div>
            <div class="rb-field"><label>Who sets the speed</label>${seg('speedBy', [['host', 'Only me'], ['anyone', 'Anyone']])}</div>
            <div class="rb-field"><label>Who can find it</label>${seg('public', [[false, 'Invite only'], [true, 'Public']])}<small class="rb-note">${prefs.public ? 'Listed under Open regions for anyone to join.' : 'Only people with the code or the link can join.'}</small></div>
            <div class="rb-field"><label>Players</label>${seg('seats', [2, 3, 4, 5, 6].map(n => [n, String(n)]))}</div>
            <p class="rb-note">${icon('map-pin', 14)} The first player to buy a land tile owns it. Owners can let others build there, and land can be shared tile by tile from its card.</p>
          </div>
        </div>
      </div></div>
      <div class="rb-new-foot"><button class="rb-btn" data-back>${icon('chevron-left', 18)}Back</button><button class="rb-btn rb-primary" data-start ${busy ? 'disabled' : ''}>${icon('users', 18)}Host</button></div>`;
      const cv = el.querySelector('[data-map]');
      if (cv) requestAnimationFrame(() => paintMap(cv, generateRegion({ seed: st.seed, kind: st.kind })));
      el.querySelector('#rb-tg-seed')?.addEventListener('change', e => { st.seed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 1)); draw(); });
      el.querySelector('[data-rname]').addEventListener('input', e => { st.name = e.target.value; });
      el.querySelectorAll('input[name=rb-tg-save]').forEach(r => r.addEventListener('change', () => { st.slot = r.value; }));
    };
    draw();
    el.onclick = async e => {
      const o = e.target.closest('[data-o]');
      if (o) { const raw = o.dataset.v; prefs[o.dataset.o] = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw; savePrefs(); draw(); return; }
      const f = e.target.closest('[data-from]');
      if (f && !f.disabled) { st.from = f.dataset.from; draw(); return; }
      const k = e.target.closest('[data-kind]');
      if (k) { st.kind = k.dataset.kind; draw(); return; }
      if (e.target.closest('[data-reroll]')) { st.seed = Math.floor(Math.random() * 99999) + 1; draw(); return; }
      if (e.target.closest('[data-back]')) { status = ''; openLobby(); return; }
      if (e.target.closest('[data-start]')) {
        busy = true; status = 'Making the region…'; draw();
        const opts = { name: cleanName(st.name, 28) || null, pname: myName(), shared: prefs.shared, speedBy: prefs.speedBy, public: prefs.public, seats: prefs.seats };
        let r;
        if (st.from === 'save') {
          const data = st.slot ? await app.saves.read(st.slot) : null;
          if (!data) { busy = false; status = 'That save could not be read.'; draw(); return; }
          r = await line().load(data, { ...opts, name: opts.name || app.saves.list().find(s => s.slot === st.slot)?.name });
        } else r = await line().newGame({ ...opts, seed: st.seed, kind: st.kind });
        if (!r.ok) { busy = false; status = r.why; if (app.mode === 'host') draw(); else openLobby(); return; }
        entered();
        if (st.from === 'new') app.hud?.setGroup?.('land');
        openPlayers();
      }
    };
  }
  function paintMap(cv, W) {
    const g = cv.getContext('2d'), img = g.createImageData(N, N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x, h = W.H[z * (N + 1) + x];
      let c;
      if (W.water[i] === WATER.SEA) c = [38, 78, 132]; else if (W.water[i]) c = [62, 128, 186];
      else { const l = W.land[i]; c = l === LAND.FOREST ? [52, 98, 52] : l === LAND.FARM ? [168, 164, 96] : l === LAND.ROCK ? [130, 124, 118] : l === LAND.SAND ? [216, 202, 152] : [108, 150, 82]; const k = 0.78 + Math.min(1, h / 220) * 0.45; c = c.map(v => Math.min(255, v * k)); if (h > 235) c = [236, 238, 240]; }
      if (x % PARCEL === 0 || z % PARCEL === 0) c = c.map(v => v * 0.75);
      const o = i * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    const t = makeCanvas(N, N); t.getContext('2d').putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, cv.width, cv.height);
  }

  // ------------------------------------------------------------------ the Players window (☰ → Players)
  function openPlayers() {
    const had = app.windows.find('players');
    // money and land change as the days go: redraw when what this window shows has changed
    let sig = '', off = null;
    const w = app.windows.open({ id: 'players', title: 'Players', size: 'narrow', render: () => T.active ? roomBody() : soloBody(), onClose: () => off?.() });
    if (had) return w;
    // (on w.el: a redraw makes a new body element)
    w.el.addEventListener('click', e => onPlayersClick(e, w));
    w.el.addEventListener('input', e => { const p = e.target.dataset.giftIn; if (p) gift[p] = e.target.value.replace(/[^\d]/g, ''); });
    w.el.addEventListener('change', e => onPlayersChange(e, w));
    off = app.mirror.on('change', () => { const s = sigOf(); if (s !== sig) { sig = s; w.render(); } });
    return w;
  }
  function sigOf() {
    const M = app.mirror, r = remote?.room();
    return JSON.stringify([r?.host, r?.speed, r?.public, r?.options?.speedBy, r?.players?.map(p => [p.pid, p.online, p.name]), M.options?.sharedMoney ? Math.round(M.purse / 1000) : M.order.map(id => Math.round((M.players[id]?.money || 0) / 1000)), M.parcels.map(p => p.owner ? p.owner + p.access.join('') : '').join()]);
  }
  function roomBody() {
    const M = app.mirror, r = remote.room(); if (!r) return '<p class="rb-note">Joining…</p>';
    const me = app.pid, iHost = r.host === me, shared = !!M.options.sharedMoney;
    const myLand = M.parcels.filter(p => p.owner === me);
    if (qrOpen && qrFor !== r.code) { qrFor = r.code; qrHtml = ''; qrSvg(inviteLink(r.code)).then(s => { qrHtml = s; app.windows.find('players')?.render(); }).catch(() => { qrHtml = '<p class="rb-note">The QR code could not be drawn — copy the link instead.</p>'; app.windows.find('players')?.render(); }); }
    const st = remote.state;
    const row = p => {
      const pl = M.players[p.pid] || {}, mine = p.pid === me;
      const all = myLand.length > 0 && myLand.every(q => q.access.includes(p.pid) || q.access.includes('all'));
      const g = gift[p.pid] ?? '';
      return `<li class="rb-tg-player${p.online ? '' : ' rb-tg-away'}">
        <div class="rb-tg-ptop"><i class="rb-tg-dot" style="--c:${esc(pl.color || p.color)}"></i><b>${esc(pl.name || p.name)}</b>${mine ? '<span class="rb-tg-tag">You</span>' : ''}${p.host ? `<span class="rb-tg-tag rb-tg-hosttag">${icon('star', 12)}Host</span>` : ''}
          <span class="rb-tg-on">${p.online ? 'here' : p.kicked ? 'removed' : 'away'}</span></div>
        ${shared ? '' : `<div class="rb-tg-money">${money(pl.money || 0)}</div>`}
        ${mine || p.kicked ? '' : `<div class="rb-tg-acts">
          ${shared ? '' : `<div class="rb-tg-gift"><span class="rb-tg-giftlbl">${icon('gift', 16)}Gift</span>${GIFTS.map(a => `<button class="rb-btn rb-small" data-gift="${p.pid}" data-amt="${a}">${money(a)}</button>`).join('')}
            <input class="rb-input rb-tg-amt" data-gift-in="${p.pid}" inputmode="numeric" placeholder="Other" aria-label="Amount to give ${esc(pl.name)}" value="${esc(g)}"><button class="rb-btn rb-small rb-amber" data-gift="${p.pid}" data-amt="typed">Give</button></div>`}
          <label class="rb-tg-share"><input type="checkbox" data-share-all="${p.pid}" ${all ? 'checked' : ''} ${myLand.length ? '' : 'disabled'}><span>May build on all my land${myLand.length ? ` (${fmt(myLand.length)} ${myLand.length === 1 ? 'tile' : 'tiles'})` : ' — buy land first'}</span></label>
          ${iHost ? `<button class="rb-btn rb-small rb-danger" data-kick="${p.pid}">${icon('log-out', 16)}Remove from the region</button>` : ''}
        </div>`}
      </li>`;
    };
    return `<div class="rb-tg-invite">
        <div class="rb-tg-codebig" aria-label="Region code">${[...r.code].map(c => `<span>${c}</span>`).join('')}</div>
        <p class="rb-note">${esc(r.name)} · ${r.public ? 'public: listed for anyone' : 'invite only'} · ${fmt(r.players.filter(p => !p.kicked).length)} of ${fmt(r.seats)} players</p>
        <div class="rb-tg-row"><button class="rb-btn rb-small" data-copy>${icon('link', 16)}Copy invite link</button><button class="rb-btn rb-small" data-qr aria-pressed="${qrOpen}">${icon('qr-code', 16)}${qrOpen ? 'Hide QR code' : 'QR code'}</button></div>
        ${qrOpen ? `<div class="rb-tg-qr">${qrHtml || '<p class="rb-note">Drawing…</p>'}</div>` : ''}
        <p class="rb-tg-net rb-tg-net-${st}"><i aria-hidden="true"></i>${st === 'open' ? `Connected${remote.rtt != null ? ` · ${fmt(remote.rtt)} ms` : ''}` : st === 'connecting' ? 'Reconnecting…' : 'Not connected — trying again'}</p>
      </div>
      ${shared ? `<div class="rb-kv"><span>Shared purse</span><b>${money(M.purse)}</b></div>` : ''}
      <ul class="rb-tg-players">${r.players.map(row).join('')}</ul>
      ${r.players.length < 2 ? '<p class="rb-note">Nobody else yet — send them the code or the link.</p>' : ''}
      ${iHost ? `<div class="rb-h3">${icon('settings', 16)}Host's choices</div>
        <div class="rb-field"><label>Who can find it</label><div class="rb-seg"><button data-opt="public" data-v="false" aria-pressed="${!r.public}">Invite only</button><button data-opt="public" data-v="true" aria-pressed="${!!r.public}">Public</button></div></div>
        <div class="rb-field"><label>Who sets the speed</label><div class="rb-seg"><button data-opt="speedBy" data-v="host" aria-pressed="${r.options.speedBy !== 'anyone'}">Only the host</button><button data-opt="speedBy" data-v="anyone" aria-pressed="${r.options.speedBy === 'anyone'}">Anyone</button></div></div>` : `<p class="rb-note">${r.options.speedBy === 'anyone' ? 'Anyone can set the speed.' : 'The host sets the speed.'} Money: ${shared ? 'one shared purse' : 'your own'}.</p>`}
      <button class="rb-btn rb-block rb-danger rb-tg-leave" data-leave>${icon('log-out', 18)}Leave the region</button>`;
  }
  function soloBody() {
    return `<p>Invite friends into this region: it moves to the game server and they join with a code. Your save on this device stays as it is.</p>
      <div class="rb-field"><label for="rb-tg-pname">Your name</label><input id="rb-tg-pname" class="rb-input" data-solo-name maxlength="20" value="${esc(prefs.name)}" placeholder="The name the others see"></div>
      <div class="rb-field"><label>Money</label><div class="rb-seg"><button data-sopt="shared" data-v="false" aria-pressed="${!prefs.shared}">Own money each</button><button data-sopt="shared" data-v="true" aria-pressed="${!!prefs.shared}">One shared purse</button></div></div>
      <div class="rb-field"><label>Who sets the speed</label><div class="rb-seg"><button data-sopt="speedBy" data-v="host" aria-pressed="${prefs.speedBy !== 'anyone'}">Only me</button><button data-sopt="speedBy" data-v="anyone" aria-pressed="${prefs.speedBy === 'anyone'}">Anyone</button></div></div>
      <div class="rb-field"><label>Who can find it</label><div class="rb-seg"><button data-sopt="public" data-v="false" aria-pressed="${!prefs.public}">Invite only</button><button data-sopt="public" data-v="true" aria-pressed="${!!prefs.public}">Public</button></div></div>
      ${status ? `<p class="rb-tg-status" role="status">${esc(status)}</p>` : ''}
      <button class="rb-btn rb-primary rb-block rb-tg-open" data-open-room ${busy ? 'disabled' : ''}>${icon('users', 18)}Open this region to friends</button>`;
  }
  async function onPlayersClick(e, w) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.sopt) { const raw = b.dataset.v; prefs[b.dataset.sopt] = raw === 'true' ? true : raw === 'false' ? false : raw; savePrefs(); w.render(); return; }
    if (b.hasAttribute('data-open-room')) {
      const n = w.body.querySelector('[data-solo-name]'); if (n) { prefs.name = n.value; savePrefs(); }
      busy = true; status = 'Opening the region…'; w.render();
      app.setSpeed(0);
      const save = await app.host.save();
      const r = await line().load(save, { name: app.regionName || 'A shared region', pname: myName(), shared: prefs.shared, speedBy: prefs.speedBy, public: prefs.public, seats: MAX_SEATS });
      busy = false;
      if (!r.ok) { status = r.why; w.render(); app.setSpeed(1); return; }
      status = '';
      entered(); w.render();
      return;
    }
    if (!T.active) return;
    const r = remote.room();
    if (b.hasAttribute('data-copy')) {
      const link = inviteLink(r.code);
      try { await navigator.clipboard.writeText(link); app.toast('Invite link copied', 'good', 2000); } catch { app.toast(link, 'info', 8000); }
      return;
    }
    if (b.hasAttribute('data-qr')) { qrOpen = !qrOpen; w.render(); return; }
    if (b.dataset.opt) { const raw = b.dataset.v; remote.opt(b.dataset.opt, raw === 'true' ? true : raw === 'false' ? false : raw); return; }
    if (b.dataset.gift) {
      const to = b.dataset.gift, amt = b.dataset.amt === 'typed' ? parseInt(gift[to] || '0', 10) : +b.dataset.amt;
      if (!(amt > 0)) { app.toast('Type an amount to give', 'bad'); return; }
      const res = await remote.command({ type: 'gift', to, amount: amt });
      if (!res.ok) app.toast(res.why, 'bad');
      else { app.toast(`You gave ${app.mirror.players[to]?.name || 'them'} ${money(amt)}`, 'good', 3000); gift[to] = ''; w.render(); }
      return;
    }
    if (b.dataset.kick) {
      const who = app.mirror.players[b.dataset.kick]?.name || 'this player';
      if (await ask({ title: `Remove ${who}?`, text: 'They leave the region and cannot come back in. Their land stays theirs.', ok: 'Remove', danger: true })) remote.kick(b.dataset.kick);
      return;
    }
    if (b.hasAttribute('data-leave')) {
      if (await ask({ title: 'Leave this region?', text: 'Your seat, land and money stay yours: come back with the same code from Play together.', ok: 'Leave' })) back();
    }
  }
  async function onPlayersChange(e, w) {
    const who = e.target.dataset.shareAll; if (!who || !T.active) return;
    const res = await remote.command({ type: 'share', parcel: 'all', who, on: e.target.checked });
    if (!res.ok) { app.toast(res.why, 'bad'); w.render(); }
    else app.toast(e.target.checked ? `${app.mirror.players[who]?.name} may build on all your land` : `${app.mirror.players[who]?.name} may no longer build on your land`, 'good', 2500);
  }

  // ------------------------------------------------------------------ others' pointers, faintly in their colour
  const marks = new Map();                  // pid → { mesh, x, z, tx, tz, at }
  let curRaf = 0, lastSent = 0, lastX = -99, lastZ = -99, group = null;
  const ringGeo = new THREE.RingGeometry(0.42, 0.7, 24).rotateX(-Math.PI / 2);
  function onPointer(e) {
    if (!T.active || app.mode !== 'play' || !app.view) return;
    const t = performance.now(); if (t - lastSent < 220) return;
    const p = app.view.pick(e.clientX, e.clientY); if (!p?.inside) return;
    if (Math.abs(p.x - lastX) < 0.6 && Math.abs(p.z - lastZ) < 0.6) return;
    lastSent = t; lastX = p.x; lastZ = p.z;
    remote.cursor(p.x, p.z, app.tools?.tool?.kind || null);
  }
  function onCursor(m) {
    if (!T.active || !app.view || m.pid === app.pid) return;
    if (!group) { group = new THREE.Group(); group.renderOrder = 9; app.view.scene.add(group); }
    let k = marks.get(m.pid);
    if (!k) {
      const mat = new THREE.MeshBasicMaterial({ color: app.mirror.players[m.pid]?.color || '#ffffff', transparent: true, opacity: 0.7, depthTest: false, depthWrite: false });
      const mesh = new THREE.Mesh(ringGeo, mat); mesh.renderOrder = 9; mesh.frustumCulled = false; group.add(mesh);
      k = { mesh, x: m.x, z: m.z }; marks.set(m.pid, k);
    }
    k.tx = m.x; k.tz = m.z; k.at = performance.now();
    if (!curRaf) curRaf = requestAnimationFrame(tick);
  }
  function tick() {
    curRaf = 0;
    if (!marks.size || !app.view) return;
    const now = performance.now(), W = app.mirror.world, s = Math.max(0.6, Math.min(5, app.view.rig.dist / 70));
    for (const [pid, k] of marks) {
      const age = now - k.at;
      if (age > 8000) { dropCursor(pid); continue; }
      k.x += (k.tx - k.x) * 0.25; k.z += (k.tz - k.z) * 0.25;
      k.mesh.position.set(k.x, (W ? groundY(W, k.x, k.z) : 0) + 0.15, k.z);
      k.mesh.scale.setScalar(s);
      k.mesh.material.opacity = 0.7 * Math.min(1, (8000 - age) / 1500);
    }
    if (marks.size) curRaf = requestAnimationFrame(tick);
  }
  function dropCursor(pid) { const k = marks.get(pid); if (!k) return; group?.remove(k.mesh); k.mesh.material.dispose(); marks.delete(pid); }
  function startCursors() { const cv = document.getElementById('view'); cv?.removeEventListener('pointermove', onPointer); cv?.addEventListener('pointermove', onPointer, { passive: true }); }
  function stopCursors() { document.getElementById('view')?.removeEventListener('pointermove', onPointer); for (const pid of [...marks.keys()]) dropCursor(pid); }

  return T;
}
