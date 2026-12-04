// A chapter's title card (owner 2026-11-30: "one clear way forward … Like nwn2"): when you arrive in the Vale, the
// chapter you are in fades up over the world for a few seconds — a roman numeral, its title, a line about it and where
// to go next — and every newly opened chapter gets its card too. Click (or any key) to dismiss early. No popup, no
// browser dialog: one element over the play view (css/hud.css .ow-chap).
//
//   showChapter(app, chapter, { opened })
import { esc } from './kit.js';
import { range } from '../../../../../shared/format.js';
import { storyStep } from '../../world/quests.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
let live = null;

/** Where the story sends you next, in plain words (js/world/quests.js storyStep — the server's turn-back line says the same). */
export function nextStepWords(app) {
  const book = app.W?.book, ws = app.ws;
  if (!book || !ws) return '';
  return storyStep(book, ws, { playerId: app.me?.char?.id, level: app.me?.char?.level, flags: app.me?.flags || [] });
}

export function showChapter(app, ch, { opened = false } = {}) {
  live?.remove();
  const el = document.createElement('div');
  el.className = 'ow-chap';
  el.setAttribute('role', 'status');
  const next = nextStepWords(app);
  el.innerHTML = `<div class="ow-chap-card">
    <div class="ow-chap-kicker">${opened ? 'A new chapter opens' : 'Brightwater Vale'}</div>
    <div class="ow-chap-num">Chapter ${ROMAN[ch.n] || ch.n}</div>
    <div class="ow-chap-title">${esc(ch.title)}</div>
    <div class="ow-chap-rule"><i></i></div>
    <p class="ow-chap-line">${esc(ch.line || '')}</p>
    ${ch.levels ? `<p class="ow-chap-lv">Levels ${esc(range(ch.levels[0], ch.levels[1]))}</p>` : ''}
    ${next ? `<p class="ow-chap-next">${esc(next)}</p>` : ''}
  </div>`;
  document.body.appendChild(el);
  live = el;
  requestAnimationFrame(() => el.classList.add('ow-chap-in'));
  // the card never swallows a tap or click (css: pointer-events none): a press anywhere fades it AND still reaches the
  // world, so tapping a chest while the card shows opens the chest (2026-12-04: the first tap after arriving was eaten)
  const gone = () => { if (!el.isConnected) return; el.classList.remove('ow-chap-in'); setTimeout(() => el.remove(), 900); removeEventListener('keydown', gone, true); removeEventListener('pointerdown', gone, true); };
  addEventListener('pointerdown', gone, true);
  addEventListener('keydown', gone, true);
  setTimeout(gone, opened ? 7500 : 5500);
}
