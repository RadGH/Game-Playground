// Deepmark — the windows: Bag and gear (paper doll with the slots your level has opened, the bag, the full item card
// with compare and its rolls), Skills (three trees, a point a rank, gear ranks on top), the talk window (both portraits,
// the speaker's mouth moving while the words type), the menu. UI Kit windows (one scroller each, Esc / B close, focus
// on the first useful control, full screen on a phone). Words and numbers: Oathwild's describers for items and spells
// (one printer per sentence, lessons 4) with Deepmark's own lines added (tiers, +skills, slots); numbers via format.js.
import { fmt, sign } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { registerTip } from '../../../../shared/tooltip.js';
import { describeItem, describeSpell, modLine } from '../../../oathwild/js/rules/describe.js';
import { equip, unequip, equipRefusal, SLOT_NAME } from '../../../oathwild/js/game/gear.js';
import { itemIcon, spellIcon, passiveIcon, iconKit } from '../../../oathwild/js/client/ui/icons.js';
import { treesOf, treeRows, skillName, passiveMods, skillSpot, hardRank, plusRanks, effectiveRank, rankRefusal, rankUp, pointsLeft, powerAt, mpAt, radiusAt, plusLines } from '../rules/ranks.js';
import { slotOpen, slotLevel, itemSlot, nextSlot } from '../rules/slots.js';
import { roundAffix } from '../rules/affixes.js';
import { paint } from './portraits.js';
import { stockFor, priceToBuy, priceToSell, buy, sell, draughtPrice, buyDraught, heal, gambleKinds, gambleOdds, gamble, questRewards } from '../rules/shop.js';
import { ensureTrip, acceptQuest, claimQuest, questState } from '../rules/journey.js';
import { stateOf, takeQuest, questOf, markOf, refreshQuests } from '../rules/quests.js';
import { gainXp } from '../rules/hero.js';
import { makeRng } from '../../../oathwild/js/rules/farhold.js';

const plain = s => String(s ?? '').replace(/\[\[[^|\]]*\|([^\]]*)\]\]/g, '$1');      // Oathwild's linked words, as plain words
const rarityOf = it => (it?.setId ? 'set' : it?.isUnique ? 'unique' : it?.rarity || 'normal');
export const RAR = { normal: 'Common', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', set: 'Set piece', unique: 'Unique' };
const STAT_NAME = {
  str: 'Strength', dex: 'Dexterity', int: 'Intelligence', con: 'Constitution', wis: 'Wisdom', hp: 'Health', mp: 'Mana', armor: 'Armour', dmg: 'Weapon damage',
  critChance: 'Critical chance', critDamage: 'Critical damage', spellPower: 'Spell power', lifeSteal: 'Life steal', manaSteal: 'Mana steal', dodge: 'Dodge',
  initiative: 'Haste', mana_regen: 'Mana regen', magicResist: 'Magic resistance', enhancedDamage: 'Enhanced damage', enhancedSpell: 'Enhanced spell damage',
  attackSpeed: 'Attack speed', castSpeed: 'Cast speed', lifeOnHit: 'Life on hit',
};
// report #282 (owner 2026-12-06): one border per item, thin and in its rarity's colour (the slot draws it, see the CSS) — so the
// item's picture comes without the Icon Kit's silver frame; an empty slot shows a faint picture of what goes there
// round D5: the later slots' pieces (data/late-gear.json) show the picture their row names (setLateIcons, at boot)
let LATE_ICON = {};
export const setLateIcons = bases => { LATE_ICON = Object.fromEntries(Object.entries(bases || {}).filter(([, b]) => b.icon).map(([k, b]) => [k, b.icon])); };
const lateLook = it => (it && LATE_ICON[it.baseKey] ? { ...it, baseKey: LATE_ICON[it.baseKey], subtype: null } : it);
const iconBare = (it, size, o = {}) => { const k = iconKit(); if (!k || !it) return null; try { return k.iconHtml({ ...k.itemIconFor(lateLook(it), o).spec, frame: 'none', size }, { cls: 'ow-ik dm-ik' }); } catch { return null; } };
export const icon = (it, size = 48, o = {}) => iconBare(it, size, o) || itemIcon(it, size, o) || `<span class="dm-ico-fallback dm-r-${rarityOf(it)}" style="--s:${size}px">${esc((it?.name || '?')[0])}</span>`;   // lint-ok: the icon's size is data, set as a CSS variable
const SLOT_SHAPE = { weapon: 'sword', offhand: 'buckler', chest: 'cloth_chest', legs: 'cloth_legs', feet: 'light_boots', hands: 'light_gauntlets', ring: 'ring', ring2: 'ring', necklace: 'necklace', head: 'cloth_helm',
  shoulders: 'cloth_mantle', waist: 'leather_belt', wrists: 'leather_bracers', back: 'travel_cloak', trinket: 'charm', trinket2: 'idol' };
const slotGhost = (slot, size = 44) => { const b = SLOT_SHAPE[slot]; if (!b) return ''; const it = { baseKey: b, slot, type: slot === 'weapon' ? 'weapon' : 'armor', rarity: 'normal' }; return `<span class="dm-ghost" aria-hidden="true">${iconBare(it, size) || ''}</span>`; };
const BAG_CELLS = 24;

export function createUi(app) {
  setLateIcons(app.D.lateGear?.bases);
  const W = app.windows;
  const P = () => app.play;
  const rules = app.rules, D = app.D;

  // ---------------------------------------------------------------- the item card
  function spellName(id) { const c = P()?.char || app.char; return skillName(rules, D, c?.dm?.cls, id); }
  /** A skill's picture: its spell icon, or the Icon Kit's passive look for a ranked passive (round D4). */
  // (round D15) a passive's own glyph and plate colour (data/skill-trees.json passiveIcons) in the Icon Kit's passive look
  const ownPassive = new Map();
  function passiveOwn(id, size, cls) {
    const row = D.trees.passiveIcons?.[id], kit = iconKit();
    if (!row || !kit?.glyph?.(row.glyph)) return null;
    const k = `${id}|${size}|${cls}`;
    if (!ownPassive.has(k)) {
      const base = kit.iconFor({ name: skillName(rules, D, cls, id), mechanic: 'buff', element: 'physical' }, cls, { frame: 'hairline', frameColor: 'class', shape: 'circle' }).spec;
      ownPassive.set(k, kit.iconHtml({ ...base, glyph: row.glyph, glyphArt: 'best', tint: row.tint, strength: row.strength ?? 0.6, glyphTint: kit.glyph(row.glyph).tintable ? (row.glyphTint || row.tint) : null, glow: null, size, state: 'passive' }, { cls: 'ow-ik' }));
    }
    return ownPassive.get(k);
  }
  function skillIcon(id, size, cls) { return skillSpot(D, cls, id)?.passive ? (passiveOwn(id, size, cls) || passiveIcon({ name: skillName(rules, D, cls, id), cls, size }) || `<span class="dm-ico-fallback" style="--s:${size}px">${esc(skillName(rules, D, cls, id)[0])}</span>`) : spellIcon(id, size, { cls }); }   // lint-ok: the icon's size is data, set as a CSS variable
  function plusText(p) {
    if (p.kind === 'skill') return `+${fmt(p.value)} to ${spellName(p.skill)}`;
    if (p.kind === 'tree') { const t = treesOf(D, p.cls).find(x => x.id === p.tree); return `+${fmt(p.value)} to ${t?.name || 'one'} skills`; }
    return `+${fmt(p.value)} to all skills`;
  }
  function rollValue(a) {
    const u = D.tiers.families[a.stat]?.unit;
    if (a.stat === 'spellPower') return `${sign(Math.round(a.value * 100), { decimals: 0 })}%`;
    const v = roundAffix(a.stat, u, a.value);       // the same rounding as the card's own line
    return u === 'pct' ? `${sign(v, { decimals: 1 })}%` : sign(v, { decimals: 1 });
  }
  function rangeText(a) {
    const u = D.tiers.families[a.stat]?.unit, k = a.stat === 'spellPower' ? 100 : 1, suf = a.stat === 'spellPower' || u === 'pct' ? '%' : '';
    return `${fmt(a.dm.lo * k, { decimals: 1 })}–${fmt(a.dm.hi * k, { decimals: 1 })}${suf}`;
  }
  /** The full card: what it is, what it does (Oathwild's words), its +skills, every requirement, the compare, the rolls. */
  function itemCard(item, { slot = null, rolls = app.settings.rolls !== false, compareSlots = null } = {}) {
    const c = P()?.char || app.char, d = describeItem(rules, c, item, { slot });
    const r = rarityOf(item), s = itemSlot(item);
    // (round D14) Oathwild's cards speak of Speech, of weight and of durability: Deepmark has none of them (no haggling attribute, a bag
    // of slots, no repairs) — those words are left out here
    const lines = d.lines.map(plain).map(t => t.replace(/\s*More Speech gets a better price\./, '')).filter(Boolean);
    d.rows = d.rows.filter(x => !/^(Weight|Durability)$/.test(plain(x.label)));   // (nothing wears out here, nothing is weighed)
    const plus = plusLines(D, item).map(plusText);
    const reqs = d.reqs.map(q => `<li class="${q.ok ? '' : 'dm-bad'}">${esc(plain(q.text))}</li>`);
    if (s && !slotOpen(D, s === 'ring2' ? 'ring' : s, c.level)) reqs.push(`<li class="dm-bad">Your ${esc((D.slots.slots[s]?.name || s).toLowerCase())} slot opens at level ${fmt(slotLevel(D, s))}</li>`);
    const tiers = (item.affixes || []).filter(a => a.dm && STAT_NAME[a.stat]);
    const table = rows => `<table class="dm-cmp"><tbody>${rows.map(x => `<tr class="${x.better ? 'dm-up' : 'dm-down'}"><th>${esc(x.label)}</th><td>${esc(x.now)}</td><td aria-hidden="true">→</td><td>${esc(x.then)}</td><td class="dm-diff">${esc(x.diff)}</td></tr>`).join('')}</tbody></table>`;
    // two ring slots (round D4: pick which ring to replace on touch and controller): the piece against each worn ring
    const cmps = compareSlots ? compareSlots.map(s2 => { const worn = c.gear?.[s2]; const rows = describeItem(rules, c, item, { slot: s2 }).compare; return `<h4>Against ${esc((D.slots.slots[s2]?.name || s2).toLowerCase())}: ${worn ? esc(worn.name) : 'nothing worn'}</h4>${rows.length ? table(rows) : `<p class="dm-dim">${worn ? 'No change in the numbers.' : 'An empty slot: every line here is a gain.'}</p>`}`; }).join('') : '';
    const cmp = !compareSlots && d.compare.length ? table(d.compare) : '';
    return `<article class="dm-card dm-r-${r}">
      <header>${icon(item, 56)}<div><h3>${esc(item.name)}</h3><p>${esc(plain(d.kind))}${item.type === 'weapon' || item.isShield ? '' : ''}</p></div></header>
      ${d.rows.length ? `<dl class="dm-rows">${d.rows.map(x => `<div><dt>${esc(plain(x.label))}</dt><dd>${esc(plain(x.value))}</dd></div>`).join('')}</dl>` : ''}
      ${lines.length || plus.length ? `<ul class="dm-lines">${plus.map(t => `<li class="dm-plus">${esc(t)}</li>`).join('')}${lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${reqs.length ? `<ul class="dm-reqs">${reqs.join('')}</ul>` : ''}
      ${cmps || (cmp ? `<h4>Against what you wear</h4>${cmp}` : '')}
      ${tiers.length ? `<details class="dm-rolls"${rolls ? ' open' : ''}><summary>How good are the rolls?</summary><ul>${tiers.map(a => {
        const f = a.dm.hi > a.dm.lo ? (a.value - a.dm.lo) / (a.dm.hi - a.dm.lo) : 1;
        return `<li><span>${esc(STAT_NAME[a.stat])} ${esc(rollValue(a))}</span><span class="dm-tier">Tier ${fmt(a.dm.tier)} of ${fmt(a.dm.of)} · ${esc(rangeText(a))}</span><i class="dm-roll" style="--f:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></li>`;   // lint-ok: the roll's place in its range is data, set as a CSS variable
      }).join('')}</ul></details>` : ''}
    </article>`;
  }

  // ---------------------------------------------------------------- Bag and gear
  let pick = null;                                   // { from: 'bag' | 'gear', id | slot }
  function bag() {
    const p = P(); if (!p) return;
    app.hud.seenBag();
    W.open({
      id: 'bag', title: 'Bag and gear', size: 'wide', cls: 'dm-bagwin',
      render(body) {
        const c = p.char;
        // (round D5: the later slots have bases now — a locked slot shows only while it is the next two to open or within 8 levels, so a
        // level-2 hero's doll is not seven locked frames long and the bag stays in reach on a phone)
        const locked = D.slots.order.filter(s => !slotOpen(D, s, c.level) && !D.slots.slots[s].future).sort((a, b) => D.slots.slots[a].level - D.slots.slots[b].level);
        const soon = new Set(locked.filter((s, i) => i < 2 || D.slots.slots[s].level <= c.level + 8));
        const order = D.slots.order.filter(s => !D.slots.slots[s].future && (slotOpen(D, s, c.level) || soon.has(s)));
        const nx = nextSlot(D, c.level);
        const doll = order.map(s => {
          const open = slotOpen(D, s, c.level), it = c.gear?.[s];
          if (!open) return `<div class="dm-gslot dm-locked" data-gs="${s}"><span class="dm-gname">${esc(D.slots.slots[s].name)}</span><span class="dm-glock">Level ${fmt(slotLevel(D, s))}</span></div>`;
          return `<button type="button" class="dm-gslot${pick?.from === 'gear' && pick.slot === s ? ' dm-sel' : ''}${it ? ` dm-has dm-r-${rarityOf(it)}` : ' dm-empty'}" data-gs="${s}" aria-label="${esc(D.slots.slots[s].name)}${it ? `: ${esc(it.name)}` : ''}">${it ? icon(it, 48) : slotGhost(s)}<span class="dm-gname">${esc(D.slots.slots[s].name)}</span></button>`;
        }).join('');
        const bagN = (c.bag || []).length, cells = Math.max(BAG_CELLS, Math.ceil((bagN + 1) / 6) * 6);
        const items = (c.bag || []).map(it => `<button type="button" class="dm-bslot dm-has dm-r-${rarityOf(it)}${pick?.from === 'bag' && pick.id === it.id ? ' dm-sel' : ''}" data-bi="${esc(it.id)}" aria-label="${esc(it.name)}">${icon(it, 48)}</button>`).join('') + '<span class="dm-bslot dm-empty" aria-hidden="true"></span>'.repeat(cells - bagN);
        const sel = pick?.from === 'bag' ? (c.bag || []).find(i => i.id === pick.id) : pick?.from === 'gear' ? c.gear?.[pick.slot] : null;
        if (pick && !sel) pick = null;
        const ring2 = sel && itemSlot(sel) === 'ring' && slotOpen(D, 'ring2', c.level);
        body.innerHTML = `<div class="dm-bag">
          <section class="dm-doll"><h3>Worn</h3><div class="dm-dollgrid">${doll}</div>${nx && !nx.future ? `<p class="dm-next">Next slot: ${esc(nx.name.toLowerCase())} at level ${fmt(nx.level)}</p>` : ''}<p class="dm-gold"><b>${fmt(c.gold || 0)}</b> gold</p></section>
          <section class="dm-pack"><h3>Bag <span>${fmt((c.bag || []).length)}</span></h3><div class="dm-packgrid" data-bagdrop>${items}</div>${app.crafts ? `<h3 class="dm-mats-h">Materials</h3>${app.crafts.matsStrip(c)}` : ''}<p class="dm-dim dm-small-note">Drag a piece onto its slot to wear it (on a phone: hold it, then drag). Drag a worn piece back to the bag to take it off.</p></section>
          <section class="dm-sel-card">${sel ? itemCard(sel, { slot: pick.slot || null, compareSlots: ring2 && pick.from === 'bag' ? ['ring', 'ring2'] : null }) + `<div class="dm-actions">${pick.from === 'bag' ? `${ring2 ? ringButtons(c) : itemSlot(sel) ? wearButton(c, sel) : ''}${offOk(sel) ? '<button type="button" class="dm-btn" data-do="off-hand">Wear in off hand</button>' : ''}<button type="button" class="dm-btn" data-do="drop">Leave it here</button>` : `<button type="button" class="dm-btn" data-do="off">Take off</button>`}</div>` : `<p class="dm-empty-note">Choose a piece to see everything it does.</p>`}</section>
        </div>`;
      },
      onClose() { pick = null; },
    });
  }
  /** The Wear button — or, when the game would refuse the piece, the reason in its place (round D16: the card's rows said
   *  "better", the button was live and only a toast said no: a ranger pressed Wear on a staff ten times). */
  function wearButton(c, it) {
    const s = itemSlot(it);
    const why = !slotOpen(D, s, c.level) ? `Your ${(D.slots.slots[s]?.name || s).toLowerCase()} slot opens at level ${fmt(slotLevel(D, s))}.` : equipRefusal(rules, c, it, s);
    return why ? `<p class="dm-cannot"><b>You cannot wear this yet.</b> ${esc(plain(why))}</p>` : '<button type="button" class="dm-btn dm-main" data-do="wear">Wear</button>';
  }
  /** Two buttons for a ring when both ring slots are open: which one it replaces (or fills), named (round D4). */
  function ringButtons(c) {
    const b = (s, main) => { const w = c.gear?.[s], n = (D.slots.slots[s]?.name || s).toLowerCase(); return `<button type="button" class="dm-btn${main ? ' dm-main' : ''}" data-do="wear-${s}">${w ? `Replace ${esc(n)}<small>${esc(w.name)}</small>` : `Wear as ${esc(n)}`}</button>`; };
    const empty2 = !c.gear?.ring2 && !!c.gear?.ring;
    return b('ring', !empty2) + b('ring2', empty2);
  }
  /** Can this one-handed weapon go in the off hand for this hero right now (report #281)? */
  function offOk(it) {
    const c = P()?.char; if (!c || it?.type !== 'weapon' || it.twoHanded || !slotOpen(D, 'offhand', c.level)) return false;
    return !equipRefusal(rules, c, it, 'offhand');
  }
  /** Wear a bag piece in one named slot (drag and drop, Wear in off hand). → true when it went on. */
  function wearIn(id, slot) {
    const p = P(), c = p.char, it = (c.bag || []).find(i => i.id === id);
    if (!it) return false;
    const base = slot === 'ring2' ? 'ring' : slot;
    if (!slotOpen(D, base, c.level)) { app.toast(`Your ${(D.slots.slots[slot]?.name || slot).toLowerCase()} slot opens at level ${fmt(slotLevel(D, slot))}.`, 'bad'); return false; }
    const why = equipRefusal(rules, c, it, slot);
    if (why) { app.toast(plain(why), 'bad', 2600); return false; }
    const r = equip(rules, c, it.id, slot);
    if (!r.ok) { app.toast(plain(r.why), 'bad', 2600); return false; }
    pick = { from: 'gear', slot: r.slot };
    p.gearChanged(); app.cue('equip'); app.save?.();
    W.find('bag')?.render();
    return true;
  }
  function wear(alt = false) {
    const p = P(), c = p.char, it = (c.bag || []).find(i => i.id === pick?.id);
    if (!it) return;
    let s = itemSlot(it);
    if (s === 'ring') s = alt && slotOpen(D, 'ring2', c.level) ? 'ring2' : (!c.gear?.ring || !slotOpen(D, 'ring2', c.level) ? 'ring' : c.gear?.ring2 ? 'ring' : 'ring2');
    if (s === 'trinket') s = c.gear?.trinket && !c.gear?.trinket2 && slotOpen(D, 'trinket2', c.level) ? 'trinket2' : 'trinket';
    if (!slotOpen(D, s, c.level)) { app.toast(`Your ${(D.slots.slots[s]?.name || s).toLowerCase()} slot opens at level ${fmt(slotLevel(D, s))}.`, 'bad'); return; }
    const r = equip(rules, c, it.id, s);
    if (!r.ok) { app.toast(plain(r.why), 'bad', 2600); return; }
    pick = { from: 'gear', slot: r.slot };
    p.gearChanged(); app.cue('equip');
    W.find('bag')?.render();
  }

  // ---------------------------------------------------------------- Skills
  let skillSel = null;
  /** A ranked passive's card: what it gives now, what the next point gives (round D4: the next-rank preview). */
  function passiveCard(id) {
    const p = P(), c = p.char, cls = c.dm.cls, spot = skillSpot(D, cls, id);
    const hard = hardRank(c, id), plus = plusRanks(D, c, id), r = effectiveRank(D, c, id), nextR = hard + 1 + (hard ? plus : 0);
    const lines = rr => Object.entries(passiveMods(rules, D, cls, id, rr)).map(([k, v]) => modLine(rules, k, v)).filter(Boolean);
    return `<article class="dm-card dm-skillcard dm-passivecard">
      <header>${skillIcon(id, 56, cls)}<div><h3>${esc(skillName(rules, D, cls, id))}</h3><p>Passive · ${esc(spot.treeName)} · opens at level ${fmt(spot.level)}</p></div></header>
      <p class="dm-rankline">${hard ? `Rank <b>${fmt(r)}</b>${plus ? ` <span class="dm-plus">(${fmt(hard)} + ${fmt(plus)} from gear)</span>` : ''}` : 'Not learned yet'}</p>
      ${hard ? `<ul class="dm-lines">${lines(r).map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
      <h4>${hard ? `With rank ${fmt(nextR)}` : 'At rank 1'}</h4><ul class="dm-lines dm-next">${lines(nextR).map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      <p class="dm-dim">Always on — never on the skill bar. Each point adds less after ranks 5 and 10; gear with "+ to skills" adds ranks once it has a point.</p>
    </article>`;
  }
  function skillCard(id) {
    const p = P(), c = p.char;
    const spot = skillSpot(D, c.dm.cls, id);
    if (spot?.passive) return passiveCard(id);
    const hard = hardRank(c, id), plus = plusRanks(D, c, id), r = effectiveRank(D, c, id);
    const row = rules.spells[id]?.base;
    const d = hard > 0 ? describeSpell(rules, c, id) : null;
    const next = (() => { const t = structuredClone({ ...c, bag: [] }); t.dm.ranks[id] = hard + 1; try { return describeSpell(rules, t, id); } catch { return null; } })();
    const why = rankRefusal(D, c, id);
    const nums = rr => [`Power ×${fmt(powerAt(D, rr), { decimals: 2 })}`, `Mana ×${fmt(mpAt(D, rr), { decimals: 2 })}`, radiusAt(D, rr) > 1 ? `Area ×${fmt(radiusAt(D, rr), { decimals: 2 })}` : null].filter(Boolean).join(' · ');
    return `<article class="dm-card dm-skillcard">
      <header>${skillIcon(id, 56, c.dm.cls)}<div><h3>${esc(row?.name || id)}</h3><p>${esc(spot.treeName)} · opens at level ${fmt(spot.level)}</p></div></header>
      <p class="dm-rankline">${hard ? `Rank <b>${fmt(r)}</b>${plus && hard ? ` <span class="dm-plus">(${fmt(hard)} + ${fmt(plus)} from gear)</span>` : ''}` : 'Not learned yet'}</p>
      ${d ? `<ul class="dm-lines">${d.lines.map(l => `<li>${esc(plain(l))}</li>`).join('')}</ul><p class="dm-dim">${esc(nums(r))}</p>` : ''}
      ${next ? `<h4>${hard ? `With rank ${fmt(hard + 1 + (hard ? plus : 0))}` : 'At rank 1'}</h4><ul class="dm-lines dm-next">${next.lines.slice(0, 3).map(l => `<li>${esc(plain(l))}</li>`).join('')}</ul><p class="dm-dim">${esc(nums(hard + 1 + (hard ? plus : 0)))}</p>` : ''}
    </article>`;
  }
  function skills() {
    const p = P(); if (!p) return;
    const c = p.char;
    if (c.dm && !c.dm.told?.points) { c.dm.told = { ...(c.dm.told || {}), points: true }; app.save?.(); }   // (round D15: the guide's one-time "you have points" line is answered)
    if (!skillSel) skillSel = c.dm.free;
    const win = W.open({
      id: 'skills', title: 'Skills', size: 'wide', cls: 'dm-skillwin',
      render(body, tab, w) {
        const left = pointsLeft(D, c);
        const trees = treesOf(D, c.dm.cls);
        const cols = trees.map(t => {
          const rowsHtml = D.trees.tierLevels.map((lvl, i) => {
            const here = treeRows(t).filter(([, tier]) => tier === i + 1);
            return `<div class="dm-tier-row"><span class="dm-tlvl">${fmt(lvl)}</span>${here.map(([id, , passive]) => {
              const hard = hardRank(c, id), r = effectiveRank(D, c, id), why = rankRefusal(D, c, id), lockedLvl = c.level < lvl;
              return `<button type="button" class="dm-node${passive ? ' dm-pnode' : ''}${hard ? ' dm-known' : ''}${lockedLvl ? ' dm-lockedn' : ''}${skillSel === id ? ' dm-sel' : ''}" data-sk="${esc(id)}" aria-label="${esc(skillName(rules, D, c.dm.cls, id))}${passive ? ' (passive)' : ''}">${skillIcon(id, app.phone ? 44 : 48, c.dm.cls)}<b class="dm-rk${r > hard ? ' dm-plus' : ''}">${hard ? fmt(r) : ''}</b>${!why ? '<i class="dm-can" aria-hidden="true">+</i>' : ''}</button>`;
            }).join('')}</div>`;
          }).join('');
          return `<section class="dm-tree"><h3>${esc(t.name)}</h3>${rowsHtml}</section>`;
        }).join('');
        const why = skillSel ? rankRefusal(D, c, skillSel) : null;
        body.innerHTML = `<div class="dm-skills-wrap"><div class="dm-trees">${cols}</div><aside class="dm-skill-side">${skillSel ? skillCard(skillSel) : ''}</aside></div>`;
        if (w.footEl) w.footEl.innerHTML = `<span class="dm-points"><b>${fmt(left)}</b> skill ${left === 1 ? 'point' : 'points'} to spend</span>${why ? `<span class="dm-why">${esc(why)}</span>` : ''}<button type="button" class="dm-btn dm-main" data-do="rank" ${why ? 'disabled' : ''}>Add a point</button>`;
      },
      foot: () => {},
    });
    win.render();                                    // (the footer exists once the window is open: draw it now)
  }

  // ---------------------------------------------------------------- Talk (both portraits; the speaker's mouth moves while the words type)
  async function talk(npc) {
    const p = P(); if (!p) return;
    const T = app.talkData?.[npc.id]; if (!T || p.S.dead) return;   // (never from the floor: the portrait is the body as it stands)
    app.paused = true;
    const st = (T.starts || []).find(x => stateOf(app.D, app.TOWN, p.char, x.quest) === x.state);   // (round D5: available / active / done / rewarded)
    let node = T.nodes[st?.node || T.start], li = 0, typed = 0, timer = 0, mouth = 0;
    let whole = false;                               // (round D15: "Skip all" — every line of this talk at once, then the replies)
    app.talkTaps = 0;                                // (how many presses this talk took: tests/d15-flow.mjs measures it)
    const fill = s => s.replace('{boss}', p.S.bossName || bossName()).replace('{place}', p.S.name).replace('{name}', p.char.name).replace('{craft}', app.talkData?._craft?.[p.char.dm?.cls] || 'handle trouble');
    function bossName() { const b = p.world.units.get(p.S.boss); p.S.bossName = b?.name || 'their leader'; return p.S.bossName; }
    const say = () => fill(node.lines[li].say);
    /** Both pictures: the speaker's face for this line, mouth open / shut while typing; the listener at rest. */
    function pics() {
      if (!w) return;
      const line = node.lines[li], speaking = typed < say().length;
      const npcBody = p.actors.get('npc:' + npc.id)?.body, heroBody = p.actors.get('hero')?.body;
      const nMood = line.who === 'npc' ? line.mood : 'neutral', hMood = line.who === 'hero' ? line.mood : 'neutral';
      const nOpen = line.who === 'npc' && speaking ? mouth : 0, hOpen = line.who === 'hero' && speaking ? mouth : 0;
      const cvN = npcBody ? app.portraits.of(`talk:${npc.id}:${nMood}:${nOpen}`, npcBody, { preset: 'dialog', expression: nMood, mouthOpen: nOpen }, 'v1') : null;
      const cvH = heroBody ? app.portraits.of(`talk:hero:${hMood}:${hOpen}`, heroBody, { preset: 'dialog', expression: hMood, mouthOpen: hOpen }, p.actors.get('hero')?.gearKey || '') : null;
      paint(w.body.querySelector('[data-pic=npc]'), cvN); paint(w.body.querySelector('[data-pic=hero]'), cvH);
    }
    let w = null;
    w = W.open({
      id: 'talk', title: T.name, size: 'wide', cls: 'dm-talkwin',
      render(body) {
        const line = node.lines[li];
        const done = typed >= fill(line.say).length;
        const last = li >= node.lines.length - 1;
        const replies = () => node.replies.map((r, i) => `<button type="button" class="dm-btn${i === 0 ? ' dm-main' : ''}" data-rep="${i}">${esc(r.text)}</button>`).join('');
        // (round D15) one press on the words finishes the line, the next goes on; "Skip all" lays the whole talk out as one card
        const more = !last;                        // (on the last line Skip already shows the replies)
        const words = whole
          ? `<div class="dm-words dm-allwords" aria-live="polite">${node.lines.map(l => `<p class="dm-aline${l.who === 'hero' ? ' dm-mine' : ''}"><b>${esc(l.who === 'hero' ? p.char.name : T.name)}</b> ${esc(fill(l.say))}</p>`).join('')}</div>`
          : `<p class="dm-words"${done && last ? '' : ` data-talk="${done ? 'next' : 'skip'}"`} aria-live="polite">${esc(fill(line.say).slice(0, typed))}</p>`;
        const btns = whole || (done && last) ? replies()
          : `<div class="dm-talkrow"><button type="button" class="dm-btn dm-main" data-rep="${done ? 'next' : 'skip'}">${done ? 'Go on' : 'Skip'}</button>${more ? '<button type="button" class="dm-btn dm-skipall" data-talk="all">Skip all</button>' : ''}</div><i class="dm-talkcount" aria-hidden="true">${fmt(li + 1)} / ${fmt(node.lines.length)}</i>`;
        body.innerHTML = `<div class="dm-talk">
          <figure class="dm-tp dm-tp-npc${line.who === 'npc' ? ' dm-speaking' : ''}"><canvas data-pic="npc" width="300" height="380"></canvas><figcaption>${esc(T.name)}</figcaption></figure>
          <div class="dm-say${whole ? ' dm-sayall' : ''}">${words}
            <div class="dm-replies">${btns}</div></div>
          <figure class="dm-tp dm-tp-hero${line.who === 'hero' ? ' dm-speaking' : ''}"><canvas data-pic="hero" width="300" height="380"></canvas><figcaption>${esc(p.char.name)}</figcaption></figure>
        </div>`;
        if (w) pics();
      },
      onClose() { clearInterval(timer); app.paused = false; },
    });
    function tick() {
      const s = say();
      if (typed >= s.length) { mouth = 0; clearInterval(timer); timer = 0; w.render(); return; }
      typed = Math.min(s.length, typed + 2);
      mouth = (typed / 2) % 3 === 0 ? 0 : (typed / 2) % 3 === 1 ? 0.8 : 0.4;
      const el = w.body.querySelector('.dm-words'); if (el) el.textContent = s.slice(0, typed);
      pics();
    }
    const start = () => { clearInterval(timer); timer = 0; if (whole) { typed = say().length; mouth = 0; w.render(); return; } typed = 0; w.render(); timer = setInterval(tick, 45); };
    // (the window's body is made again on every redraw: listen on the window itself)
    if (w.el._dmTalk) w.el.removeEventListener('click', w.el._dmTalk);
    w.el.addEventListener('click', w.el._dmTalk = e => {
      const b = e.target.closest('[data-rep], [data-talk]'); if (!b) return;
      const k = b.dataset.rep || b.dataset.talk; if (!k) return;   // (data-talk: the words themselves and Skip all, round D15)
      app.talkTaps++;
      if (k === 'all') { whole = true; li = node.lines.length - 1; typed = say().length; mouth = 0; clearInterval(timer); timer = 0; w.render(); return; }
      if (k === 'skip') { typed = say().length; mouth = 0; clearInterval(timer); w.render(); return; }
      if (k === 'next') { li++; start(); return; }
      const rep = node.replies[Number(k)];
      if (rep?.do) { const out = townAction(rep.do, npc); if (out === false) return; }
      if (!rep || rep.end) { w.close(); if (rep?.do) afterTalk(rep.do, npc); return; }
      node = T.nodes[rep.then]; li = whole ? node.lines.length - 1 : 0; start();
    });
    start();
    app.talkStats = app.portraits.stats;
  }

  // ---------------------------------------------------------------- the town (round D2): quests, the smith, the healer
  const TOWN = app.TOWN;
  /** A reply's action that happens inside the talk (the talk goes on after it). */
  function townAction(what, npc) {
    const p = P(), c = p.char;
    if (what === 'quest:accept') { acceptQuest(c, TOWN.quest.id); app.cue('quest.accept'); app.toast(`New task: ${TOWN.quest.name}. ${TOWN.quest.goal}`, 'good', 4200); app.save?.(); }
    else if (what.startsWith('quest:accept:')) {
      // round D5: any quest of the chain (data/quests.json); a goal already met counts at once (lessons rule 41)
      const r = takeQuest(app.D, TOWN, c, what.slice(13));
      if (r.ok) { app.cue('quest.accept'); app.toast(r.done ? `${r.quest.name}: already done! Tell ${npcName(r.quest.turnIn || r.quest.giver)}.` : `New quest: ${r.quest.name}. ${r.quest.goal}`, 'good', 4600); app.save?.(); app.onQuestEvent?.(); }
    }
    else if (what === 'heal') { const r = heal(c, TOWN, { hero: p.hero }); app.sfx('heal'); app.toast(r.healed > 0 ? `Healed ${fmt(r.healed)} and your flask is full.` : 'Your flask is full.', 'good', 2600); app.save?.(); }
    return true;
  }
  /** A reply's action that opens a window once the talk has closed. */
  function afterTalk(what, npc = null) {
    if (what === 'shop:buy') trade('buy', npc); else if (what === 'shop:sell') trade('sell', npc); else if (what === 'shop:gamble') trade('gamble', npc);
    else if (what === 'quest:rewards') rewards();
    else if (what.startsWith('quest:rewards:')) rewards(what.slice(14));
    else if (what === 'ench:disenchant') app.crafts?.enchanter('disenchant'); else if (what === 'ench:enchant') app.crafts?.enchanter('enchant');
    else if (what === 'deep:open') app.deep?.();   // (round D8: Ione opens the Endless Deep's window)
  }
  /** "!" over someone with a task for you, "?" when one is ready to hand in. */
  app.questMark = n => (P() ? markOf(app.D, TOWN, P().char, n.id) : '');   // (round D5: every quest giver, in town and at the camps)
  const npcName = id => app.talkData?.[id]?.name || id;
  app.npcName = npcName;

  // the smith's window: Buy (the rack + spare draughts), Sell (your bag), Gamble (pay first, see after)
  let tradeSel = null, gambled = null;
  function trade(tab = 'buy', npc = null) {
    const p = P(); if (!p) return;
    const tradeName = npc ? npcName(npc.id) : 'Brannoc the smith';   // (round D9: Stonecross's smith trades the same way)
    tradeSel = null; gambled = null;
    W.open({
      id: 'trade', title: tradeName, size: 'wide', cls: 'dm-tradewin', tab,
      tabs: [{ id: 'buy', label: 'Buy' }, { id: 'sell', label: 'Sell' }, { id: 'gamble', label: 'Gamble' }],
      foot: () => {},
      render(body, t, w) {
        const c = p.char, trip = ensureTrip(c, TOWN);
        const goldBar = `<span class="dm-tr-gold"><b>${fmt(c.gold || 0)}</b> gold</span>`;
        let list = '', side = '', foot = '';
        if (t === 'buy') {
          const stock = stockFor(rules, D, TOWN, c), price = draughtPrice(TOWN, c);
          const sel = tradeSel === 'draught' ? null : stock.find(i => i.id === tradeSel);
          list = `<button type="button" class="dm-tr-row${tradeSel === 'draught' ? ' dm-sel' : ''}" data-tr="draught"><span class="dm-tr-pot" aria-hidden="true"></span><span class="dm-tr-name">Spare healing draught<small>You carry ${fmt(trip.draughts)} of ${fmt(TOWN.shop.maxDraughts)}</small></span><b class="dm-tr-price">${fmt(price)}</b></button>`
            + stock.map(it => row(it, priceToBuy(rules, c, it))).join('');
          if (tradeSel === 'draught') { side = `<article class="dm-card"><header><span class="dm-tr-pot dm-icon-big" aria-hidden="true"></span><div><h3>Spare healing draught</h3><p>For your flask</p></div></header><ul class="dm-lines"><li>Out of a fight, an empty sip of your flask fills again from a spare draught.</li><li>Sister Maelis fills your flask for nothing whenever you are in town.</li><li>You carry ${fmt(trip.draughts)} of ${fmt(TOWN.shop.maxDraughts)}.</li></ul></article>`; foot = `<button type="button" class="dm-btn dm-main" data-tdo="draught" ${(c.gold || 0) < price || trip.draughts >= TOWN.shop.maxDraughts ? 'disabled' : ''}>Buy for ${fmt(price)} gold</button>`; }
          else if (sel) { const pr = priceToBuy(rules, c, sel); side = itemCard(sel); foot = `${(c.gold || 0) < pr ? `<span class="dm-why">You need ${fmt(pr - (c.gold || 0))} more gold</span>` : ''}<button type="button" class="dm-btn dm-main" data-tdo="buy" ${(c.gold || 0) < pr ? 'disabled' : ''}>Buy for ${fmt(pr)} gold</button>`; }
          else side = '<p class="dm-empty-note">Choose a piece to see everything it does and how it compares with what you wear. The rack changes every time you come back up.</p>';
        } else if (t === 'sell') {
          const bag = c.bag || [];
          const sel = bag.find(i => i.id === tradeSel);
          list = bag.length ? bag.map(it => row(it, priceToSell(rules, c, it))).join('') : '<p class="dm-empty-note">Your bag is empty. Bring up what the cellars drop.</p>';
          if (sel) { const pr = priceToSell(rules, c, sel); side = itemCard(sel); foot = `<button type="button" class="dm-btn dm-main" data-tdo="sell">Sell for ${fmt(pr)} gold</button>`; }
          else side = '<p class="dm-empty-note">Choose a piece from your bag to see what Brannoc pays for it. Worn gear is not for sale — take it off first.</p>';
        } else {
          const kinds = gambleKinds(rules, D, TOWN, c), k = kinds.find(x => x.id === tradeSel);
          list = kinds.map(x => `<button type="button" class="dm-tr-row${tradeSel === x.id ? ' dm-sel' : ''}" data-tr="${esc(x.id)}"><span class="dm-tr-crate" aria-hidden="true">?</span><span class="dm-tr-name">${esc(x.name)}<small>Item level about ${fmt(c.level)}</small></span><b class="dm-tr-price">${fmt(x.price)}</b></button>`).join('');
          const odds = `<ul class="dm-odds">${gambleOdds(TOWN).map(o => `<li class="dm-r-${o.rarity}">${esc(o.words)}</li>`).join('')}</ul>`;
          side = gambled ? `<p class="dm-gamble-got">From the crate:</p>${itemCard(gambled)}` : `<article class="dm-card dm-gamble-card"><header><span class="dm-tr-crate dm-icon-big" aria-hidden="true">?</span><div><h3>An unopened crate</h3><p>Pay first, see after</p></div></header><p>Pick a kind of piece. You never get a plain one:</p>${odds}<p class="dm-dim">Most crates hold something your class fights with. The piece's level is near your own (one below to two above).</p></article>`;
          foot = k ? `${(c.gold || 0) < k.price ? `<span class="dm-why">You need ${fmt(k.price - (c.gold || 0))} more gold</span>` : ''}<button type="button" class="dm-btn dm-main" data-tdo="gamble" ${(c.gold || 0) < k.price ? 'disabled' : ''}>Open a crate: ${esc(k.name.toLowerCase())} for ${fmt(k.price)} gold</button>` : '';
        }
        body.innerHTML = `<div class="dm-trade"><section class="dm-tr-list">${list}</section><section class="dm-tr-side">${side}</section></div>`;
        if (w.footEl) w.footEl.innerHTML = goldBar + foot;
      },
    }).render();
    function row(it, price) {
      return `<button type="button" class="dm-tr-row dm-r-${rarityOf(it)}${tradeSel === it.id ? ' dm-sel' : ''}" data-tr="${esc(it.id)}">${icon(it, 40)}<span class="dm-tr-name">${esc(it.name)}<small>${esc(RAR[rarityOf(it)])} · item level ${fmt(it.ilvl || 1)}</small></span><b class="dm-tr-price">${fmt(price)}</b></button>`;
    }
  }
  function tradeDo(what) {
    const p = P(), c = p.char, w = W.find('trade'); if (!w) return;
    let r = null;
    if (what === 'draught') r = buyDraught(TOWN, c);
    else if (what === 'buy') { r = buy(rules, D, TOWN, c, tradeSel); if (r.ok) { tradeSel = null; app.hud.picked(r.item); } }
    else if (what === 'sell') { r = sell(rules, c, tradeSel); if (r.ok) { tradeSel = null; app.toast(`Sold ${r.item.name} for ${fmt(r.gold)} gold`, 'good', 2000); } }
    else if (what === 'gamble') { const g = ensureTrip(c, TOWN); r = gamble(rules, D, TOWN, c, tradeSel, makeRng((Date.now() ^ (g.gambles || 0) * 7919) >>> 0)); if (r.ok) { gambled = r.item; app.hud.picked(r.item); } }   // lint-ok: a gamble is luck, not a seeded rack
    if (!r) return;
    if (!r.ok) { app.toast(r.why, 'bad', 2200); return; }
    app.cue(what === 'sell' ? 'sell' : what === 'gamble' ? 'gamble' : what === 'buy' && r.item ? `pickup.${r.item.rarity || 'normal'}` : 'gold');
    app.onBagChange?.(); app.save?.();
    w.render();
  }

  // the reeve's reward: pick ONE (gear your class wears, in a slot you have open), on top of the task's gold and experience
  let rewardSel = null;
  function rewards(qid = TOWN.quest.id) {
    const p = P(); if (!p) return;
    const Q = questOf(app.D, TOWN, qid) || TOWN.quest;
    refreshQuests(app.D, TOWN, p.char);
    if (questState(p.char, Q.id) !== 'done') return;
    const offers = questRewards(rules, D, TOWN, p.char, Q);
    rewardSel = null;
    W.open({
      id: 'reward', title: `${Q.name}: your reward`, size: 'wide', cls: 'dm-rewardwin', foot: () => {},
      render(body, t, w) {
        const R = Q.reward, sel = offers.find(o => o.id === rewardSel);
        const tile = o => o.kind === 'item'
          ? `<button type="button" class="dm-rw dm-r-${rarityOf(o.item)}${rewardSel === o.id ? ' dm-sel' : ''}" data-rw="${esc(o.id)}">${icon(o.item, 56)}<b>${esc(o.item.name)}</b><small>${esc(RAR[rarityOf(o.item)])} · ${esc(app.D.slots.slots[itemSlot(o.item)]?.name || '')}</small></button>`
          : `<button type="button" class="dm-rw dm-rw-plain${rewardSel === o.id ? ' dm-sel' : ''}" data-rw="${esc(o.id)}"><span class="${o.kind === 'gold' ? 'dm-tr-coin' : 'dm-tr-pot'} dm-icon-big" aria-hidden="true"></span><b>${o.kind === 'gold' ? `${fmt(o.gold)} more gold` : `${fmt(o.draughts)} spare draughts`}</b><small>Not gear</small></button>`;
        body.innerHTML = `<p class="dm-rw-intro">You get <b>${fmt(R.gold)} gold</b> and <b>${fmt(R.xp)} experience</b>. Choose one more thing — every piece here is made for your class and a slot you have open.</p>
          <div class="dm-rw-row">${offers.map(tile).join('')}</div>
          <section class="dm-rw-card">${sel?.kind === 'item' ? itemCard(sel.item) : sel ? `<p class="dm-dim">${sel.kind === 'gold' ? 'Gold for the smith: buy what you need, or try your luck with his crates.' : 'Spare draughts refill your flask between fights.'}</p>` : '<p class="dm-empty-note">Choose one to see everything it does and how it compares with what you wear.</p>'}</section>`;
        if (w.footEl) w.footEl.innerHTML = `<button type="button" class="dm-btn dm-main" data-rwtake ${sel ? '' : 'disabled'}>${sel ? 'Take this' : 'Choose a reward'}</button>`;
      },
    }).render();
    function take() {
      const r = claimQuest(p.char, TOWN, offers, rewardSel, (ch, n) => gainXp(rules, D, ch, n), Q);
      if (!r.ok) { app.toast(r.why, 'bad'); return; }
      W.find('reward')?.close();
      app.cue('quest.done');
      app.toast(`${Q.name}: +${fmt(r.gold)} gold, +${fmt(r.xp)} experience`, 'good', 3600);
      app.onQuestEvent?.();
      if (r.pick.kind === 'item') app.hud.picked(r.pick.item);
      for (const L of r.levels) { app.hud.levelCard(L.level, L.slots); p.gearChanged(); }
      app.save?.();
    }
    rewards.take = take;
  }

  // ---------------------------------------------------------------- clicks inside the windows
  document.addEventListener('click', e => {
    const win = e.target.closest('.uk-win'); if (!win) return;
    const p = P(); if (!p) return;
    const tr = e.target.closest('[data-tr]'), tdo = e.target.closest('[data-tdo]'), rw = e.target.closest('[data-rw]');
    if (tr) { tradeSel = tr.dataset.tr; gambled = null; const tw = W.find('trade'); tw?.render(); if (innerWidth <= 700) tw?.body?.scrollTo?.({ top: 0 }); return; }
    if (tdo) { tradeDo(tdo.dataset.tdo); return; }
    if (rw) { rewardSel = rw.dataset.rw; const rwin = W.find('reward'); rwin?.render(); rwin?.body?.querySelector('.dm-rw-card')?.scrollIntoView?.({ block: 'nearest' }); return; }
    if (e.target.closest('[data-rwtake]')) { rewards.take?.(); return; }
    const gs = e.target.closest('[data-gs]'), bi = e.target.closest('[data-bi]'), dodo = e.target.closest('[data-do]'), sk = e.target.closest('[data-sk]');
    if (gs && !gs.classList.contains('dm-locked')) { pick = p.char.gear?.[gs.dataset.gs] ? { from: 'gear', slot: gs.dataset.gs } : null; W.find('bag')?.render(); }
    else if (bi) { pick = { from: 'bag', id: bi.dataset.bi }; W.find('bag')?.render(); }
    else if (sk) { skillSel = sk.dataset.sk; W.find('skills')?.render(); }
    else if (dodo) {
      const d = dodo.dataset.do;
      if (d === 'wear') wear();
      else if (d === 'off-hand') wearIn(pick.id, 'offhand');
      else if (d === 'wear-ring' || d === 'wear-ring2') wearIn(pick.id, d.slice(5));
      else if (d === 'off') { const r = unequip(p.char, pick.slot); if (r.ok) { pick = null; p.gearChanged(); W.find('bag')?.render(); } else app.toast(plain(r.why), 'bad'); }
      else if (d === 'drop') { const c = p.char, i = c.bag.findIndex(x => x.id === pick.id); if (i >= 0) { const [it] = c.bag.splice(i, 1); p.drops.add({ item: it }, { x: p.hero.x, z: p.hero.z }, p.walk, 0.8); pick = null; W.find('bag')?.render(); } }
      else if (d === 'rank') { const r = rankUp(rules, D, p.char, skillSel); if (r.ok) { app.cue('skill.point'); p.gearChanged(); } else app.toast(r.why, 'bad'); W.find('skills')?.render(); }
    }
  });
  // ---------------------------------------------------------------- drag and drop (report #281): bag → its slot, worn → bag
  // Mouse: press and move 6 px. Touch: hold 0.35 s, then drag. A drop on a slot that does not take it says why.
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const src = e.target.closest('.dm-bagwin [data-bi], .dm-bagwin .dm-gslot.dm-has');
    if (!src || e.button > 0) return;
    drag = { src, x: e.clientX, y: e.clientY, id: src.dataset.bi || null, slot: src.dataset.gs || null, on: false, pid: e.pointerId, touch: e.pointerType !== 'mouse', t0: performance.now() };
    if (drag.touch) drag.timer = setTimeout(() => { if (drag) startDrag(); }, 350);
  });
  function startDrag() {
    drag.on = true;
    const g = document.createElement('div'); g.className = 'dm-drag'; g.innerHTML = drag.src.querySelector('.ow-ik, .dm-ico-fallback')?.outerHTML || '';
    document.body.append(g); drag.ghost = g; moveGhost(drag.x, drag.y);
    document.body.classList.add('dm-dragging');
    try { navigator.vibrate?.(15); } catch { /* no buzz here */ }
  }
  const moveGhost = (x, y) => { if (drag?.ghost) drag.ghost.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`; };
  const targetAt = (x, y) => { const el = document.elementFromPoint(x, y); return el?.closest('[data-gs]') || el?.closest('[data-bagdrop], .dm-pack') || null; };
  addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.on) {
      const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
      if (drag.touch) { if (far) { clearTimeout(drag.timer); drag = null; } return; }   // a touch that moves first is a scroll
      if (!far) return;
      startDrag();
    }
    e.preventDefault();
    moveGhost(e.clientX, e.clientY);
    for (const el of document.querySelectorAll('.dm-drop-ok, .dm-drop-no')) el.classList.remove('dm-drop-ok', 'dm-drop-no');
    const t = targetAt(e.clientX, e.clientY);
    if (t?.dataset.gs && drag.id) { const c = P()?.char, it = c?.bag?.find(i => i.id === drag.id); const ok = it && !t.classList.contains('dm-locked') && !equipRefusal(rules, c, it, t.dataset.gs); t.classList.add(ok ? 'dm-drop-ok' : 'dm-drop-no'); }
  }, { passive: false });
  const endDrag = e => {
    if (!drag) return;
    clearTimeout(drag.timer);
    const d = drag; drag = null;
    if (!d.on) return;
    d.ghost?.remove(); document.body.classList.remove('dm-dragging');
    for (const el of document.querySelectorAll('.dm-drop-ok, .dm-drop-no')) el.classList.remove('dm-drop-ok', 'dm-drop-no');
    d.src.dataset.dragged = String(performance.now());
    const t = e.type === 'pointerup' ? targetAt(e.clientX, e.clientY) : null;
    if (!t || !P()) return;
    if (t.dataset.gs && d.id) wearIn(d.id, t.dataset.gs);
    else if (t.dataset.gs && d.slot && t.dataset.gs !== d.slot) app.toast('Drag it to the bag to take it off, then onto the other slot.', '', 2200);
    else if (!t.dataset.gs && d.slot) { const r = unequip(P().char, d.slot); if (r.ok) { pick = null; P().gearChanged(); app.save?.(); W.find('bag')?.render(); } else app.toast(plain(r.why), 'bad'); }
  };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  // the click that ends a drag is not a pick
  document.addEventListener('click', e => { const el = e.target.closest('[data-dragged]'); if (el && performance.now() - Number(el.dataset.dragged) < 400) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('dblclick', e => { const bi = e.target.closest('.uk-win [data-bi]'); if (bi) { pick = { from: 'bag', id: bi.dataset.bi }; wear(); } });

  // tooltips: a skill on the bar shows its card; an item in the bag shows its card on hover (desktop)
  registerTip('skill', el => (P() ? skillCard(el.dataset.skill) : null));

  return { skillIcon, bag, skills, talk, itemCard, trade, rewards, slotName: s => SLOT_NAME[s] || s, plusText, plain, rollValue, rangeText, statName: s => STAT_NAME[s] || s };
}
