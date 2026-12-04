// Sound Lab — the music review page (music.html): play each mood, test the cross-fades and the ducking, watch the level.
// window.musicDemo = { music, pick(mood), toggle(source, mood), stinger(name), state() } for tests and the console.
import { Music } from './music.js';
import { PRIORITY } from './music-core.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { menu: 'Menu', town: 'Town', explore: 'Wilds', night: 'Night', dungeon: 'Dungeon', combat: 'Fight', boss: 'Boss' };
const STING = { victory: 'Victory', 'victory.boss': 'Boss beaten', levelup: 'Level up', quest: 'Quest done', defeat: 'Defeat' };
const SOURCES = [['place', 'town', 'In a town'], ['place', 'explore', 'Out in the wilds'], ['place', 'dungeon', 'In a dungeon'], ['time', 'night', 'It is night'], ['fight', 'combat', 'A fight is on'], ['boss', 'boss', 'A boss is in it'], ['screen', 'menu', 'On a menu screen']];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtDb = d => (Number.isFinite(d) ? `${d.toFixed(1).replace('-', '−')} dB` : '−∞ dB');

const music = await Music.create({ set: 'medieval', volume: 0.7 });
const cat = music.catalog;
const active = new Map();   // source → mood (the situation toggles)
const log = [];

function pick(mood) {
  active.clear(); music.setMood(mood);
  if (!music.unlocked) music.unlock();
  render();
}
function toggle(source, mood) {
  if (active.get(source) === mood) { active.delete(source); music.release(source); }
  else { active.set(source, mood); music.request(source, mood); }
  if (!music.unlocked) music.unlock();
  render();
}

function renderSets() {
  $('sets').innerHTML = Object.entries(cat.sets).map(([id, s]) => `<button type="button" data-set="${id}" class="${music.setId === id ? 'on' : ''}">${esc(s.name)}</button>`).join('');
  $('set-about').textContent = music.set.about || '';
  $('sets').querySelectorAll('[data-set]').forEach(b => { b.onclick = () => { music.setSet(b.dataset.set); renderAll(); }; });
}
function renderMoods() {
  const st = music.state(), moods = Object.keys(PRIORITY).sort((a, b) => PRIORITY[a] - PRIORITY[b]);
  $('moods').innerHTML = moods.map(m => {
    const has = music.set.moods[m]?.length;
    const n = has ? `${has} track${has > 1 ? 's' : ''}` : `no track → ${NAMES[playableName(m)] || 'none'}`;
    return `<button type="button" data-mood="${m}" class="${st.mood === m ? 'on' : ''} ${st.playing === m ? 'playing' : ''}"><b>${NAMES[m]}</b><small>${esc(n)}</small></button>`;
  }).join('');
  $('moods').querySelectorAll('[data-mood]').forEach(b => { b.onclick = () => pick(b.dataset.mood); });
}
function playableName(m) { const chain = { boss: 'combat', combat: 'explore', dungeon: 'night', night: 'explore', town: 'explore', menu: 'explore' }; for (let x = chain[m], n = 0; x && n < 8; x = chain[x], n++) if (music.set.moods[x]?.length) return x; return null; }
function renderSources() {
  $('sources').innerHTML = SOURCES.map(([s, m, label]) => `<button type="button" data-src="${s}" data-m="${m}" class="${active.get(s) === m ? 'on' : ''}"><b>${esc(label)}</b><small>${esc(s)} → ${esc(NAMES[m])}</small></button>`).join('');
  $('sources').querySelectorAll('[data-src]').forEach(b => { b.onclick = () => toggle(b.dataset.src, b.dataset.m); });
}
function renderStingers() {
  $('stingers').innerHTML = Object.entries(music.set.stingers).map(([k, id]) => `<button type="button" data-sting="${k}"><b>${esc(STING[k] || k)}</b><small>${esc(cat.tracks[id].dur.toFixed(1))} s · ${esc(cat.tracks[id].author)}</small></button>`).join('');
  $('stingers').querySelectorAll('[data-sting]').forEach(b => { b.onclick = () => { if (!music.unlocked) music.unlock(); if (!music.stinger(b.dataset.sting)) setStatus('Turn the music on (unmute, volume up) to hear a stinger.'); }; });
}
function renderTracks() {
  const st = music.state(), mine = Object.entries(cat.tracks).filter(([, t]) => t.set === music.setId);
  $('tracks').innerHTML = mine.map(([id, t]) => {
    const role = t.kind === 'stinger' ? `Stinger: ${Object.entries(music.set.stingers).filter(([, v]) => v === id).map(([k]) => STING[k] || k).join(', ')}` : `Mood: ${Object.entries(music.set.moods).filter(([, v]) => v.includes(id)).map(([k]) => NAMES[k]).join(', ')}`;
    return `<div class="mu-track ${st.track === id ? 'playing' : ''}"><b>${esc(t.title)}</b><span>${esc(t.author)} · <a href="${esc(t.page)}" target="_blank" rel="noopener">${esc(t.license)}</a></span>
      <span class="mu-meta">${esc(role)}</span>
      <span class="mu-meta">${mmss(t.dur)} · ${t.lufs} LUFS · peak ${t.peak} dB · ${t.bpm ? `${t.bpm} bpm (switches on its beat)` : 'no steady beat found (switches straight away)'} · ${(t.bytes / 1048576).toFixed(1)} MB</span></div>`;
  }).join('');
}
function renderLog() {
  $('log').innerHTML = log.slice(-30).reverse().map(l => `<li>${esc(l)}</li>`).join('') || '<li class="muted">Nothing yet — tap a mood.</li>';
}
function render() { renderMoods(); renderSources(); renderRequests(); }
function renderRequests() {
  const st = music.state();
  $('requests').textContent = st.requests.length ? `Asking: ${st.requests.map(r => `${r.source} → ${NAMES[r.mood]}${r.left != null ? ` (lets go in ${r.left.toFixed(1)} s)` : ''}`).join(' · ')}. Winning: ${NAMES[st.mood] || 'nothing'}.` : 'No requests.';
}
function renderAll() { renderSets(); render(); renderStingers(); renderTracks(); renderLog(); }
function setStatus(t) { $('status').textContent = t; }

let lastSwitchAt = null;
music.onChange(m => {
  const s = m.state().lastSwitch;
  if (s && s.at !== lastSwitchAt) {
    lastSwitchAt = s.at;
    const how = s.align === 'track-end' ? 'next track' : s.align === 'none' ? 'at once' : `on the ${s.align} (waited ${s.waited.toFixed(2)} s)`;
    log.push(`${NAMES[s.from] || 'silence'} → ${NAMES[s.to] || 'silence'}: ${how}, fade out ${s.fadeOut} s, fade in ${s.fadeIn} s`);
    renderLog(); renderTracks(); render();
  }
});

$('vol').oninput = () => { music.setVolume(+$('vol').value); $('vol-v').textContent = `${Math.round($('vol').value * 100)}%`; };
$('mute').onchange = () => music.setMuted($('mute').checked);
$('duck').onchange = () => music.duck('dialog', $('duck').checked, 'dialog');
$('voice').onchange = () => music.duck('voice', $('voice').checked, 'voice');

function frame() {
  const st = music.state(), t = st.track && cat.tracks[st.track];
  $('now-mood').textContent = st.playing ? `${NAMES[st.playing]}${st.pending ? ` → ${NAMES[st.pending.mood] || 'silence'} in ${st.pending.in.toFixed(1)} s` : ''}${st.stinger ? ` + ${STING[st.stinger] || st.stinger}` : ''}` : st.unlocked ? (st.muted ? 'Muted' : 'Silent') : 'Tap a mood to start';
  $('now-title').textContent = t ? t.title : '—';
  $('now-by').textContent = t ? `${t.author} · CC0` : '';
  $('now-pos').style.width = t ? `${Math.min(100, (st.pos / t.dur) * 100)}%` : '0';
  $('now-time').textContent = mmss(st.pos); $('now-end').textContent = t ? mmss(t.dur) : '0:00';
  $('now-bpm').textContent = t?.bpm ? `${t.bpm} bpm` : '';
  const lv = music.meter(), pct = d => (Number.isFinite(d) ? Math.max(0, Math.min(100, (d + 60) / 60 * 100)) : 0);
  $('meter-rms').style.width = `${pct(lv.rms)}%`; $('meter-peak').style.left = `${pct(lv.peak)}%`;
  $('meter-db').textContent = `${fmtDb(lv.rms)} average · ${fmtDb(lv.peak)} peak`;
  $('duck-v').textContent = `${Math.round(st.duck * 100)}%`;
  renderRequests();
  requestAnimationFrame(frame);
}
renderAll();
setStatus(`${Object.keys(cat.tracks).length} files · every one CC0`);
requestAnimationFrame(frame);
window.musicDemo = { music, pick, toggle, stinger: n => music.stinger(n), state: () => music.state(), meter: () => music.meter(), log };
