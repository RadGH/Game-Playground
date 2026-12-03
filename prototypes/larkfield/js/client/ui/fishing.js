// The fishing meter (PLAN §3.25, §2.10): a small HTML meter by the bobber and nothing else on screen. One button all
// the way through (hold to cast, tap on the bite, hold to reel):
//   aim  — a power arc over the farmer (near / mid / far ticks, the needle bouncing)
//   wait — nothing (the bobber and its nibbles are in the world)
//   bite — a "!" with the button to tap (the key or pad glyph of the device in use; "Tap" on a phone)
//   reel — the one tension bar: green, yellow from 70 %, red at the end (red for a second = the line slips); its length
//          is the rod's bar width (Basic 1, Sturdy 1.25, Master 1.5); the line left in metres beside it
//   done — a short word: the catch with its quality and size, or "The line slipped" / "Missed it", then it fades.
// The sim's js/sim/fishing.js sessionView() is the input (s.d.me.fish); app.js places it each frame:
//   ui.fish.place(screenX, screenY)  — the bobber's screen point (the farmer's while aiming)
//
//   fishMeterModel(view, { device }) → { kind: 'arc'|'bite'|'reel'|'done'|null, … } (pure; tested)
import { fmt } from '../../../../../shared/format.js';
import { esc } from './kit.js';
import { itemIcon } from './icons.js';
import { itemName, qualityWord } from './names.js';

export const YELLOW = 0.7, TOP = 1.15;
const KEY = { keys: 'Space', pad: 'A', touch: 'Tap' };

export function fishMeterModel(view, { device = 'touch' } = {}) {
  if (!view || !view.phase) return { kind: null };
  switch (view.phase) {
    case 'aim': return { kind: 'arc', power: Math.max(0, Math.min(1, view.power || 0)), key: device === 'touch' ? 'Let go to cast' : `Let go of ${KEY[device] || 'Space'} to cast` };
    case 'bite': return { kind: 'bite', key: KEY[device] || 'Tap' };
    case 'reel': {
      const t = Math.max(0, Math.min(TOP, view.tension || 0));
      return { kind: 'reel', tension: t, frac: t / TOP, zone: t >= 1 ? 'red' : t >= YELLOW ? 'yellow' : 'green', width: Math.max(1, view.bar || 1),
        line: Math.max(0, view.line ?? 0), lineMax: view.lineMax || 0, run: !!view.run, key: device === 'touch' ? 'Hold to reel' : `Hold ${KEY[device] || 'Space'}` };
    }
    case 'done': {
      if (view.result === 'caught') return { kind: 'done', ok: true, fish: view.fish, n: view.n || 1, q: view.q ?? 0, size: view.size?.cm ?? (typeof view.size === 'number' ? view.size : null) };
      const words = { slipped: 'The line slipped', missed: 'Missed it', no_water: 'No water there', reeled_in: 'Reeled in empty' };
      return { kind: 'done', ok: false, text: words[view.result] || '' };
    }
    default: return { kind: null };
  }
}

export function fishMeterHtml(m, data) {
  if (!m?.kind) return '';
  if (m.kind === 'arc') {
    const a = Math.PI * (1 - m.power), x = 50 + Math.cos(a) * 38, y = 46 - Math.sin(a) * 38;
    const tick = f => { const t = Math.PI * (1 - f); return `<line x1="${50 + Math.cos(t) * 30}" y1="${46 - Math.sin(t) * 30}" x2="${50 + Math.cos(t) * 44}" y2="${46 - Math.sin(t) * 44}"/>`; };
    return `<div class="lf-fish-arc"><svg viewBox="0 0 100 52" width="120" height="62" aria-hidden="true">
      <path d="M8 46 A42 42 0 0 1 92 46" class="lf-fish-track"/><path d="M8 46 A42 42 0 0 1 ${50 + Math.cos(a) * 42} ${46 - Math.sin(a) * 42}" class="lf-fish-fill"/>
      <g class="lf-fish-ticks">${tick(0.4)}${tick(0.75)}</g><line x1="50" y1="46" x2="${x}" y2="${y}" class="lf-fish-needle"/><circle cx="50" cy="46" r="4" class="lf-fish-hub"/></svg>
      <small>${esc(m.key)}</small></div>`;
  }
  if (m.kind === 'bite') return `<div class="lf-fish-bite"><b>!</b><small>${esc(m.key)}</small></div>`;
  if (m.kind === 'reel') {
    return `<div class="lf-fish-reel${m.run ? ' is-run' : ''}" style="--w:${Math.round(150 * m.width)}px"><div class="lf-fish-bar is-${m.zone}" role="meter" aria-label="Line tension" aria-valuemin="0" aria-valuemax="${TOP}" aria-valuenow="${fmt(m.tension)}">
      <i class="lf-fish-y" style="left:${(YELLOW / TOP) * 100}%"></i><i class="lf-fish-r" style="left:${(1 / TOP) * 100}%"></i><span class="lf-fish-mark" style="left:${m.frac * 100}%"></span></div>
      <small><b>${fmt(Math.ceil(m.line))} m</b> of line · ${esc(m.key)}</small></div>`;
  }
  if (m.kind === 'done') {
    if (!m.ok) return `<div class="lf-fish-done is-miss">${esc(m.text)}</div>`;
    return `<div class="lf-fish-done">${itemIcon(m.fish, 28, data)}<span><b>${esc(itemName(m.fish))}${m.n > 1 ? ` × ${fmt(m.n)}` : ''}</b><small>${esc(qualityWord(m.q))}${m.size ? ` · ${fmt(m.size)} cm` : ''}</small></span></div>`;
  }
  return '';
}

/** The live meter: an overlay in the HUD layer, redrawn only when its model changes (rule 12b). */
export function createFishMeter(ui) {
  const doc = globalThis.document;
  let el = null, sig = '', at = [0, 0], doneAt = 0, lastDone = '';
  const node = () => {
    if (el || !doc) return el;
    el = doc.createElement('div'); el.className = 'lf-fish'; el.setAttribute('aria-live', 'polite');
    (ui.hudRoot || doc.body).append(el);
    return el;
  };
  const view = () => ui.state.v.me?.fish ?? ui.state.v.fishing ?? null;   // the sim sends s.d.fishing (sessionView)
  return {
    place(x, y) { at = [x, y]; if (el) el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; },
    frame(now) {
      const m = fishMeterModel(view(), { device: ui.inputState?.device || 'touch' });
      if (m.kind === 'done') { const k = JSON.stringify(m); if (k !== lastDone) { lastDone = k; doneAt = now; } if (now - doneAt > 2200) m.kind = null; }
      else lastDone = '';
      const s = JSON.stringify(m);
      if (s === sig) return;
      sig = s;
      const e = node(); if (!e) return;
      e.innerHTML = fishMeterHtml(m, ui.data);
      e.hidden = !m.kind;
      e.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
    },
    model: () => fishMeterModel(view(), { device: ui.inputState?.device || 'touch' }),
  };
}
