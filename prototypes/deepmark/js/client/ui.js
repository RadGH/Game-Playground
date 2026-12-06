// Deepmark — the windows: Bag and gear (paper doll with the slots your level has opened, the bag, the full item card
// with compare and its rolls), Skills (three trees, a point a rank, gear ranks on top), the talk window (both portraits,
// the speaker's mouth moving while the words type), the menu. UI Kit windows (one scroller each, Esc / B close, focus
// on the first useful control, full screen on a phone). Words and numbers: Oathwild's describers for items and spells
// (one printer per sentence, lessons 4) with Deepmark's own lines added (tiers, +skills, slots); numbers via format.js.
import { fmt, sign } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { registerTip } from '../../../../shared/tooltip.js';
import { describeItem, describeSpell } from '../../../oathwild/js/rules/describe.js';
import { equip, unequip, SLOT_NAME } from '../../../oathwild/js/game/gear.js';
import { itemIcon, spellIcon } from '../../../oathwild/js/client/ui/icons.js';
import { treesOf, skillSpot, hardRank, plusRanks, effectiveRank, rankRefusal, rankUp, pointsLeft, powerAt, mpAt, radiusAt, plusLines } from '../rules/ranks.js';
import { slotOpen, slotLevel, itemSlot, nextSlot } from '../rules/slots.js';
import { roundAffix } from '../rules/affixes.js';
import { paint } from './portraits.js';

const plain = s => String(s ?? '').replace(/\[\[[^|\]]*\|([^\]]*)\]\]/g, '$1');      // Oathwild's linked words, as plain words
const rarityOf = it => (it?.setId ? 'set' : it?.isUnique ? 'unique' : it?.rarity || 'normal');
const RAR = { normal: 'Common', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', set: 'Set piece', unique: 'Unique' };
const STAT_NAME = {
  str: 'Strength', dex: 'Dexterity', int: 'Intelligence', con: 'Constitution', wis: 'Wisdom', hp: 'Health', mp: 'Mana', armor: 'Armour', dmg: 'Weapon damage',
  critChance: 'Critical chance', critDamage: 'Critical damage', spellPower: 'Spell power', lifeSteal: 'Life steal', manaSteal: 'Mana steal', dodge: 'Dodge',
  initiative: 'Haste', mana_regen: 'Mana regen', magicResist: 'Magic resistance', enhancedDamage: 'Enhanced damage', enhancedSpell: 'Enhanced spell damage',
  attackSpeed: 'Attack speed', castSpeed: 'Cast speed', lifeOnHit: 'Life on hit',
};
const icon = (it, size = 48, o = {}) => itemIcon(it, size, o) || `<span class="dm-ico-fallback dm-r-${rarityOf(it)}" style="--s:${size}px">${esc((it?.name || '?')[0])}</span>`;   // lint-ok: the icon's size is data, set as a CSS variable

export function createUi(app) {
  const W = app.windows;
  const P = () => app.play;
  const rules = app.rules, D = app.D;

  // ---------------------------------------------------------------- the item card
  function spellName(id) { return rules.spells[id]?.base?.name || id; }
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
  function itemCard(item, { slot = null, rolls = app.settings.rolls !== false } = {}) {
    const c = P()?.char || app.char, d = describeItem(rules, c, item, { slot });
    const r = rarityOf(item), s = itemSlot(item);
    const lines = d.lines.map(plain);
    const plus = plusLines(D, item).map(plusText);
    const reqs = d.reqs.map(q => `<li class="${q.ok ? '' : 'dm-bad'}">${esc(plain(q.text))}</li>`);
    if (s && !slotOpen(D, s === 'ring2' ? 'ring' : s, c.level)) reqs.push(`<li class="dm-bad">Your ${esc((D.slots.slots[s]?.name || s).toLowerCase())} slot opens at level ${fmt(slotLevel(D, s))}</li>`);
    const tiers = (item.affixes || []).filter(a => a.dm && STAT_NAME[a.stat]);
    const cmp = d.compare.length ? `<table class="dm-cmp"><tbody>${d.compare.map(x => `<tr class="${x.better ? 'dm-up' : 'dm-down'}"><th>${esc(x.label)}</th><td>${esc(x.now)}</td><td aria-hidden="true">→</td><td>${esc(x.then)}</td><td class="dm-diff">${esc(x.diff)}</td></tr>`).join('')}</tbody></table>` : '';
    return `<article class="dm-card dm-r-${r}">
      <header>${icon(item, 56)}<div><h3>${esc(item.name)}</h3><p>${esc(plain(d.kind))}${item.type === 'weapon' || item.isShield ? '' : ''}</p></div></header>
      ${d.rows.length ? `<dl class="dm-rows">${d.rows.map(x => `<div><dt>${esc(plain(x.label))}</dt><dd>${esc(plain(x.value))}</dd></div>`).join('')}</dl>` : ''}
      ${lines.length || plus.length ? `<ul class="dm-lines">${plus.map(t => `<li class="dm-plus">${esc(t)}</li>`).join('')}${lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${reqs.length ? `<ul class="dm-reqs">${reqs.join('')}</ul>` : ''}
      ${cmp ? `<h4>Against what you wear</h4>${cmp}` : ''}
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
        const order = D.slots.order.filter(s => !D.slots.slots[s].future);
        const nx = nextSlot(D, c.level);
        const doll = order.map(s => {
          const open = slotOpen(D, s, c.level), it = c.gear?.[s];
          if (!open) return `<div class="dm-gslot dm-locked" data-gs="${s}"><span class="dm-gname">${esc(D.slots.slots[s].name)}</span><span class="dm-glock">Level ${fmt(slotLevel(D, s))}</span></div>`;
          return `<button type="button" class="dm-gslot${pick?.from === 'gear' && pick.slot === s ? ' dm-sel' : ''}${it ? ` dm-r-${rarityOf(it)}` : ''}" data-gs="${s}" aria-label="${esc(D.slots.slots[s].name)}${it ? `: ${esc(it.name)}` : ''}">${it ? icon(it, 48, { equipped: true }) : ''}<span class="dm-gname">${esc(D.slots.slots[s].name)}</span></button>`;
        }).join('');
        const items = (c.bag || []).map(it => `<button type="button" class="dm-bslot dm-r-${rarityOf(it)}${pick?.from === 'bag' && pick.id === it.id ? ' dm-sel' : ''}" data-bi="${esc(it.id)}" aria-label="${esc(it.name)}">${icon(it, 48)}</button>`).join('');
        const sel = pick?.from === 'bag' ? (c.bag || []).find(i => i.id === pick.id) : pick?.from === 'gear' ? c.gear?.[pick.slot] : null;
        if (pick && !sel) pick = null;
        const ring2 = sel && itemSlot(sel) === 'ring' && slotOpen(D, 'ring2', c.level);
        body.innerHTML = `<div class="dm-bag">
          <section class="dm-doll"><h3>Worn</h3><div class="dm-dollgrid">${doll}</div>${nx && !nx.future ? `<p class="dm-next">Next slot: ${esc(nx.name.toLowerCase())} at level ${fmt(nx.level)}</p>` : ''}<p class="dm-gold"><b>${fmt(c.gold || 0)}</b> gold</p></section>
          <section class="dm-pack"><h3>Bag <span>${fmt((c.bag || []).length)}</span></h3><div class="dm-packgrid">${items || '<p class="dm-empty-note">Nothing yet.</p>'}</div></section>
          <section class="dm-sel-card">${sel ? itemCard(sel, { slot: pick.slot || (ring2 && pick.alt ? 'ring2' : null) }) + `<div class="dm-actions">${pick.from === 'bag' ? `<button type="button" class="dm-btn dm-main" data-do="wear">Wear</button>${ring2 ? `<button type="button" class="dm-btn" data-do="alt">Compare: ${pick.alt ? 'Ring 2' : 'Ring 1'}</button>` : ''}<button type="button" class="dm-btn" data-do="drop">Leave it here</button>` : `<button type="button" class="dm-btn" data-do="off">Take off</button>`}</div>` : `<p class="dm-empty-note">Choose a piece to see everything it does.</p>`}</section>
        </div>`;
      },
      onClose() { pick = null; },
    });
  }
  function wear(alt = false) {
    const p = P(), c = p.char, it = (c.bag || []).find(i => i.id === pick?.id);
    if (!it) return;
    let s = itemSlot(it);
    if (s === 'ring') s = alt && slotOpen(D, 'ring2', c.level) ? 'ring2' : (!c.gear?.ring || !slotOpen(D, 'ring2', c.level) ? 'ring' : c.gear?.ring2 ? 'ring' : 'ring2');
    if (!slotOpen(D, s, c.level)) { app.toast(`Your ${(D.slots.slots[s]?.name || s).toLowerCase()} slot opens at level ${fmt(slotLevel(D, s))}.`, 'bad'); return; }
    const r = equip(rules, c, it.id, s);
    if (!r.ok) { app.toast(plain(r.why), 'bad', 2600); return; }
    pick = { from: 'gear', slot: r.slot };
    p.gearChanged(); app.sfx('equip');
    W.find('bag')?.render();
  }

  // ---------------------------------------------------------------- Skills
  let skillSel = null;
  function skillCard(id) {
    const p = P(), c = p.char;
    const spot = skillSpot(D, c.dm.cls, id);
    const hard = hardRank(c, id), plus = plusRanks(D, c, id), r = effectiveRank(D, c, id);
    const row = rules.spells[id]?.base;
    const d = hard > 0 ? describeSpell(rules, c, id) : null;
    const next = (() => { const t = structuredClone({ ...c, bag: [] }); t.dm.ranks[id] = hard + 1; try { return describeSpell(rules, t, id); } catch { return null; } })();
    const why = rankRefusal(D, c, id);
    const nums = rr => [`Power ×${fmt(powerAt(D, rr), { decimals: 2 })}`, `Mana ×${fmt(mpAt(D, rr), { decimals: 2 })}`, radiusAt(D, rr) > 1 ? `Area ×${fmt(radiusAt(D, rr), { decimals: 2 })}` : null].filter(Boolean).join(' · ');
    return `<article class="dm-card dm-skillcard">
      <header>${spellIcon(id, 56, { cls: c.dm.cls })}<div><h3>${esc(row?.name || id)}</h3><p>${esc(spot.treeName)} · opens at level ${fmt(spot.level)}</p></div></header>
      <p class="dm-rankline">${hard ? `Rank <b>${fmt(r)}</b>${plus && hard ? ` <span class="dm-plus">(${fmt(hard)} + ${fmt(plus)} from gear)</span>` : ''}` : 'Not learned yet'}</p>
      ${d ? `<ul class="dm-lines">${d.lines.map(l => `<li>${esc(plain(l))}</li>`).join('')}</ul><p class="dm-dim">${esc(nums(r))}</p>` : ''}
      ${next ? `<h4>${hard ? `With rank ${fmt(hard + 1 + (hard ? plus : 0))}` : 'At rank 1'}</h4><ul class="dm-lines dm-next">${next.lines.slice(0, 3).map(l => `<li>${esc(plain(l))}</li>`).join('')}</ul><p class="dm-dim">${esc(nums(hard + 1 + (hard ? plus : 0)))}</p>` : ''}
    </article>`;
  }
  function skills() {
    const p = P(); if (!p) return;
    const c = p.char;
    if (!skillSel) skillSel = c.dm.free;
    const win = W.open({
      id: 'skills', title: 'Skills', size: 'wide', cls: 'dm-skillwin',
      render(body, tab, w) {
        const left = pointsLeft(D, c);
        const trees = treesOf(D, c.dm.cls);
        const cols = trees.map(t => {
          const rowsHtml = D.trees.tierLevels.map((lvl, i) => {
            const here = t.skills.filter(([, tier]) => tier === i + 1);
            return `<div class="dm-tier-row"><span class="dm-tlvl">${fmt(lvl)}</span>${here.map(([id]) => {
              const hard = hardRank(c, id), r = effectiveRank(D, c, id), why = rankRefusal(D, c, id), lockedLvl = c.level < lvl;
              return `<button type="button" class="dm-node${hard ? ' dm-known' : ''}${lockedLvl ? ' dm-lockedn' : ''}${skillSel === id ? ' dm-sel' : ''}" data-sk="${esc(id)}" aria-label="${esc(rules.spells[id]?.base?.name || id)}">${spellIcon(id, 48, { cls: c.dm.cls })}<b class="dm-rk${r > hard ? ' dm-plus' : ''}">${hard ? fmt(r) : ''}</b>${!why ? '<i class="dm-can" aria-hidden="true">+</i>' : ''}</button>`;
            }).join('')}</div>`;
          }).join('');
          return `<section class="dm-tree"><h3>${esc(t.name)}</h3>${rowsHtml}</section>`;
        }).join('');
        const why = skillSel ? rankRefusal(D, c, skillSel) : null;
        body.innerHTML = `<div class="dm-skills-wrap"><div class="dm-trees">${cols}</div><aside class="dm-skill-side">${skillSel ? skillCard(skillSel) : ''}</aside></div>`;
        if (w.footEl) w.footEl.innerHTML = `<span class="dm-points"><b>${fmt(left)}</b> skill ${left === 1 ? 'point' : 'points'} to spend</span>${why ? `<span class="dm-why">${esc(why)}</span>` : ''}<button type="button" class="dm-btn dm-main" data-do="rank" ${why ? 'disabled' : ''}>Add a point</button>`;
      },
      foot: ' ',
    });
    win.render();                                    // (the footer exists once the window is open: draw it now)
  }

  // ---------------------------------------------------------------- Talk (both portraits; the speaker's mouth moves while the words type)
  async function talk(npc) {
    const p = P(); if (!p) return;
    const T = app.talkData?.[npc.id]; if (!T || p.S.dead) return;   // (never from the floor: the portrait is the body as it stands)
    app.paused = true;
    let node = T.nodes[T.start], li = 0, typed = 0, timer = 0, mouth = 0;
    const fill = s => s.replace('{boss}', p.S.bossName || bossName()).replace('{place}', p.S.name).replace('{name}', p.char.name);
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
        body.innerHTML = `<div class="dm-talk">
          <figure class="dm-tp dm-tp-npc${line.who === 'npc' ? ' dm-speaking' : ''}"><canvas data-pic="npc" width="300" height="380"></canvas><figcaption>${esc(T.name)}</figcaption></figure>
          <div class="dm-say"><p class="dm-words" aria-live="polite">${esc(fill(line.say).slice(0, typed))}</p>
            <div class="dm-replies">${done ? (last ? node.replies.map((r, i) => `<button type="button" class="dm-btn${i === 0 ? ' dm-main' : ''}" data-rep="${i}">${esc(r.text)}</button>`).join('') : '<button type="button" class="dm-btn dm-main" data-rep="next">Go on</button>') : '<button type="button" class="dm-btn" data-rep="skip">Skip</button>'}</div></div>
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
    const start = () => { clearInterval(timer); typed = 0; w.render(); timer = setInterval(tick, 45); };
    w.body.addEventListener('click', e => {
      const b = e.target.closest('[data-rep]'); if (!b) return;
      const k = b.dataset.rep;
      if (k === 'skip') { typed = say().length; mouth = 0; clearInterval(timer); w.render(); return; }
      if (k === 'next') { li++; start(); return; }
      const rep = node.replies[Number(k)];
      if (!rep || rep.end) { w.close(); return; }
      node = T.nodes[rep.then]; li = 0; start();
    });
    start();
    app.talkStats = app.portraits.stats;
  }

  // ---------------------------------------------------------------- clicks inside the windows
  document.addEventListener('click', e => {
    const win = e.target.closest('.uk-win'); if (!win) return;
    const p = P(); if (!p) return;
    const gs = e.target.closest('[data-gs]'), bi = e.target.closest('[data-bi]'), dodo = e.target.closest('[data-do]'), sk = e.target.closest('[data-sk]');
    if (gs && !gs.classList.contains('dm-locked')) { pick = p.char.gear?.[gs.dataset.gs] ? { from: 'gear', slot: gs.dataset.gs } : null; W.find('bag')?.render(); }
    else if (bi) { pick = { from: 'bag', id: bi.dataset.bi }; W.find('bag')?.render(); }
    else if (sk) { skillSel = sk.dataset.sk; W.find('skills')?.render(); }
    else if (dodo) {
      const d = dodo.dataset.do;
      if (d === 'wear') wear(!!pick?.alt);
      else if (d === 'alt') { pick.alt = !pick.alt; W.find('bag')?.render(); }
      else if (d === 'off') { const r = unequip(p.char, pick.slot); if (r.ok) { pick = null; p.gearChanged(); W.find('bag')?.render(); } else app.toast(plain(r.why), 'bad'); }
      else if (d === 'drop') { const c = p.char, i = c.bag.findIndex(x => x.id === pick.id); if (i >= 0) { const [it] = c.bag.splice(i, 1); p.drops.add({ item: it }, { x: p.hero.x, z: p.hero.z }, p.walk, 0.8); pick = null; W.find('bag')?.render(); } }
      else if (d === 'rank') { const r = rankUp(rules, D, p.char, skillSel); if (r.ok) { app.sfx('levelup'); p.gearChanged(); } else app.toast(r.why, 'bad'); W.find('skills')?.render(); }
    }
  });
  document.addEventListener('dblclick', e => { const bi = e.target.closest('.uk-win [data-bi]'); if (bi) { pick = { from: 'bag', id: bi.dataset.bi }; wear(); } });

  // tooltips: a skill on the bar shows its card; an item in the bag shows its card on hover (desktop)
  registerTip('skill', el => (P() ? skillCard(el.dataset.skill) : null));

  return { bag, skills, talk, itemCard, slotName: s => SLOT_NAME[s] || s };
}
