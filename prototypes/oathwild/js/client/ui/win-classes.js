// Class trees: one tab per class the hero has taken, plus "All classes" (every class, what it needs, its tree to read).
// A tree is one row per class level, top to bottom (owner 2026-11-26: no paths, several choices a level): spells (their
// medallion), spell ranks II / III ("after Cleave"), passives, training, modifiers ("after" the spell they change),
// "choose one" capstones. Choosing a node opens its card right under its row with Learn — or why not, written on it.
// D8 (owner 2026-11-29, "passive points, like Diablo 2's skill tree"): ranked passives show their ranks (2/5, pips) and
// take a point a rank; trainings are free and say "Unlocks at level N"; a spell's card lists its synergies; the one-time
// respec message sits on top until "Got it" (server act 'notice-seen').
//
//   app.openWindow('classes', { cls }) → .win-classes  (.cls-node[data-node], [data-act="buy"])
import { openWin, esc } from './kit.js';
import { tipAttrs, tipCard } from './tip.js';
import { glyph, spellIcon, passiveIcon } from './icons.js';
import { classDef, classIds, maxClassLevel, nodeKey, nodeNeeds, nodeRefusal, nodeName, pointsLeft, classRefusal, trainedElsewhere, classOutlook, nodeMaxRank } from '../../rules/classes.js';
import { describeNode, describeClass, describeRequires } from '../../rules/describe.js';
import { attrTotals } from '../../rules/sheet.js';
import { fmt } from '../../../../../shared/format.js';

const KIND = { spell: 'Spell', passive: 'Passive', prof: 'Training', mod: 'Modifier' };
const TIER = { base: 'Base classes', advanced: 'Advanced classes', specialty: 'Specialty classes' };

const KINDS = ['dagger', 'sword', 'axe', 'mace', 'spear', 'staff', 'twohand', 'bow', 'crossbow', 'wand', 'scepter'];
export function nodeIcon(node, cls, size = 40) {
  if (node.kind === 'spell') return spellIcon(node.spell, size, { cls });
  // a training shows its own weapon / armour; a weapon mastery shows that weapon on a passive medallion
  const mastery = node.kind === 'passive' && KINDS.find(k => node.mods?.[`${k}Pct`]);
  const id = node.kind === 'prof' ? (node.grants?.[0] === 'twohand' ? 'twohand' : node.grants?.[0]) : mastery || { passive: 'star', mod: 'enchant' }[node.kind] || 'star';
  // with the Icon Kit: every node that is never pressed (passive, training, modifier) has the kit's passive look —
  // no frame, a soft faded edge, like a buff (owner 2026-11-27); a modifier shows the spell it changes
  const kitPic = passiveIcon({ name: node.name || '', spell: node.kind === 'mod' ? node.on : null, train: node.kind === 'prof' || mastery ? id : null, cls, size });
  if (kitPic) return kitPic;
  return `<span class="cls-glyph is-${node.kind}${mastery ? ' is-mastery' : ''}">${glyph(id, size * 0.6) || glyph('shield', size * 0.6)}</span>`;
}

/**
 * What a class can come to use over its whole tree, for its card (live report #165: "When viewing classes I want to see
 * their future abilities too, I want to know which classes can learn scepters"): weapons, armour, spells, each with the
 * class level it opens at when that is above 1. `hi` = a training id to highlight (the browse filter).
 */
export function outlookHtml(app, cls, { hi = null, spells = 6 } = {}) {
  const o = classOutlook(app.rules, cls);
  const item = x => `<span class="${x.id === hi ? 'is-hi' : ''}">${esc(x.name)}${x.level > 1 ? `<i>lv ${fmt(x.level)}</i>` : ''}</span>`;
  const more = o.spells.length - spells;
  return `<div class="cls-outlook">
    ${o.weapons.length ? `<p><b>Weapons</b>${o.weapons.map(item).join('')}</p>` : ''}
    <p><b>Armour</b><span>Cloth</span>${o.armour.map(item).join('')}</p>
    ${o.spells.length ? `<p><b>Spells</b>${o.spells.slice(0, spells).map(item).join('')}${more > 0 ? `<span class="ow-dim">+${fmt(more)} more</span>` : ''}</p>` : ''}</div>`;
}
/** Training ids any class can teach, weapons first, for the browse filter. */
function trainingIds(app) {
  const P = app.rules.data.proficiency, set = new Set();
  for (const k of classIds(app.rules)) { if (classDef(app.rules, k).round > 1) continue; const o = classOutlook(app.rules, k); for (const x of [...o.weapons, ...o.armour]) set.add(x.id); }
  const arm = id => (P.armour?.[id] || id === 'shield' ? 1 : 0);
  return [...set].sort((a, b) => arm(a) - arm(b) || (P.names[a] || a).localeCompare(P.names[b] || b));
}

/**
 * A node's card for a detail panel whose action row says why it can't be learned: the card leaves out what that row
 * says (live report #148, "Zeal opens at cleric level 5" was shown twice) — its red needs line always, and its
 * "Opens at" row when the reason IS the level gate. Used by the Classes and Level up windows.
 */
export function cardOnce(model, why) {
  const rows = why && /opens at/i.test(why) ? (model.rows || []).filter(r => r.label !== 'Opens at') : model.rows;
  return { ...model, rows, needs: [] };
}

export function open(app, opts = {}) {
  const c = app.me?.char;
  const owned = c ? (c.classOrder || Object.keys(c.classLevels || {})) : [];
  const tabs = () => [...(app.me?.char?.classOrder || owned).map(k => ({ id: k, label: classDef(app.rules, k)?.name || 'Class', badge: pointsLeft(app.rules, app.me.char, k) > 0 ? fmt(pointsLeft(app.rules, app.me.char, k)) : '' })), { id: 'all', label: 'All classes' }];
  const w = openWin({
    id: 'classes', title: 'Classes', size: 'wide', cls: 'win-classes', tabs, tab: opts.cls && owned.includes(opts.cls) ? opts.cls : (owned[0] || 'all'),
    render: (body, tab, w) => render(app, body, tab, w),   // (tabs is a function: kit.js redraws the points-left badges first)
    foot: (el, w) => wire(app, el, w),
  });
  if (opts.cls && !owned.includes(opts.cls)) { w.tab = 'all'; w.data.view = opts.cls; w.render(); }
  if (!w._on) { w._on = true; w.follow(app, 'me', () => JSON.stringify(app.me)); }   // only when my character changed (the server refreshes every 2 s)
  return w;
}

function render(app, body, tab, w) {
  const c = app.me?.char;
  if (!c) return '<p class="ow-empty">Your character is still on the way.</p>';
  if (tab === 'all' && !w.data.view) return respecNoticeHtml(app, c) + browse(app, c, w.data.can || null);
  const cls = tab === 'all' ? w.data.view : tab;
  return respecNoticeHtml(app, c) + treeHtml(app, c, cls, { sel: w.data.sel?.cls === cls ? w.data.sel.id : null, readOnly: tab === 'all' });
}

/**
 * D8: the one-time respec message (classes.js cleanNodes sets char.respecNotice for a hero saved on the older trees).
 * Shown on top of the Classes and Talents windows until "Got it"; `.ow-respec-note [data-act="notice-seen"]`.
 */
export function respecNoticeHtml(app, c) {
  const n = c?.respecNotice;
  if (!n) return '';
  const pts = Object.keys(c.classLevels || {}).reduce((s, k) => s + pointsLeft(app.rules, c, k), 0);
  return `<section class="ow-respec-note ow-card" role="status">
    <span class="ow-respec-ico">${glyph('star', 26)}</span>
    <div><h3>Your class points are back</h3>
    <p>The class trees were rebuilt: weapon and armour trainings are now free and unlock by themselves at their level, passives take a point a rank (up to 5), and each spell grows with its synergies. Every point you had spent came back${n.points ? ` (${fmt(n.points)})` : ''} so you can choose again — you have <b>${fmt(pts)}</b> to spend, for free.</p></div>
    <button type="button" class="ow-btn ow-primary" data-act="notice-seen">${glyph('check', 18)}Got it</button></section>`;
}
/** Wire the message's button (the Classes and Talents windows). */
export function wireRespecNotice(app, root) {
  root.querySelector('[data-act="notice-seen"]')?.addEventListener('click', () => { app.act('notice-seen', { key: 'respec' }); if (app.me?.char) delete app.me.char.respecNotice; app.sfx('ui.click'); root.querySelector('.ow-respec-note')?.remove(); });
}

/** Rank pips under a ranked passive: one filled per rank owned. */
const pips = (have, max) => `<span class="cls-pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</span>`;

function browse(app, c, can = null) {
  const rules = app.rules, flags = app.me.flags || [], attrs = attrTotals(rules, c), P = rules.data.proficiency;
  const by = {};
  const teaches = k => !can || classOutlook(rules, k).weapons.concat(classOutlook(rules, k).armour).some(x => x.id === can);
  for (const k of classIds(rules)) { const d = classDef(rules, k); if (d.round > 1 || !teaches(k)) continue; (by[d.tier] = by[d.tier] || []).push(k); }
  // "which classes can learn sceptres?" (#165): one chip per weapon / armour; picking one keeps only the classes that
  // teach it (its level shown lit on each card). Chips wrap — a phone scrolls down, never sideways.
  const chips = `<div class="cls-can" role="group" aria-label="Show classes that can use"><span class="ow-dim">Can use</span>
    <button type="button" class="cls-can-chip ${can ? '' : 'is-on'}" data-can="" aria-pressed="${!can}">Anything</button>
    ${trainingIds(app).map(id => `<button type="button" class="cls-can-chip ${can === id ? 'is-on' : ''}" data-can="${esc(id)}" aria-pressed="${can === id}">${esc(P.names[id] || id)}</button>`).join('')}</div>`;
  const found = Object.values(by).reduce((n, l) => n + l.length, 0);
  return chips + (can && !found ? `<p class="ow-empty">No class teaches ${esc((P.names[can] || can).toLowerCase())} yet.</p>` : '') + Object.entries(TIER).filter(([t]) => by[t]).map(([t, name]) => `<section class="ow-section"><h3>${esc(name)}</h3><div class="cls-browse">${by[t].map(k => {
    const d = classDef(rules, k), lvl = c.classLevels?.[k] || 0, why = classRefusal(rules, c, k, { flags, attrs });
    return `<button type="button" class="cls-card ${why ? 'is-locked' : ''}" data-view="${esc(k)}" ${tipAttrs('class', { cls: k })}>
      <b>${esc(d.name)}</b><small>${esc(d.role)}${lvl ? ` · you have level ${fmt(lvl)}` : ''}</small>
      ${outlookHtml(app, k, { hi: can })}
      ${d.requires && !lvl && !why ? `<span class="cls-req">Needs ${esc(describeRequires(rules, d.requires))}</span>` : ''}
      ${/* the requirement once: what is still missing while it's unmet (#148 class) */ ''}${why && !lvl ? `<span class="cls-why">${esc(why)}</span>` : (!lvl ? '<span class="ow-good cls-open">You can take it at your next level</span>' : '')}</button>`;
  }).join('')}</div></section>`).join('');
}

/**
 * One class's tree as HTML — the Classes window's tab, and the creator's class step (`preview: true`: a would-be hero
 * at class level 1, no head, the detail says when each node opens instead of offering to buy it).
 * opts: { sel: node id shown in the detail card, readOnly, preview, head = !preview }
 */
export function treeHtml(app, c, cls, { sel = null, readOnly = false, preview = false, head: withHead = !preview } = {}) {
  const rules = app.rules, d = classDef(rules, cls);
  if (!d) return '<p class="ow-empty">Choose a class.</p>';
  const lvl = c.classLevels?.[cls] || 0, max = maxClassLevel(rules, cls);
  const left = lvl ? pointsLeft(rules, c, cls) : 0;
  const tile = n => {
    const have = c.nodes?.[nodeKey(cls, n.id)] || 0, max = nodeMaxRank(rules, n);
    // a training already known from another class shows as owned, can't be bought (#154)
    const from = have ? null : trainedElsewhere(rules, c, cls, n);
    const why = lvl && have < max && !from ? nodeRefusal(rules, c, cls, n.id) : null;
    // a ranked passive with ranks still to buy stays lit (is-open) even once you own some
    const more = have > 0 && have < max && lvl && !why;
    const state = more ? 'is-have is-part is-open' : have ? 'is-have' : from ? 'is-have is-elsewhere' : !lvl || why ? 'is-locked' : 'is-open';
    const label = n.kind === 'prof' ? (have || from ? '<span class="cls-free">Free</span>' : `<span class="cls-unlock">Unlocks at level ${fmt(n.level)}</span>`)
      : n.free ? '<span class="cls-free">Free</span>' : '';
    // what it builds on: a rank's earlier rank, a modifier's spell, a mastery's training (owner 2026-11-26: "multiple
    // ranks appear in higher level as separate icons to unlock that require the predecessor")
    const after = nodeNeeds(n).map(id => nodeName(rules, d.nodes.find(x => x.id === id))).filter(Boolean);
    return `<button type="button" class="cls-node ${state}${sel === n.id ? ' is-sel' : ''}${n.choice ? ' is-choice' : ''}${n.rank > 1 ? ' is-rank' : ''}${max > 1 ? ' is-ranked' : ''}${n.kind === 'prof' ? ' is-prof' : ''}" data-node="${esc(n.id)}" ${tipAttrs('node', { cls, id: n.id })}>
      ${nodeIcon(n, cls, 40)}${n.rank > 1 ? `<span class="cls-rank">${n.rank === 2 ? 'II' : 'III'}</span>` : ''}${max > 1 ? `<span class="cls-rank cls-ranks${have ? ' has' : ''}">${fmt(have)}/${fmt(max)}</span>` : ''}<span class="cls-node-name">${esc(nodeName(rules, n))}</span>
      ${max > 1 ? pips(have, max) : ''}${after.length ? `<span class="cls-on">${glyph('next', 12)}after ${esc(after.join(', '))}</span>` : ''}${label}${n.choice ? '<span class="cls-choice">Choose one</span>' : ''}${(have && !more) || from ? `<span class="cls-got">${glyph('check', 14)}</span>` : ''}${from ? `<span class="cls-from">From ${esc(from.replace(/^the /, ''))}</span>` : ''}</button>`;
  };
  let detail = '';
  if (sel) {
    const n = d.nodes.find(x => x.id === sel);
    if (n) {
      const have = c.nodes?.[nodeKey(cls, n.id)] || 0, max = nodeMaxRank(rules, n);
      const why = have >= max ? null : nodeRefusal(rules, c, cls, n.id);
      const from = have ? null : trainedElsewhere(rules, c, cls, n);
      const model = describeNode(rules, c, cls, n.id);
      const cost = n.cost || 1;
      const learn = max > 1 ? (have ? `Raise to rank ${fmt(have + 1)} (${fmt(cost)} point)` : `Learn rank 1 (${fmt(cost)} point)`) : `Learn (${fmt(cost)} point${cost === 1 ? '' : 's'})`;
      const done = max > 1 ? `<span class="ow-good">Rank ${fmt(have)} of ${fmt(max)}${have >= max ? ' — the highest' : ''}</span>` : '<span class="ow-good">Learned</span>';
      // the requirement is said ONCE, in the action row under the card (live report #148: it was also the card's red line)
      const acts = preview ? (have ? '<span class="ow-good">You start with this</span>' : `<span class="ow-dim">${n.kind === 'prof' ? 'Unlocks' : 'Opens'} at ${esc(d.name)} level ${fmt(n.level)}</span>`)
        : have >= max ? done
        : from ? `<span class="ow-good">You already have this from ${esc(from)} — no point needed</span>`
        : readOnly && !lvl ? '<span class="ow-dim">Take this class at a level up to learn it.</span>'
        : n.kind === 'prof' && !have ? `<span class="ow-dim">Free — it unlocks by itself at ${esc(d.name)} level ${fmt(n.level)}</span>`
        : why ? `${have ? done : ''}<p class="cls-why">${esc(why)}</p>`
        : `${have ? done : ''}<button type="button" class="ow-btn ow-primary" data-act="buy" data-node="${esc(n.id)}" data-primary>${glyph('plus', 18)}${learn}</button>`;
      detail = `<div class="cls-detail ow-card">${tipCard(cardOnce(model, why))}<div class="cls-detail-acts">${acts}</div></div>`;
    }
  }
  // one row per class level, top to bottom (a phone scrolls down, never sideways); the picked node's card opens
  // right under its own row
  const levels = [...new Set(d.nodes.map(n => n.level))].sort((a, b) => a - b);
  const rows = levels.map(L => {
    const here = d.nodes.filter(n => n.level === L);
    const hasSel = sel && here.some(n => n.id === sel);
    return `<div class="cls-tier${L > lvl ? ' is-ahead' : ''}"><span class="cls-lvl${L <= lvl ? ' reached' : ''}" aria-label="${esc(d.name)} level ${fmt(L)}">${fmt(L)}</span><div class="cls-tier-nodes">${here.map(tile).join('')}</div></div>${hasSel ? detail : ''}`;
  }).join('');
  const head = `<div class="cls-head ow-card"><div><h3>${esc(d.name)}</h3><small class="ow-dim">${esc(d.role)} · level ${fmt(lvl)} of ${fmt(max)}${readOnly && !lvl ? ' · not taken yet' : ''}</small></div>
    ${lvl ? `<span class="cls-points ${left ? 'has' : ''}">${fmt(left)} ${esc(d.name)} point${left === 1 ? '' : 's'} left</span>` : ''}
    ${readOnly ? '<button type="button" class="ow-btn ow-ghost ow-small" data-act="back">' + glyph('back', 16) + 'All classes</button>' : ''}</div>`;
  return `${withHead ? head : ''}<div class="cls-tree" role="group" aria-label="${esc(d.name)} tree">${rows}</div>${preview ? '' : `<p class="ow-dim cls-blurb">${esc(d.blurb || '')}</p>`}`;
}

function wire(app, el, w) {
  el.innerHTML = `<button type="button" class="ow-btn" data-act="talents">${glyph('star', 18)}Talents</button><button type="button" class="ow-btn" data-act="spellbook">${glyph('scroll', 18)}Spellbook</button>`;
  for (const k of ['talents', 'spellbook']) el.querySelector(`[data-act="${k}"]`).onclick = () => { w.close(); app.openWindow(k); };
  const cls = w.tab === 'all' ? w.data.view : w.tab;
  w.body.querySelectorAll('[data-can]').forEach(b => { b.onclick = () => { w.data.can = b.dataset.can || null; w.render(); }; });
  w.body.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { w.data.view = b.dataset.view; w.data.sel = null; w.render(); }; });
  w.body.querySelector('[data-act="back"]')?.addEventListener('click', () => { w.data.view = null; w.data.sel = null; w.render(); });
  w.body.querySelectorAll('.cls-node').forEach(b => { b.onclick = () => { w.data.sel = w.data.sel?.id === b.dataset.node && w.data.sel?.cls === cls ? null : { cls, id: b.dataset.node }; w.render(); w.body.querySelector('.cls-detail')?.scrollIntoView({ block: 'nearest' }); }; });
  w.body.querySelector('[data-act="buy"]')?.addEventListener('click', e => { app.act('node', { cls, node: e.currentTarget.dataset.node }); app.sfx('ui.click'); });
  wireRespecNotice(app, w.body);
}

export { describeClass };
