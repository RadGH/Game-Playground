// Loading tips (R9.9, 2026-12-17): one line worth knowing on the cover while a chapter's street is built — the four
// buttons, squads and their officers, patterns and volleys, choices with a price. Button names follow the device in hand
// (keys, a controller, or the button's own name on touch: rule 18). Data: data/tips.json; one tip a load, never the same
// one twice in a row.
import { keyLabel, ACTION_NAMES, SCHEMES, schemeFor, MOUSE_LABELS } from '../input/bindings.js';

let last = -1;
const SPELL_WORD = 'Spell / Action';
/** The button's words on this scheme: "J", "Left click", "X" — or just "Light" on touch. */
export function buttonWords(scheme, action) {
  const S = SCHEMES[schemeFor(scheme)];
  const k = scheme === 'touch' ? '' : S?.mouse && S.buttons?.[action] != null ? MOUSE_LABELS[S.buttons[action]] : keyLabel(scheme, action);
  const name = action === 'spell' ? SPELL_WORD : ACTION_NAMES[action];
  return k ? `${name} (${k})` : name;
}
/** Pick a tip for this load. ctx = { scheme, defend: 'block' | 'dodge', heroes, act }. */
export function pickTip(data, ctx = {}, rand = Math.random) {
  const list = (data?.tips?.tips || []).filter(t => !t.when
    || (t.when === 'block' && ctx.defend === 'block') || (t.when === 'dodge' && ctx.defend === 'dodge')
    || (t.when === 'coop' && (ctx.heroes || 1) > 1) || (t.when === 'act2' && (ctx.act || 1) >= 2));
  if (!list.length) return '';
  let i = Math.floor(rand() * list.length); if (list.length > 1 && i === last) i = (i + 1) % list.length;
  last = i;
  const text = list[i].text.replace(/\{(attack|heavy|spell|defend)\}/g, (m, a) => buttonWords(ctx.scheme || 'kbm', a));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
