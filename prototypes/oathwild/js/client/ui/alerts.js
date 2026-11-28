// Points waiting to be spent, and the one count bubble that shows them (live report #151, 2026-11-27: "Level up button
// should not occupy control area. Make it add an alert count bubble to the menu button, with a highlight on the button
// to spend the points. May be useful for other menu buttons later too like talent points or attributes").
//
//   waiting(app)            → { levelup, sheet, classes, talents, total } — only points that CAN be spent now count
//                             (class points with nothing left to buy, an attribute already at its most, a talent point
//                             with every talent closed: not counted, so the bubble never nags forever)
//   bubble(n, label)        → '<span class="ow-bubble">n</span>' (empty string for 0) — the ☰ button, the menu tiles
//                             and the desktop window buttons all use it
//   WAIT_LABEL[id]          what a waiting count means, for the bubble's label and the menu's highlighted row
import { esc } from './kit.js';
import { classDef, nodeRefusal, nodeKey, pointsLeft } from '../../rules/classes.js';
import { attrPointsLeft, ATTRS, attrBreakdown } from '../../rules/attributes.js';
import { talentIds, talentPointsLeft, talentRefusal, talentDef } from '../../rules/talents.js';
import { attrTotals } from '../../rules/sheet.js';
import { profSources } from '../../rules/proficiency.js';

export const WAIT_LABEL = {
  levelup: n => (n > 1 ? `${n} levels waiting` : 'A level waiting'),
  sheet: n => `${n} attribute point${n > 1 ? 's' : ''} to spend`,
  classes: n => `${n} class point${n > 1 ? 's' : ''} to spend`,
  talents: n => `${n} talent point${n > 1 ? 's' : ''} to spend`,
};

let memo = { key: '', out: null };
/** Points the hero can spend right now, by the window that spends them. Cached per character state. */
export function waiting(app) {
  const c = app.me?.char, rules = app.rules;
  const zero = { levelup: 0, sheet: 0, classes: 0, talents: 0, total: 0 };
  if (!c || !rules) return zero;
  const key = JSON.stringify([app.me.pending || 0, c.level, c.classLevels, c.nodes, c.attrSpent, c.talents, c.skills ? Object.keys(c.skills).length : 0]);
  if (memo.key === key) return memo.out;
  const out = { ...zero, levelup: app.me.pending || 0 };
  // attributes: banked level-up points (#152), while at least one attribute can still go up
  const aLeft = attrPointsLeft(rules, c);
  if (aLeft > 0) {
    const b = attrBreakdown(rules, c), max = rules.data.attributes.max;
    if (ATTRS.some(k => b[k].total < max)) out.sheet = aLeft;
  }
  // class points: each class with points left AND something its points can buy
  for (const cls of Object.keys(c.classLevels || {})) {
    const left = pointsLeft(rules, c, cls);
    if (left <= 0) continue;
    const nodes = classDef(rules, cls)?.nodes || [];
    if (nodes.some(n => !(c.nodes?.[nodeKey(cls, n.id)] > 0) && !nodeRefusal(rules, c, cls, n.id))) out.classes += left;
  }
  // talent points, while a talent can be taken
  const tLeft = talentPointsLeft(rules, c);
  if (tLeft > 0) {
    const ctx = { attrs: attrTotals(rules, c), profs: profSources(rules, c) };
    if (talentIds(rules).some(id => (c.talents?.[id] || 0) < (talentDef(rules, id).ranks || 1) && !talentRefusal(rules, c, id, ctx))) out.talents = tLeft;
  }
  out.total = out.levelup + out.sheet + out.classes + out.talents;
  memo = { key, out };
  return out;
}

/** The count bubble (nothing for 0). `label` is read out by screen readers. */
export function bubble(n, label = '') {
  if (!n) return '';
  return `<span class="ow-bubble" ${label ? `aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${n > 9 ? '9+' : n}</span>`;
}
