// Deepmark — the enchanter's window and the inn's strongbox (round D3, owner 2026-12-06: "Add: Gambling system,
// disenchant, and enchanting"). UI Kit windows; every rule is js/rules/enchant.js (pure, tested), every number through
// format.js, items drawn by ui.js's card (one printer per sentence).
//   * Odile the enchanter: Disenchant (your bag's pieces → arcane dust / glimmer shards / starhearts, what you get shown
//     first, a question before a rare or better piece breaks) and Enchant (a piece you carry or wear: add a line, roll a
//     line's number again, replace a line — every outcome and its chance shown before you pay)
//   * the strongbox at the inn: your stash (pieces and material stacks), moved one tap at a time
//   const C = createCrafts(app, ui)   C.enchanter(tab)   C.stash()   C.matsStrip(char)
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { ask } from '../../../../shared/dialog.js';
import { describeItem } from '../../../oathwild/js/rules/describe.js';
import { makeRng } from '../../../oathwild/js/rules/farhold.js';
import {
  matsOf, stashMats, matsTotal, disenchantYield, disenchantRefusal, needsConfirm, disenchant, enchantRefusal, linesOf, lineSlots,
  enchantCost, addOptions, replaceOptions, rerollRange, canAfford, enchant, possiblePlus, rarityOf,
} from '../rules/enchant.js';
import { icon, RAR } from './ui.js';

const MAT = {
  dust: { name: 'Arcane dust', one: 'arcane dust', svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 25c3-6 6-8 11-8s8 2 11 8z" fill="#8a6ad8"/><path d="M9 25c2-4 4-5 7-5s5 1 7 5z" fill="#b89cf4"/><circle cx="12" cy="12" r="1.6" fill="#e8dcff"/><circle cx="20" cy="9" r="1.2" fill="#e8dcff"/><circle cx="17" cy="14" r="1" fill="#fff"/><circle cx="24" cy="15" r="1.3" fill="#d8c8ff"/></svg>' },
  shard: { name: 'Glimmer shard', one: 'glimmer shard', svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l6 10-6 16-6-16z" fill="#56c8e8"/><path d="M16 3l6 10-6 16z" fill="#2a8ab4"/><path d="M16 3l-2 10 2 16" fill="#9ae6ff" opacity=".7"/><path d="M8 20l4-4 2 10z" fill="#7ad8f4"/></svg>' },
  heart: { name: 'Starheart', one: 'starheart', svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#5a3a12"/><circle cx="16" cy="16" r="10" fill="#c8862a"/><path d="M16 5l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#ffe39a"/><circle cx="16" cy="16" r="2.6" fill="#fff6d8"/></svg>' },
};
const KEYS = ['dust', 'shard', 'heart'];
const matIcon = (k, cls = '') => `<span class="dm-mat dm-mat-${k} ${cls}">${MAT[k].svg}</span>`;
/** "3 arcane dust · 1 glimmer shard" (ranges allowed: [lo, hi]). */
function matWords(m) {
  return KEYS.filter(k => m[k] && (Array.isArray(m[k]) ? m[k][1] > 0 : m[k] > 0)).map(k => {
    const v = m[k], n = Array.isArray(v) ? (v[0] === v[1] ? fmt(v[0]) : `${fmt(v[0])}–${fmt(v[1])}`) : fmt(v);
    const many = Array.isArray(v) ? v[1] > 1 : v > 1;
    return `${n} ${k === 'dust' ? MAT[k].one : many ? MAT[k].one + 's' : MAT[k].one}`;
  }).join(' · ');
}
const pct = c => (c >= 0.995 ? 'always' : c >= 0.095 ? `${fmt(Math.round(c * 100))}%` : `${fmt(Math.round(c * 1000) / 10, { decimals: 1 })}%`);

export function createCrafts(app, ui) {
  const W = app.windows, rules = app.rules, D = app.D;
  const P = () => app.play;
  const STAT = D.tiers.families, PLUS = D.tiers.plus;

  /** The bag's (or the stash's) material stacks, as cells like the bag's. */
  function matsStrip(m, { where = 'bag', move = false } = {}) {
    return `<div class="dm-mats" role="list">${KEYS.map(k => `<${move ? 'button type="button"' : 'div'} class="dm-matcell${m[k] ? '' : ' dm-zero'}" role="listitem" ${move ? `data-mv="${where}:${k}"` : ''} aria-label="${esc(MAT[k].name)}: ${fmt(m[k])}">${matIcon(k)}<b>${fmt(m[k])}</b><small>${esc(MAT[k].name)}</small></${move ? 'button' : 'div'}>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- one line of an item, in words (the card's own words)
  function lineWords(item, i) {
    const a = item.affixes[i];
    if (PLUS[a.stat]) return ui.plusText(a.stat === 'dmSkill' ? { kind: 'skill', skill: a.skill, value: a.value } : a.stat === 'dmTree' ? { kind: 'tree', cls: a.cls, tree: a.tree, value: a.value } : { kind: 'all', value: a.value });
    const c = P()?.char || app.char;
    try {
      const none = new Set(describeItem(rules, c, { ...item, affixes: item.affixes.filter(x => x.baseIntrinsic || x.intrinsic) }).lines);
      const mine = describeItem(rules, c, { ...item, affixes: [...item.affixes.filter(x => x.baseIntrinsic || x.intrinsic), a] }).lines.filter(l => !none.has(l));
      if (mine.length) return ui.plain(mine.join(' · '));
    } catch { /* the card's words below */ }
    return `${nameOf(a.stat)} ${ui.rollValue(a)}`;
  }
  /** A stat's name as the item card says it ("Dexterity", "Intelligence"), else the tier family's. */
  const nameOf = stat => (PLUS[stat] ? PLUS[stat].name : ui.statName(stat) !== stat ? ui.statName(stat) : STAT[stat]?.name || stat);
  const tierNote = a => (a.dm ? `Tier ${fmt(a.dm.tier)} of ${fmt(a.dm.of)} · ${ui.rangeText(a)}` : 'No tiers: replace only');
  const rangeOf = (stat, lo, hi) => ui.rangeText({ stat, dm: { lo, hi } });

  // ---------------------------------------------------------------- the enchanter
  let tabNow = 'disenchant', sel = null, line = null, service = 'add', plus = false, last = null;
  /** Every piece the hero has to work on: the bag and what is worn. */
  function pieces(c) {
    const worn = Object.entries(c.gear || {}).filter(([, it]) => it).map(([slot, it]) => ({ it, worn: slot }));
    return [...worn, ...(c.bag || []).map(it => ({ it, worn: null }))];
  }
  function enchanter(tab = 'disenchant') {
    const p = P(); if (!p) return;
    tabNow = tab; sel = null; line = null; service = 'add'; plus = false; last = null;
    W.open({
      id: 'enchanter', title: 'Odile the enchanter', size: 'wide', cls: 'dm-enchwin', tab,
      tabs: [{ id: 'disenchant', label: 'Disenchant' }, { id: 'enchant', label: 'Enchant' }],
      foot: () => {},
      render(body, t, w) {
        if (t !== tabNow) { tabNow = t; sel = null; line = null; last = null; }
        const c = p.char;
        const have = matsTotal(c);
        const head = `<div class="dm-ench-head">${matsStrip(have)}<span class="dm-tr-gold"><b>${fmt(c.gold || 0)}</b> gold</span></div>`;
        body.innerHTML = head + (t === 'disenchant' ? disenchantBody(c) : enchantBody(c));
        if (w.footEl) w.footEl.innerHTML = t === 'disenchant' ? disenchantFoot(c) : enchantFoot(c);
      },
    }).render();
  }
  function row(it, sub, { worn = null, off = false } = {}) {
    return `<button type="button" class="dm-tr-row dm-r-${rarityOf(it)}${sel === it.id ? ' dm-sel' : ''}${off ? ' dm-off' : ''}" data-en="${esc(it.id)}">${icon(it, 40)}<span class="dm-tr-name">${esc(it.name)}<small>${esc(RAR[rarityOf(it)])} · item level ${fmt(it.ilvl || 1)}${worn ? ` · worn` : ''}</small></span><span class="dm-en-sub">${sub}</span></button>`;
  }
  // -- disenchant
  function disenchantBody(c) {
    const bag = (c.bag || []).filter(it => !disenchantRefusal(D, it));
    const plain = (c.bag || []).length - bag.length;
    const list = bag.length ? bag.map(it => row(it, esc(matWords(disenchantYield(D, it))))).join('') : `<p class="dm-empty-note">Nothing in your bag holds magic. Magic, rare and better pieces break into materials.</p>`;
    const it = bag.find(x => x.id === sel);
    let side;
    if (last?.got) side = `<div class="dm-en-got"><h3>Odile hands you</h3><div class="dm-en-gotrow">${KEYS.filter(k => last.got[k]).map(k => `<span class="dm-en-chip">${matIcon(k)}<b>${fmt(last.got[k])}</b> ${esc(last.got[k] > 1 && k !== 'dust' ? MAT[k].one + 's' : MAT[k].one)}</span>`).join('')}</div><p class="dm-dim">from ${esc(last.name)}</p></div>`;
    else if (it) {
      const Y = disenchantYield(D, it);
      side = `<div class="dm-en-yield"><h3>Breaks into</h3><div class="dm-en-gotrow">${KEYS.filter(k => Y[k]).map(k => `<span class="dm-en-chip">${matIcon(k)}<b>${Y[k][0] === Y[k][1] ? fmt(Y[k][0]) : `${fmt(Y[k][0])}–${fmt(Y[k][1])}`}</b> ${esc(MAT[k].name)}</span>`).join('')}</div>${needsConfirm(D, it) ? '<p class="dm-warnline">A rare piece or better: Odile asks before she breaks it.</p>' : ''}</div>${ui.itemCard(it)}`;
    } else side = `<p class="dm-empty-note">Choose a piece to see what it breaks into. The piece is gone for good.</p>${plain ? `<p class="dm-dim">${fmt(plain)} common ${plain === 1 ? 'piece' : 'pieces'} in your bag hold no magic: sell ${plain === 1 ? 'it' : 'them'} to the smith.</p>` : ''}`;
    return `<div class="dm-trade dm-ench"><section class="dm-tr-list">${list}</section><section class="dm-tr-side">${side}</section></div>`;
  }
  function disenchantFoot(c) {
    const it = (c.bag || []).find(x => x.id === sel && !disenchantRefusal(D, x));
    return it ? `<button type="button" class="dm-btn dm-main" data-endo="break">Break ${esc(it.name)}</button>` : '';
  }
  // -- enchant
  function enchantBody(c) {
    const all = pieces(c);
    const ok = all.filter(({ it }) => !enchantRefusal(D, it)), no = all.filter(({ it }) => enchantRefusal(D, it) && rarityOf(it) !== 'normal');
    const list = (ok.length ? ok.map(({ it, worn }) => row(it, `${fmt(linesOf(it).length)} of ${fmt(lineSlots(D, it))} lines`, { worn })).join('') : '<p class="dm-empty-note">Bring a magic, rare or legendary piece — worn or in your bag.</p>')
      + no.map(({ it, worn }) => row(it, 'Keeps its powers', { worn, off: true })).join('');
    const pick = ok.find(x => x.it.id === sel);
    if (!pick) return `<div class="dm-trade dm-ench"><section class="dm-tr-list">${list}</section><section class="dm-tr-side"><p class="dm-empty-note">Choose a piece. Odile can add a line, roll a line's number again or replace a line — never past what the piece's level could roll.</p></section></div>`;
    const it = pick.it, L = linesOf(it), free = L.length < lineSlots(D, it);
    if (service === 'add' && !free) service = 'replace';
    if (service !== 'add' && !L.some(l => l.i === line)) line = (L.find(l => service !== 'reroll' || rerollRange(D, it, l.i)) || L[0])?.i ?? null;
    const canPlus = possiblePlus(D, it).length > 0 && service !== 'reroll';
    if (!canPlus) plus = false;
    const lines = L.map(({ i, a }) => `<button type="button" class="dm-en-line${service !== 'add' && line === i ? ' dm-sel' : ''}${a.ench ? ' dm-enched' : ''}${PLUS[a.stat] ? ' dm-plusline' : ''}" data-enl="${i}" ${service === 'add' ? 'disabled' : ''}><span>${esc(lineWords(it, i))}</span><small>${esc(tierNote(a))}${a.ench ? ' · enchanted' : ''}</small></button>`).join('');
    const svc = (id, name, dis) => `<button type="button" class="dm-btn dm-small${service === id ? ' dm-on' : ''}" data-ens="${id}" ${dis ? 'disabled' : ''}>${esc(name)}</button>`;
    const opts = service === 'add' ? addOptions(rules, D, it, { plus }) : service === 'replace' && line != null ? replaceOptions(rules, D, it, line, { plus }) : null;
    let outcome;
    if (service === 'reroll') {
      const R = line != null ? rerollRange(D, it, line) : null, a = it.affixes[line];
      outcome = R ? `<p class="dm-en-out1">${esc(nameOf(a.stat))} stays at tier ${fmt(R.tier)} of ${fmt(R.of)}: a new number from <b>${esc(rangeOf(a.stat, R.lo, R.hi))}</b> (now ${esc(ui.rollValue(a))}).</p>` : '<p class="dm-dim">That line has no tiers to roll in. Replace it instead.</p>';
    } else if (!opts?.length) outcome = `<p class="dm-dim">${plus ? 'No skill line can go on this piece at its level.' : 'Nothing else could go on this piece at its level.'}</p>`;
    else outcome = `<ul class="dm-en-opts">${opts.map(o => `<li><span class="dm-en-oname">${esc(nameOf(o.stat))}</span><span class="dm-en-ochance">${esc(pct(o.chance))}</span><span class="dm-en-tiers">${o.tiers.map(t => `<i class="dm-en-tier">T${fmt(t.n)} ${esc(PLUS[o.stat] ? `+${fmt(t.lo)}${t.hi > t.lo ? `–${fmt(t.hi)}` : ''}` : rangeOf(o.stat, t.lo, t.hi))} <em>${esc(pct(t.chance))}</em></i>`).join('')}</span></li>`).join('')}</ul>`;
    const got = last?.line ? `<div class="dm-en-new"><b>${last.service === 'reroll' ? 'Rolled again' : last.service === 'add' ? 'New line' : 'Replaced'}:</b> ${esc(last.words)} <small>${esc(last.tier)}</small></div>` : '';
    return `<div class="dm-trade dm-ench"><section class="dm-tr-list">${list}</section><section class="dm-tr-side">
      <article class="dm-card dm-r-${rarityOf(it)} dm-en-piece"><header>${icon(it, 56)}<div><h3>${esc(it.name)}</h3><p>${esc(RAR[rarityOf(it)])} · item level ${fmt(it.ilvl || 1)} · ${fmt(L.length)} of ${fmt(lineSlots(D, it))} lines${pick.worn ? ' · worn' : ''}</p></div></header></article>
      ${got}
      <div class="dm-en-svc">${svc('add', 'Add a line', !free)}${svc('reroll', "Roll a line's number again", !L.some(l => rerollRange(D, it, l.i)))}${svc('replace', 'Replace a line', !L.length)}</div>
      ${canPlus ? `<button type="button" class="dm-toggle dm-en-plus${plus ? ' dm-on' : ''}" data-enplus aria-pressed="${plus}"><span>${matIcon('heart', 'dm-mat-sm')} A skill line instead</span><b>${plus ? 'On' : 'Off'}</b></button>` : ''}
      ${service !== 'add' ? `<h4 class="dm-en-h">${service === 'reroll' ? 'The line to roll again' : 'The line to replace'}</h4><div class="dm-en-lines">${lines}</div>` : `<div class="dm-en-lines dm-en-lines-dim">${lines}</div>`}
      <h4 class="dm-en-h">${service === 'reroll' ? 'What you can get' : service === 'add' ? 'The new line can be' : 'It can become'}</h4>${outcome}
    </section></div>`;
  }
  function enchantFoot(c) {
    const it = pieces(c).map(x => x.it).find(x => x.id === sel && !enchantRefusal(D, x));
    if (!it) return '';
    const cost = enchantCost(D, it, service, { plus });
    const pay = canAfford(c, cost);
    const chips = [...KEYS.filter(k => cost[k]).map(k => `<span class="dm-en-chip">${matIcon(k, 'dm-mat-sm')}<b>${fmt(cost[k])}</b></span>`), `<span class="dm-en-chip dm-en-goldchip"><b>${fmt(cost.gold)}</b> gold</span>`].join('');
    const blocked = (service === 'add' && linesOf(it).length >= lineSlots(D, it)) || (service !== 'add' && line == null) || (service === 'reroll' && !rerollRange(D, it, line));
    return `<span class="dm-en-cost">Costs ${chips}</span>${pay.ok ? '' : `<span class="dm-why">${esc(pay.why)}</span>`}<button type="button" class="dm-btn dm-main" data-endo="enchant" ${pay.ok && !blocked ? '' : 'disabled'}>${service === 'add' ? 'Add the line' : service === 'reroll' ? 'Roll it again' : 'Replace it'}</button>`;
  }
  async function doBreak() {
    const p = P(), c = p.char, it = (c.bag || []).find(x => x.id === sel); if (!it) return;
    if (needsConfirm(D, it) && !(await ask({ title: `Break ${it.name}?`, text: `It breaks into ${matWords(disenchantYield(D, it))}. This cannot be undone.`, ok: 'Break it' }))) return;
    const r = disenchant(rules, D, c, it.id, makeRng((Date.now() ^ 0x5bd1) >>> 0), { confirmed: true });   // lint-ok: breaking a piece is luck, not a seeded rack
    if (!r.ok) { app.toast(r.why, 'bad', 2400); return; }
    last = { got: r.got, name: it.name }; sel = null;
    app.cue('disenchant'); app.onBagChange?.(); app.save?.();
    W.find('enchanter')?.render();
  }
  function doEnchant() {
    const p = P(), c = p.char, it = pieces(c).map(x => x.it).find(x => x.id === sel); if (!it) return;
    const r = enchant(rules, D, c, it, service, { line, plus, rng: makeRng((Date.now() ^ 0x2f6a) >>> 0) });   // lint-ok: an enchantment is luck
    if (!r.ok) { app.cue('enchant.fail'); app.toast(r.why, 'bad', 2600); return; }
    const i = it.affixes.indexOf(r.line);
    last = { line: r.line, service, words: i >= 0 ? lineWords(it, i) : '', tier: r.line.dm ? `Tier ${r.line.dm.tier} of ${r.line.dm.of} · ${ui.rangeText(r.line)}` : '' };
    if (service !== 'add' && i >= 0) line = i;
    app.cue('enchant');
    if (Object.values(c.gear || {}).includes(it)) p.gearChanged();
    app.save?.();
    W.find('enchanter')?.render();
  }

  // ---------------------------------------------------------------- the strongbox at the inn (your stash)
  let stSel = null;
  function stash() {
    const p = P(); if (!p) return;
    stSel = null;
    W.open({
      id: 'stash', title: 'Your strongbox', size: 'wide', cls: 'dm-stashwin', foot: () => {},
      render(body, t, w) {
        const c = p.char, S = c.dm.stash ||= { items: [], mats: {} }; stashMats(c); matsOf(c);
        const size = app.TOWN.millbridge?.stash?.size ?? 40;
        const cell = (it, from) => `<button type="button" class="dm-bslot dm-has dm-r-${rarityOf(it)}${stSel?.id === it.id ? ' dm-sel' : ''}" data-st="${from}:${esc(it.id)}" aria-label="${esc(it.name)}">${icon(it, 48)}</button>`;
        const empty = n => '<span class="dm-bslot dm-empty" aria-hidden="true"></span>'.repeat(Math.max(0, n));
        const bagCells = (c.bag || []).map(it => cell(it, 'bag')).join('') + empty(Math.max(12, Math.ceil(((c.bag || []).length + 1) / 6) * 6) - (c.bag || []).length);
        const boxCells = S.items.map(it => cell(it, 'box')).join('') + empty(size - S.items.length);
        const it = stSel ? (stSel.from === 'bag' ? (c.bag || []) : S.items).find(x => x.id === stSel.id) : null;
        body.innerHTML = `<div class="dm-stash">
          <section class="dm-pack"><h3>Strongbox <span>${fmt(S.items.length)} of ${fmt(size)}</span></h3>${matsStrip(S.mats, { where: 'box', move: true })}<div class="dm-packgrid">${boxCells}</div></section>
          <section class="dm-pack"><h3>Bag <span>${fmt((c.bag || []).length)}</span></h3>${matsStrip(c.dm.mats, { where: 'bag', move: true })}<div class="dm-packgrid">${bagCells}</div></section>
          <section class="dm-sel-card">${it ? ui.itemCard(it) : '<p class="dm-empty-note">Tap a piece to see it, then move it. Tap a stack of materials to move all of it.</p>'}</section>
        </div>`;
        if (w.footEl) w.footEl.innerHTML = it ? `<button type="button" class="dm-btn dm-main" data-stdo="move">${stSel.from === 'bag' ? 'Put it in the strongbox' : 'Take it out'}</button>` : '';
      },
    }).render();
  }
  function stashMove() {
    const c = P()?.char, S = c?.dm?.stash; if (!S || !stSel) return;
    const size = app.TOWN.millbridge?.stash?.size ?? 40;
    const [from, to] = stSel.from === 'bag' ? [c.bag, S.items] : [S.items, (c.bag ||= [])];
    if (stSel.from === 'bag' && S.items.length >= size) { app.toast(`The strongbox holds ${size} pieces.`, 'bad', 2200); return; }
    const i = from.findIndex(x => x.id === stSel.id); if (i < 0) return;
    to.push(...from.splice(i, 1));
    stSel = null; app.cue('equip'); app.onBagChange?.(); app.save?.();
    W.find('stash')?.render();
  }
  function moveMats(where, k) {
    const c = P()?.char; if (!c) return;
    const a = matsOf(c), b = stashMats(c);
    if (where === 'bag') { b[k] += a[k]; a[k] = 0; } else { a[k] += b[k]; b[k] = 0; }
    app.save?.(); W.find('stash')?.render();
  }

  // ---------------------------------------------------------------- clicks
  document.addEventListener('click', e => {
    if (!e.target.closest('.dm-enchwin, .dm-stashwin, .uk-win-foot')) return;
    const en = e.target.closest('[data-en]'), enl = e.target.closest('[data-enl]'), ens = e.target.closest('[data-ens]'), endo = e.target.closest('[data-endo]');
    const st = e.target.closest('[data-st]'), stdo = e.target.closest('[data-stdo]'), mv = e.target.closest('[data-mv]');
    const w = W.find('enchanter');
    if (en) { sel = en.dataset.en; line = null; last = null; plus = false; w?.render(); if (innerWidth <= 700) w?.body?.scrollTo?.({ top: 0 }); return; }
    if (enl) { line = Number(enl.dataset.enl); last = null; w?.render(); return; }
    if (ens) { service = ens.dataset.ens; last = null; w?.render(); return; }
    if (e.target.closest('[data-enplus]')) { plus = !plus; last = null; w?.render(); return; }
    if (endo) { if (endo.dataset.endo === 'break') doBreak(); else doEnchant(); return; }
    if (st) { const [from, id] = st.dataset.st.split(':'); stSel = { from, id }; W.find('stash')?.render(); return; }
    if (stdo) { stashMove(); return; }
    if (mv) { const [where, k] = mv.dataset.mv.split(':'); moveMats(where, k); }
  });
  return { enchanter, stash, matsStrip: c => matsStrip(matsOf(c)) };
}
