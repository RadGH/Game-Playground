// Rogueloot page: title -> game. Solo runs the room code in a Worker; online talks to the room server. Either way the
// page sends inputs and draws snapshots, predicting its own walking with the SAME rule the sim uses (js/sim/move.js).
import { createScene, buildArea } from './scene.js';
import { createActors } from './actors.js';
import { createInput } from './input.js';
import { createTouch, isTouch } from './touch.js';
import { openSolo, openOnline, serverAvailable } from './link.js';
import { createMenu, openReport, news, credits } from './menu.js';
import { testField } from '../sim/area.js';
import { walk, PLAYER_RADIUS } from '../sim/move.js';
import { DT } from '../sim/world.js';
import { loadLookData, randomLook, RACE_NAMES } from '../../../knockabout/js/client/look.js';
import { cleanCode } from '../net/protocol.js';
import { qrSvg, joinUrl } from '../../../tumblefair/js/client/qr.js';

const $ = s => document.querySelector(s);
const store = { get(k, d) { try { const v = localStorage.getItem('rogueloot.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('rogueloot.' + k, JSON.stringify(v)); } catch { /* private */ } } };
const ONLINE = serverAvailable();
document.body.classList.toggle('no-server', !ONLINE);

const quality = store.get('quality', isTouch() ? 'low' : 'high');
const view = createScene($('#view'), { quality });
const actors = createActors(view, $('#tags'));
const input = createInput();
const touch = createTouch($('#touch'), input);

// ---- title -----------------------------------------------------------------------------------------------------------
let look = store.get('look', null);
$('#name').value = store.get('name', '');
const showLook = () => { $('#look-race').textContent = look ? `${RACE_NAMES[look.race] || 'Human'} wanderer` : ''; };
loadLookData().then(() => { if (!look) { look = randomLook(); store.set('look', look); } showLook(); });
$('#reroll').onclick = () => { look = randomLook(); store.set('look', look); showLook(); };
$('#news-slot').append(news.button({ label: "What's new" }));
$('#credits').onclick = () => credits.open();
const character = () => { const name = $('#name').value.trim().slice(0, 20) || 'Wanderer'; store.set('name', name); return { name, look }; };
const titleMsg = t => { $('#title-msg').textContent = t || ''; };

// ---- the game --------------------------------------------------------------------------------------------------------
const G = { link: null, lobby: null, me: null, host: null, isPublic: false, area: null, areaGroup: null, code: null, seq: 0, pending: [], acc: 0, lastSnap: 0, roster: new Map(), ping: null, retry: null };
const wantCode = cleanCode(new URLSearchParams(location.search).get('code'));
if (wantCode.length === 4 && ONLINE) $('#code').value = wantCode;

/** The online link: opened at load (so a seat kept for this browser is offered back at once) and reused for every game. */
function online() {
  if (G.lobby && G.lobby.alive) return G.lobby;
  const link = openOnline(); link.alive = true; link.on = onMessage;
  link.ready.catch(e => titleMsg(e.message));
  G.lobby = link;
  return link;
}
function start(link, first) {
  titleMsg('');
  G.link = link; link.on = onMessage;
  link.ready.then(() => link.send(first)).catch(e => titleMsg(e.message));
}
$('#solo').onclick = () => start(openSolo(), { t: 'create', character: character() });
$('#host').onclick = () => start(online(), { t: 'create', public: $('#host-public').checked, character: character() });
$('#join').onclick = () => { const code = cleanCode($('#code').value); if (code.length !== 4) return titleMsg('Type the 4-letter code.'); start(online(), { t: 'join', code, character: character() }); };
$('#code').addEventListener('keydown', e => { if (e.key === 'Enter') $('#join').click(); });
$('#find').onclick = () => { const l = online(); G.link = l; l.ready.then(() => l.send({ t: 'list' })); };
if (ONLINE) online();

function onMessage(m) {
  if (m.t === 'err') { titleMsg(m.msg); if (G.me == null && G.link?.kind === 'solo') { G.link.close(); G.link = null; } return; }
  if (m.t === 'resume') { if (!G.me) start(online(), { t: 'join', code: m.code, character: character() }); return; }
  if (m.t === 'joined') return enterGame(m);
  if (m.t === 'snap') return onSnap(m);
  if (m.t === 'left') { actors.remove(m.id); return; }
  if (m.t === 'roster') { G.roster = new Map(m.players.map(p => [p.id, p])); G.host = m.host; G.isPublic = m.public; for (const p of m.players) actors.get(p.id)?.tag.classList.toggle('away', !!p.away); refreshInvite(); return; }
  if (m.t === 'list') return showList(m.rooms);
  if (m.t === 'pong') { G.ping = performance.now() - m.at; return; }
  if (m.t === 'removed') { leaveGame(); titleMsg(m.msg); return; }
  if (m.t === 'closed') {
    if (G.lobby) G.lobby.alive = false;
    if (G.me && G.code) reconnect();
    else if (G.me) { leaveGame(); titleMsg('Lost the connection to the game.'); }
  }
}
/** The socket dropped mid-game: the server keeps our seat for 90 s, so keep knocking until we are back in it. */
function reconnect() {
  if (G.retry) return;
  const code = G.code, until = performance.now() + 85_000;
  banner('Reconnecting…');
  G.retry = setInterval(() => {
    if (G.lobby?.alive && G.me && G.link === G.lobby) return;
    if (performance.now() > until) { clearInterval(G.retry); G.retry = null; banner(null); leaveGame(); titleMsg('Lost the connection to the game.'); return; }
    const l = online(); G.link = l; l.ready.then(() => l.send({ t: 'join', code, character: character() })).catch(() => {});
  }, 2500);
}
function banner(text) { let b = $('#banner'); if (!b) { b = document.createElement('div'); b.id = 'banner'; document.body.append(b); } b.textContent = text || ''; b.hidden = !text; }
function showList(rooms) {
  const root = document.createElement('div'); root.className = 'modal';
  root.innerHTML = `<div class="panel"><h2>Find a game</h2>${rooms.length ? `<div class="menu-list">${rooms.map(r => `<button data-code="${r.code}">${esc(r.host)}'s game · ${r.players}/4 · ${esc(r.area)}</button>`).join('')}</div>` : '<p>No public games right now. Host one and tick “List it publicly”.</p>'}<div class="btns" style="margin-top:12px"><button data-close>Close</button></div></div>`;
  root.addEventListener('click', e => { const c = e.target.closest('[data-code]')?.dataset.code; if (c) { root.remove(); start(online(), { t: 'join', code: c, character: character() }); } else if (e.target === root || e.target.closest('[data-close]')) root.remove(); });
  document.body.append(root); root.querySelector('button')?.focus();
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let inviteEl = null;
async function openInvite() {
  inviteEl?.remove();
  inviteEl = document.createElement('div'); inviteEl.className = 'modal invite';
  const url = joinUrl(G.code);
  inviteEl.innerHTML = `<div class="panel"><h2>Invite friends</h2><div class="qr"></div><p class="code-big">${G.code}</p><p class="url">${esc(url)}</p>
    <div class="btns"><button class="copy">Copy link</button><button class="big-qr">Big QR</button></div><div class="host-only"></div><div class="btns" style="margin-top:12px"><button data-close class="primary">Done</button></div></div>`;
  inviteEl.addEventListener('click', e => { if (e.target === inviteEl || e.target.closest('[data-close]')) { inviteEl.remove(); inviteEl = null; } });
  document.body.append(inviteEl);
  const svg = await qrSvg(url).catch(() => ''); inviteEl?.querySelector('.qr') && (inviteEl.querySelector('.qr').innerHTML = svg);
  inviteEl.querySelector('.copy').onclick = e => { navigator.clipboard?.writeText(url).then(() => { e.target.textContent = 'Copied!'; }).catch(() => {}); };
  inviteEl.querySelector('.big-qr').onclick = () => inviteEl.classList.toggle('huge');
  refreshInvite();
}
function refreshInvite() {
  const box = inviteEl?.querySelector('.host-only'); if (!box) return;
  if (G.host !== G.me) { box.innerHTML = ''; return; }
  const others = [...G.roster.values()].filter(p => p.id !== G.me);
  box.innerHTML = `<label class="row"><input type="checkbox" class="pub" ${G.isPublic ? 'checked' : ''}> List this game publicly</label>${others.map(p => `<div class="who">${esc(p.name)}${p.away ? ' (away)' : ''} <button data-rm="${p.id}">Remove</button></div>`).join('')}`;
  box.querySelector('.pub').onchange = e => G.link.send({ t: 'host', public: e.target.checked });
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => G.link.send({ t: 'host', remove: b.dataset.rm }));
}
setInterval(() => { if (G.me && G.link?.kind === 'online' && G.link.alive) G.link.send({ t: 'ping', at: performance.now() }); }, 3000);

function enterGame(m) {
  if (G.retry) { clearInterval(G.retry); G.retry = null; banner(null); }
  const again = G.me === m.you && G.area;
  G.me = m.you; G.code = G.link.kind === 'online' ? m.code : null; G.host = m.host; G.pending = [];
  if (again) return;
  G.area = testField(m.seed);
  if (G.areaGroup) view.scene.remove(G.areaGroup);
  G.areaGroup = buildArea(view, G.area);
  $('#title').hidden = true; $('#hud').hidden = false;
  $('.hud-area').textContent = G.area.name;
  const codeEl = $('.hud-code'); codeEl.hidden = !G.code; codeEl.textContent = G.code ? `Code ${G.code}` : ''; codeEl.onclick = openInvite;
  touch.show(isTouch());
  if (G.code) history.replaceState(null, '', `?code=${G.code}`);
}
function leaveGame() {
  try { G.link?.send({ t: 'leave' }); } catch { /* closed */ }
  if (G.link?.kind === 'solo') G.link.close();
  G.link = null; G.me = null; G.code = null; G.area = null;
  for (const id of [...actors.list.keys()]) actors.remove(id);
  $('#title').hidden = false; $('#hud').hidden = true; touch.show(false);
  history.replaceState(null, '', location.pathname);
}
function onSnap(s) {
  const now = performance.now();
  G.lastSnap = now;
  const seen = new Set();
  for (const p of s.players) {
    seen.add(p.id);
    let a = actors.get(p.id);
    if (!a) { a = actors.add(p.id, { name: p.name, look: p.id === G.me ? look : (G.roster?.get(p.id)?.look || null), me: p.id === G.me }); a.x = p.x; a.z = p.z; a.yaw = p.yaw; if (p.id === G.me) view.snapTo(p.x, p.z); }
    if (p.id === G.me) {
      // reconcile: start from the server's answer, re-walk the inputs it has not applied yet
      const ghost = { x: p.x, z: p.z, yaw: p.yaw, r: PLAYER_RADIUS };
      G.pending = G.pending.filter(i => i.seq > p.seq);
      for (const i of G.pending) walk(G.area, ghost, i.mx, i.mz, DT);
      const err = Math.hypot(ghost.x - a.x, ghost.z - a.z);
      if (err > 1.5) { a.x = ghost.x; a.z = ghost.z; } else if (err > 0.02) { a.x += (ghost.x - a.x) * 0.3; a.z += (ghost.z - a.z) * 0.3; }
    } else actors.push(p.id, p, now);
  }
  for (const id of [...actors.list.keys()]) if (!seen.has(id)) actors.remove(id);
}
function fixedStep() {
  const a = actors.get(G.me); if (!a || !G.area) return;
  const mv = input.move(), [mx, mz] = view.screenToWorld(mv.x, mv.y);
  G.seq++;
  G.link.send({ t: 'input', mx: +mx.toFixed(3), mz: +mz.toFixed(3), seq: G.seq });
  G.pending.push({ seq: G.seq, mx, mz }); if (G.pending.length > 60) G.pending.shift();
  walk(G.area, a, mx, mz, DT);
}

let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (input.take('menu')) menu.open();
  if (G.me && G.link) {
    G.acc += dt;
    while (G.acc >= DT) { G.acc -= DT; fixedStep(); }
    const me = actors.get(G.me); if (me) view.follow(me.x, me.z, dt);
  }
  actors.update(dt, t - 110);
  view.render();
}
requestAnimationFrame(frame);

const menu = createMenu([
  { label: 'Resume', act: () => {} , when: () => !!G.me },
  { label: 'Invite friends', when: () => !!G.code, act: () => openInvite() },
  { label: "What's new", act: () => news.open() },
  { label: 'Report a bug', act: () => openReport({ debug, shot }) },
  { label: `Graphics: ${quality === 'low' ? 'Low' : 'High'} (tap to switch, reloads)`, act: () => { store.set('quality', quality === 'low' ? 'high' : 'low'); location.reload(); } },
  { label: 'Credits', act: () => credits.open() },
  { label: 'Leave game', when: () => !!G.me, act: leaveGame },
]);
addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.modal')) menu.open(); });

function shot() {
  try { view.render(); const src = view.renderer.domElement, k = Math.min(1, 900 / Math.max(src.width, src.height)); const c = document.createElement('canvas'); c.width = src.width * k; c.height = src.height * k; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.72); } catch { return null; }
}
function debug() { return { screen: G.me ? 'game' : 'title', link: G.link?.kind || null, code: G.code, me: G.me, players: actors.list.size, quality, build: document.documentElement.dataset.build || 'dev' }; }

// Claude's game-eye MCP reads the game through this
window.gameEye = {
  state: () => {
    const me = actors.get(G.me);
    return { screen: G.me ? 'game' : 'title', link: G.link?.kind || null, code: G.code, host: G.host === G.me, ping: G.ping && Math.round(G.ping), reconnecting: !!G.retry, area: G.area?.id || null, me: me ? { x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), moving: !!me.moving, bodyReady: !!me.body } : null, players: [...actors.list.values()].map(a => ({ id: a.id, x: +a.x.toFixed(2), z: +a.z.toFixed(2) })) };
  },
  health: () => ({ ok: true, errors: 0 }),
};
