// A chapter's title card (owner 2026-11-30: "one clear way forward … Like nwn2"): when you arrive in the Vale, the
// chapter you are in fades up over the world for a few seconds — a roman numeral, its title, a line about it and where
// to go next — and every newly opened chapter gets its card too. Click (or any key) to dismiss early. No popup, no
// browser dialog: one element over the play view (css/hud.css .ow-chap).
//
//   showChapter(app, chapter, { opened })
import { esc } from './kit.js';
import { range } from '../../../../../shared/format.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
let live = null;

/** Where the story sends you next, in plain words (the main quest you can take or are on). */
export function nextStepWords(app) {
  const book = app.W?.book, ws = app.ws;
  if (!book || !ws) return '';
  const main = Object.values(book.quests).filter(q => q.kind === 'main');
  const on = main.find(q => ws.quests?.[q.id] && !ws.quests[q.id].done);
  if (on) {
    const st = ws.quests[on.id], step = on.steps[Math.min(st.step, on.steps.length - 1)];
    return st.step >= on.steps.length ? `${on.title}: return to ${book.npcs[on.turnIn]?.name || 'the quest giver'}.` : `${on.title}: ${step?.text || ''}`;
  }
  const next = main.find(q => !ws.quests?.[q.id] && (q.requires?.quests || []).every(r => ws.quests?.[r]?.done));
  if (next) return `Next: ${book.npcs[next.giver]?.name || 'someone in town'} has work for you — "${next.title}".`;
  return '';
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
  const gone = () => { if (!el.isConnected) return; el.classList.remove('ow-chap-in'); setTimeout(() => el.remove(), 900); removeEventListener('keydown', gone, true); };
  el.addEventListener('pointerdown', gone);
  addEventListener('keydown', gone, true);
  setTimeout(gone, opened ? 7500 : 5500);
}
