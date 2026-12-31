// Report a bug (game-standards §4/§5: in the ☰ menu, never a floating "!" button): the player's words + a picture of
// the screen + where they are in the game go to the playground report box — games.radgh.com's rgs-api
// `/api/report/<game>` (the game must be on the API's REPORT_GAMES list: tools/go-live.sh checks), or the LAN dev
// server's inbox `/api/inbox/<game>-report`. Lessons rule 66: the report is saved on the device BEFORE sending, every
// try gives up after 8 s so it never hangs on "Sending…", and reports that could not go are sent next time.
// Merged from the 9 copies (Oathwild win-report.js, Wyrmroad + Overdrive Frame report.js, Larkfield, Arcline, Grimring,
// Hullforge, Spirehold, Voidwright, Kindlewild, Stoneward).
//
//   const R = createReporter({ game: 'oathwild', context: () => ({ build, world, who, … }) })
//   R.payload('It froze', { kind: 'bug', shot })   → the JSON that is posted (pure apart from the game's context)
//   await R.send(rep)                              → true when everything waiting went
//   await R.shoot()                                → THE way to take the picture: a JPEG data URL (≤ 400 kB) or null. The first
//                                                    try runs at once; a blank one is tried again on the next frames; still
//                                                    blank → null (a report goes without a picture, never with a black one)
//   R.screenshot()                                 → one try, no retry: use shoot() (game-lint `report-picture`)
//   createReporter({ …, capture: () => dataUrl })  → the game draws its own picture (best for WebGL: render, then read
//                                                    in the same task; a canvas read later is cleared to black)
//   openReport({ reporter: R, open: windows.open, prefix: 'ow', sendIcon })   the window (kit windows API)

export const MAX_SHOT = 400000;
export const MAX_TEXT = 4000;
const memoryStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const browserStore = () => { try { return globalThis.localStorage || memoryStore(); } catch { return memoryStore(); } };

/** True when a canvas reads back as nothing: a WebGL canvas without preserveDrawingBuffer, read outside the frame that
 *  drew it, comes back all black (Girderfall #332 / #333, 2026-12-26: every report picture was black). */
export function looksBlank(c, doc = globalThis.document) {
  try {
    const t = doc.createElement('canvas'); t.width = t.height = 64; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 64, 64);
    return blankPixels(g.getImageData(0, 0, 64, 64).data);
  } catch { return false; }                                            // (can't tell: let the picture through)
}

/** Truly nothing: every pixel see-through or within 3 steps (of 255) of pure black. A cleared canvas reads back as exact
 *  zeros, so a night scene, a cave or a few dim stars is NOT blank and is kept. */
export function blankPixels(d) {
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8 && (d[i] > 3 || d[i + 1] > 3 || d[i + 2] > 3)) return false;
  return true;
}

/** The same question about a finished picture (a data URL): a game's own `capture` can come back black too. */
export async function blankPicture(url, doc = globalThis.document) {
  if (!doc || typeof globalThis.Image !== 'function') return false;
  try { const im = new globalThis.Image(); im.src = url; await im.decode(); return looksBlank(im, doc); } catch { return false; }
}

/** Longest side of a sent picture: plenty to see the problem, and it always fits the size limit. */
const MAX_SIDE = 1600;

/** The picture of the game: the biggest visible canvas as a JPEG, shrunk until it fits. Null when it reads blank
 *  (R.shoot() tries again on the next frames). Canvases much smaller than the biggest are never used instead: Crownmarch
 *  sent a 192-pixel portrait as "the screen" while its 3D view read blank (2026-12-30). */
const area = c => { const r = c.getBoundingClientRect(); return r.width * (r.height || r.width); };   // (as seen on screen)
export function screenshot({ max = MAX_SHOT, doc = globalThis.document } = {}) {
  if (!doc) return null;
  const cvs = [...doc.querySelectorAll('canvas')].filter(c => c.width > 50 && c.getBoundingClientRect().width > 50).sort((a, b) => area(b) - area(a));
  for (const c of cvs) {
    if (area(c) < area(cvs[0]) * 0.4) break;
    if (looksBlank(c, doc)) continue;
    try {
      let from = c; const k = MAX_SIDE / Math.max(c.width, c.height);
      if (k < 1) { from = doc.createElement('canvas'); from.width = Math.round(c.width * k); from.height = Math.round(c.height * k); from.getContext('2d').drawImage(c, 0, 0, from.width, from.height); }
      for (const q of [0.5, 0.3, 0.15]) { const s = from.toDataURL('image/jpeg', q); if (s.length <= max) return s; }
    } catch { /* tainted or lost */ }
  }
  return null;
}

/** Device facts every report carries (the game's own context is spread over these). */
export function deviceContext() {
  const g = globalThis;
  let state = null; try { state = g.gameEye?.state?.() ?? null; } catch { state = null; }
  return { at: new Date().toISOString(), state, ua: g.navigator?.userAgent || '', size: [g.innerWidth || 0, g.innerHeight || 0] };
}

/**
 * @param {object} o
 * @param {string} o.game        folder name = the report route's slug (`/api/report/<game>`)
 * @param {string[]} [o.routes]  where to post, tried in order (default: rgs-api, then the LAN inbox)
 * @param {Function} [o.context] the game's state: () => ({ build, world, who, device, … })
 * @param {number} [o.timeoutMs=8000] · [o.keep=10] reports kept waiting · [o.fetch] · [o.storage] · [o.base] (tests)
 */
export function createReporter({ game, page = game, routes = [`/api/report/${game}`, `/api/inbox/${game}-report`], key = `${game}.reports`, context = () => ({}),
  timeoutMs = 8000, keep = 10, fetch: fetchFn = null, storage = null, base = null, flushOnStart = true, capture = null } = {}) {
  const store = () => storage || browserStore();
  const doFetch = (...a) => (fetchFn || globalThis.fetch)(...a);
  const origin = () => base || globalThis.location?.origin || 'http://localhost';
  const read = () => { try { const v = JSON.parse(store().getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = list => { try { if (list.length) store().setItem(key, JSON.stringify(list.slice(-keep))); else store().removeItem(key); } catch { /* blocked */ } };
  const R = {
    game, routes, key,
    /** The posted JSON: kind + the words (trimmed, at most 4000 characters) + picture + device + the game's context. */
    payload(text, { kind = 'bug', shot = null, ...extra } = {}) {
      let ctx = {}; try { ctx = context() || {}; } catch (e) { ctx = { contextError: String(e?.message || e) }; }
      return { kind, text: String(text ?? '').trim().slice(0, MAX_TEXT), shot: shot && shot.length <= MAX_SHOT ? shot : null, page, ...deviceContext(), ...ctx, ...extra };
    },
    pending: () => read(),
    /** Why the last send failed, in plain words ('' when it went): the server's own answer, or 'no connection'. */
    lastError: '',
    /** Keep it on the device, then try to send it and anything older still waiting. True when all went.
     *  Sends never overlap (two at once would post the waiting reports twice): a send waits for the one before. */
    send(rep) { const run = busy.then(() => sendNow(rep)); busy = run.catch(() => false); return run; },
    /** The game's own picture (`capture`) when it gives one, else the biggest canvas that is not blank. */
    screenshot() {
      if (capture) { try { const s = capture(); if (typeof s === 'string' && s.startsWith('data:image') && s.length <= MAX_SHOT) return s; } catch { /* fall back to the canvas */ } }
      return screenshot();
    },
    /** The picture for a report. The first try runs before this returns (so call it BEFORE opening the box); a blank one
     *  is tried again on the next few frames, straight after the game has drawn. Still blank: null, never a black picture. */
    async shoot(tries = 4) {
      for (let i = 0; ; i++) { const s = R.screenshot(); if (s && !await blankPicture(s)) return s; if (i >= tries) return null; await nextFrame(); }
    },
  };
  let busy = Promise.resolve(true);
  async function sendNow(rep) {
      const list = read();
      if (rep) list.push(rep);
      write(list);
      const left = [];
      for (const r of list) {
        let ok = false;
        for (const route of routes) {
          try {
            const res = await doFetch(new URL(route, origin()).href, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r), signal: AbortSignal.timeout(timeoutMs) });
            if (res.ok) { ok = true; break; }
            let said = ''; try { said = (await res.json())?.error?.message || ''; } catch { said = ''; }
            why = said ? `the server said "${said}" (${res.status})` : `the server answered ${res.status}`;
          } catch (e) { why = e?.name === 'TimeoutError' ? 'the server took too long' : e?.message && !/fetch|network/i.test(e.message) ? e.message : 'no connection'; }
        }
        if (!ok) left.push(r);
      }
      write(left);
      R.lastError = left.length ? why : '';
      return !left.length;
  }
  let why = '';
  // Reports still waiting from an earlier visit go by themselves (owner 2026-12-12: "make sure it works everywhere"):
  // a few seconds after the game starts, and whenever the device comes back online. Never in Node tests.
  if (flushOnStart && typeof window !== 'undefined' && !storage) {   // (a game's own fetch too: Realm Kit, Farhaul, Build Kit send through the account API)
    const flush = () => { if (read().length) R.send(null).catch(() => {}); };
    setTimeout(flush, 4000);
    window.addEventListener?.('online', flush);
  }
  return R;
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const REPORT_TEXT = {
  title: 'Report a bug', label: 'What went wrong, or what would you like?', placeholder: 'Plain words are perfect.',
  withShot: 'A picture of your screen and where you are in the game go with it.', noShot: 'Where you are in the game goes with it.',
  empty: 'Write a few words first.', sending: 'Sending…', sent: 'Thank you, your report was sent.',
  saved: 'Saved on this device. It will be sent when the game can reach the server.', cancel: 'Cancel', send: 'Send',
  close: 'Close', retry: 'Try again',
};

/** Minimum time the "sent" line stays up before the window closes by itself (owner 2026-12-11: it closed before he
 *  could read it). */
export const SENT_READ_MS = 2500;

/**
 * What the window does after a send (pure, so it is tested in Node):
 *   sent   → the thank-you line, a Close button, closes by itself after `closeAfter` (never under SENT_READ_MS)
 *   failed → the "saved on this device" line, Close + Try again, and it STAYS OPEN until the player closes it
 */
export function reportOutcome(ok, { text = {}, closeAfter = 3000, why = '' } = {}) {
  const T = { ...REPORT_TEXT, ...text };
  return ok
    ? { state: 'sent', msg: T.sent, buttons: ['close'], autoClose: Math.max(SENT_READ_MS, closeAfter) }
    : { state: 'saved', msg: why ? `${T.saved} (Last try: ${why}.)` : T.saved, buttons: ['close', 'retry'], autoClose: null };
}

/**
 * The report window on the kit's windows (or any `open` with the same options). The picture is taken as the box
 * opens, so it is of the game, not of this box. Classes take the game's prefix: <p>-rep, <p>-input, <p>-dim, <p>-btn…
 */
const nextFrame = () => new Promise(r => { const raf = globalThis.requestAnimationFrame; if (raf) raf(() => r()); setTimeout(r, raf ? 300 : 16); });   // (a hidden tab draws no frames: never wait on one for ever)

export function openReport({ reporter, open, prefix = 'uk', sendIcon = '', text = {}, kind = 'bug', extra = () => ({}), size = 'narrow', closeAfter = 3000 } = {}) {
  const T = { ...REPORT_TEXT, ...text }, p = prefix;
  let shot = null, win = null, looked = false;
  // (a WebGL canvas read between frames is blank: the next frames are tried, and the note says if no picture came out)
  const picture = reporter.shoot().catch(() => null).then(s => { shot = s; looked = true; const n = win?.body?.querySelector(`.${p}-rep-note`); if (n) n.textContent = s ? T.withShot : T.noShot; });
  return win = open({
    id: 'report', title: T.title, size, cls: `${p}-rep`,
    render(body) {
      body.innerHTML = `<label class="${p}-rep-label" for="${p}-rep-text">${esc(T.label)}</label>
        <textarea id="${p}-rep-text" class="${p}-input ${p}-rep-text" rows="6" maxlength="${MAX_TEXT}" placeholder="${esc(T.placeholder)}"></textarea>
        <p class="${p}-dim ${p}-rep-note">${esc(shot || !looked ? T.withShot : T.noShot)}</p>
        <p class="${p}-rep-msg" role="status" aria-live="polite"></p>`;
      setTimeout(() => body.querySelector('textarea')?.focus(), 40);
    },
    foot(f, win) {
      const msgEl = () => win.body.querySelector(`.${p}-rep-msg`);
      // After a send: the line stays readable, the footer becomes Close (+ Try again when it could not go).
      const done = out => {
        const msg = msgEl(), ta = win.body.querySelector('textarea');
        if (msg) { msg.textContent = out.msg; msg.dataset.state = out.state; }
        if (ta) ta.readOnly = true;
        f.innerHTML = (out.buttons.includes('retry') ? `<button type="button" class="${p}-btn ${p}-ghost" data-retry>${esc(T.retry)}</button>` : '')
          + `<button type="button" class="${p}-btn ${p}-primary" data-done>${esc(T.close)}</button>`;
        const closeBtn = f.querySelector('[data-done]');
        closeBtn.onclick = () => win.close();
        try { closeBtn.focus(); } catch { /* not focusable */ }
        const r = f.querySelector('[data-retry]');
        if (r) r.onclick = async () => { r.disabled = true; if (msgEl()) msgEl().textContent = T.sending; done(reportOutcome(await reporter.send(null), { text, closeAfter, why: reporter.lastError })); };
        if (out.autoClose) setTimeout(() => { if (win.open !== false) win.close(); }, out.autoClose);
      };
      f.innerHTML = `<button type="button" class="${p}-btn ${p}-ghost" data-cancel>${esc(T.cancel)}</button><button type="button" class="${p}-btn ${p}-primary" data-send>${sendIcon}<span>${esc(T.send)}</span></button>`;
      f.querySelector('[data-cancel]').onclick = () => win.close();
      f.querySelector('[data-send]').onclick = async e => {
        const ta = win.body.querySelector('textarea'), msg = msgEl();
        if (!ta.value.trim()) { msg.textContent = T.empty; ta.focus(); return; }
        e.currentTarget.disabled = true; f.querySelector('[data-cancel]').disabled = true; msg.textContent = T.sending;
        await picture;
        const ok = await reporter.send(reporter.payload(ta.value, { kind, shot, ...extra() }));
        done(reportOutcome(ok, { text, closeAfter, why: reporter.lastError }));
      };
    },
  });
}
