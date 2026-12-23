// Crownmarch — R3's screens and HUD pieces for fighting: the unit card with its numbers (life, damage, blows a second,
// reach, armour and what it cuts, its attack and armour kinds and what they beat, rank), a foe's card, the hero's card on
// the command bar and his window (levels, XP, the eight weapon skills with a point to spend, the class book, lives, camp,
// Taunt), what a barracks trains and its queue, a tower's arrows, the Regent's Strength and the raid clock in the HUD,
// the wave banner, level-up and rank moments, and the win and lose screens.
//
//   const A = createArmyUI({ app, units, data, ages, rules, windows, toast, scene, M })
//   A.unitCard(list) / A.trainer(b) / A.tower(b) → card HTML        A.heroChip() / A.threat()   refresh the HUD pieces
//   A.event(ev)    the sim's events (waves, level-ups, ranks, victory, defeat)      A.update(dt)   effects
import * as THREE from 'three';
import { fmt, hp, short } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';

const KIND_WORD = { blade: 'Blade', arrow: 'Arrows', siege: 'Siege', magic: 'Magic', shot: 'Shot', dread: 'Dread' };
const ARM_WORD = { light: 'Light', heavy: 'Heavy', building: 'Building', hero: 'Hero' };
/** A clock: 75 → "1:15". */
const clock = s => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60), r = s % 60; return `${m}:${String(r).padStart(2, '0')}`; };

export function createArmyUI({ app, units, data, ages, rules, windows, toast, scene, M, research = null }) {
  const R = rules, rows = units.rows;
  const counters = R.counters.table;
  const cut = a => (a > 0 ? (0.01 * a) / (1 + 0.01 * a) : 0);
  const pct = v => `${fmt(Math.round(v * 100))}%`;
  const num = v => (v >= 100 ? short(Math.round(v)) : fmt(Math.round(v * 10) / 10, { decimals: v < 10 && v % 1 ? 1 : 0 }));
  const bar = (v, max, cls = '') => `<div class="cm-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, 100 * v / Math.max(1e-9, max)))}%"></i></div>`;
  const live = new Map();             // unit id → its last numbers from the sim (cards)
  let liveAsk = 0;

  // ---------------------------------------------------------------- what an attack kind beats (for the card)
  function beats(atk) {
    const t = counters[atk] || {}, strong = [], weak = [];
    for (const [arm, m] of Object.entries(t)) { if (m > 1.01) strong.push(`${ARM_WORD[arm]} ×${fmt(m, { decimals: 2 })}`); else if (m < 0.99) weak.push(`${ARM_WORD[arm]} ×${fmt(m, { decimals: 2 })}`); }
    return { strong, weak };
  }
  function weakTo(arm) { const out = []; for (const [atk, t] of Object.entries(counters)) if ((t[arm] ?? 1) > 1.01) out.push(`${KIND_WORD[atk]} ×${fmt(t[arm], { decimals: 2 })}`); return out; }

  /** A unit's live numbers (asked of the sim, kept a moment). */
  function ask(id) {
    const now = performance.now();
    if (now - liveAsk > 450) { liveAsk = now; units.worker.postMessage({ t: 'unit', id, ref: 0 }); }
  }
  units.worker.addEventListener('message', e => { const m = e.data; if (m.t === 'unit' && m.res) { live.set(m.res.id, m.res); app.onLive?.(m.res.id); } });

  /** The numbers block of a unit card (one kind; live numbers when the sim has sent them). */
  function numbers(kind, L = null, rec = null) {
    const K = rows[kind] || {};
    const life = L?.maxLife ?? K.life ?? 0, dmg = (L?.dmg ?? K.dmg ?? 0), cd = L?.cd ?? K.cd ?? 1, range = L?.range ?? K.range ?? 2.67;
    const armour = L?.armour ?? K.armour ?? 0, atk = L?.atk ?? K.atk ?? 'blade', arm = L?.armourType ?? K.armourType ?? 'light';
    const bonus = L?.bonus ?? 0, per = dmg * (1 + bonus);
    const speed = (L?.speed ?? K.speed ?? 1) * (app.tuning.footSpeed || 3.33);
    const b = beats(atk), wk = weakTo(arm);
    const rank = L && L.rank >= 0 ? R.ranks.list[L.rank] : null;
    const lifeNow = L ? L.life : rec ? life * rec.hp : life;
    // R5: a unit with no weapon (the airship, the repair wagon): life, armour, speed and what it does — no blows
    if ((K.dmg ?? 0) <= 0 && !L?.dmg) return `<div class="cm-stats">
      <div class="cm-stat-life"><span>Life <b>${hp(lifeNow)}</b> / ${hp(life)}</span>${bar(lifeNow, life, 'cm-bar-life')}</div>
      <dl class="cm-stat-grid"><div><dt>Weapon</dt><dd>None</dd></div><div><dt>Armour</dt><dd>${num(armour)} <small>(−${pct(cut(armour))})</small></dd></div><div><dt>Speed</dt><dd>${fmt((L?.speed ?? K.speed ?? 1) * (app.tuning.footSpeed || 3.33), { decimals: 1 })} m/s</dd></div></dl>
      ${abilities(K, L)}</div>`;
    return `<div class="cm-stats">
      <div class="cm-stat-life"><span>Life <b>${hp(lifeNow)}</b> / ${hp(life)}</span>${bar(lifeNow, life, 'cm-bar-life')}</div>
      <dl class="cm-stat-grid">
        <div><dt>Damage</dt><dd>${num(per)}${bonus ? ` <small>(+${pct(bonus)})</small>` : ''}</dd></div>
        <div><dt>A blow every</dt><dd>${fmt(cd, { decimals: 2 })} s</dd></div>
        <div><dt>Per second</dt><dd>${num(per / cd)}</dd></div>
        <div><dt>Reach</dt><dd>${range > 4 ? `${fmt(Math.round(range))} m` : 'Close'}</dd></div>
        <div><dt>Armour</dt><dd>${num(armour)} <small>(−${pct(cut(armour))})</small></dd></div>
        <div><dt>Speed</dt><dd>${K.speed === 0 || (L && (rows[kind]?.speed ?? 1) <= 0.02) ? 'Stands' : `${fmt(speed, { decimals: 1 })} m/s`}</dd></div>
      </dl>
      <p class="cm-card-line cm-counter"><b>${esc(KIND_WORD[atk])}</b> on <b>${esc(ARM_WORD[arm])}</b> armour.${b.strong.length ? ` Strong on ${esc(b.strong.join(', '))}.` : ''}${b.weak.length ? ` Weak on ${esc(b.weak.join(', '))}.` : ''}${wk.length ? ` Hurt most by ${esc(wk.join(', '))}.` : ''}</p>
      ${abilities(K, L)}
      ${rank ? `<p class="cm-card-line cm-rank">★ ${esc(rank.name)} · ${fmt(L.kills)} kills · +${pct(rank.bonus)} damage</p>` : L && L.kills ? `<p class="cm-card-line cm-dim">${fmt(L.kills)} ${L.kills === 1 ? 'kill' : 'kills'} · Veteran at ${fmt(R.ranks.list[0].kills)}</p>` : ''}
    </div>`;
  }

  /** R5: what a unit can do besides hitting (the map's abilities), in words with numbers. */
  function abilities(K, L) {
    const out = [];
    if (K.evade) out.push(`${pct(K.evade)} of blows on it miss`);
    if (K.crit) out.push(`${esc(K.crit.name)}: ${pct(K.crit.chance)} of its blows hit ×${fmt(K.crit.mult)}`);
    if (K.bash) out.push(`${esc(K.bash.name)}: ${pct(K.bash.chance)} of its blows stun for ${fmt(K.bash.stun)} s`);
    if (K.hidden) out.push('unseen by foes until 2 s after it strikes');
    if (K.heal) out.push(`heals ${fmt(K.heal.amount)} a cast within ${fmt(Math.round(K.heal.range))} m (mana ${L?.mana != null ? `${fmt(L.mana)} / ` : ''}${fmt(K.heal.mana)}, ${fmt(K.heal.cost)} a cast)`);
    if (K.flying) out.push(`flies; only shooters can reach it${K.carry ? ` · carries ${fmt(K.carry)}${L?.aboard != null ? ` (${fmt(L.aboard)} aboard)` : ''}` : ''}`);
    if (K.airOnly) out.push('shoots only flyers'); else if (K.air) out.push('can hit flyers');
    // R9: bombs, bursts, walking bombs, true sight, tech tiers
    if (K.bomb) out.push('drops its bombs on what is under it (ground only)');
    if (K.rings) out.push('its shots burst: ' + K.rings.map(([r, s]) => s === 1 ? `all of it within ${fmt(Math.round(r))} m` : `${pct(s)} out to ${fmt(Math.round(r))} m`).join(', '));
    if (K.blast) out.push(`blows up on its mark or when killed: ${fmt(K.blast.dmg)} to everyone within ${fmt(Math.round(K.blast.r))} m, friend or foe`);
    if (K.detect) out.push(`nothing hides from it within ${fmt(Math.round(K.detect))} m`);
    if (K.hover) out.push('floats on its pads');
    if (K.repair) out.push(`mends buildings: ${fmt(K.repair.rate)} life a second`);
    if (L?.regen) out.push(`heals itself ${fmt(Math.round(L.regen * 100) / 100, { decimals: 2 })} a second`);
    // R8: the foes' powers, each in words with its numbers
    const pw = (K.powers || []).map(p => R.powers?.[p]).filter(Boolean);
    const powers = pw.length ? `<ul class="cm-card-pw">${pw.map(P => `<li><b>${esc(P.name)}</b> ${esc(P.about)}${P.cd ? ` <small>(every ${fmt(P.cd, { decimals: P.cd % 1 ? 1 : 0 })} s)</small>` : ''}</li>`).join('')}</ul>` : '';
    return (out.length ? `<p class="cm-card-line cm-abil">${out.map(t => `<span>${t}</span>`).join(' · ')}</p>` : '') + powers;
  }
  /** The command card for chosen units (not workers alone): the kind's numbers and the orders. */
  function unitCard(list, btn) {
    const kindsOf = new Map(); for (const r of list) kindsOf.set(r.kind, (kindsOf.get(r.kind) || 0) + 1);
    const lead = list.find(r => r.hero) || list[0];
    if (list.length === 1 || kindsOf.size === 1) ask(lead.id);
    const L = live.get(lead.id);
    const K = rows[lead.kind] || {};
    const head = kindsOf.size === 1 ? (list.length === 1 ? K.name : `${fmt(list.length)} ${K.plural || K.name}`) : `${fmt(list.length)} chosen`;
    const chips = [...kindsOf].map(([k, n]) => `<span class="cm-chip"><b>${fmt(n)}</b> ${esc(rows[k]?.plural && n > 1 ? rows[k].plural : rows[k]?.name || k)}</span>`).join('');
    const fighters = list.some(r => r.kind !== 'worker' && r.draw !== 'wagon' && (rows[r.kind]?.dmg ?? 0) > 0);
    const acts = [];
    if (fighters) {
      acts.push(btn('amove', 'Attack-move', { hint: 'amove', primary: app.orderMode === 'amove' }), btn('hold', 'Hold', { hint: 'hold' }), btn('patrol', 'Patrol', { hint: 'patrol', primary: app.orderMode === 'patrol' }));
    }
    // R9: Retire — chosen soldiers or machines of yours leave for good (no price back, no happiness lost): room for newer ones
    const retirable = list.filter(r => r.seat === app.seat && !r.hero && r.kind !== 'worker' && r.draw !== 'wagon' && !rows[r.kind]?.merc && !rows[r.kind]?.summon && !rows[r.kind]?.guidedRow);
    if (retirable.length && (app.empire?.age || 1) >= 13) acts.push(btn('retire', retirable.length > 1 ? `Retire ${fmt(retirable.length)}` : 'Retire', { small: 'room for newer ones · no price back' }));
    // R5: the airship — chosen with people: they board it; alone with people aboard: set them down
    const ship = list.find(r => rows[r.kind]?.carry);
    if (ship) {
      const walkers = list.filter(r => r !== ship && !rows[r.kind]?.flying);
      if (walkers.length) acts.unshift(btn('board', `Board the airship`, { primary: true, small: `${fmt(Math.min(walkers.length, rows[ship.kind].carry))} of the chosen` }));
      else acts.unshift(btn('land', 'Set them down', { small: 'everyone aboard, below it' }));
    }
    return { head, chips, numbers: kindsOf.size === 1 ? numbers(lead.kind, L, lead) : '', acts };
  }
  /** A foe's card (tapped with nothing chosen, or chosen to look at). */
  function foeCard(r, btn) {
    ask(r.id);
    const K = rows[r.kind] || {}, L = live.get(r.id);
    const side = r.seat === -2 ? 'The Black Keep' : r.seat === -1 ? 'The Rebels' : 'A creep from the lairs';
    const lvl = L?.level ?? K.level;
    return `<div class="cm-card-head"><b>${esc(K.name || r.kind)}</b><span class="cm-card-state cm-foe">${esc(side)}${lvl ? ` · level ${fmt(lvl)}` : ''}</span></div>${numbers(r.kind, L, r)}
      ${K.about ? `<p class="cm-card-line cm-dim">${esc(K.about)}</p>` : ''}
      <div class="cm-card-acts">${units.selected.size ? btn('attackfoe', 'Attack it', { primary: true, arg: String(r.id) }) : ''}${btn('clearsel', 'Close', { hint: 'clear' })}</div>`;
  }

  // ---------------------------------------------------------------- the hero
  const H = () => app.empire?.hero || null;
  const heroName = () => app.heroes?.classes[H()?.cls || 'warrior']?.name || 'hero';
  function heroCard(btn) {
    const h = H(); if (!h) return '';
    const book = h.book, W = R.warrior;
    const left = h.reviving ? `Down: back in ${fmt(Math.ceil(h.reviving))} s at a waystone` : h.camp ? `Resting: ${fmt(Math.ceil(h.camp.left))} s` : h.safe > 0 ? `Safe for ${fmt(Math.ceil(h.safe))} s` : '';
    return `<div class="cm-card-head"><b>Warrior · level ${fmt(h.level)}</b><span class="cm-card-state">${'♥'.repeat(Math.min(10, h.lives))}${h.lives > 10 ? ` +${h.lives - 10}` : ''} <small>${fmt(h.lives)} ${h.lives === 1 ? 'life' : 'lives'}</small></span></div>
      <div class="cm-hero-bars"><span>Life ${hp(h.life)} / ${hp(h.maxLife)}</span>${bar(h.life, h.maxLife, 'cm-bar-life')}<span>XP ${short(h.xp)} / ${short(h.next)}</span>${bar(h.xp, h.next, 'cm-bar-xp')}</div>
      <p class="cm-card-line">Damage ${num(h.dmg * (1 + h.might))} · a blow every ${fmt(h.cd, { decimals: 2 })} s · armour ${num(h.armour)}${left ? ` · <b>${esc(left)}</b>` : ''}</p>
      <div class="cm-card-acts">${btn('heroskills', h.points ? `Skills · ${fmt(h.points)} to spend` : 'Skills', { primary: h.points > 0, hint: 'skills' })}${btn('taunt', h.tauntIn > 0 ? `Taunt · ${fmt(Math.ceil(h.tauntIn))} s` : 'Taunt', { off: h.tauntIn > 0 || !!h.camp || h.reviving > 0, hint: 'taunt' })}${btn('camp', 'Camp', { off: !!h.camp || h.reviving > 0 || h.life >= h.maxLife, hint: 'camp' })}${btn('amove', 'Attack-move', { hint: 'amove', primary: app.orderMode === 'amove' })}${btn('hold', 'Hold', { hint: 'hold' })}${btn('clearsel', 'Let go', { hint: 'clear' })}</div>`;
  }
  /** The hero's window: levels, the eight weapon skills (a point a level), the class book, lives. */
  let spentAt = { skill: null, t: 0 };
  function openHero() {
    windows.open({ id: 'hero', title: 'Your hero', size: 'wide', cls: 'cm-herowin', render(body, tab, w) {
      const h = H(); if (!h) { body.innerHTML = '<p class="cm-dim">You have no hero.</p>'; return; }
      const S = R.hero.skills, W = R.warrior, book = Math.min(h.book, W.books.length), B = W.books[book - 1];
      const nextBook = (Math.floor(h.level / 10) + 1) * 10;
      body.innerHTML = `<div class="cm-hero">
        <section class="cm-hero-top"><div><b class="cm-hero-lvl">Level ${fmt(h.level)}</b><span class="cm-dim"> of ${fmt(R.hero.maxLevel)}</span></div>
          <div class="cm-hero-xp"><span>Experience ${short(h.xp)} / ${short(h.next)} to level ${fmt(h.level + 1)}</span>${bar(h.xp, h.next, 'cm-bar-xp')}</div>
          <p class="cm-dim">Every kill near him (his own and your soldiers') gives experience; every level gives one point for a weapon skill. Lives: <b>${fmt(h.lives)}</b>.</p></section>
        <section><h3>Weapon skills <span class="cm-points${h.points ? ' cm-has' : ''}">${fmt(h.points)} ${h.points === 1 ? 'point' : 'points'} to spend</span></h3>
          <div class="cm-skills">${R.hero.skillOrder.map(k => { const s = S[k], v = h.skills[k] || 0, step = Math.floor((v + 1) / 5) + 1;
            const gain = ['str', 'agi', 'int'].filter(a => s[a]).map(a => `+${fmt(s[a] * step)} ${a === 'str' ? 'strength' : a === 'agi' ? 'agility' : 'intellect'}`).join(', ');
            const just = spentAt.skill === k && performance.now() - spentAt.t < 1800;
            return `<button type="button" class="cm-btn cm-skill${just ? ' cm-just' : ''}" data-hero-skill="${k}"${!h.points || v >= R.hero.skillCap ? ' aria-disabled="true"' : ''}>${just ? '<span class="cm-skill-up">+1</span>' : ''}<b>${esc(s.name)}</b><span class="cm-skill-v">${fmt(v)} / ${fmt(R.hero.skillCap)}</span><small>${esc(gain)} a point</small></button>`; }).join('')}</div>
          <p class="cm-dim">Strength: +${fmt(R.hero.strLife)} life and +${fmt(R.hero.strDmg)} damage each. Agility: +${fmt(R.hero.agiArmour, { decimals: 1 })} armour and 1% quicker blows each. Intellect: +${fmt(R.hero.intMana, { decimals: 1 })} mana each. A point is worth more as a skill grows (every 5 points, one more).</p></section>
        <section class="cm-hero-attr"><div><dt>Strength</dt><dd>${fmt(h.str)}</dd></div><div><dt>Agility</dt><dd>${fmt(h.agi)}</dd></div><div><dt>Intellect</dt><dd>${fmt(h.int)}</dd></div>
          <div><dt>Life</dt><dd>${hp(h.maxLife)}</dd></div><div><dt>Damage</dt><dd>${num(h.dmg * (1 + h.might))}</dd></div><div><dt>Armour</dt><dd>${num(h.armour)}</dd></div><div><dt>A blow every</dt><dd>${fmt(h.cd, { decimals: 2 })} s</dd></div><div><dt>Mana</dt><dd>${fmt(h.maxMana)}</dd></div></section>
        <section><h3>The Warrior's book · level ${fmt(h.book)}</h3><p class="cm-dim">A new book level every 10 hero levels${h.book < 10 ? ` (the next at level ${fmt(nextBook)})` : ''}.</p>
          <ul class="cm-book">
            <li><b>${esc(W.taunt.name)}</b> — ${esc(W.taunt.about)} Ready again ${fmt(W.taunt.cd)} s after.</li>
            <li><b>Warrior's Might</b> — +${pct(B.might)} damage on every blow${book < 3 ? ` (+${pct(W.books[2].might)} from book 3)` : ''}.</li>
            <li class="${B.crit ? '' : 'cm-locked'}"><b>Critical Strike</b> — ${B.crit ? `${pct(B.crit.chance)} of blows hit ×${fmt(B.crit.mult)}.` : 'from book 2 (level 10): 20% of blows hit twice as hard.'}</li>
            <li class="${B.skin ? '' : 'cm-locked'}"><b>Stone Skin</b> — ${B.skin ? `every blow on him ${fmt(B.skin)} less (never under 1).` : 'from book 3 (level 20): every blow on him 10 less.'}</li>
          </ul></section>
      </div>`;
      body.onclick = async ev => {
        const b = ev.target.closest('[data-hero-skill]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
        const r = await units.hero(app.seat, { t: 'spend', skill: b.dataset.heroSkill });
        if (r && !r.ok) toast(r.reason, 'bad');
        else { spentAt = { skill: b.dataset.heroSkill, t: performance.now() }; w?.render?.(); }      // (the card lights up; the numbers follow with the next update)
      };
    } });
  }

  // ---------------------------------------------------------------- buildings: training and towers
  function trainer(b, btn) {
    const K = data.kinds[b.kind], e = app.empire || {}, lines = [], acts = [];
    if (!K.trains || b.site || b.upgrading) return { lines, acts };
    const q = b.train || [];
    if (q.length) {
      const U = rows[q[0].what] || {};
      lines.push(`<p class="cm-card-line">Training <b>${esc(U.name || q[0].what)}</b>${q.length > 1 ? ` · then ${q.slice(1).map(x => esc(rows[x.what]?.name || x.what)).join(', ')}` : ''}</p>${bar(q[0].progress || 0, q[0].need || 1, 'cm-bar-build')}`);
      acts.push(btn('untrain', 'Cancel the last', { small: 'its price back' }));
    }
    const room = (e.cap ?? 75) - (e.supply ?? 0) - (e.queued ?? 0);
    for (const k of K.trains) {
      // (R9: a tech tier's elite waits for its tech line: the reason on its button)
      const U = rows[k] || {}, ageLock = (U.age || 1) > (e.age || 1), have = U.tech ? (e.research?.lv?.[U.tech[0]] || 0) : 0, techLock = !!U.tech && have < U.tech[1], lock = ageLock || techLock;
      acts.push(btn('train', lock ? U.name : `Train ${U.name}`, { arg: k, pic: lock ? null : units.portrait?.(k, app.seat ?? 0), small: ageLock ? `Opens in the ${ages.ages[(U.age || 1) - 1].name}` : techLock ? `Needs ${research?.lines?.[U.tech[0]]?.name || U.tech[0]} ${fmt(U.tech[1])} (yours ${fmt(have)})` : `${fmt(U.gold || 0)} gold · ${fmt(U.wood || 0)} wood · ${fmt(U.train || 10)} s`, off: lock || e.gold < (U.gold || 0) || e.wood < (U.wood || 0) || q.length >= 7 || room < (U.supply ?? 1) }));
    }
    if (room <= 0) lines.push(`<p class="cm-card-line cm-bad">No room: ${fmt(e.supply ?? 0)} of ${fmt(e.cap ?? 75)} people and soldiers.</p>`);
    return { lines, acts };
  }
  function tower(b) {
    const a0 = data.kinds[b.kind]?.attack; if (!a0 || b.site) return '';
    // R5: with this empire's research and strength (the sim's own rule)
    const M = b.seat === app.seat ? app.mods?.() : null, o = M ? M.tower(data.kinds[b.kind]) : { dmg: 1, haste: 1, range: 0 };
    const a = { ...a0, dmg: a0.dmg * o.dmg, cd: a0.cd / o.haste, range: a0.range + o.range };
    const T = counters[a.atk] || {};
    const who = a.heroes ? 'only at heroes (war band captains and their like)' : a.airOnly ? 'only at flyers' : `at anything${a.air ? ' — flyers too —' : ''}`;
    return `<p class="cm-card-line">Shoots ${esc(KIND_WORD[a.atk].toLowerCase())}: ${num(a.dmg)} damage every ${fmt(a.cd, { decimals: 2 })} s ${who} within ${fmt(Math.round(a.range))} m (×${fmt(T.light, { decimals: 2 })} on light troops, ×${fmt(T.heavy, { decimals: 2 })} on heavy)${a.splash ? `, hitting everyone within ${fmt(a.splash, { decimals: 1 })} m of where it lands` : ''}${a.rings ? `, bursting: ${a.rings.map(([r, s]) => s === 1 ? `all of it within ${fmt(Math.round(r))} m` : `${pct(s)} out to ${fmt(Math.round(r))} m`).join(', ')}` : ''}${a.multi ? `; ${fmt(a.multi)} missiles at a time` : ''}${a.slow ? `; slows them by ${pct(a.slow.by)} for ${fmt(a.slow.secs)} s` : ''}.</p>`;
  }

  // ---------------------------------------------------------------- the HUD: the Regent's Strength, the raid clock, the hero chip
  function threat() {
    const f = app.empire?.foes; if (!f) return '';
    const t = app.simTime || 0, g = app.tuning.grace ?? 600;
    const raid = t < g ? `Raids in ${clock(g - t)}` : f.nextWave != null && f.nextWave > t ? `War band ${clock(f.nextWave - t)}` : 'War bands out';
    const toRise = Math.max(0, f.nextRise - t), period = 500 - 3 * (R.difficulty.levels[f.level ?? Math.round(app.tuning.difficulty ?? 2)]?.td ?? 6);
    return `<span class="cm-thr-d${f.voteOpen ? ' cm-thr-vote' : ''}" data-tip="The Keep's army: ${esc(f.difficulty || '')}${f.voteOpen ? ` — the vote closes in ${fmt(f.voteLeft || 0)} s` : ''}">${esc(f.difficulty || '')}${f.voteOpen ? ` · vote ${fmt(f.voteLeft || 0)} s` : ''}</span><span class="cm-thr-s" data-tip="The Regent's Strength: the level of the creeps and of his war bands. It grows by one every ${fmt(period)} s.">Strength <b>${fmt(f.strength)}</b><i class="cm-thr-bar"><i style="width:${Math.round(100 * (1 - toRise / period))}%"></i></i></span><span class="cm-thr-w${t >= g ? ' cm-hot' : ''}">${esc(raid)}</span>`;
  }
  function heroChip() {
    const h = H(); if (!h) return '';
    return `<b>Lv ${fmt(h.level)}</b><i class="cm-hc-life"><i style="width:${Math.round(100 * h.life / Math.max(1, h.maxLife))}%"></i></i><i class="cm-hc-xp"><i style="width:${Math.round(100 * h.xp / Math.max(1, h.next))}%"></i></i>${h.points ? `<span class="cm-hc-pts">+${fmt(h.points)}</span>` : ''}${h.reviving ? '<span class="cm-hc-down">down</span>' : ''}`;
  }

  // ---------------------------------------------------------------- moments: level up (a gold column at the hero), waves, ranks
  const glows = [];
  // (lead's R3 review: a 14 m column of light read as a rendering glitch over a battle) — now a short glow round the hero that
  // fades upward (gone by 3.5 m) and a gold ring sweeping out over the ground: a moment AT the hero, not a beam
  const glowGeo = new THREE.CylinderGeometry(0.95, 1.15, 3.5, 24, 1, true).translate(0, 1.75, 0);
  const glowMatBase = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uOp: { value: 0 } },
    vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uOp; varying float vY; void main() { gl_FragColor = vec4(1.0, 0.83, 0.4, uOp * (1.0 - vY) * (1.0 - vY)); }',
  });
  const ringGeo2 = new THREE.RingGeometry(0.8, 1.15, 40).rotateX(-Math.PI / 2);
  function levelGlow(id) {
    if (glows.some(g => g.id === id)) return;      // one at a time (many levels at once: one moment)
    const m = new THREE.Group();
    const col = new THREE.Mesh(glowGeo, glowMatBase.clone()), ring = new THREE.Mesh(ringGeo2, new THREE.MeshBasicMaterial({ color: '#ffd56a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    col.renderOrder = ring.renderOrder = 7; m.add(col, ring); m.frustumCulled = false; scene.add(m);
    glows.push({ m, col, ring, id, t: 0 });
  }
  function event(ev) {
    switch (ev.t) {
      case 'levelup': if (ev.seat === app.seat) { levelGlow(ev.id); toast(`Your ${heroName()} reaches level ${fmt(ev.level)}: ${ev.points === 1 ? 'a point' : fmt(ev.points) + ' points'} to spend on weapon skills.`, 'good', 5000, 'levelup'); app.flashHero?.(); } break;
      case 'rank': if (ev.seat === app.seat) toast(`A ${rows[units.byId.get(ev.id)?.kind]?.name || 'soldier'} is now ${ev.name}: +${pct(R.ranks.list[ev.rank].bonus)} damage.`, 'good', 3500); break;
      case 'wave': banner(ev.army === 'big' ? 'A great army marches from the Black Keep' : 'A war band marches from the Black Keep', ev.captains?.length ? `Led by ${ev.captains.join(' and ')} · the Regent's Strength ${fmt(ev.strength)}` : '', ev.at); break;
      case 'heroDown': if (ev.seat === app.seat) banner(`Your ${heroName()} is down`, `${fmt(ev.lives)} ${ev.lives === 1 ? 'life' : 'lives'} left: he comes back at a waystone`, null, 'bad'); break;
      case 'dmg': if (ev.id != null && ev.id === app.heroId) hurt(ev.by); break;
      case 'victory': setTimeout(() => app.endScreen?.('win', ev.summary), 2500); break;
      case 'defeat': app.endScreen?.('lose', ev.summary); break;
    }
  }
  // ---------------------------------------------------------------- the hero is hit (lessons rule 104d): the screen's edge pulses red, and
  // a blow from off the screen puts an arrow on the edge pointing at who struck, following it, fading a second after
  let hurtT = 0, arrowT = 0, arrowBy = null;
  function hurt(by) {
    hurtT = 0.45;
    const r = units.byId.get(by); if (!r) return;
    const p = app.screenOf([r.x, r.z]), W = innerWidth, Hh = innerHeight;
    if (p && p[0] > 40 && p[0] < W - 40 && p[1] > 90 && p[1] < Hh - 160) return;      // on the screen: no arrow
    arrowBy = by; arrowT = 1.2;
  }
  function stepHurt(dt) {
    let v = document.querySelector('.cm-hurt');
    if (hurtT > 0 || arrowT > 0) { if (!v) { v = document.createElement('div'); v.className = 'cm-hurt'; v.innerHTML = '<i class="cm-edge-arrow"></i>'; document.querySelector('#hud').append(v); } }
    if (!v) return;
    hurtT = Math.max(0, hurtT - dt); arrowT = Math.max(0, arrowT - dt);
    v.style.setProperty('--hurt', String(Math.min(1, hurtT / 0.45)));
    const ar = v.firstChild, r = arrowBy != null && units.byId.get(arrowBy), h = units.byId.get(app.heroId);
    if (arrowT > 0 && r && h && !r.dead) {
      // the direction on the screen from the middle toward the attacker (projected), the arrow pinned to the edge
      const a0 = app.screenOf([h.x, h.z]) || [innerWidth / 2, innerHeight / 2], a1 = app.screenOf([r.x, r.z]);
      let dx = a1 ? a1[0] - a0[0] : (r.x - h.x), dy = a1 ? a1[1] - a0[1] : (r.z - h.z);
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const W = innerWidth, Hh = innerHeight, cx = W / 2, cy = Hh / 2, k = Math.min((W / 2 - 34) / Math.max(1e-6, Math.abs(dx)), (Hh / 2 - 34) / Math.max(1e-6, Math.abs(dy)));
      ar.style.transform = `translate(${cx + dx * k - 18}px, ${cy + dy * k - 18}px) rotate(${Math.atan2(dy, dx)}rad)`;
      ar.style.opacity = String(Math.min(1, arrowT));
    } else ar.style.opacity = '0';
    if (hurtT <= 0 && arrowT <= 0) v.remove();
  }
  let bannerT = 0;
  // R7: one banner at a time; one that comes while another is fresh waits its turn (lessons rule 42: never two at once,
  // never the same twice)
  const bannerQ = [];
  let bannerTitle = '';
  function banner(title, sub = '', at = null, kind = 'war') {
    if (title === bannerTitle && bannerT > 0) return;
    if (bannerT > 3.5) { if (!bannerQ.some(b => b[0] === title) && bannerQ.length < 4) bannerQ.push([title, sub, at, kind]); return; }
    bannerTitle = title;
    let el = document.querySelector('.cm-banner');
    if (!el) { el = document.createElement('div'); el.className = 'cm-banner'; el.setAttribute('role', 'status'); document.querySelector('#hud').append(el); }
    el.className = `cm-banner cm-banner-${kind}`;
    el.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${at ? '<button type="button" class="cm-btn cm-small" data-banner-go>Look</button>' : ''}`;
    el.hidden = false; bannerT = 7;
    el.onclick = e => { if (e.target.closest('[data-banner-go]') && at) app.jumpTo(at[0], at[1]); };
    if (at) app.minimap?.ping?.(at[0], at[1], '#ff4b3a');
  }
  /** (R7) A phone's banner sits between the toasts and the command card: pushed up off a tall card; when the toasts leave
   *  little room it shows its title and Look only, when none it waits unseen (the whole line comes back once they go). */
  function placeBanner() {
    const el = document.querySelector('.cm-banner'), card = document.querySelector('#hud .cm-card'), tb = document.querySelector('.uk-toasts');
    if (!el || el.hidden) return;
    el.style.bottom = ''; el.classList.remove('cm-banner-compact', 'cm-banner-wait');
    const c = card?.getBoundingClientRect(); let b = el.getBoundingClientRect();
    if (c && c.height > 0 && b.bottom > c.top - 6) { el.style.bottom = `${Math.round(innerHeight - c.top + 8)}px`; b = el.getBoundingClientRect(); }
    const t = tb && tb.childElementCount ? tb.getBoundingClientRect() : null;
    if (t && t.height > 0 && b.top < t.bottom + 4 && b.bottom > t.top) el.classList.add('cm-banner-compact');
    // still no room (a tall card and two toasts): it waits, unseen, until a toast goes (its time keeps running)
    if (t && t.height > 0) { const b2 = el.getBoundingClientRect(); if (b2.top < t.bottom + 4 && b2.bottom > t.top) el.classList.add('cm-banner-wait'); }
  }
  function update(dt) {
    stepHurt(dt);
    // (R7: a phone's banner never sits over the command card — a tall card pushes it up)
    if (bannerT > 0 && innerWidth < 700) placeBanner();
    if (bannerT > 0) { bannerT -= dt; if (bannerQ.length && bannerT < 3.5) { bannerT = 0; banner(...bannerQ.shift()); } else if (bannerT <= 0) { bannerTitle = ''; const el = document.querySelector('.cm-banner'); if (el) el.hidden = true; } }
    for (let i = glows.length - 1; i >= 0; i--) {
      const g = glows[i]; g.t += dt;
      const r = units.byId.get(g.id);
      if (g.t > 1.8 || !r) { scene.remove(g.m); g.col.material.dispose(); g.ring.material.dispose(); glows.splice(i, 1); continue; }
      g.m.position.set(r.x, r.y + 0.08, r.z);
      const k = g.t < 0.25 ? g.t / 0.25 : 1 - (g.t - 0.25) / 1.55;
      g.col.material.uniforms.uOp.value = 0.7 * Math.max(0, k);
      g.col.scale.set(1, 0.6 + Math.min(1, g.t * 2) * 0.4, 1);
      const s = 1 + g.t * 1.4; g.ring.scale.set(s, 1, s); g.ring.material.opacity = 0.75 * Math.max(0, 1 - g.t / 1.8);
    }
  }

  // ---------------------------------------------------------------- the end of the game: win and lose
  function endScreen(kind, stats, summary = null) {
    const win = kind === 'win';
    const s = stats;
    return `<section class="cm-screen cm-end cm-end-${kind}" aria-label="${win ? 'Victory' : 'Defeat'}">
      <div class="cm-end-card">
        <p class="cm-end-kicker">${win ? 'The Black Keep has fallen' : 'Every hero and empire has fallen'}</p>
        <h1>${win ? 'Victory' : 'Defeat'}</h1>
        <p class="cm-end-line">${win ? `The Iron Regent is dead. The March is free, and ${summary?.seats?.length > 1 ? `all ${fmt(summary.seats.length)} players share` : 'you share'} the win.` : 'The Iron Regent holds the March. His war bands will have to be met sooner next time: walls, towers and an army before the grace period ends.'}</p>
        <dl class="cm-end-stats">
          <div><dt>Time</dt><dd>${clock(s.time)}</dd></div>
          <div><dt>Age</dt><dd>${esc(s.age)}</dd></div>
          <div><dt>People</dt><dd>${fmt(s.people)}</dd></div>
          <div><dt>${esc(heroName())}</dt><dd>Level ${fmt(s.level)}</dd></div>
          <div><dt>Foes slain</dt><dd>${fmt(s.kills)}</dd></div>
          <div><dt>War bands met</dt><dd>${fmt(s.waves)}</dd></div>
          <div><dt>The Regent's Strength</dt><dd>${fmt(s.strength)}</dd></div>
          <div><dt>Soldiers lost</dt><dd>${fmt(s.lost)}</dd></div>
          ${s.difficulty ? `<div><dt>Difficulty</dt><dd>${esc(s.difficulty)}</dd></div>` : ''}
        </dl>
        ${summary && app.keepUI ? app.keepUI.summaryHtml(summary, kind) : ''}
        <section class="cm-end-story" aria-label="The story of this world"></section>
        <div class="cm-end-acts">
          ${win ? '<button type="button" class="cm-btn cm-primary" data-end="stay">Keep playing</button>' : ''}
          <button type="button" class="cm-btn${win ? '' : ' cm-primary'}" data-end="title">Back to the title</button>
          <span class="cm-end-news"></span>
        </div>
      </div></section>`;
  }

  return { unitCard, foeCard, heroCard, openHero, trainer, tower, threat, heroChip, event, banner, update, endScreen, numbers, live, clock };
}
