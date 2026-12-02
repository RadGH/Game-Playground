// The dialog box with a 3D gesturing portrait (PLAN §3.13, §2.19) + the TV and radio screens (§3.25).
// The portrait rectangle and the text box are BOTH laid out here, in JavaScript, from the canvas size — never from a
// DOM rectangle (the Thousandvale iPhone lesson). The lead's portrait pass draws the real Tabard model into
// talkLayout(...).portrait (canvas pixels = css × dpr); the DOM box is placed from the same numbers. Nothing covers the
// speaker in the world: the camera eases them into layout.speakerZone (the top part of the screen, rule 15).
//
//   talkLayout(cssW, cssH, { dpr, choices }) → { mode, sheet, portrait, text, name, choices: [rect…], speakerZone, font, px }
//   typeSchedule(text, cps) → ms at which each character appears (punctuation pauses , 80 · .?! 220 · … 400)
//   ui op 'talk' view: { person, lines: [{ text, g?, e? }], choices: [{ id, text }], hearts, canGift, shop?, done? }
//   UP: { type:'ui', op:'talk_pick', person, choice } · gift → backpack gift mode → { op:'gift', person, item, q }
//   ui.emit('talk-line', { person, line, g, e }) for the lead's gesture + expression; ui.emit('talk-close').
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc, findWin } from './kit.js';
import { glyph, weatherIcon, hearts } from './icons.js';
import { personName, personRole, bandName, weatherWord, sureWord, seasonName, itemName } from './names.js';
import { registerWindow } from './index.js';

export const PAUSES = { ',': 80, ';': 80, ':': 80, '.': 220, '?': 220, '!': 220, '…': 400 };
export const SPEEDS = { slow: 30, fast: 90 };   // normal = tuning talk.charsPerSecond (50); instant = 0
export const MAX_CHOICES = 3;
const CHOICE_GLYPH = { shop: 'basket', gift: 'gift', bye: 'door', chat: 'talk' };
const tv = (t, k, d) => { const v = t?.[k]; return typeof v === 'number' ? v : typeof v?.value === 'number' ? v.value : d; };
/** Characters a second for the player's setting (Normal reads the tuning key, so the panel tunes it live). */
export function typeSpeed(setting, tuning) { return setting === 'instant' ? 0 : SPEEDS[setting] || tv(tuning, 'talk.charsPerSecond', 50); }

/** Pure: when each character appears (ms from the start). cps 0 = all at once. */
export function typeSchedule(text, cps) {
  const s = [...String(text ?? '')];
  if (!cps) return s.map(() => 0);
  const step = 1000 / cps;
  let t = 0;
  return s.map((ch, i) => { const at = t; t += step + (PAUSES[ch] && s[i + 1] !== ch ? PAUSES[ch] : 0); return at; });
}

/**
 * Pure layout in CSS px (× dpr for the canvas). The sheet is as tall as what it holds (no empty paper), and it is laid out
 * for the talk's FINAL choices from the first line on, so it never jumps when the choices arrive.
 * Phone portrait: a bottom sheet — the portrait square top left, the name plate in three rows beside it (name, job,
 * hearts with "n / 10 · band"), the text full width under them, then the choices (two side by side when a small phone
 * needs the room). Landscape / desktop: a bottom band, the portrait on the left, the name plate in two rows
 * (name · job, then hearts), the text, and the choices side by side under the text.
 */
export function talkLayout(w, h, { dpr = 1, choices = MAX_CHOICES, safe = {} } = {}) {
  const S = { top: 0, right: 0, bottom: 0, left: 0, ...safe };
  const pad = 12, gap = 8, btnH = 48, font = 17, lineH = Math.round(font * 1.4), textH = lineH * 3;
  const n = Math.min(MAX_CHOICES, Math.max(0, choices));
  const r = (x, y, ww, hh) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(ww), h: Math.round(hh) });
  const L = { font, lineH };
  const W = w - S.left - S.right, bottom = h - S.bottom, H = h - S.top - S.bottom;
  if (h > w) {
    L.mode = 'portrait';
    // top row: the portrait square + the name plate (name, job, hearts) beside it; the text full width under them (four
    // lines: a 140-character line fits on a 360 px phone); the choices under the text. A small phone first puts two
    // choices side by side, then drops to three text lines, then shrinks the portrait (never under 88 px).
    const nameH = 64, cap = Math.round(H * 0.58), fullW = W - 2 * pad, halfW = (fullW - gap) / 2;
    const rows2 = Math.ceil(n / 2), cols1H = n ? n * btnH + (n - 1) * gap : 0, cols2H = n ? rows2 * btnH + (rows2 - 1) * gap : 0;
    const want = Math.max(nameH, Math.min(Math.round(W * 0.34), Math.round(H * 0.22)));
    const rest = (lines, chH) => pad + gap + lines * lineH + (n ? gap + chH : 0) + pad;
    let lines = 4, twoUp = false;
    if (want + rest(4, cols1H) > cap && n > 1) twoUp = true;
    if (want + rest(4, twoUp ? cols2H : cols1H) > cap) lines = 3;
    const chH = twoUp ? cols2H : cols1H;
    const port = Math.max(88, Math.min(want, cap - rest(lines, chH)));
    const sheetH = port + rest(lines, chH);
    L.sheet = r(S.left, bottom - sheetH, W, sheetH);
    L.portrait = r(L.sheet.x + pad, L.sheet.y + pad, port, port);
    const tx = L.portrait.x + port + pad;
    L.name = r(tx, L.sheet.y + pad + Math.max(0, (port - nameH) / 2), L.sheet.x + W - pad - tx, nameH);
    L.text = r(L.sheet.x + pad, L.portrait.y + port + gap, fullW, lines * lineH);
    const cy = L.text.y + L.text.h + gap;
    L.choices = Array.from({ length: n }, (_, i) => {
      if (!twoUp) return r(L.sheet.x + pad, cy + i * (btnH + gap), fullW, btnH);
      // an odd count: the FIRST one (the shop's or the question's longest line) gets the whole row, the rest pair up
      const odd = n % 2 === 1, k = odd ? i - 1 : i;
      if (odd && i === 0) return r(L.sheet.x + pad, cy, fullW, btnH);
      const row = (odd ? 1 : 0) + Math.floor(k / 2);
      return r(L.sheet.x + pad + (k % 2) * (halfW + gap), cy + row * (btnH + gap), halfW, btnH);
    });
    L.twoUp = twoUp;
  } else {
    L.mode = 'band';
    const nameH = 46;                                                        // name · job 24, hearts 20 (+2)
    const bw = Math.min(W - 2 * pad, 1100), bx = S.left + (W - bw) / 2;
    const pw = Math.max(96, Math.min(Math.round(bw * 0.3), bw - 3 * pad - (n * 120 + Math.max(0, n - 1) * gap))), ph = Math.round(h * 0.34);   // narrower on a small phone so 3 choices fit
    const rightH = nameH + 4 + textH + (n ? gap + btnH : 0);                 // the choices sit side by side under the text
    const bandH = Math.min(Math.round(H * 0.62), Math.max(Math.min(ph, Math.round(H * 0.5)), rightH) + 2 * pad);
    L.sheet = r(bx, bottom - bandH - pad, bw, bandH);
    const port = Math.min(ph, bandH - 2 * pad);
    L.portrait = r(bx + pad, L.sheet.y + pad, pw, port);
    const tx = L.portrait.x + pw + pad, tw = bx + bw - pad - tx;
    L.name = r(tx, L.sheet.y + pad, tw, nameH);
    // the choices sit on the band's floor, level with the portrait's foot; the text takes the room above them
    const ty = L.name.y + nameH + 4, cy = n ? L.sheet.y + bandH - pad - btnH : 0, cw = n ? (tw - (n - 1) * gap) / n : tw;
    L.text = r(tx, ty, tw, Math.max(textH, (n ? cy - gap : L.sheet.y + bandH - pad) - ty));
    L.choices = Array.from({ length: n }, (_, i) => r(tx + i * (cw + gap), cy, cw, btnH));
  }
  L.speakerZone = r(0, S.top, w, L.sheet.y - S.top);
  L.px = k => { const q = L[k]; return q && { x: q.x * dpr, y: q.y * dpr, w: q.w * dpr, h: q.h * dpr }; };
  return L;
}

/**
 * The sim's talk view in one shape. The sim (js/sim/world.js talk) sends { person, slot, text, g, e, hearts, shop } for a
 * line, { mode: 'gift_or_chat', item, choices: [{ id, label, ok, why }] } when you talk holding a giftable item, and
 * { slot: 'gift:<tier>', text, tier, hearts, known } after a gift. A view may also carry lines: [{ text, g, e }] and
 * chat answers (choices with text). → { person, lines, choices, hearts, shop, canGift, item, done }
 */
export function normalizeTalk(v = {}) {
  const lines = Array.isArray(v.lines) ? v.lines.map(l => (typeof l === 'string' ? { text: l } : l)) : v.text ? [{ text: v.text, g: v.g || null, e: v.e || null }] : [];
  const choices = (v.choices || []).map(c => ({ id: c.id, text: c.text || c.label || '', ok: c.ok !== false, why: c.why || '', score: c.score }));
  const canGift = v.canGift ?? (v.mode !== 'gift_or_chat' && !v.tier && !(v.slot || '').startsWith('gift'));
  return { person: v.person, lines, choices, hearts: v.hearts, shop: v.shop || null, shopText: v.shopText, canGift, item: v.item || null, mode: v.mode || null, done: !!v.done };
}

/** The choices a talk offers after its lines: the sim's own (chat answers…) + Give a gift + the shop + Goodbye. */
export function talkChoices(view) {
  if (view.done) return [{ id: 'bye', text: 'Goodbye', kind: 'bye' }];
  const c = (view.choices || []).slice(0, MAX_CHOICES).map(x => ({ ...x, kind: 'chat' }));
  if (c.length) return c;                                                   // a question waits for its answer
  const out = [];
  if (view.shop) out.push({ id: 'shop', text: view.shopText || "Let's see what you've got", kind: 'shop' });
  if (view.canGift) out.push({ id: 'gift', text: 'Give a gift', kind: 'gift' });
  out.push({ id: 'bye', text: 'Goodbye', kind: 'bye' });
  return out.slice(0, MAX_CHOICES);
}

function openTalk(ui) {
  const view = () => normalizeTalk(ui.state.v.ui.talk || {});
  const st = { line: 0, shown: 0, start: 0, sched: [], done: false, key: '' };
  const w = openWin({
    id: 'talk', title: personName(view().person), chrome: false, cls: 'lf-talk', shadeCls: 'lf-talk-shade',
    render(body, tab, win) {
      const v = view(), line = (v.lines || [])[st.line] || { text: '' };
      const lastLine = st.line >= (v.lines || []).length - 1;
      const ch = talkChoices(v), ready = st.done && lastLine;       // laid out from the first line, live on the last
      const L = talkLayout(innerWidth, innerHeight, { dpr: devicePixelRatio || 1, choices: ch.length });
      win.layout = L;
      win.el.classList.toggle('is-portrait', L.mode === 'portrait'); win.el.classList.toggle('is-twoup', !!L.twoUp);
      const role = personRole(v.person);
      body.innerHTML = `<div class="lf-talk-portrait" data-portrait="${esc(v.person || '')}" aria-hidden="true"></div>
        <div class="lf-talk-name"><b class="lf-talk-who">${esc(personName(v.person))}</b>${role ? `<span class="lf-talk-role">${esc(role)}</span>` : ''}${v.hearts != null ? `<span class="lf-talk-hearts">${hearts(v.hearts, 14)}<small>${fmt(v.hearts)} / 10 · ${esc(bandName(v.hearts))}</small></span>` : ''}</div>
        <p class="lf-talk-text" aria-live="polite">${esc(line.text)}</p>
        ${!ready ? `<span class="lf-talk-more" aria-hidden="true">${glyph('down', 14)}</span>` : ''}
        ${ch.map((c, i) => `<button type="button" class="lf-b lf-talk-choice is-${c.kind}${ready ? '' : ' is-wait'}" ${ready ? `data-choice="${esc(c.id)}"` : `data-wait="${esc(c.id)}" aria-disabled="true" tabindex="-1"`} ${ready && i === 0 && c.ok !== false ? 'data-primary' : ''} ${c.ok === false ? 'disabled' : ''}>${CHOICE_GLYPH[c.kind] ? `<span class="lf-talk-ico">${glyph(CHOICE_GLYPH[c.kind], 18)}</span>` : ''}<span class="lf-talk-ctext">${esc(c.text)}${c.ok === false && c.why ? `<small class="lf-talk-why">${esc(c.why)}</small>` : ''}</span></button>`).join('')}`;
      place(body, L, win);
      body.querySelectorAll('[data-choice]').forEach(b => { b.onclick = e => { e.stopPropagation(); pick(b.dataset.choice); }; });
      ui.emit('portrait', { el: body.querySelector('[data-portrait]'), person: v.person, where: 'talk', rect: L.portrait, canvas: L.px('portrait') });
    },
    onClose() { ui.frames.delete(tick); ui.send({ type: 'ui', op: 'close', person: view().person, id: 'talk' }); ui.emit('talk-close', view()); },
  });
  function place(body, L, win = w) {      // win: the first render runs inside openWin, before `w` is assigned
    const set = (sel, q) => { const n = body.querySelector(sel); if (n && q) Object.assign(n.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px` }); };
    win.el.style.cssText = `left:${L.sheet.x}px;top:${L.sheet.y}px;width:${L.sheet.w}px;height:${L.sheet.h}px`;
    const rel = q => q && { ...q, x: q.x - L.sheet.x, y: q.y - L.sheet.y };
    set('.lf-talk-portrait', rel(L.portrait)); set('.lf-talk-name', rel(L.name)); set('.lf-talk-text', rel(L.text));
    const more = body.querySelector('.lf-talk-more'), t = rel(L.text);                // the 'more' mark sits at the text's end, never on a choice
    if (more) Object.assign(more.style, { left: `${t.x + t.w - 14}px`, top: `${t.y + t.h - 16}px`, right: 'auto', bottom: 'auto' });
    body.querySelectorAll('.lf-talk-choice').forEach((b, i) => { const q = rel(L.choices[i]); if (q) Object.assign(b.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px` }); });
  }
  function startLine() {
    const v = view(), line = (v.lines || [])[st.line];
    st.done = false; st.shown = 0; st.start = performance.now();
    st.sched = typeSchedule(line?.text || '', typeSpeed(ui.settings.typewriter, ui.data.tuning));
    w.render();
    if (line) ui.emit('talk-line', { person: v.person, line: line.text, g: line.g || null, e: line.e || null });
    ui.frames.add(tick);
  }
  function tick(now) {
    const p = w.body?.querySelector('.lf-talk-text'); if (!p) return;
    const t = now - st.start, text = [...((view().lines || [])[st.line]?.text || '')];
    let n = 0; while (n < st.sched.length && st.sched[n] <= t) n++;
    if (n !== st.shown) {
      st.shown = n; p.textContent = text.slice(0, n).join('');
      if (ui.settings.blip !== false && n % 3 === 1) ui.emit('blip', view().person);
    }
    if (n >= text.length) finishLine();
  }
  function finishLine() { if (st.done) return; st.done = true; ui.frames.delete(tick); w.render(); }
  function advance() {
    if (!st.done) { finishLine(); return; }                                // tap / A / Space / E: finish, then advance
    const v = view();
    if (st.line < (v.lines || []).length - 1) { st.line++; startLine(); }
  }
  function pick(id) {
    const v = view();
    if (id === 'bye') { w.close(); return; }
    if (id === 'gift') { ui.open('backpack', { gift: v.person, onPick: s => ui.send({ type: 'ui', op: 'talk_pick', person: v.person, item: s.item, q: s.q, choice: 0 }) }); return; }
    if (id === 'shop') { w.close(); ui.send({ type: 'ui', op: 'open', shop: v.shop, tab: 'buy' }); return; }
    if (v.mode === 'gift_or_chat') { ui.send({ type: 'ui', op: 'talk_pick', person: v.person, item: v.item, choice: Number(id) }); return; }
    const c = v.choices.find(x => String(x.id) === String(id));
    ui.send({ type: 'ui', op: 'talk_pick', person: v.person, id: String(id), choice: v.choices.indexOf(c), value: c?.score || null });
  }
  w.el.addEventListener('click', e => { if (!e.target.closest('[data-choice]')) advance(); });
  const keys = e => {
    if (!w.open || findWin('backpack')) return;
    if (['Space', 'KeyE', 'Enter'].includes(e.code) && !(st.done && w.body.querySelector('[data-choice]') && e.code === 'Enter')) { e.preventDefault(); advance(); }
  };
  addEventListener('keydown', keys);
  w._offs = [...(w._offs || []), () => removeEventListener('keydown', keys)];
  w.padButton = b => (b === 'start' ? (advance(), true) : false);
  // a new answer from the sim (a reaction line, the next chat line) starts again from its first line
  w.follow(fn => ui.state.on('ui', fn), () => JSON.stringify(view()));
  const rerender = w.render;
  w.render = () => { const k = JSON.stringify([view().lines, view().choices, view().done]); if (k !== st.key) { st.key = k; st.line = 0; queueMicrotask(startLine); } rerender(); };
  addEventListener('resize', () => w.open && rerender());
  st.key = JSON.stringify([view().lines, view().choices, view().done]);
  startLine();
  return w;
}

// ---------------------------------------------------------------- TV (Watch TV) and the radio
// ui op 'tv' view: { channel, channels: [id…], presenter, lines: [{ text, g? }], outlook: [...], deals?: [{ item, off }] }
// ui op 'radio' view: { station, on, lines: [{ text }], outlook? }   UP: { op:'settings', id:'tv'|'radio', value:<channel|on> }
/** The sim's forecast view (js/sim/world.js forecastView: { show, lines: [{ text, season, day, kind, sure }], sorry, today })
 *  or a full TV view → the caption lines and the 3-day outlook. */
export function tvLines(v = {}) {
  const lines = (v.lines || []).map(l => (typeof l === 'string' ? { text: l } : l)).filter(l => l.text);
  const sorry = v.sorry ? [{ text: typeof v.sorry === 'string' ? v.sorry : v.sorry.text }] : [];
  const outlook = v.outlook || lines.filter(l => l.kind && l.day).map(l => ({ season: l.season, day: l.day, kind: l.kind, sure: l.sure }));
  return { lines: [...sorry, ...lines], outlook };
}
export const CHANNELS = { weather: 'Weather', market: 'Market report', cooking: 'Cooking show', news: 'Local news' };
/** Pure: the TV picture fills the view with a frame; the presenter on the left, the painted map on the right, captions under. */
export function tvLayout(w, h) {
  const pad = 12, portrait = h > w;
  const fw = Math.min(w - 2 * pad, 960), fh = Math.min(h - 2 * pad, portrait ? h - 2 * pad : 600);
  const fx = (w - fw) / 2, fy = (h - fh) / 2;
  const capH = portrait ? 150 : 120, barH = 56;
  const screen = { x: fx + pad, y: fy + pad, w: fw - 2 * pad, h: fh - capH - barH - 3 * pad };
  const presenter = portrait ? { x: screen.x, y: screen.y, w: screen.w, h: Math.round(screen.h * 0.45) } : { x: screen.x, y: screen.y, w: Math.round(screen.w * 0.4), h: screen.h };
  const map = portrait ? { x: screen.x, y: presenter.y + presenter.h + 6, w: screen.w, h: screen.h - presenter.h - 6 } : { x: presenter.x + presenter.w + 6, y: screen.y, w: screen.w - presenter.w - 6, h: screen.h };
  const caption = { x: fx + pad, y: screen.y + screen.h + pad, w: fw - 2 * pad, h: capH };
  const bar = { x: fx + pad, y: caption.y + capH + pad, w: fw - 2 * pad, h: barH };
  const R = o => ({ x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), h: Math.round(o.h) });
  return { frame: R({ x: fx, y: fy, w: fw, h: fh }), screen: R(screen), presenter: R(presenter), map: R(map), caption: R(caption), bar: R(bar) };
}

/** The painted valley weather map: the lake, the river, Beacon Hill, the town, and the next 3 days' icons. */
export function weatherMapHtml(outlook = []) {
  const days = outlook.slice(0, 3);
  return `<svg class="lf-tv-map" viewBox="0 0 300 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="300" height="180" fill="#a9c47a"/><path d="M0 120 C60 100 90 140 150 118 S250 90 300 110 L300 180 L0 180Z" fill="#8fb064"/>
    <path d="M0 60 C40 70 70 50 110 72 S170 110 200 96 S260 70 300 80" fill="none" stroke="#5e8fa8" stroke-width="7"/>
    <ellipse cx="236" cy="128" rx="46" ry="24" fill="#5e8fa8"/><ellipse cx="244" cy="126" rx="8" ry="5" fill="#8fb064"/>
    <path d="M30 40 L58 14 L86 40Z" fill="#7a8a5a"/><path d="M50 20 L58 14 L66 20Z" fill="#e8eef2"/>
    <rect x="128" y="78" width="10" height="8" fill="#a8683c"/><rect x="141" y="80" width="8" height="6" fill="#a8683c"/><rect x="133" y="88" width="9" height="7" fill="#a8683c"/>
  </svg><div class="lf-tv-days">${days.map(d => `<span>${weatherIcon(d.kind, 26)}<b>${esc(seasonName(d.season).slice(0, 3))} ${fmt(d.day)}</b><small>${esc(weatherWord(d.kind))}, ${esc(sureWord(d.sure))}</small></span>`).join('')}</div>`;
}

function openTv(ui) {
  const view = () => ui.state.v.ui.tv || {};
  let line = 0;
  const w = openWin({
    id: 'tv', title: 'Television', chrome: false, cls: 'lf-tv', shadeCls: 'lf-tv-shade',
    render(body, tab, win) {            // win, not w: the first render runs inside openWin, before `w` is assigned
      const raw = view(), T = tvLines(raw), v = { channel: 'weather', ...raw, lines: T.lines, outlook: T.outlook.length ? T.outlook : null };
      const L = tvLayout(innerWidth, innerHeight), chans = v.channels || ['weather'], i = Math.max(0, chans.indexOf(v.channel));
      win.layout = L;
      win.el.style.cssText = `left:${L.frame.x}px;top:${L.frame.y}px;width:${L.frame.w}px;height:${L.frame.h}px`;
      const rel = q => `left:${q.x - L.frame.x}px;top:${q.y - L.frame.y}px;width:${q.w}px;height:${q.h}px`;
      const cap = (v.lines || [])[line]?.text || '';
      const right = v.channel === 'weather' ? weatherMapHtml(v.outlook || ui.state.v.weather?.outlook)
        : v.channel === 'market' ? `<ul class="lf-tv-list">${(v.deals || []).map(d => `<li>${esc(itemName(d.item))}<b>${d.off ? `−${fmt(Math.round(d.off * 100))}%` : `${fmt(d.price)} ◉`}</b>${d.where ? `<small>${esc(d.where)}</small>` : ''}</li>`).join('')}</ul>`
        : `<div class="lf-tv-card">${esc(CHANNELS[v.channel] || '')}</div>`;
      body.innerHTML = `<div class="lf-tv-presenter" data-portrait="${esc(v.presenter || 'otto')}" style="${rel(L.presenter)}"></div>
        <div class="lf-tv-right" style="${rel(L.map)}">${right}</div>
        <p class="lf-tv-caption" style="${rel(L.caption)}" aria-live="polite">${esc(cap)}</p>
        <div class="lf-tv-bar" style="${rel(L.bar)}">${chans.length > 1 ? `<button type="button" class="lf-b is-small" data-ch="-1" aria-label="Previous channel">${glyph('back', 16)}</button>` : ''}
          <span class="lf-tv-ch">${esc(CHANNELS[v.channel] || '')}</span>${chans.length > 1 ? `<button type="button" class="lf-b is-small" data-ch="1" aria-label="Next channel">${glyph('next', 16)}</button>` : ''}
          <button type="button" class="lf-b is-small" data-more ${line < (v.lines || []).length - 1 ? 'data-primary' : 'disabled'}>Next line</button>
          <button type="button" class="lf-b is-small" data-off>Turn off</button></div>`;
      body.querySelectorAll('[data-ch]').forEach(b => { b.onclick = () => { line = 0; ui.send({ type: 'ui', op: 'settings', id: 'tv', value: chans[(i + +b.dataset.ch + chans.length) % chans.length] }); }; });
      body.querySelector('[data-more]').onclick = () => { line++; w.render(); };
      body.querySelector('[data-off]').onclick = () => w.close();
      ui.emit('portrait', { el: body.querySelector('[data-portrait]'), person: v.presenter || 'otto', where: 'tv', rect: L.presenter });
      ui.emit('talk-line', { person: v.presenter || 'otto', line: cap, g: (v.lines || [])[line]?.g || null });
    },
  });
  w.follow(fn => ui.state.on('ui', fn), () => JSON.stringify(view()));
  return w;
}

function openRadio(ui) {
  const view = () => ui.state.v.ui.radio || {};
  let line = 0;
  const w = openWin({
    id: 'radio', title: 'Radio', size: 'narrow', cls: 'lf-radio',
    render(body) {
      const raw = view(), T = tvLines(raw), v = { ...raw, lines: T.lines, outlook: T.outlook.length ? T.outlook : null }, cap = v.lines[line]?.text || '';
      body.innerHTML = `<div class="lf-radio-dial">${glyph('radio', 40)}<span><b>${esc(v.station || 'Valley Radio')}</b><small>${v.on === false ? 'Off' : 'On'}</small></span></div>
        <p class="lf-radio-caption" aria-live="polite">${esc(cap) || '<span class="lf-dim">Music.</span>'}</p>
        ${v.outlook ? `<div class="lf-radio-out">${v.outlook.map(d => `<span>${weatherIcon(d.kind, 22)}${esc(seasonName(d.season).slice(0, 3))} ${fmt(d.day)}: ${esc(weatherWord(d.kind))}</span>`).join('')}</div>` : ''}`;
    },
    foot(f) {
      f.innerHTML = `<button type="button" class="lf-b" data-onoff>${view().on === false ? 'Turn on' : 'Turn off'}</button><button type="button" class="lf-b is-main" data-more>Next line</button>`;
      f.querySelector('[data-onoff]').onclick = () => ui.send({ type: 'ui', op: 'settings', id: 'radio', value: view().on === false });
      f.querySelector('[data-more]').onclick = () => { line = Math.min(line + 1, tvLines(view()).lines.length - 1); w.render(); };
    },
  });
  w.follow(fn => ui.state.on('ui', fn), () => JSON.stringify(view()));
  return w;
}

registerWindow('talk', openTalk);
registerWindow('tv', openTv);
registerWindow('radio', openRadio);
