// Send a lag report (owner 2026-12-12: "standardize adding a lag report in games too so I can give some diagnostic data
// about the low fps"). The ☰ menu's "Send a lag report" row in every game, beside "Report a bug" (game-standards §4/§5).
// It shows what the lag recorder (shared/lagmeter.js) saw over the last two minutes — a frame-time graph, the typical
// frame rate, the slowest 1 in 100 frames, the stalls and the worst frame — takes an optional line from the player, and
// sends the whole record plus a description of the device (diagnostics below) through the game's UI Kit reporter
// (report.js: kept on the device first, sent later when it cannot go now), marked kind 'lag'. Grown from Oathwild's
// win-lag.js (same graph, tiles and words).
//
//   const lag = createLagMeter(app, { renderer })            once; lag.begin(t) … lag.mid() … lag.end() every frame
//   openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: { quality }, extra: () => ({ … }) })
//   diagnostics(renderer, { settings, lag })                  the device and drawing numbers (every number rounded)
//   lagPayload(reporter, text, lag, diag, extra)              the posted JSON (pure apart from the game's context)
import { reportOutcome, REPORT_TEXT } from './report.js';

export const LAG_TEXT = {
  title: 'Send a lag report', none: 'The lag recorder starts once the game is running. Play for a minute, then open this again.',
  label: 'What were you doing when it got slow? (optional)', placeholder: 'Driving fast, turning the camera, opening the map…',
  note: 'Sends how smoothly the game ran over the last two minutes (every frame time, and what the game was doing in each slow one), your graphics settings, and what this device and its graphics card are. No picture.',
  sent: 'Thank you, your lag report was sent.', empty: '(lag report)',
};

const r0 = v => (Number.isFinite(v) ? Math.round(v) : null);
const r2 = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = n => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));

// ---- the tab hidden or the device asleep during the window: times are kept from the moment this module loads, so a
//      "low fps" that was really a background tab shows as such
const hidden = { since: null, spans: [] };
let battery = null;
if (typeof document !== 'undefined' && typeof addEventListener === 'function') {
  if (document.hidden) hidden.since = performance.now();
  addEventListener('visibilitychange', () => {
    const now = performance.now();
    if (document.hidden) hidden.since = now;
    else if (hidden.since != null) { hidden.spans.push([hidden.since, now]); hidden.since = null; if (hidden.spans.length > 50) hidden.spans.shift(); }
  });
  try { navigator.getBattery?.().then(b => { battery = b; }).catch(() => {}); } catch { /* not offered */ }
}

/** Seconds the tab spent hidden in the last `windowS` seconds (pure: spans and now passed in tests). */
export function hiddenSeconds({ spans = hidden.spans, since = hidden.since, now = performance.now(), windowS = 120 } = {}) {
  const from = now - windowS * 1000;
  let ms = 0;
  for (const [a, b] of spans) ms += Math.max(0, Math.min(b, now) - Math.max(a, from));
  if (since != null) ms += Math.max(0, now - Math.max(since, from));
  return Math.round(ms / 100) / 10;
}

/** The graphics card's name when the browser shares it (WEBGL_debug_renderer_info), else the masked one. */
export function gpuInfo(gl) {
  if (!gl) return { vendor: null, renderer: null };
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: String(gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR) || '') || null,
      renderer: String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '') || null,
      masked: !ext,
    };
  } catch { return { vendor: null, renderer: null }; }
}

/**
 * Everything about the device and the drawing that helps explain a low frame rate. Every number rounded.
 * @param {object} [renderer]       a three.js WebGLRenderer (or null on a 2D canvas page)
 * @param {object} [o]
 * @param {object} [o.settings]     the game's quality / graphics settings
 * @param {object} [o.lag]          the lag recorder (its frame cap: lag.capMs)
 * @param {number} [o.frameCap]     the page's frame-rate limit in frames a second (0 = none), when not on lag.capMs
 * @param {object} [o.env]          globals for tests: { navigator, screen, performance, innerWidth, innerHeight, devicePixelRatio, matchMedia, document, battery }
 */
export function diagnostics(renderer = null, { settings = null, lag = null, frameCap = null, env = globalThis } = {}) {
  const nav = env.navigator || {}, scr = env.screen || {}, perf = env.performance || {};
  let gl = null; try { gl = renderer?.getContext?.() || null; } catch { gl = null; }
  const info = renderer?.info || {};
  const canvas = renderer?.domElement || null;
  let maxTexture = null, webgl = null;
  if (gl) {
    try { maxTexture = r0(gl.getParameter(gl.MAX_TEXTURE_SIZE)); } catch { maxTexture = null; }
    webgl = renderer?.capabilities?.isWebGL2 ?? (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) ? 2 : 1;
  }
  const mm = q => { try { return !!env.matchMedia?.(q).matches; } catch { return null; } };
  const conn = nav.connection || null;
  const bat = env.battery !== undefined ? env.battery : battery;
  const capMs = lag?.capMs || 0;
  const cap = frameCap != null ? r0(frameCap) : capMs ? r0(1000 / capMs) : null;
  const pr = renderer?.getPixelRatio?.();
  if (typeof settings === 'function') { try { settings = settings(); } catch { settings = null; } }
  return {
    gpu: gpuInfo(gl), webgl, maxTexture,
    canvas: canvas ? [r0(canvas.width), r0(canvas.height)] : null,
    pixelRatio: r2(pr ?? null), devicePixelRatio: r2(env.devicePixelRatio ?? null),
    window: [r0(env.innerWidth), r0(env.innerHeight)], screen: [r0(scr.width), r0(scr.height)],
    settings: settings ?? null, frameCap: cap,
    draw: renderer ? {
      calls: r0(info.render?.calls), triangles: r0(info.render?.triangles), geometries: r0(info.memory?.geometries),
      textures: r0(info.memory?.textures), programs: r0(info.programs?.length),
    } : null,
    memoryMB: perf.memory ? { used: r0(perf.memory.usedJSHeapSize / 1048576), limit: r0(perf.memory.jsHeapSizeLimit / 1048576) } : null,
    cores: r0(nav.hardwareConcurrency) ?? null, deviceMemoryGB: nav.deviceMemory != null ? r2(nav.deviceMemory) : null,
    ua: nav.userAgent || '',
    power: {
      battery: bat ? { level: r0(bat.level * 100), charging: !!bat.charging } : null,
      saveData: conn ? !!conn.saveData : null, reducedMotion: mm('(prefers-reduced-motion: reduce)'),
    },
    hidden: { now: !!env.document?.hidden, seconds: env === globalThis ? hiddenSeconds() : 0 },
  };
}

/** The posted JSON: kind 'lag', the player's words, the whole recorder record (lag: { summary, stalls, frames, … }),
 *  the device (diag) and anything the game adds. No picture. */
export function lagPayload(reporter, text, lag, diag = null, extra = {}) {
  const rec = lag?.report?.()?.lag ?? null;
  return reporter.payload(String(text ?? '').trim() || LAG_TEXT.empty, { kind: 'lag', lag: rec, diag, ...extra });
}

/** The four tiles: typical frames a second, slowest 1 in 100 frames, stalls, worst frame (numbers rounded). */
export function lagTiles(summary) {
  const S = summary || {}, fm = S.frameMs || {}, st = S.stalls || {};
  return [
    { id: 'fps', value: S.fps != null ? fmtN(S.fps) : '–', label: 'frames a second (typical)', warn: S.fps != null && S.fps < 30 },
    { id: 'p99', value: fm.p99 != null ? `${fmtN(fm.p99)} ms` : '–', label: 'slowest 1 in 100 frames', warn: fm.p99 > 50 },
    { id: 'stalls', value: fmtN(st.total ?? 0), label: 'stalls (50 ms and more)', warn: st.total > 0 },
    { id: 'worst', value: fm.worst != null ? `${fmtN(fm.worst)} ms` : '–', label: 'worst frame', warn: fm.worst > 250 },
  ];
}

/** Bars, newest on the right: one per frame (or the worst of a few when there are more frames than pixels). */
export function drawLagGraph(cv, frames) {
  const g = cv?.getContext?.('2d'); if (!g) return;
  const W = cv.width, H = cv.height, n = frames.length, per = Math.max(1, Math.ceil(n / W));
  g.clearRect(0, 0, W, H);
  const css = getComputedStyle(cv);
  const ok = css.getPropertyValue('--uk-good').trim() || '#7fcf8a', slow = css.getPropertyValue('--uk-accent').trim() || '#e2aa4c', bad = css.getPropertyValue('--uk-bad').trim() || '#e7776b';
  const y = ms => H - Math.min(1, ms / 200) * (H - 4);
  g.globalAlpha = 0.4; g.fillStyle = slow; g.fillRect(0, Math.round(y(33)), W, 1); g.fillStyle = bad; g.fillRect(0, Math.round(y(100)), W, 1); g.globalAlpha = 1;
  const cols = Math.ceil(n / per), x0 = W - cols;
  for (let c = 0; c < cols; c++) {
    let m = 0; for (let i = c * per; i < Math.min(n, (c + 1) * per); i++) m = Math.max(m, frames[i]);
    g.fillStyle = m >= 100 ? bad : m > 33 ? slow : ok;
    g.fillRect(x0 + c, y(m), 1, H - y(m));
  }
}

/**
 * The window (the kit's windows, or any `open` with the same options). Classes take the game's prefix.
 * @param {object} o
 * @param {object} o.reporter   the game's createReporter
 * @param {object} o.lag        the lag recorder (null → a line saying it starts once the game runs)
 * @param {Function} o.open     windows.open
 * @param {object} [o.renderer] for diagnostics() · [o.settings] the game's graphics settings · [o.frameCap]
 * @param {Function} [o.extra]  () => more fields for the payload (where the player is…)
 */
export function openLagReport({ reporter, lag, open, renderer = null, settings = null, frameCap = null, extra = () => ({}), prefix = 'uk', sendIcon = '', text = {}, size = 'narrow', closeAfter = 3000 } = {}) {
  const T = { ...LAG_TEXT, ...text }, p = prefix;
  let timer = 0;
  return open({
    id: 'lag', title: T.title, size, cls: `${p}-lag`,
    onClose: () => clearInterval(timer),
    render(body) {
      if (!lag) { body.innerHTML = `<p class="${p}-dim">${esc(T.none)}</p>`; return; }
      const S = lag.summary();
      body.innerHTML = `
        <p class="${p}-lag-lead">Last ${esc(fmtN(S.seconds))} s of play</p>
        <canvas class="${p}-lag-graph" width="640" height="120" role="img" aria-label="Frame times over the last two minutes"></canvas>
        <p class="${p}-dim ${p}-lag-legend"><span class="${p}-lag-item"><span class="${p}-lag-key is-ok"></span>smooth (under 33 ms)</span> <span class="${p}-lag-item"><span class="${p}-lag-key is-slow"></span>slow</span> <span class="${p}-lag-item"><span class="${p}-lag-key is-stall"></span>stall (100 ms and more)</span></p>
        <div class="${p}-lag-tiles">${lagTiles(S).map(t => `<div class="${p}-lag-tile${t.warn ? ' is-warn' : ''}" data-tile="${t.id}"><b>${esc(t.value)}</b><span>${esc(t.label)}</span></div>`).join('')}</div>
        <label class="${p}-rep-label" for="${p}-lag-text">${esc(T.label)}</label>
        <textarea id="${p}-lag-text" class="${p}-input ${p}-rep-text" rows="3" maxlength="2000" placeholder="${esc(T.placeholder)}"></textarea>
        <p class="${p}-dim ${p}-rep-note">${esc(T.note)}</p>
        <p class="${p}-rep-msg" role="status" aria-live="polite"></p>`;
      drawLagGraph(body.querySelector('canvas'), lag.frames());
    },
    foot(f, win) {
      const msgEl = () => win.body.querySelector(`.${p}-rep-msg`);
      const done = out => {
        const msg = msgEl(), ta = win.body.querySelector('textarea');
        if (msg) { msg.textContent = out.state === 'sent' ? T.sent : out.msg; msg.dataset.state = out.state; }
        if (ta) ta.readOnly = true;
        f.innerHTML = (out.buttons.includes('retry') ? `<button type="button" class="${p}-btn ${p}-ghost" data-retry>${esc(REPORT_TEXT.retry)}</button>` : '')
          + `<button type="button" class="${p}-btn ${p}-primary" data-done>${esc(REPORT_TEXT.close)}</button>`;
        const closeBtn = f.querySelector('[data-done]');
        closeBtn.onclick = () => win.close();
        try { closeBtn.focus(); } catch { /* not focusable */ }
        const r = f.querySelector('[data-retry]');
        if (r) r.onclick = async () => { r.disabled = true; if (msgEl()) msgEl().textContent = REPORT_TEXT.sending; done(reportOutcome(await reporter.send(null), { closeAfter, why: reporter.lastError })); };
        if (out.autoClose) setTimeout(() => { if (win.open !== false) win.close(); }, out.autoClose);
      };
      f.innerHTML = `<button type="button" class="${p}-btn ${p}-ghost" data-cancel>${esc(REPORT_TEXT.cancel)}</button>${lag ? `<button type="button" class="${p}-btn ${p}-primary" data-send>${sendIcon}<span>${esc(REPORT_TEXT.send)}</span></button>` : ''}`;
      f.querySelector('[data-cancel]').onclick = () => win.close();
      const send = f.querySelector('[data-send]');
      if (send) send.onclick = async e => {
        e.currentTarget.disabled = true; f.querySelector('[data-cancel]').disabled = true;
        if (msgEl()) msgEl().textContent = REPORT_TEXT.sending;
        let more = {}; try { more = extra() || {}; } catch { more = {}; }
        const ok = await reporter.send(lagPayload(reporter, win.body.querySelector('textarea')?.value, lag, diagnostics(renderer, { settings, lag, frameCap }), more));
        done(reportOutcome(ok, { closeAfter, why: reporter.lastError }));
      };
    },
  });
}
