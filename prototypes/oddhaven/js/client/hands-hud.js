// The screen furniture while you are playing someone. Everything that opens something opens a real sheet (.modal), which is
// what the controller highlight and the keyboard walk, so touch, keys and pad all reach the same lists (PLAN rule 7).
import { clockText } from './mood.js';
import { el } from './shell.js';

export function createHandsHud({ parent, game }) {
  const root = el('div', { class: 'od-hands', hidden: '' });
  const who = el('b', { class: 'od-hwho' }), clock = el('span', { class: 'od-hclock' });
  const handBack = el('button', { type: 'button', class: 'od-hbtn go', text: 'Hand back', on: { click: () => game.handBack() } });
  const partyB = el('button', { type: 'button', class: 'od-hbtn', text: 'Party', on: { click: () => game.partyMenu() } });
  const carB = el('button', { type: 'button', class: 'od-hbtn', text: 'Car', on: { click: () => game.carMenu() } });
  const note = el('div', { class: 'od-hnote', hidden: '' }), hint = el('div', { class: 'od-hhint', hidden: '' });
  root.append(el('div', { class: 'od-htop' }, who, clock), el('div', { class: 'od-hbar' }, handBack, partyB, carB), note, hint);
  parent.append(root);
  let noteTimer = 0;
  return {
    root,
    show(v) { root.hidden = !v; },
    who(text) { who.textContent = text; },
    time(minute, day) { clock.textContent = clockText(minute, day); },
    /** A small card that goes by itself: nothing to dismiss, nothing that stops you walking. */
    note(title, lines, ms = 6000) { note.textContent = ''; note.append(el('b', { text: title }), ...lines.map(t => el('span', { text: t }))); note.hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.hidden = true; }, ms); },
    hint(text) { hint.hidden = !text; if (text && hint.textContent !== text) hint.textContent = text; },
  };
}
