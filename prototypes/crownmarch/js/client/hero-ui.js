// Crownmarch — R6's hero screens: the hero chooser (class and way, before Play or a game together), the hero's card on the
// command bar (life, mana, experience, the skill bar with cooldowns, his bag), his window (the sheet with the weapon
// skills, the class book with every skill's numbers at his level and the levels to come, the bag with item cards, the
// Builder's camp kits, the General's band), the shops of the trader towns (a grid like the bag, side by side with it), the
// Captain's mercenaries, and the camp buildings' windows (forge, library, crate, temple, tower). Every number is the sim's
// own rule (js/sim/skills.js, items.js) — lessons rule 64. Pictures: the Icon Kit's painted ones (no frames or plates).
//
//   const HU = createHeroUI({ app, units, data, rules, heroes, items, windows, toast, builder })
//   HU.choose(opts) → Promise<{ cls, type }>     HU.card(btn) → the hero's command card     HU.open(tab)   HU.shop()
//   HU.cast(id) · HU.skillKey(n) · HU.aimAt(x, z) · HU.campCard(b, btn) → { lines, acts } · HU.camp(b) · HU.event(ev)
import { fmt, hp, short } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { heroSkills, skillNumbers, formula, bookOf } from '../sim/skills.js';
import { slotRefusal, forgeCheck, brewCheck } from '../sim/items.js';
import { mercGrowth } from '../sim/mercs.js';

const KIT = new URL('../../../../iconkit/', import.meta.url);
const PAINTED_ITEMS = new Set(['item-rock', 'item-wood-log', 'item-herb', 'item-firestone', 'item-iron-ore', 'item-gem', 'item-potion-heal', 'item-potion-mana', 'item-potion-shadow', 'item-potion-speed', 'item-potion-life', 'item-war-horn', 'item-healing-ward', 'item-scroll', 'item-gift-strength', 'item-gift-agility', 'item-gift-intellect', 'item-gift-power', 'rally-banner', 'item-quest-map', 'item-quest-medicine', 'item-quest-potion']);
const pct = v => `${fmt(Math.round(v * 1000) / 10)}%`;
const num = v => (Math.abs(v) >= 100000 ? short(Math.round(v)) : Math.abs(v) >= 100 ? fmt(Math.round(v)) : fmt(Math.round(v * 10) / 10, { decimals: Math.abs(v) < 10 && v % 1 ? 1 : 0 }));
const KIND_WORD = { cast: 'Cast', passive: 'Always on', auto: 'By himself', weapon: 'Always on', toggle: 'On / off' };
const ATTR = { str: 'strength', agi: 'agility', int: 'intellect' };

export function createHeroUI({ app, units, data, rules, heroes: H, items: I, windows, toast, builder }) {
  let icons = {};
  fetch(new URL('data/ability-maps/crownmarch.json', KIT)).then(r => r.json()).then(m => { icons = m.map || {}; if (windows.count()) windows.top?.()?.render?.(); app.hud?.card?.(); }).catch(() => {});
  const skillPic = id => icons['skill.' + id] ? `<img class="cm-hu-ico" alt="" onerror="this.remove()" src="${new URL(`layers/abilities/${icons['skill.' + id]}.webp`, KIT).href}">` : '<i class="cm-hu-ico cm-hu-noico"></i>';
  const templePic = id => icons['temple.' + id] ? `<img class="cm-hu-ico" alt="" onerror="this.remove()" src="${new URL(`layers/abilities/${icons['temple.' + id]}.webp`, KIT).href}">` : '<i class="cm-hu-ico cm-hu-noico"></i>';
  let bpics = null;
  const itemSrc = id => {
    const it = I.items[id]; if (!it) return '';
    if (it.kit) return bpics?.[it.kit] || '';
    const ic = it.icon; if (!ic) return '';
    return PAINTED_ITEMS.has(ic) ? new URL(`layers/abilities/${ic}.webp`, KIT).href : new URL(`layers/codex/${ic}-256.webp`, KIT).href;
  };
  const itemPic = (id, cls = 'cm-hu-item') => { const s = itemSrc(id); return s ? `<img class="${cls}" alt="" onerror="this.remove()" src="${s}">` : `<i class="${cls} cm-hu-noico"></i>`; };
  if (builder?.pictures) setTimeout(() => builder.pictures().then(p => { bpics = p; windows.find('hero')?.render(); }), 4000);
  /** The hero's record with every skill's numbers worked out here (the sim sends only id, tier and seconds to ready). */
  const h = () => { const x = app.empire?.hero; if (!x) return null; if (x.spells?.length && x.spells.some(s => s.kind === undefined)) x.spells = x.spells.map(s => (s.kind !== undefined ? s : { ...skillNumbers(H, s.id, x, s.tier), book: (H.skills[s.id]?.books?.findIndex(t => t > 0) ?? -1) + 1, ...s })); return x; };
  const send = async msg => { const r = await units.hero(app.seat, msg); if (r && !r.ok) toast(r.reason, 'bad'); return r; };
  const clsName = c => H.classes[c]?.name || 'Hero';
  const bagCount = x => (x?.bag || []).filter(Boolean).length;

  // ---------------------------------------------------------------- words with numbers
  /** A skill's card text with its numbers at this hero's level ({v} {d} …). */
  function skillText(sp, hd) {
    const sk = H.skills[sp.id]; let t = sk.about || '';
    const n = sp, v = n.v;
    const show = x => (x == null ? '?' : typeof x === 'number' ? (x > 0 && x < 1.0001 && ['might', 'quickhands', 'evasion', 'fear', 'souldrain'].includes(sp.id) ? fmt(Math.round(x * 100)) : num(x)) : x);
    t = t.replace(/\{v\}/g, show(v)).replace(/\{d\}/g, show(n.dmg)).replace(/\{h\}/g, show(n.heal)).replace(/\{mana\}/g, show(n.mana))
      .replace(/\{c\}/g, n.chance != null ? fmt(Math.round(n.chance * 100)) : '?').replace(/\{m\}/g, n.mult != null ? fmt(n.mult) : '?')
      .replace(/\{life\}/g, show(n.life)).replace(/\{dmg\}/g, show(n.unitDmg)).replace(/\{a\}/g, show(n.armourUp)).replace(/\{s\}/g, n.speed != null ? fmt(Math.round(n.speed * 100)) : '?')
      .replace(/\{r\}/g, n.regen != null ? fmt(Math.round(n.regen * 100)) : '?').replace(/\{n\}/g, n.targets != null ? fmt(n.targets - 1) : '?');
    if (sp.id === 'unholy' && n.dmgUp != null) t = t.replace(/\+\d+% damage|\+\? ?% damage/, `+${fmt(Math.round(n.dmgUp * 100))}% damage`);
    return t;
  }
  function skillCard(sp, hd, { next = false } = {}) {
    const sk = H.skills[sp.id], locked = !sp.tier;
    const meta = [KIND_WORD[sk.kind] || 'Cast'];
    if (sp.cd) meta.push(`ready every ${fmt(sp.cd)} s`);
    if (sp.mana) meta.push(`${num(sp.mana)} mana`);
    if (sp.range) meta.push(`reach ${fmt(Math.round(sp.range))} m`);
    const most = sk.books ? Math.max(...sk.books) : 1;
    const tierTxt = sk.weapon ? `level ${fmt(sp.tier)} of ${fmt(sp.id === 'manashield' ? sk.per.length : H.spellLevelCap)}` : sk.books ? (locked ? `from book ${fmt(sp.book)} (hero level ${fmt((sp.book - 1) * 10)})` : most > 1 ? `tier ${fmt(sp.tier)} of ${fmt(most)}` : '') : '';
    return `<article class="cm-hu-skill${locked ? ' cm-locked' : ''}${next ? ' cm-hu-next' : ''}">${skillPic(sp.id)}<div><header><b>${esc(sk.name)}</b><small>${esc(tierTxt)}</small></header>
      <p>${esc(skillText(sp, hd))}</p><p class="cm-hu-meta">${esc(meta.join(' · '))}</p></div></article>`;
  }
  /** An item's card: picture, name, what slot, every number it gives, its price. */
  function itemCard(id, { charges = null, price = true, act = '' } = {}) {
    const it = I.items[id]; if (!it) return '';
    const st = it.stats || {}, lines = [];
    if (st.armour) lines.push(`+${num(st.armour)} armour (blows on him ${pct((0.01 * st.armour) / (1 + 0.01 * st.armour))} lighter)`);
    if (st.life) lines.push(`+${num(st.life)} life`);
    if (st.dmg) lines.push(`+${num(st.dmg)} damage a blow`);
    if (st.all) lines.push(`+${num(st.all)} strength, agility and intellect`);
    if (st.mana) lines.push(`+${num(st.mana)} mana`);
    if (st.manaRegen) lines.push(`mana comes back ${fmt(Math.round(st.manaRegen * 100))}% faster`);
    const U = it.use || {};
    if (U.heal) lines.push(`heals ${fmt(U.heal * 100)}% of his life`);
    if (U.mana) lines.push(`gives back ${fmt(U.mana * 100)}% of his mana`);
    if (U.unseen) lines.push(`unseen by foes for ${fmt(U.unseen)} s (until he strikes)`);
    if (U.speed) lines.push(`+${fmt(U.speed * 100)}% speed for ${fmt(U.secs)} s`);
    if (U.life) lines.push('+1 life (he has more chances to come back)');
    if (U.attr) lines.push(`+${fmt(U.n)} ${ATTR[U.attr]} for good`);
    if (U.levels) lines.push('+1 hero level a use');
    if (U.ward) lines.push(`a ward that heals friends within ${fmt(Math.round(U.ward.reach))} m ${fmt(U.ward.heal * 100)}% of their life a second for ${fmt(U.ward.secs)} s`);
    if (U.renew) lines.push(`friends within ${fmt(U.renew.reach)} m heal ${fmt(U.renew.heal * 100)}% of their life`);
    if (it.aura) lines.push(`carried: your soldiers within ${fmt(it.aura.reach)} m deal ${fmt(it.aura.dmg * 100)}% more damage`);
    if (it.kit) lines.push(`raises a ${data.kinds[it.kit]?.name || 'building'} beside him`);
    if (it.about && !lines.length) lines.push(it.about);
    else if (it.about && it.group === 'material') lines.push(it.about.replace(/^Carried: /, 'carried: '));
    const slot = it.slot ? { armour: 'Armour', helm: 'Helm', weapon: 'Weapon' }[it.slot] : { material: 'Material', potion: 'Potion', horn: 'Horn', ward: 'Ward', scroll: 'Scroll', gift: 'Gift', kit: 'Camp kit', type: 'Tool' }[it.group] || '';
    const uses = charges != null ? `${fmt(charges)} ${charges === 1 ? 'use' : 'uses'} left` : it.charges ? `${fmt(it.charges)} ${it.charges === 1 ? 'use' : 'uses'}` : '';
    const priceTxt = price ? (it.noSell ? 'never sold' : `${fmt(it.price)} trade points · sells for ${fmt(Math.floor(it.price / 2))}`) : '';
    return `<article class="cm-hu-icard cm-hu-${it.group}">${itemPic(id)}<div><header><b>${esc(it.name)}</b><small>${esc([slot, uses].filter(Boolean).join(' · '))}</small></header>
      <ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${priceTxt ? `<p class="cm-hu-meta">${esc(priceTxt)}</p>` : ''}${act}</div></article>`;
  }

  // ---------------------------------------------------------------- choosing a hero (class and way)
  /** R8: the difficulty a new solo game starts at (the last one chosen on this device; Normal at first). */
  function savedDifficulty() { try { const v = +localStorage.getItem('crownmarch.diff'); return Number.isInteger(v) && v >= 0 && v <= 7 && localStorage.getItem('crownmarch.diff') != null ? v : 2; } catch { return 2; } }
  function choose({ heading = 'Choose your hero', sub = 'Seven classes with their own books of skills, three ways to play them.', remember = 'crownmarch.hero', difficulty = false } = {}) {
    let pick = { cls: 'warrior', type: 'freelancer' };
    try { const s = JSON.parse(localStorage.getItem(remember) || 'null'); if (s && H.classes[s.cls] && H.types[s.type]) pick = { cls: s.cls, type: s.type }; } catch { /* private window */ }
    if (difficulty) pick.diff = savedDifficulty();
    return new Promise(resolve => {
      const w = windows.open({ id: 'herochoose', title: heading, sub, size: 'wide', cls: 'cm-hu-choose', render(body) {
        const C = H.classes[pick.cls];
        const hd = { cls: pick.cls, level: 1, skills: {}, type: pick.type };
        const at = L => heroSkills(H, { ...hd, level: L }).filter(s => s.tier && s.id !== 'spots');
        body.innerHTML = `<section class="cm-hu-classes" aria-label="Class">${H.classOrder.map(c => { const K = H.classes[c]; return `<button type="button" class="cm-btn cm-hu-class${c === pick.cls ? ' cm-on' : ''}" data-cls="${c}" aria-pressed="${c === pick.cls}">${skillPic(K.skills[0] === 'taunt' ? 'might' : K.skills[1] || K.skills[0])}<b>${esc(K.name)}</b><small>${esc({ str: 'Strength', agi: 'Agility', int: 'Intellect' }[K.primary])} · ${K.range > 6 ? `shoots ${fmt(Math.round(K.range))} m` : 'close'}</small></button>`; }).join('')}</section>
          <section class="cm-hu-pickinfo"><h3>${esc(C.name)}</h3><p>${esc(C.about)}</p>
            <p class="cm-dim">His damage grows with his ${esc(ATTR[C.primary])} (+${fmt(H.primaryDmg)} a point). A new book level every 10 hero levels; at level 90 the book is full:</p>
            <div class="cm-hu-skills">${C.skills.map(id => { const sp = { ...skillNumbers(H, id, { ...hd, level: 90 }), book: (H.skills[id].books.findIndex(t => t > 0) + 1) }; return skillCard(sp, hd); }).join('')}</div>
            <p class="cm-dim">At level 1 he has: ${esc(at(1).map(s => H.skills[s.id].name).join(', '))}.</p></section>
          <section class="cm-hu-ways" aria-label="Way">${H.typeOrder.map(t => { const T = H.types[t]; return `<button type="button" class="cm-btn cm-hu-way${t === pick.type ? ' cm-on' : ''}" data-type="${t}" aria-pressed="${t === pick.type}"><b>${esc(T.name)}</b><small>${esc(T.about)}</small></button>`; }).join('')}</section>${difficulty && app.keepUI ? (() => { const L = app.keepUI.levelText(pick.diff); return `<section class="cm-hu-diff" aria-label="Difficulty"><div><span class="cm-hu-diff-k">The Keep's army</span><b>${esc(L.name)}</b><small>${esc(L.line)}</small></div><button type="button" class="cm-btn" data-diff>Change</button></section>`; })() : ''}`;
        body.onclick = ev => {
          const c = ev.target.closest('[data-cls]'), t = ev.target.closest('[data-type]');
          if (c) { pick.cls = c.dataset.cls; w.render(); } else if (t) { pick.type = t.dataset.type; w.render(); }
          // (the chooser steps aside while the difficulty window is up: one screen at a time)
          else if (ev.target.closest('[data-diff]')) { w.el.style.visibility = 'hidden'; app.keepUI.difficulty({ current: pick.diff, mode: 'solo' }).then(v => { w.el.style.visibility = ''; if (v != null) { pick.diff = v; try { localStorage.setItem('crownmarch.diff', String(v)); } catch { /* private */ } } w.render(); setTimeout(() => w.el.querySelector('[data-diff]')?.focus({ preventScroll: true }), 30); }); }
        };
      }, foot: `<button type="button" class="cm-btn cm-primary" data-go>Begin</button>`, onClose: () => resolve(null) });
      w.el.addEventListener('click', e => { if (!e.target.closest('[data-go]')) return; try { localStorage.setItem(remember, JSON.stringify({ cls: pick.cls, type: pick.type })); if (pick.diff != null) localStorage.setItem('crownmarch.diff', String(pick.diff)); } catch { /* private */ } resolve({ ...pick }); w.close(); });
    });
  }

  // ---------------------------------------------------------------- the hero's command card
  // (the class's own casts first, Mark the Map last: six on the bar, keys 1–6)
  const castable = x => { const l = (x?.spells || []).filter(s => s.tier && (s.kind === 'cast' || s.kind === 'toggle')); return [...l.filter(s => s.id !== 'spots'), ...l.filter(s => s.id === 'spots')]; };
  function card(btn) {
    const x = h(); if (!x) return '';
    const name = clsName(x.cls);
    const left = x.reviving ? `Down: back in ${fmt(Math.ceil(x.reviving))} s at a waystone` : x.camp ? `Resting: ${fmt(Math.ceil(x.camp.left))} s` : x.inside ? 'Resting in the hideout' : x.safe > 0 ? `Safe for ${fmt(Math.ceil(x.safe))} s` : x.vanish > 0 ? `Unseen: ${fmt(Math.ceil(x.vanish))} s` : x.unseen > 0 ? `Unseen: ${fmt(Math.ceil(x.unseen))} s` : '';
    const bar = (v, max, cls) => `<div class="cm-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, 100 * v / Math.max(1e-9, max)))}%"></i></div>`;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8'];
    const bar5 = castable(x).slice(0, 8).map((s, k) => {
      const off = s.ready > 0 || (s.mana && x.mana < s.mana) || x.reviving > 0 || !!x.camp;
      const key = app.device === 'keys' ? `<kbd>${keys[k]}</kbd>` : '';
      return `<button type="button" class="cm-btn cm-hu-cast${s.kind === 'toggle' && s.on ? ' cm-on' : ''}${app.aim === s.id ? ' cm-on' : ''}" data-cmd="cast" data-arg="${s.id}"${off && s.kind !== 'toggle' ? ' aria-disabled="true"' : ''} aria-label="${esc(H.skills[s.id].name)}">${skillPic(s.id)}${s.ready > 0 ? `<span class="cm-hu-cd">${fmt(Math.ceil(s.ready))}</span>` : ''}<small>${esc(H.skills[s.id].name)}</small>${key}</button>`;
    }).join('');
    const typeName = x.type ? H.types[x.type].name : 'no way chosen';
    const aim = app.aim ? `<p class="cm-card-line cm-mode">${esc(H.skills[app.aim].name)}: ${app.device === 'touch' ? 'tap where it lands.' : app.device === 'pad' ? 'A where it lands.' : 'click where it lands (Esc: never mind).'}</p>` : '';
    const acts = [btn('heroskills', x.points ? `Hero · ${fmt(x.points)} to spend` : 'Hero', { primary: x.points > 0, hint: 'skills' }), btn('bag', `Bag · ${bagCount(x)} of 6`, { hint: 'bag' })];
    // R7: the quest log (something to hand in: it stands out)
    { const nq = app.questUI?.count() || 0, carry = x.bag.some(s => s && /^quest_/.test(s.id)); acts.push(btn('quests', carry ? 'Quests · hand in' : nq ? `Quests · ${fmt(nq)}` : 'Quests', { hint: 'quests', primary: carry })); }
    if (x.inTown) acts.push(btn('shop', 'Shops', { primary: true, hint: 'shop', small: `${short(x.tp)} trade points` }));
    if (x.type === 'builder') acts.push(btn('campkits', 'Camp kits'));
    if (x.type === 'general' && x.band) acts.push(btn('band', `Band · ${fmt(x.band.used)} of ${fmt(x.band.cap)}`));
    if (x.inside) acts.push(btn('leave', 'Leave the hideout', { primary: true }));
    acts.push(btn('camp', 'Camp', { off: !!x.camp || x.reviving > 0 || x.life >= x.maxLife, hint: 'camp' }), btn('amove', 'Attack-move', { hint: 'amove', primary: app.orderMode === 'amove' }), btn('hold', 'Hold', { hint: 'hold' }), btn('clearsel', 'Let go', { hint: 'clear' }));
    return `<div class="cm-card-head"><b>${esc(name)} · level ${fmt(x.level)}</b><span class="cm-card-state">${esc(typeName)} · ${'♥'.repeat(Math.min(10, x.lives))}${x.lives > 10 ? ` +${x.lives - 10}` : ''} <small>${fmt(x.lives)} ${x.lives === 1 ? 'life' : 'lives'}</small></span></div>
      <div class="cm-hero-bars cm-hu-bars"><span>Life ${hp(x.life)} / ${hp(x.maxLife)}</span>${bar(x.life, x.maxLife, 'cm-bar-life')}<span>Mana ${num(x.mana)} / ${num(x.maxMana)}</span>${bar(x.mana, x.maxMana, 'cm-bar-mana')}<span>XP ${short(x.xp)} / ${short(x.next)}</span>${bar(x.xp, x.next, 'cm-bar-xp')}</div>
      <p class="cm-card-line">Damage ${num(x.dmg * (1 + (x.might || 0)))} · a blow every ${fmt(x.cd, { decimals: 2 })} s · armour ${num(x.armour)}${x.range > 4 ? ` · reach ${fmt(Math.round(x.range))} m` : ''}${left ? ` · <b>${esc(left)}</b>` : ''}</p>
      ${bar5 ? `<div class="cm-hu-castbar">${bar5}</div>` : ''}${aim}
      <div class="cm-card-acts">${acts.join('')}</div>`;
  }
  /** A skill from the bar (a tap, its key): foe skills pick his foe (or the nearest in reach); ground skills ask where. */
  async function cast(id) {
    const x = h(); if (!x) return;
    const sp = x.spells.find(s => s.id === id); if (!sp) return;
    if (sp.kind === 'toggle') { const r = await send({ t: 'toggle', skill: id }); if (r?.ok) toast(`${H.skills[id].name} ${r.on ? 'on: blows are paid from his mana first' : 'off'}.`, 'info', 2500); return; }
    if (app.aim === id) { app.aim = null; app.hud?.card(); return; }
    if (sp.target === 'ground' && id !== 'spray') {
      // with a foe being looked at or fought: there; else ask where
      const f = app.inspect != null ? units.byId.get(app.inspect) : null;
      if (f && !f.dead) { const r = await send({ t: 'cast', skill: id, at: [f.x, f.z] }); if (r?.ok) fxNote(id); return; }
      app.aim = id; app.hud?.card(); return;
    }
    const r = await send({ t: 'cast', skill: id, ...(app.inspect != null ? { target: app.inspect } : {}) });
    if (r?.ok) fxNote(id);
  }
  function fxNote(id) { if (id === 'spots') toast('Marked on the map for 15 s: the trader towns, every quest monster, rebel camps and the Black Obelisk.', 'info', 3000); }
  /** The ground point for a skill waiting to be aimed. → true when it took the tap. */
  async function aimAt(x, z) {
    if (!app.aim) return false;
    const id = app.aim; app.aim = null; app.hud?.card();
    const r = await send({ t: 'cast', skill: id, at: [x, z] });
    if (r?.ok) fxNote(id);
    return true;
  }
  function skillKey(n) { const s = castable(h())[(+n || 1) - 1]; if (s) cast(s.id); }

  // ---------------------------------------------------------------- the hero's window: sheet, book, bag, camp, band
  let spentAt = { skill: null, t: 0 };
  function open(tab = 'sheet') {
    const x0 = h(); if (!x0) { toast('You have no hero.', 'bad'); return; }
    const tabs = () => { const x = h() || x0, t = [{ id: 'sheet', label: 'Hero', badge: x.points ? String(x.points) : '' }, { id: 'book', label: 'Skills' }, { id: 'bag', label: 'Bag', badge: `${bagCount(x)}/6` }, { id: 'quests', label: 'Quests', badge: app.questUI?.count() ? String(app.questUI.count()) : '' }];
      if (x.type === 'builder') t.push({ id: 'camp', label: 'Camp kits' }); if (x.type === 'general') t.push({ id: 'band', label: 'Band' }); return t; };
    windows.open({ id: 'hero', title: `Your ${clsName(x0.cls)}`, size: 'wide', cls: 'cm-herowin cm-hu-win', tabs, tab, render(body, t, w) {
      const x = h(); if (!x) { body.innerHTML = '<p class="cm-dim">You have no hero.</p>'; return; }
      if (t === 'sheet') sheet(body, x, w);
      else if (t === 'book') book(body, x);
      else if (t === 'bag') bag(body, x, w);
      else if (t === 'camp') camp(body, x);
      else if (t === 'band') band(body, x);
      else if (t === 'quests') app.questUI?.log(body, x, w);
    } });
  }
  function sheet(body, x, w) {
    const R = rules.hero, S = R.skills, C = H.classes[x.cls];
    const bar = (v, max, cls) => `<div class="cm-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, 100 * v / Math.max(1e-9, max)))}%"></i></div>`;
    const attr = (k, base) => { const all = x[k] - base; return `${fmt(x[k])}${all ? ` <small class="cm-good">(+${fmt(all)} from his helm)</small>` : ''}`; };
    body.innerHTML = `<div class="cm-hero">
      <section class="cm-hero-top"><div><b class="cm-hero-lvl">Level ${fmt(x.level)}</b><span class="cm-dim"> of ${fmt(R.maxLevel)} · ${esc(C.name)}${x.type ? ` · ${esc(H.types[x.type].name)}` : ''}</span></div>
        <div class="cm-hero-xp"><span>Experience ${short(x.xp)} / ${short(x.next)} to level ${fmt(x.level + 1)}</span>${bar(x.xp, x.next, 'cm-bar-xp')}</div>
        ${x.type ? '' : `<div class="cm-hu-way-pick"><b>Choose his way (once):</b>${H.typeOrder.map(t => `<button type="button" class="cm-btn cm-small" data-way="${t}"><b>${esc(H.types[t].name)}</b><small>${esc(H.types[t].about)}</small></button>`).join('')}</div>`}</section>
      <section><h3>Weapon skills <span class="cm-points${x.points ? ' cm-has' : ''}">${fmt(x.points)} ${x.points === 1 ? 'point' : 'points'} to spend</span></h3>
        <div class="cm-skills">${R.skillOrder.map(k => { const s = S[k], v = x.skills[k] || 0, step = Math.floor((v + 1) / 5) + 1;
          const gain = ['str', 'agi', 'int'].filter(a => s[a]).map(a => `+${fmt(s[a] * step)} ${ATTR[a]}`).join(', ');
          const spell = Object.entries(H.weaponSpells).find(([wk]) => wk === k)?.[1].map(id => H.skills[id].name).join(' and ');
          const just = spentAt.skill === k && performance.now() - spentAt.t < 1800;
          return `<button type="button" class="cm-btn cm-skill${just ? ' cm-just' : ''}" data-hero-skill="${k}"${!x.points || v >= R.skillCap ? ' aria-disabled="true"' : ''}>${just ? '<span class="cm-skill-up">+1</span>' : ''}<b>${esc(s.name)}</b><span class="cm-skill-v">${fmt(v)} / ${fmt(R.skillCap)}</span><small>${esc(gain)} a point${spell ? `${v ? '' : ' · the first teaches'} ${esc(spell)}` : ''}</small></button>`; }).join('')}</div>
        <p class="cm-dim">Strength: +${fmt(R.strLife)} life each. Agility: +${fmt(R.agiArmour, { decimals: 1 })} armour and 1% quicker blows each. Intellect: +${fmt(R.intMana, { decimals: 1 })} mana each. His ${esc(ATTR[C.primary])}: +${fmt(H.primaryDmg)} damage each. A point is worth more as a skill grows (every 5 points, one more).</p></section>
      <section class="cm-hero-attr"><div><dt>Strength</dt><dd>${attr('str', x.baseStr)}</dd></div><div><dt>Agility</dt><dd>${attr('agi', x.baseAgi)}</dd></div><div><dt>Intellect</dt><dd>${attr('int', x.baseInt)}</dd></div>
        <div><dt>Life</dt><dd>${hp(x.maxLife)}</dd></div><div><dt>Damage</dt><dd>${num(x.dmg * (1 + (x.might || 0)))}</dd></div><div><dt>Armour</dt><dd>${num(x.armour)}</dd></div><div><dt>A blow every</dt><dd>${fmt(x.cd, { decimals: 2 })} s</dd></div>
        <div><dt>Mana</dt><dd>${num(x.maxMana)}</dd></div><div><dt>Reach</dt><dd>${x.range > 4 ? `${fmt(Math.round(x.range))} m` : 'Close'}</dd></div><div><dt>Life back</dt><dd>${fmt(x.regen, { decimals: 2 })} /s</dd></div>
        <div><dt>Lives</dt><dd>${fmt(x.lives)}</dd></div><div><dt>Trade points</dt><dd>${short(x.tp)}</dd></div><div><dt>Kills</dt><dd>${short(x.kills)}</dd></div></section>
    </div>`;
    body.onclick = async ev => {
      const wy = ev.target.closest('[data-way]'); if (wy) { const r = await send({ t: 'type', type: wy.dataset.way }); if (r?.ok) toast(`He is a ${H.types[wy.dataset.way].name} now.`, 'good'); return; }
      const b = ev.target.closest('[data-hero-skill]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
      const r = await send({ t: 'spend', skill: b.dataset.heroSkill });
      if (r?.ok) { spentAt = { skill: b.dataset.heroSkill, t: performance.now() }; w?.render?.(); }
    };
  }
  function book(body, x) {
    const C = H.classes[x.cls], hd = { cls: x.cls, level: x.level, skills: x.skills, type: x.type }, b = bookOf(x.level);
    const own = x.spells || [];
    const byId = new Map(own.map(s => [s.id, s]));
    const next = b < 10 ? (b * 10) : null;
    body.innerHTML = `<section class="cm-hu-book"><h3>${esc(C.name)}'s book · level ${fmt(b)} of 10</h3>
        <div class="cm-hu-pips" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < b ? 'cm-on' : ''}"></i>`).join('')}</div>
        <p class="cm-dim">${next ? `The next book level comes at hero level ${fmt(next)}.` : 'His book is full.'} The numbers below are at his level now (${fmt(x.level)}).</p>
        <div class="cm-hu-skills">${['spots', ...C.skills].map(id => { const first = H.skills[id].books.findIndex(t => t > 0) + 1; const own1 = byId.get(id); const sp = own1?.tier ? own1 : { ...skillNumbers(H, id, { ...hd, level: Math.max(hd.level, (first - 1) * 10) }), tier: 0, book: first }; return skillCard(sp, hd); }).join('')}</div>
        ${next ? `<h3>At book level ${fmt(b + 1)} (hero level ${fmt(next)})</h3><div class="cm-hu-skills">${C.skills.map(id => { const sp = skillNumbers(H, id, { ...hd, level: next }); const cur = skillNumbers(H, id, hd); return sp.tier !== cur.tier ? skillCard({ ...sp, book: b + 1 }, hd, { next: true }) : ''; }).join('') || '<p class="cm-dim">Nothing new; the level formulas keep growing.</p>'}</div>` : ''}
      </section>
      <section class="cm-hu-book"><h3>From his weapon skills</h3>${own.filter(s => H.skills[s.id].weapon).map(s => skillCard(s, hd)).join('') || '<p class="cm-dim">A first point in the staff, magic, dagger or bow teaches him its spell.</p>'}</section>`;
  }
  function bag(body, x, w) {
    const slots = x.bag.map((s, k) => {
      if (!s) return `<div class="cm-hu-slot cm-hu-empty">Empty</div>`;
      const it = I.items[s.id], acts = [];
      if (it.use || it.kit || s.id === 'rock') acts.push(`<button type="button" class="cm-btn cm-small cm-primary" data-use="${k}">${it.kit ? 'Pitch it here' : s.id === 'rock' ? 'Throw it' : 'Use'}</button>`);
      if (x.inTown && !it.noSell) acts.push(`<button type="button" class="cm-btn cm-small" data-sell="${k}">Sell for ${fmt(Math.floor(it.price / 2))}</button>`);
      if (!it.noSell) acts.push(`<button type="button" class="cm-btn cm-small" data-drop="${k}">Put down</button>`);
      return itemCard(s.id, { charges: s.charges, act: acts.length ? `<div class="cm-hu-acts">${acts.join('')}</div>` : '' });
    });
    body.innerHTML = `<p class="cm-dim">Six things; one armour, one helm and one weapon (a wand or a claymore is a weapon too) — gear counts while it is in the bag. Materials do not stack.${x.inTown ? ' You are in a trader town: things sell for half their price.' : ''}</p>
      <div class="cm-hu-bag">${slots.join('')}</div>
      <p class="cm-hu-tp">Trade points <b>${short(x.tp)}</b></p>`;
    body.onclick = async ev => {
      const u = ev.target.closest('[data-use]'), s = ev.target.closest('[data-sell]'), d = ev.target.closest('[data-drop]');
      if (u) { const r = await send({ t: 'use', slot: +u.dataset.use, ...(app.inspect != null ? { target: app.inspect } : {}) }); if (r?.ok && I.items[x.bag[+u.dataset.use]?.id]?.kit) windows.closeAll(); }
      else if (s) await send({ t: 'sell', slot: +s.dataset.sell });
      else if (d) await send({ t: 'drop', slot: +d.dataset.drop });
    };
  }
  function camp(body, x) {
    const counts = {}; for (const s of x.bag) if (s) counts[s.id] = (counts[s.id] || 0) + 1;
    const mine = kind => [...app.town.buildings.values()].some(b => b.seat === app.seat && b.kind === kind && !b.site);
    const kits = H.camp.order.map(b => 'kit_' + b.replace(/^camp/, '').replace(/^tower1$/, 'tower1')).map(k => (I.items[k] ? k : null)).filter(Boolean);
    body.innerHTML = `<p class="cm-dim">The Builder's Book puts a kit together from the materials in his bag (one thing each); then Pitch it from the bag. Rocks, wood, herbs, firestone, iron and gems drop from the creeps and the Keep's soldiers, and the Resource Trader sells them.</p>
      <div class="cm-hu-kits">${kits.map(k => {
        const it = I.items[k], need = Object.entries(it.need), short1 = need.filter(([m, n]) => (counts[m] || 0) < n);
        const req = it.req && !mine(it.req) ? `Needs your ${data.kinds[it.req].name} first.` : it.place && !mine(it.place) ? `Stands only beside your ${data.kinds[it.place].name}.` : '';
        const K = data.kinds[it.kit];
        return `<article class="cm-hu-kit${short1.length || req ? ' cm-locked' : ''}"><img alt="" src="${bpics?.[it.kit] || ''}" onerror="this.remove()"><div><header><b>${esc(K.name)}</b><small>${fmt(K.life)} life · armour ${fmt(K.armour)}</small></header>
          <p>${esc(K.what)}</p><p class="cm-hu-need">${need.map(([m, n]) => `<span class="${(counts[m] || 0) >= n ? 'cm-good' : 'cm-bad'}">${itemPic(m, 'cm-hu-mini')}${fmt(Math.min(counts[m] || 0, n))}/${fmt(n)} ${esc(I.items[m].name.toLowerCase())}</span>`).join('')}</p>
          ${req ? `<p class="cm-bad">${esc(req)}</p>` : ''}<button type="button" class="cm-btn cm-small${!short1.length && !req ? ' cm-primary' : ''}" data-combine="${k}"${short1.length || (it.req && !mine(it.req)) ? ' aria-disabled="true"' : ''}>Put the kit together</button></div></article>`;
      }).join('')}</div>`;
    body.onclick = async ev => { const c = ev.target.closest('[data-combine]'); if (!c || c.getAttribute('aria-disabled') === 'true') return; const r = await send({ t: 'combine', item: c.dataset.combine }); if (r?.ok) toast(`${I.items[c.dataset.combine].name} is in his bag: Pitch it from the bag.`, 'good'); };
  }
  function band(body, x) {
    const list = units.list.filter(r => r && r.seat === app.seat && !r.dead && units.rows[r.kind]?.merc);
    const by = {}; for (const r of list) by[r.kind] = (by[r.kind] || 0) + 1;
    const g = mercGrowth(H, x.level);
    body.innerHTML = `<p class="cm-dim">A General eats no rations, so he leads up to ${fmt(x.band?.cap || 0)} rations' worth of mercenaries (a Night Rider eats 3). They grow with his level: now ${fmt(Math.round(g.life * 100))}% more life, +${num(g.dmg)} damage, ${fmt(Math.round(g.haste * 100))}% quicker blows. When he falls, every one of them falls with him.</p>
      <p class="cm-hu-tp">Rations <b>${fmt(x.band?.used || 0)} / ${fmt(x.band?.cap || 0)}</b> · ${fmt(list.length)} mercenaries</p>
      <div class="cm-card-chips">${Object.entries(by).map(([k, n]) => `<span class="cm-chip"><b>${fmt(n)}</b> ${esc(n > 1 ? units.rows[k].plural : units.rows[k].name)}</span>`).join('') || '<span class="cm-dim">None yet: the Captain in a trader town sells them.</span>'}</div>
      <div class="cm-card-acts"><button type="button" class="cm-btn cm-primary" data-call${list.length ? '' : ' aria-disabled="true"'}>Call to Arms<small>every one of them steps out beside him</small></button><button type="button" class="cm-btn" data-choose${list.length ? '' : ' aria-disabled="true"'}>Choose them all</button></div>`;
    body.onclick = async ev => {
      if (ev.target.closest('[data-call]') && list.length) { const r = await send({ t: 'cast', skill: 'calltoarms' }); if (r?.ok) toast(`${fmt(list.length)} at his side.`, 'good', 2500); }
      if (ev.target.closest('[data-choose]') && list.length) { windows.closeAll(); app.select(new Set(list.map(r => r.id))); }
    };
  }

  // ---------------------------------------------------------------- the shops of a trader town (and the Captain)
  function shop(which = 'resource') {
    const x0 = h(); if (!x0?.inTown) { toast('The shops are in the trader towns: walk your hero into Westford or Eastmere.', 'info'); return; }
    windows.open({ id: 'shop', title: 'The trader town', size: 'wide', cls: 'cm-hu-shopwin', tabs: I.shopOrder.map(id => ({ id, label: I.shops[id].name.replace(/^The /, '') })), tab: which, render(body, t) {
      const x = h(); if (!x) return;
      if (!x.inTown) { body.innerHTML = '<p class="cm-dim">He has walked out of the town: the shops are behind him.</p>'; return; }
      const S = I.shops[t];
      const left = t === 'captain' ? captain(x) : `<div class="cm-hu-wares">${S.sells.map(id => { const it = I.items[id], why = x.tp < it.price ? `${fmt(it.price - x.tp)} more trade points` : slotRefusal(I, x.bag, id); return itemCard(id, { act: `<div class="cm-hu-acts"><button type="button" class="cm-btn cm-small${why ? '' : ' cm-primary'}" data-buy="${id}"${why ? ' aria-disabled="true"' : ''}>Buy · ${fmt(it.price)}</button>${why ? `<small class="cm-bad">${esc(why)}</small>` : ''}</div>` }); }).join('')}</div>`;
      body.innerHTML = `<div class="cm-hu-shop"><section><h3>${esc(S.name)} <span class="cm-hu-tpchip">${short(x.tp)} trade points · ${fmt(x.bag.filter(Boolean).length)} of 6 carried</span></h3><p class="cm-dim">${esc(S.about)}</p>${left}</section>
        <aside class="cm-hu-shopbag"><h3>His bag</h3><p class="cm-hu-tp">Trade points <b>${short(x.tp)}</b></p>
          <div class="cm-hu-minibag">${x.bag.map((s, k) => s ? `<button type="button" class="cm-btn cm-hu-mslot" data-sell="${k}"${I.items[s.id].noSell ? ' aria-disabled="true"' : ''}>${itemPic(s.id, 'cm-hu-mini')}<span>${esc(I.items[s.id].name)}${s.charges != null ? ` · ${fmt(s.charges)}` : ''}</span><small>${I.items[s.id].noSell ? 'kept' : `sell ${fmt(Math.floor(I.items[s.id].price / 2))}`}</small></button>` : '<div class="cm-hu-mslot cm-hu-empty">Empty</div>').join('')}</div></aside></div>`;
      body.onclick = async ev => {
        const b = ev.target.closest('[data-buy]'), s = ev.target.closest('[data-sell]'), m = ev.target.closest('[data-hire]');
        if (b && b.getAttribute('aria-disabled') !== 'true') { const r = await send({ t: 'buy', shop: t, item: b.dataset.buy }); if (r?.ok) toast(`${I.items[b.dataset.buy].name}: in his bag.`, 'good', 2000); }
        else if (s && s.getAttribute('aria-disabled') !== 'true') await send({ t: 'sell', slot: +s.dataset.sell });
        else if (m && m.getAttribute('aria-disabled') !== 'true') { const r = await send({ t: 'hire', kind: m.dataset.hire }); if (r?.ok) toast(`A ${units.rows[m.dataset.hire].name} joins him.`, 'good', 2000); }
      };
    } });
  }
  function captain(x) {
    const cap = x.band?.cap || 0, used = x.band?.used || 0, g = mercGrowth(H, x.level);
    const intro = cap ? `<p class="cm-hu-tp">Rations <b>${fmt(used)} / ${fmt(cap)}</b></p>` : '<p class="cm-bad">Only a General leads mercenaries: any other hero eats the rations they would need.</p>';
    return intro + `<div class="cm-hu-wares">${I.shops.captain.mercs.map(k => {
      const K = units.rows[k], life = K.life * (1 + g.life), dmg = (K.dmg + g.dmg) * (1 + g.dmgPct), cd = K.cd / (1 + g.haste);
      const why = !cap ? 'Generals only' : used + (K.supply ?? 1) > cap ? 'no rations left' : x.tp < K.price ? `${fmt(K.price - x.tp)} more trade points` : '';
      return `<article class="cm-hu-icard cm-hu-merc"><div><header><b>${esc(K.name)}</b><small>${fmt(K.supply ?? 1)} ${(K.supply ?? 1) === 1 ? 'ration' : 'rations'}</small></header>
        <ul><li>${hp(life)} life · ${num(dmg)} a blow every ${fmt(cd, { decimals: 2 })} s${K.range > 4 ? ` from ${fmt(Math.round(K.range))} m` : ''}</li><li>${esc(K.about)}</li></ul>
        <p class="cm-hu-meta">${fmt(K.price)} trade points</p><div class="cm-hu-acts"><button type="button" class="cm-btn cm-small${why ? '' : ' cm-primary'}" data-hire="${k}"${why ? ' aria-disabled="true"' : ''}>Hire · ${fmt(K.price)}</button>${why ? `<small class="cm-bad">${esc(why)}</small>` : ''}</div></div></article>`;
    }).join('')}</div>`;
  }

  // ---------------------------------------------------------------- the camp buildings
  /** A camp building's card lines and buttons on the command bar. */
  function campCard(b, btn) {
    const K = data.kinds[b.kind], lines = [], acts = [], mine = b.seat === app.seat;
    if (!K?.camp) return { lines, acts };
    lines.push(`<p class="cm-card-line">${esc(K.what)}</p>`);
    if (K.campTower) lines.push(`<p class="cm-card-line">Level <b>${fmt(K.campTower)}</b> of 10 · ${fmt(K.attack.dmg)} a shot, two a second, within ${fmt(Math.round(K.attack.range))} m.</p>`);
    if (K.temple && b.camp) lines.push(`<p class="cm-card-line">Power <b>${fmt(b.camp.power || 0)}</b> of ${fmt(H.camp.temple.maxPower)}</p>`);
    if (K.trap) lines.push(`<p class="cm-card-line ${b.camp?.armed ? 'cm-good' : ''}">${b.camp?.armed ? 'Set: waiting for a foe.' : 'Setting itself…'}</p>`);
    if (!mine) return { lines, acts };
    if (K.slots || K.temple) acts.push(btn('campopen', K.forge ? 'Open the forge' : K.brew ? 'Open the library' : K.temple ? 'Open the temple' : K.campTower ? 'Open the tower' : 'Open the crate', { primary: true, arg: String(b.id) }));
    if (K.holds) acts.push(h()?.inside === b.id ? btn('leave', 'Leave', { primary: true }) : btn('enter', 'Rest inside', { primary: true, arg: String(b.id), small: '12.5% back a second' }));
    if (K.travel) acts.push(btn('travel', 'Travel here', { arg: String(b.id), small: 'your hero and his band' }));
    return { lines, acts };
  }
  /** A camp building's window: what it holds beside his bag, and what it does with it. */
  function campWin(bid) {
    const b0 = app.town.buildings.get(bid); if (!b0) return;
    const K = data.kinds[b0.kind];
    windows.open({ id: 'campb', title: K.name, size: 'wide', cls: 'cm-hu-campwin', render(body) {
      const b = app.town.buildings.get(bid), x = h(); if (!b || !x) { body.innerHTML = '<p class="cm-dim">It is gone.</p>'; return; }
      const k = data.kinds[b.kind], inv = b.camp?.inv || [];
      const far = Math.hypot(x.x - b.x, x.z - b.z) > H.near.building + 6;
      const invHtml = inv.length ? `<div class="cm-hu-minibag">${inv.map((s, j) => s ? `<button type="button" class="cm-btn cm-hu-mslot" data-take="${j}">${itemPic(s.id, 'cm-hu-mini')}<span>${esc(I.items[s.id].name)}</span><small>take</small></button>` : '<div class="cm-hu-mslot cm-hu-empty">Empty</div>').join('')}</div>` : '';
      const bagHtml = `<div class="cm-hu-minibag">${x.bag.map((s, j) => s ? `<button type="button" class="cm-btn cm-hu-mslot" data-put="${j}"${I.items[s.id].noSell ? ' aria-disabled="true"' : ''}>${itemPic(s.id, 'cm-hu-mini')}<span>${esc(I.items[s.id].name)}</span><small>${I.items[s.id].noSell ? 'kept' : 'put in'}</small></button>` : '<div class="cm-hu-mslot cm-hu-empty">Empty</div>').join('')}</div>`;
      let work = '';
      if (k.forge) work = `<h3>Forge</h3><p class="cm-dim">Each forging improves the lowest piece of its kind in the forge (or makes the first one) when every material is in it. Nothing is used up when something is missing.</p><div class="cm-hu-recipes">${I.forging.order.map(ch => {
        const r = forgeCheck(I, inv, ch), to = r.to || null, need = r.need || I.forging.chains[ch].basic;
        return `<article class="cm-hu-recipe${r.ok ? '' : ' cm-locked'}">${to ? itemPic(to, 'cm-hu-mini') : ''}<div><b>${esc(to ? I.items[to].name : `${ch} at its best`)}</b><small>${esc(Object.entries(need).map(([m, n]) => `${n} ${I.items[m]?.name.toLowerCase() || m}`).join(', '))}${r.from ? ` + the ${esc(I.items[r.from].name)}` : ''}</small>${r.ok ? '' : `<small class="cm-bad">${esc(r.reason)}</small>`}</div><button type="button" class="cm-btn cm-small${r.ok ? ' cm-primary' : ''}" data-forge="${ch}"${r.ok ? '' : ' aria-disabled="true"'}>Forge</button></article>`;
      }).join('')}</div>`;
      if (k.brew) work = `<h3>Brew</h3><div class="cm-hu-recipes">${Object.entries(I.brewing.recipes).map(([p, n]) => { const r = brewCheck(I, inv, p); return `<article class="cm-hu-recipe${r.ok ? '' : ' cm-locked'}">${itemPic(p, 'cm-hu-mini')}<div><b>${esc(I.items[p].name)}</b><small>${fmt(n)} ${n === 1 ? 'herb' : 'herbs'} in the library</small></div><button type="button" class="cm-btn cm-small${r.ok ? ' cm-primary' : ''}" data-brew="${p}"${r.ok ? '' : ' aria-disabled="true"'}>Brew</button></article>`; }).join('')}</div>`;
      if (k.temple) {
        const T = H.camp.temple, pw = b.camp?.power || 0, cds = b.camp?.cds || {};
        work = `<h3>Power ${fmt(pw)} of ${fmt(T.maxPower)}</h3><p class="cm-dim">A material put in the temple gives power when burnt: ${Object.entries(T.sacrifice).map(([m, p]) => `${I.items[m].name.toLowerCase()} ${p}`).join(', ')}.</p>
          <div class="cm-card-acts"><button type="button" class="cm-btn cm-primary" data-sac${inv[0] ? '' : ' aria-disabled="true"'}>Burn ${inv[0] ? esc(I.items[inv[0].id].name.toLowerCase()) : 'a material'}${inv[0] && T.sacrifice[inv[0].id] ? ` (+${T.sacrifice[inv[0].id]})` : ''}</button></div>
          <h3>Gifts</h3><div class="cm-hu-recipes">${Object.entries(T.gifts).map(([g, c]) => `<article class="cm-hu-recipe${pw >= c ? '' : ' cm-locked'}">${itemPic(g, 'cm-hu-mini')}<div><b>${esc(I.items[g].name)}</b><small>${fmt(c)} power</small></div><button type="button" class="cm-btn cm-small" data-gift="${g}"${pw >= c ? '' : ' aria-disabled="true"'}>Ask</button></article>`).join('')}</div>
          <h3>Great spells</h3><div class="cm-hu-recipes">${Object.entries(T.spells).map(([id, sp]) => { const cd = cds[id] || 0, ok = pw >= sp.cost && cd <= 0; return `<article class="cm-hu-recipe${ok ? '' : ' cm-locked'}">${templePic(id)}<div><b>${esc(sp.name)}</b><small>${esc(sp.about.replace('{heal}', fmt(sp.heal || 0)).replace('{mana}', fmt(sp.mana || 0)).replace('{dmg}', fmt(sp.dmg || 0)).replace('{dps}', fmt(sp.dps || 0)))} · ${fmt(sp.cost)} power${cd > 0 ? ` · ready in ${fmt(Math.ceil(cd))} s` : ''}</small></div><button type="button" class="cm-btn cm-small${ok ? ' cm-primary' : ''}" data-tspell="${id}"${ok ? '' : ' aria-disabled="true"'}>Call</button></article>`; }).join('')}</div>`;
      }
      if (k.campTower) work = k.next ? `<h3>Raise it to level ${fmt(k.campTower + 1)}</h3><p class="cm-dim">4 rocks and 1 wood put in the tower. Level ${fmt(k.campTower + 1)}: ${fmt(data.kinds[k.next].life)} life, ${fmt(data.kinds[k.next].attack.dmg)} a shot within ${fmt(Math.round(data.kinds[k.next].attack.range))} m.</p><div class="cm-card-acts"><button type="button" class="cm-btn cm-primary" data-up>Raise it</button></div>` : '<p class="cm-good">The tower is at its best: level 10.</p>';
      body.innerHTML = `${far ? '<p class="cm-bad">Walk your hero to it (within 12 m) to put things in, take them out or use it.</p>' : ''}<div class="cm-hu-shop"><section><h3>In the ${esc(k.name.toLowerCase())}</h3>${invHtml || '<p class="cm-dim">It holds nothing.</p>'}${work}</section><aside class="cm-hu-shopbag"><h3>His bag</h3>${bagHtml}</aside></div>`;
      body.onclick = async ev => {
        const q = s => ev.target.closest(s); let r = null;
        if (q('[aria-disabled="true"]')) return;
        if (q('[data-take]')) r = await send({ t: 'take', b: bid, k: +q('[data-take]').dataset.take });
        else if (q('[data-put]')) r = await send({ t: 'put', b: bid, slot: +q('[data-put]').dataset.put });
        else if (q('[data-forge]')) { r = await send({ t: 'forge', b: bid, chain: q('[data-forge]').dataset.forge }); if (r?.ok) toast(`Forged: ${I.items[r.item].name}.`, 'good'); }
        else if (q('[data-brew]')) { r = await send({ t: 'brew', b: bid, item: q('[data-brew]').dataset.brew }); if (r?.ok) toast(`Brewed: ${I.items[r.item].name}.`, 'good'); }
        else if (q('[data-sac]')) r = await send({ t: 'sacrifice', b: bid });
        else if (q('[data-gift]')) r = await send({ t: 'gift', b: bid, item: q('[data-gift]').dataset.gift });
        else if (q('[data-tspell]')) { const id = q('[data-tspell]').dataset.tspell; const sp = H.camp.temple.spells[id]; const at = sp.target === 'ground' && app.inspect != null ? (() => { const f = units.byId.get(app.inspect); return f ? [f.x, f.z] : undefined; })() : undefined; r = await send({ t: 'temple', b: bid, spell: id, ...(at ? { at } : {}) }); if (r?.ok) toast(`${sp.name}.`, 'good', 2000); }
        else if (q('[data-up]')) { r = await send({ t: 'up', b: bid }); if (r?.ok) toast(`The tower rises to level ${fmt(r.level)}.`, 'good'); }
      };
    } });
  }

  /** The sim's events this part listens to (redraw the open windows; a word for the bigger moments). */
  function event(ev) {
    if (ev.seat !== app.seat && !(ev.t === 'b' && ev.b?.seat === app.seat)) return;
    switch (ev.t) {
      case 'bag': case 'bought': case 'sold': case 'tp': case 'heroType': case 'hiredMerc': {
        // (the bag and trade points come with the event: the windows show them now, not at the next 0.5 s update)
        const x = h(); if (x && ev.bag) x.bag = ev.bag; if (x && ev.tp != null) x.tp = ev.tp;
        windows.find('hero')?.render(); windows.find('shop')?.render(); windows.find('campb')?.render(); app.hud?.card(); break;
      }
      case 'b': if (ev.b.camp) windows.find('campb')?.render(); break;
      case 'combined': break;
      case 'pitched': toast(`${data.kinds[ev.kind].name} raised.`, 'good', 2500); break;
      case 'towerUp': break;
      case 'item-': if (ev.item && ev.seat === app.seat) toast(`He picks up ${/^[aeiou]/i.test(I.items[ev.item]?.name || '') ? 'an' : 'a'} ${(I.items[ev.item]?.name || 'thing').toLowerCase()}.`, 'info', 2200, 'pickup' + ev.item); break;
      case 'book': toast(`Book level ${fmt(ev.book)}: ${heroSkills(H, { cls: ev.cls || h()?.cls || 'warrior', level: (ev.book - 1) * 10, skills: h()?.skills || {}, type: h()?.type }).filter(s => s.tier && H.skills[s.id].books?.[ev.book - 1] !== H.skills[s.id].books?.[ev.book - 2]).map(s => H.skills[s.id].name).join(', ') || 'stronger skills'}.`, 'good', 6500); break;
    }
  }
  /** The hero's numbers came in (0.5 s): redraw the shop and camp windows when what they show changed (bag, trade points, band). */
  let empSig = '';
  function onEmp() { const x = h(); if (!x) return; const s = JSON.stringify([x.bag, x.tp, x.band, x.inTown]); if (s === empSig) return; empSig = s; windows.find('shop')?.render(); windows.find('campb')?.render(); }
  return { choose, savedDifficulty, card, cast, aimAt, skillKey, open, shop, campCard, camp: campWin, event, onEmp, itemCard, skillCard, castable };
}
