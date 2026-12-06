// The page side of frame pacing (P1 2026-12-05, "runs cooler"): what the player is looking at right now (the tab
// hidden, the window not focused, a full window over the world) → the frame rate to draw at, and an optional GPU timer
// for the automatic graphics watch. The rules are pure in ./frame-pace.js.
//
//   installPacing(app)          app.pace = { cap() → fps to draw at now (0 = no limit), covered(), focused, hidden }
//   createGpuTimer(renderer)    t.begin() / t.end() around a frame; t.ms = the latest finished frame's GPU time (or
//                               null: no EXT_disjoint_timer_query_webgl2, e.g. Firefox and Safari)
import { capFor, FPS_DEFAULT } from './frame-pace.js';

// a window that hides the world: anything with an opaque shade (see-through windows like loot are .ow-clear), the
// What's new list, the creator's dialogs, the shared sign-in
const COVER = '.ow-shade:not(.ow-clear), .wn-modal, .gdlg, .rgs-signin';
const URL_FPS = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('fps') : null;   // ?fps=0|30|60|120: this visit only (tests)

export function installPacing(app) {
  if (app.pace) return app.pace;
  let focused = true, coveredNow = false, checkedAt = 0;
  addEventListener('blur', () => { focused = false; });
  addEventListener('focus', () => { focused = true; });
  addEventListener('pointerdown', () => { focused = true; }, true);
  const covered = () => {
    const now = performance.now();
    if (now - checkedAt > 250) { checkedAt = now; coveredNow = !!document.querySelector(COVER); }
    return coveredNow;
  };
  const setting = () => {
    if (URL_FPS != null && /^\d+$/.test(URL_FPS)) return Number(URL_FPS);
    const s = app.settings?.fpsCap;
    return s === 0 || s > 0 ? Number(s) : FPS_DEFAULT;
  };
  app.pace = {
    get focused() { return focused; }, get hidden() { return document.hidden; },
    setting, covered,
    cap() { return capFor({ setting: setting(), hidden: document.hidden, focused, covered: covered() }); },
  };
  return app.pace;
}

export function createGpuTimer(renderer) {
  const gl = renderer.getContext();
  const ext = gl.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if (!ext || typeof gl.createQuery !== 'function') return { ms: null, available: false, begin() {}, end() {}, dispose() {} };
  const waiting = [];
  let open = null;
  const t = {
    ms: null, available: true,
    begin() {
      // collect finished ones first (a result lands one or two frames later)
      while (waiting.length) {
        const q = waiting[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        waiting.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) t.ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
      if (waiting.length > 6) { for (const q of waiting.splice(0)) gl.deleteQuery(q); }   // a lost context or a stuck driver
      open = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, open);
    },
    end() { if (!open) return; gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(open); open = null; },
    dispose() { for (const q of waiting.splice(0)) gl.deleteQuery(q); },
  };
  return t;
}
