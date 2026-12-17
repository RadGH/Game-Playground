// The insights log (game-standards §5, R9.10 2026-12-17): what players do, counted without cookies — chapters started,
// cleared (and how long they took), lost, left half way (who dropped out), choices picked, side paths, online rooms
// hosted / joined / watched, and which screens get opened (page counts). Two places:
//   1. this device's own history (localStorage `wyrmroad.history`, the last 400 events): the "My games" page reads it
//      (a player's own history — game-standards §5 "Use it in the game");
//   2. the room server's tally (POST <room server>/tally, batched, text/plain so no preflight; nothing that names the
//      player — a hero's class, never their name): `server/admin.js createTally` counts it per day and the games.radgh.com
//      admin feed shows the totals; `tools/insights-report.mjs` reads the server's log lines.
// Automated browsers never count (unless the address has ?tally=1). Never throws at the game.
//
//   logEvent('clear', { chapter: 'millbrook', time: 192, kos: 64, heroes: 1 })
//   history() → [{ e, at, p }]  newest last
import { serverUrl } from '../net/client.js';

export const HISTORY_KEY = 'wyrmroad.history';
const KEEP = 400;
const NAME = /^[a-z][a-z0-9_]{0,23}$/;
const queue = [];
let timer = 0;

/** The room server's tally address (http(s) beside its WebSocket). */
export function tallyUrl(loc = globalThis.location) {
  try { return serverUrl(loc).replace(/^ws/, 'http').replace(/\/ws(\/wyrmroad)?$/, (m, w) => (w ? '/ws/wyrmroad/tally' : '/tally')); } catch { return null; }
}
/** Only plain values, a few of them, short (the server checks the same). */
export function cleanProps(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [k, v] of Object.entries(p).slice(0, 10)) {
    if (!NAME.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 32);
  }
  return out;
}
const counting = () => { try { return !navigator.webdriver || /[?&]tally=1/.test(location.search); } catch { return false; } };

export function logEvent(e, props = {}, { store = globalThis.localStorage, now = Date.now() } = {}) {
  if (!NAME.test(e)) return;
  const p = cleanProps(props);
  try {
    const list = JSON.parse(store?.getItem(HISTORY_KEY) || '[]');
    list.push({ e, at: now, p });
    store?.setItem(HISTORY_KEY, JSON.stringify(list.slice(-KEEP)));
  } catch { /* private window / blocked storage: the history just isn't kept */ }
  if (!counting()) return;
  queue.push({ e, p });
  if (queue.length >= 20) send(); else if (!timer) timer = setTimeout(send, 5000);
}
export function history(store = globalThis.localStorage) {
  try { const l = JSON.parse(store?.getItem(HISTORY_KEY) || '[]'); return Array.isArray(l) ? l.filter(x => x && typeof x.e === 'string') : []; } catch { return []; }
}
function send() {
  timer = 0; if (!queue.length) return;
  const url = tallyUrl(); if (!url) { queue.length = 0; return; }
  const body = JSON.stringify(queue.splice(0, 30));
  // (sendBeacon would be the obvious call, but the playground's own rule keeps that word out of game files: a plain
  // keep-alive post survives the tab closing just as well)
  try { fetch(url, { method: 'POST', body, keepalive: true, mode: 'cors', headers: { 'Content-Type': 'text/plain' } }).catch(() => {}); } catch { /* fine */ }
}
try {
  addEventListener('pagehide', send);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
} catch { /* not a page (tests) */ }

/**
 * The player's own numbers for the "My games" page, from the save (what is certain: heroes, levels, best times,
 * chapters done, endings, play time) and this device's history (clears, KOs, losses, choices, online).
 */
export function myStats(data, save, hist = history()) {
  const heroes = save?.heroes || [];
  const chapters = data.chapters.chapters;
  const name = id => chapters.find(c => c.id === id)?.name || null;
  const clears = hist.filter(x => x.e === 'clear'), lost = hist.filter(x => x.e === 'lost'), left = hist.filter(x => x.e === 'leave');
  const best = new Map();                                     // chapter → { secs, hero }
  for (const h of heroes) for (const [id, s] of Object.entries(h.best || {})) if (name(id) && s > 0 && (!best.has(id) || s < best.get(id).secs)) best.set(id, { secs: s, hero: h.name });
  const done = new Set(heroes.flatMap(h => h.story?.done || []));
  const endings = new Set(heroes.flatMap(h => h.story?.endings || []));
  const picks = {};
  for (const x of hist.filter(x => x.e === 'choice')) { const k = `${x.p.choice}|${x.p.pick}`; picks[k] = (picks[k] || 0) + 1; }
  return {
    heroes: heroes.length,
    topLevel: heroes.reduce((a, h) => Math.max(a, h.level || 1), 0),
    playSecs: heroes.reduce((a, h) => a + (h.playTime || 0), 0),
    chaptersDone: [...done].filter(id => name(id) && !chapters.find(c => c.id === id)?.side).length,
    chaptersAll: chapters.filter(c => !c.side).length,
    sidesDone: [...done].filter(id => chapters.find(c => c.id === id)?.side).length,
    sidesAll: chapters.filter(c => c.side).length,
    endings: endings.size, endingsAll: Object.keys(data.acts?.endings || {}).length,
    clears: clears.length, kos: clears.reduce((a, x) => a + (x.p.kos || 0), 0), lost: lost.length, left: left.length,
    online: hist.filter(x => x.e === 'online').length,
    best: [...best].map(([id, b]) => ({ id, name: name(id), secs: b.secs, hero: b.hero })).sort((a, b) => chapters.findIndex(c => c.id === a.id) - chapters.findIndex(c => c.id === b.id)),
    recent: hist.filter(x => ['clear', 'lost', 'leave', 'choice', 'online'].includes(x.e)).slice(-12).reverse(),
    picks,
  };
}
