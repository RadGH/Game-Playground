// Notifications (PLAN §2.21): the world says it first; the Log holds everything routine; a toast is rare.
//   • at most ONE toast on screen (under the clock, one line ≤ 48 characters, 3 s; 4 s with a "Go there" tap)
//   • a queue of at most 3 — when a 4th arrives the oldest waiting one drops into the Log
//   • the same key never queues twice within 30 s (a refusal: once in 10 s)
//   • nothing shows while a window or dialog is open — they wait; one that waited longer than 10 s goes to the Log only
//   • journal-only kinds (sales, purchases, gifts, friendship, XP, produce, letters, prices, level-ups…) NEVER toast
// The core is pure and clocked from outside (`now` in ms), so it is unit-tested (tests/client/ui-notify.test.mjs).
//
//   const n = createNotifier({ tuning, settings: () => ({ coopArrivals, forecastWarnings }), blocked: () => windowsOpen() > 0,
//                              show: t => …, hide: () => …, log: ev => … });
//   n.push(ev, now)     ev = a DOWN `ev` message { kind, key, text, toast?, data? } (or { kind, key, text } from the client)
//   n.tick(now)         call every frame (or ~4×/s): expires the toast, shows the next, drops stale ones to the Log
//   n.current / n.queue the state (for tests and the HUD)
import { esc } from './kit.js';
import { glyph } from './icons.js';

/** Kinds that may toast without the sim asking (a refusal, something done without you, co-op comings and goings…). */
export const TOAST_KINDS = new Set(['refused', 'passed_out', 'vehicle_home', 'player_join', 'player_leave', 'host', 'forecast_warning', 'festival']);
/** Kinds that only ever go to the Log / journal, even if a message says toast: true (PLAN §2.21 "Never toasts"). */
export const LOG_ONLY = new Set(['harvested', 'sold', 'bought', 'gift', 'mail', 'level_up', 'farm_level', 'perk_ready', 'thought', 'sound', 'first', 'intro', 'strike']);
export const MAX_CHARS = 48;

const tv = (tuning, key, d) => { const v = tuning?.[key]; return typeof v === 'number' ? v : typeof v?.value === 'number' ? v.value : d; };

/** Does this event become a toast at all? (settings: coopArrivals / forecastWarnings on by default; refusals always.) */
export function wantsToast(ev, settings = {}) {
  if (!ev || LOG_ONLY.has(ev.kind)) return false;
  if ((ev.kind === 'player_join' || ev.kind === 'player_leave' || ev.kind === 'host') && settings.coopArrivals === false) return false;
  if (ev.kind === 'forecast_warning' && settings.forecastWarnings === false) return false;
  return TOAST_KINDS.has(ev.kind) || ev.toast === true;
}

/** One line, ≤ 48 characters, cut at a word with an ellipsis. */
export function toastText(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= MAX_CHARS) return s;
  const cut = s.slice(0, MAX_CHARS - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > 24 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
}

export function createNotifier({ tuning = null, settings = () => ({}), blocked = () => false, show = () => {}, hide = () => {}, log = () => {} } = {}) {
  const T = {
    showMs: tv(tuning, 'notify.toastSeconds', 3) * 1000,
    queueMax: tv(tuning, 'notify.queueMax', 3),
    dedupeMs: tv(tuning, 'notify.dedupeSeconds', 30) * 1000,
    staleMs: tv(tuning, 'notify.staleSeconds', 10) * 1000,
  };
  const REFUSE_MS = 10000;
  const queued = new Map();                 // key → when it last queued (dedupe)
  const n = {
    current: null,                          // { ev, text, at, until }
    queue: [],                              // [{ ev, text, at }]
    shown: 0,
    push(ev, now) {
      if (!ev) return false;
      const key = ev.key || `${ev.kind}:${ev.text}`;
      if (!wantsToast(ev, settings())) { log(ev); return false; }
      const last = queued.get(key);
      const gap = ev.kind === 'refused' ? REFUSE_MS : T.dedupeMs;
      if (last != null && now - last < gap) return false;                  // the same thing again: nothing new to say
      if (n.current?.key === key || n.queue.some(q => q.key === key)) return false;
      queued.set(key, now);
      n.queue.push({ ev, key, text: toastText(ev.text || ''), at: now });
      while (n.queue.length > T.queueMax) log(n.queue.shift().ev);          // the oldest waiting drops into the Log
      n.tick(now);
      return true;
    },
    tick(now) {
      if (n.current && now >= n.current.until) { n.current = null; hide(); }
      // waiting too long (a window was open) → the Log only
      for (let i = n.queue.length - 1; i >= 0; i--) if (now - n.queue[i].at > T.staleMs) log(n.queue.splice(i, 1)[0].ev);
      if (n.current || !n.queue.length) return;
      if (blocked()) return;                                               // no toasts over a window or dialog
      const q = n.queue.shift();
      const ms = q.ev.go ? T.showMs + 1000 : T.showMs;
      n.current = { ...q, until: now + ms };
      n.shown++;
      show(n.current);
    },
    /** A window opened over a showing toast: put it away (it already said its piece). */
    clear() { if (n.current) { n.current = null; hide(); } },
  };
  return n;
}

/** The HUD's toast slot: draws n.current (the "Go there" chip when the event has `go`). */
export function toastHtml(cur) {
  if (!cur) return '';
  return `<div class="lf-toast${cur.ev.kind === 'refused' ? ' is-refused' : ''}" role="status">${esc(cur.text)}${cur.ev.go ? `<button type="button" class="lf-toast-go" data-go>${glyph('pin', 14)}<span>Go there</span></button>` : ''}</div>`;
}
