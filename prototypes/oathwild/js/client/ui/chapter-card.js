// A chapter's title card (owner 2026-11-30: "one clear way forward … Like nwn2"): when you arrive in the Vale, the
// chapter you are in fades up over the world for a few seconds — a roman numeral, its title, a line about it and where
// to go next — and every newly opened chapter gets its card too. Click (or any key) to dismiss early. No popup, no
// browser dialog: one element over the play view (css/hud.css .ow-chap).
//
// Queued (owner #264, 2026-12-05): a card never shows over a talk window, a reward window, a question or any other
// window — it waits until nothing is open (and the loading screen is gone), then shows; a second card waits its turn.
//
//   showChapter(app, chapter, { opened })   queue a card (shown at once when nothing is open)
//   chapterBusy()                           true while something the card would cover is open (tests read it)
import { esc, windowsOpen, onWindows } from './kit.js';
import { range } from '../../../../../shared/format.js';
import { storyStep } from '../../world/quests.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
let live = null;
const queue = [];
const openedNow = new Set();          // chapters that opened while you played (their card says "A new chapter opens")
let waitTimer = 0, offWin = null;

/** Something a chapter card must not cover: a game window (talk, reward, shop…), a question, the loading screen. */
export function chapterBusy() {
  return windowsOpen() > 0 || !!document.querySelector('.gdlg-modal, .ow-travelload, .ow-look-fade');
}
/** Show the next queued card once nothing is open, after a short breath (the closing window has gone). */
function pump(app) {
  clearTimeout(waitTimer);
  if (!queue.length || live?.isConnected) return;
  if (chapterBusy()) { waitTimer = setTimeout(() => pump(app), 400); return; }
  waitTimer = setTimeout(() => {
    if (chapterBusy()) return pump(app);
    const next = queue.shift();
    if (next && app.screenName === 'play') draw(app, next.ch, next.opts);   // (left the world meanwhile: dropped)
    else queue.length = 0;
  }, 600);
}

/** Where the story sends you next, in plain words (js/world/quests.js storyStep — the server's turn-back line says the same). */
export function nextStepWords(app) {
  const book = app.W?.book, ws = app.ws;
  if (!book || !ws) return '';
  return storyStep(book, ws, { playerId: app.me?.char?.id, level: app.me?.char?.level, flags: app.me?.flags || [] });
}

export function showChapter(app, ch, { opened = false } = {}) {
  if (live?.isConnected && live.dataset.chapter === String(ch.id)) return;
  if (opened) { openedNow.add(ch.id); for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].opts.opened) queue.splice(i, 1); }   // a newly opened chapter replaces a waiting "you are here" card
  const at = queue.findIndex(x => x.ch.id === ch.id);
  if (at >= 0) queue[at] = { ch, opts: { opened: queue[at].opts.opened || opened } }; else queue.push({ ch, opts: { opened } });
  if (!offWin) offWin = onWindows(() => pump(app));
  pump(app);
}

function draw(app, ch, { opened = false } = {}) {
  opened = opened || openedNow.has(ch.id);
  live?.remove();
  const el = document.createElement('div');
  el.className = 'ow-chap';
  el.dataset.chapter = String(ch.id);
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
  const gone = () => { if (!el.isConnected || el.dataset.gone) return; el.dataset.gone = '1'; el.classList.remove('ow-chap-in'); setTimeout(() => { el.remove(); pump(app); }, 900); removeEventListener('keydown', gone, true); removeEventListener('pointerdown', gone, true); };
  addEventListener('pointerdown', gone, true);
  addEventListener('keydown', gone, true);
  setTimeout(gone, opened ? 7500 : 5500);
}
