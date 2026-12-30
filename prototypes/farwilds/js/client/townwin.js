// Far Wilds — the town windows (F1), phone first (lessons 10: a pick shows its whole card inline, never a hover):
//   openTrainer(app, post, town)  a Combat / Magic / Faith trainer: its classes (lock card for a locked one), a class's
//                                 spells and talents (Oathwild's nodes, described by Oathwild's describe.js), become it,
//                                 learn talents with your points, forget them; Your spells
//   openLoadout(app)              which of the class's own known spells sit on Third hit / Skill tap / Skill hold /
//                                 Ultimate — changes only in a town or at a waystone
//   openBoard(app, town)          the bounty board: three jobs, take / hand in, rewards
//   openSmith(app, town)          sell what you carry
//   openInn(app, town)            rest (full health and mana) and get back on your feet here; C1: Town works (outer towns)
//   openWaystone(app, stone)      travel to any lit waystone, Your spells, the map
//   openAchievements(app)         every achievement with its progress, the locked class and what opens it
import { esc } from '../../../../uikit/js/windows.js';
import { ask } from '../../../../shared/dialog.js';
import { fmt } from '../../../../shared/format.js';
import { spellIcon, itemIcon } from '../../../oathwild/js/client/ui/icons.js';
import { describeNode, describeSpell } from '../../../oathwild/js/rules/describe.js';
import { plainTerms } from '../../../oathwild/js/rules/terms.js';
import { classDef, classOutlook, pointsLeft } from '../../../oathwild/js/rules/classes.js';
import { sellPrice } from '../../../oathwild/js/game/gear.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { rollShare } from '../../../oathwild/js/rules/loot.js';
import { trainerKinds, switchClass, talentRows, buyTalent, forgetTalents, loadoutChoices, setLoadoutSlot, effectiveLoadout, loadoutPlaceRefusal, knownClasses } from '../rules/trainers.js';
import { classLock, achievementRows } from '../rules/achieve.js';
import { boardOf, takeJob, dropJob, progress, reward, handIn } from '../rules/bounties.js';
import { wearable } from '../rules/loot.js';
import { SLOTS, cleanBlurb } from '../rules/hero.js';
import { distanceOf, ringAt } from '../rules/bands.js';
import { icon } from './icons.js';
import { openTownWorks } from './craftwin.js';
import { outerKind } from '../rules/homestead.js';
import { rarityOf } from './drops.js';
import { repOf, rankOf, errandOf, errandRefusal, doErrand, errandsDone } from '../rules/rep.js';
import { matOf } from '../rules/gather.js';
import { travelState, stableRefusal, buyHorse, mountSpeed } from '../rules/travel.js';
import { keyName, padName } from '../../../../uikit/js/bindings.js';

const SLOT_NAME = { finisher: 'Third hit', tap: 'Skill, tap', hold: 'Skill, hold', ult: 'Ultimate' };
const SLOT_HOW = { finisher: 'Every third swing in a row.', tap: 'Tap Skill: at the nearest foe.', hold: 'Hold Skill, aim, let go.', ult: 'When the Ultimate bar is full.' };
const KIND_NAME = { spell: 'Spell', passive: 'Passive', mod: 'Spell change', prof: 'Training' };
const spellName = (app, id) => app.rules.spells[id]?.base?.name || id;
const lines = arr => (arr || []).map(l => `<li>${esc(plainTerms(l))}</li>`).join('');
const rows = arr => (arr || []).map(r => `<li><span>${esc(plainTerms(r.label))}</span><b>${esc(plainTerms(String(r.value)))}</b></li>`).join('');

// ------------------------------------------------------------------ trainers
export function openTrainer(app, post, town) {
  const { rules, D } = app;
  const kind = trainerKinds(D).find(k => k.id === post.group);
  if (!kind) return null;
  const st = { cls: kind.classes.includes(app.char.fw.cls) ? app.char.fw.cls : kind.classes[0], node: null };
  let win = null;
  win = app.windows.open({
    id: 'trainer', title: post.name, size: 'wide', cls: 'fw-trainwin',
    render(body) {
      const char = app.char, cur = char.fw.cls, known = knownClasses(char);
      const def = classDef(rules, st.cls), mine = st.cls === cur, lock = classLock(D, app.profile, st.cls);
      const cards = kind.classes.map(c => {
        const d = classDef(rules, c), L = D.loadouts.classes[c], lk = classLock(D, app.profile, c);
        return `<button type="button" class="fw-class${c === st.cls ? ' fw-sel' : ''}${lk ? ' fw-locked' : ''}" data-cls="${c}" aria-pressed="${c === st.cls}">${lk ? icon('lock', 26) : spellIcon(L.tap, 28) || ''}<b>${esc(d.name)}</b>${c === cur ? '<em>You</em>' : known.includes(c) ? '<em class="fw-dim">Known</em>' : ''}</button>`;
      }).join('');
      const out = classOutlook(rules, st.cls);
      const spells = out.spells.map(s => `<li>${spellIcon(s.id, 34) || ''}<div><b>${esc(s.name)}</b><small>Level ${fmt(s.level)}</small></div></li>`).join('');
      let main = '';
      if (lock) {
        main = `<article class="fw-lockcard">${icon('lock', 34)}<div><h4>${esc(def.name)} is locked</h4><p>To open it: ${lock.needs.map(n => `<b>${esc(n.about.replace(/\.$/, ''))}</b> (${n.kind === 'quest' ? 'quest' : 'achievement'} “${esc(n.name)}”)`).join(' or ')}.</p>${lock.hint ? `<p class="fw-dim">${esc(lock.hint)}</p>` : ''}</div></article>`;
      } else if (!mine) {
        main = `<div class="fw-become"><p>${known.includes(st.cls) ? `You have been a ${esc(def.name)} before: its talents wait for you.` : `Your level (${fmt(char.level)}) carries over. Your ${esc(classDef(rules, cur).name)} talents are kept for when you come back.`}</p>
          <button type="button" class="uk-btn fw-main fw-wide" data-do="become">Become a ${esc(def.name)}</button></div>`;
      } else {
        const R = talentRows(rules, char, cur), left = Math.max(0, pointsLeft(rules, char, cur));   // (C4: a points counter is never shown below 0)
        const byLv = new Map(); for (const r of R) { if (!byLv.has(r.level)) byLv.set(r.level, []); byLv.get(r.level).push(r); }
        const pick = st.node && R.find(r => r.id === st.node);
        const card = pick ? nodeCard(app, cur, pick) : '<p class="fw-dim">Pick a talent to see what it does.</p>';
        main = `<div class="fw-talhead"><b>${fmt(left)}</b> talent point${left === 1 ? '' : 's'} to spend <span class="fw-dim">· ${fmt(rules.data.classes.rules.pointsPerLevel)} a level</span>
            <span class="fw-talbtns"><button type="button" class="uk-btn" data-do="loadout">${icon('skill', 18)} Your spells</button><button type="button" class="uk-btn" data-do="shape">${icon('spark', 18)} Shape a spell</button><button type="button" class="uk-btn uk-ghost" data-do="forget">Forget talents</button></span></div>
          <section class="fw-talpick" data-pick>${card}</section>
          <div class="fw-tree">${[...byLv].map(([lv, list]) => `<section><h5>Level ${fmt(lv)}</h5><div class="fw-nodes">${list.map(r => `<button type="button" class="fw-node fw-n-${r.state}${st.node === r.id ? ' fw-sel' : ''}" data-node="${esc(r.id)}" aria-label="${esc(r.name)}">${r.spell ? spellIcon(r.spell, 30) || '' : `<i class="fw-nk fw-nk-${r.kind}">${esc(KIND_NAME[r.kind]?.[0] || '?')}</i>`}<span><b>${esc(r.name)}</b><small>${esc(KIND_NAME[r.kind] || r.kind)}${r.max > 1 ? ` · ${fmt(r.have)}/${fmt(r.max)}` : r.have ? ' · learned' : ''}</small></span></button>`).join('')}</div></section>`).join('')}</div>`;
      }
      body.innerHTML = `<div class="fw-trainer">
        <p class="fw-say">${esc(D.towns.trainerSay[post.group] || '')}</p>
        <div class="fw-class-grid fw-trainclasses">${cards}</div>
        <article class="fw-classinfo"><h3>${esc(def.name)} <small>${esc(def.role || '')}</small></h3><p>${esc(cleanBlurb(def.blurb))}</p>
          <h4>Spells</h4><ul class="fw-spells">${spells}</ul></article>
        ${main}</div>`;
      body.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.cls) { st.cls = b.dataset.cls; st.node = null; app.cue('ui.click'); win?.render(); return; }
        if (b.dataset.node) { st.node = b.dataset.node; win?.render(); requestAnimationFrame(() => body.querySelector('[data-pick]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); return; }
        const act = b.dataset.do;
        if (act === 'shape') { app.openSpellcraft?.(town); return; }
        if (act === 'become') {
          if (!(await ask({ title: `Become a ${def.name}?`, text: `You stay level ${fmt(char.level)}. Your buttons become the ${def.name}'s spells. You can come back to ${classDef(rules, cur).name} at the ${trainerKinds(D).find(k => k.classes.includes(cur))?.name || ''} trainer in any town.`, ok: `Become a ${def.name}` }))) return;
          const r = switchClass(rules, D, char, st.cls, { locked: classLock(D, app.profile, st.cls) ? 'Locked.' : null });
          if (!r.ok) { app.toast(r.why, 'bad', 2600); return; }
          app.classChanged();
          app.toast(`You are a ${def.name} now.${r.moved.length ? ` ${r.moved.length} piece${r.moved.length > 1 ? 's' : ''} you cannot use went to your bag.` : ''}${r.kit.length ? ' The trainer gives you a starting kit.' : ''}`, 'good', 4200);
          win?.render();
        } else if (act === 'learn') {
          const r = buyTalent(rules, char, b.dataset.id);
          if (!r.ok) { app.toast(plainTerms(r.why), 'bad', 2600); return; }
          app.cue('levelup'); app.onTalent?.(); app.classChanged(); win?.render();
        } else if (act === 'forget') {
          if (!(await ask({ title: 'Forget your talents?', text: `Every point you spent as a ${def.name} comes back. Free spells and your buttons stay.`, ok: 'Forget them' }))) return;
          const n = forgetTalents(rules, D, char); app.classChanged(); app.toast(`${fmt(n)} point${n === 1 ? '' : 's'} back.`, '', 2200); st.node = null; win?.render();
        } else if (act === 'loadout') openLoadout(app);
      };
    },
  });
  return win;
}

function nodeCard(app, cls, r) {
  const d = describeNode(app.rules, app.char, cls, r.id);
  const btn = r.state === 'open' ? `<button type="button" class="uk-btn fw-main" data-do="learn" data-id="${esc(r.id)}">${r.free ? 'Take it (free)' : `Learn (${fmt(r.cost)} point${r.cost > 1 ? 's' : ''})`}</button>` : '';
  return `<article class="fw-card fw-nodecard"><header>${r.spell ? spellIcon(r.spell, 52) || '' : ''}<div><h3>${esc(d.title || r.name)}</h3><p>${esc(plainTerms(d.kind || KIND_NAME[r.kind] || ''))}</p></div></header>
    ${d.rows?.length ? `<ul class="fw-rows">${rows(d.rows)}</ul>` : ''}${d.lines?.length ? `<ul class="fw-lines">${lines(d.lines)}</ul>` : ''}
    ${d.next?.lines?.length && r.have ? `<h4>${esc(d.next.title)}</h4><ul class="fw-lines">${lines(d.next.lines)}</ul>` : ''}
    <footer class="fw-card-foot">${btn}${r.state === 'locked' && r.why ? `<p class="fw-why">${esc(plainTerms(r.why))}</p>` : ''}${r.state === 'owned' ? '<p class="fw-dim">Learned.</p>' : ''}</footer></article>`;
}

// ------------------------------------------------------------------ the loadout
export function openLoadout(app) {
  const { rules, D } = app;
  const st = { slot: null, said: null };
  return app.windows.open({
    id: 'loadout', title: 'Your spells', size: 'narrow', cls: 'fw-loadwin',
    render(body) {
      const char = app.char, L = effectiveLoadout(rules, D, char), place = app.town?.place() || null, why = loadoutPlaceRefusal(place);
      const choices = loadoutChoices(rules, D, char);
      const slot = s => `<button type="button" class="fw-lslot${st.slot === s ? ' fw-sel' : ''}" data-slot="${s}">${spellIcon(L[s], 48) || ''}<span><small>${SLOT_NAME[s]}</small><b>${esc(spellName(app, L[s]))}</b><em>${SLOT_HOW[s]}</em></span></button>`;
      const list = st.slot ? choices.map(id => {
        const d = describeSpell(rules, char, id);
        const on = L[st.slot] === id;
        return `<li class="fw-choice${on ? ' fw-on' : ''}"><div class="fw-choicehead">${spellIcon(id, 40) || ''}<div><b>${esc(spellName(app, id))}</b><small>${esc(plainTerms(d.kind || ''))}</small></div>
          ${on ? '<span class="fw-dim">On this button</span>' : `<button type="button" class="uk-btn fw-main" data-put="${esc(id)}" ${why ? 'disabled' : ''}>Put it here</button>`}</div>
          ${d.lines?.length ? `<p>${esc(plainTerms(d.lines[0]))}</p>` : ''}</li>`;
      }).join('') : '';
      body.innerHTML = `<div class="fw-loadout2">
        <p class="${why ? 'fw-why' : st.said ? 'fw-said' : 'fw-dim'}" role="status">${why ? esc(why) : st.said ? `✓ ${esc(st.said)}` : `${esc(classDef(rules, char.fw.cls).name)}: pick a button, then the spell for it. Trainers teach more spells.`}</p>
        <div class="fw-lslots">${SLOTS.map(slot).join('')}</div>
        ${st.slot ? `<h4 class="fw-h">${SLOT_NAME[st.slot]}: your ${fmt(choices.length)} spells</h4><ul class="fw-choices" data-list>${list}</ul>` : ''}</div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.slot) { st.slot = st.slot === b.dataset.slot ? null : b.dataset.slot; app.windows.find('loadout')?.render(); requestAnimationFrame(() => body.querySelector('[data-list]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); return; }
        if (b.dataset.put) {
          const r = setLoadoutSlot(rules, D, char, st.slot, b.dataset.put, app.town?.place() || null);
          if (!r.ok) { app.toast(r.why, 'bad', 2400); return; }
          app.classChanged(); app.cue('equip');
          // F2 (lead's F1 review: the toast covered the rows being chosen): said in the window's own top line, and the
          // button just set shows it; the list stays where it was
          st.said = `${spellName(app, b.dataset.put)} is on ${SLOT_NAME[st.slot]} now.`;
          const sc = body.closest('.uk-win-body') || body.parentElement, top = sc?.scrollTop || 0;
          app.windows.find('loadout')?.render();
          if (sc) sc.scrollTop = top;
          body.querySelector(`[data-slot="${st.slot}"]`)?.classList.add('fw-justset');
        }
      };
    },
  });
}

// ------------------------------------------------------------------ the bounty board
function bestItem(app, level, rarity, rng) {
  const order = ['normal', 'magic', 'rare', 'legendary', 'unique', 'set'];
  let best = null;
  for (let k = 0; k < 40; k++) {
    const r = rollShare(app.rules, 'humanoid', Math.max(1, level), rng, {});
    for (const it of r.items) {
      if (!it || it.type === 'trophy' || it.type === 'quest') continue;
      const ok = wearable(app.rules, app.char, it), rank = order.indexOf(it.rarity || 'normal');
      const score = rank + (ok ? 10 : 0);
      if (!best || score > best.score) best = { it, score };
      if (ok && rank >= order.indexOf(rarity)) return it;
    }
  }
  return best?.it || null;
}
export function openBoard(app, town) {
  const { rules, D } = app;
  return app.windows.open({
    id: 'board', title: `${town.name}: bounties`, size: 'narrow', cls: 'fw-boardwin',
    render(body) {
      const char = app.char, B = boardOf(char.fw, town.id), jobs = app.town.jobsOf(town);
      const xpFor = lv => xpToReach(rules, lv + 1) - xpToReach(rules, lv);
      // C5: how well the town knows you, and its errand (one at a time: bring what a townsperson asks for)
      const pts = repOf(char.fw, town.id), rk = rankOf(D, pts, town), e = app.errandOf?.(town);
      const ewhy = e ? errandRefusal(D, char.fw, e) : 'none';
      const repHtml = `<section class="fw-rep"><header>${icon('home', 22)}<div><b>${esc(town.name)}: ${esc(rk.name)}</b><small>${rk.next ? `${fmt(pts)} / ${fmt(rk.next)} to the next rank` : 'The town’s highest regard'}${rk.discount ? ` · ${Math.round(rk.discount * 100)} % off at its store` : ''}</small></div></header>
        <div class="fw-bar fw-repbar"><i style="width:${rk.next ? Math.round((pts - rk.at) / (rk.next - rk.at) * 100) : 100}%"></i></div>
        <p class="fw-dim">Bounties, errands, Town works and shopping here raise it. Friends of the town get greeted by name and pay less.</p></section>`;
      const errandHtml = e ? `<article class="fw-job fw-job-errand${ewhy ? '' : ' fw-done'}"><header>${icon(e.food ? 'paw' : 'bag', 26)}<div><h3>Town errand</h3><p>${esc(town.name)} · errand ${fmt(errandsDone(char.fw, town.id) + 1)}</p></div></header>
          <p>${esc(e.text)}</p><p class="fw-reward">${icon('coin', 18)} ${fmt(e.gold)} gold · XP · standing in ${esc(town.name)}</p>
          <p class="fw-prog${ewhy ? '' : ' fw-up'}">${esc(ewhy || 'You carry enough.')}</p>
          <footer class="fw-card-foot"><button type="button" class="uk-btn${ewhy ? '' : ' fw-main'}" data-errand ${ewhy ? 'disabled' : ''}>Hand it over</button></footer></article>` : '';
      body.innerHTML = `<div class="fw-board">${repHtml}${errandHtml}<p class="fw-dim">Three jobs. Take them, do them, come back here for the reward. When all three are handed in, new ones go up.</p>
        ${jobs.map(j => {
          const p = progress(j, B), rw = reward(D, j, xpFor);
          return `<article class="fw-job fw-job-${j.kind}${p.done ? ' fw-done' : ''}">
            <header>${icon(j.kind === 'elite' ? 'skull' : j.kind === 'camp' ? 'attack' : 'bag', 26)}<div><h3>${esc(j.title)}</h3><p>Level ${fmt(j.level)} · ${esc(D.bounties.kinds[j.kind].name)}</p></div></header>
            <p>${esc(j.text)}</p>
            <p class="fw-reward">${icon('coin', 18)} ${fmt(rw.gold)} gold · ${fmt(rw.xp)} XP · a ${esc(rw.rarity === 'rare' ? 'rare' : 'magic')} piece of gear</p>
            ${p.taken ? `<p class="fw-prog${p.done ? ' fw-up' : ''}">${esc(p.text)}</p>` : ''}
            <footer class="fw-card-foot">${p.handed ? '' : !p.taken ? `<button type="button" class="uk-btn fw-main" data-take="${esc(j.id)}">Take the job</button>` : p.done ? `<button type="button" class="uk-btn fw-main" data-hand="${esc(j.id)}">Hand it in</button>` : `<button type="button" class="uk-btn uk-ghost" data-drop="${esc(j.id)}">Give it up</button>`}</footer></article>`;
        }).join('')}</div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.errand != null) {
          const er = app.errandOf?.(town); if (!er) return;
          const r = doErrand(D, char.fw, char, town, er);
          if (!r.ok) { app.toast(r.why, 'bad', 2200); return; }
          app.play.giveXp(Math.round((xpToReach(rules, char.level + 1) - xpToReach(rules, char.level)) * er.xpLevels / 3));
          app.cue('pickup.rare'); app.toast(`Errand done: ${fmt(r.gold)} gold.`, 'good', 2600);
          app.repShow?.(town, r.rep);
          app.town.refreshMap(); app.save?.(); app.windows.find('board')?.render(); return;
        }
        const job = jobs.find(j => j.id === (b.dataset.take || b.dataset.hand || b.dataset.drop)); if (!job) return;
        if (b.dataset.take) { takeJob(B, job); app.toast(`Taken: ${job.title}.`, '', 2000); app.cue('ui.click'); }
        else if (b.dataset.drop) dropJob(B, job.id);
        else if (b.dataset.hand) {
          const rw = reward(D, job, xpFor), r = handIn(B, jobs, job.id);
          if (!r.ok) { app.toast(r.why, 'bad', 2000); return; }
          char.gold = (char.gold || 0) + rw.gold;
          const it = bestItem(app, job.level, rw.rarity, app.play.world.rng);
          if (it) (char.bag ||= []).push(it);
          app.play.giveXp(rw.xp);
          app.onBounty?.(job); app.repGain?.(town, 'bounty');
          app.cue('pickup.rare');
          app.toast(`Bounty paid: ${fmt(rw.gold)} gold, ${fmt(rw.xp)} XP${it ? ` and ${it.name}` : ''}.`, 'good', 4200);
          if (r.nextRound) app.toast('New jobs are up on the board.', '', 3000);
        }
        app.town.refreshMap(); app.save?.(); app.windows.find('board')?.render();
      };
    },
  });
}

// ------------------------------------------------------------------ the smith
export function openSmith(app, town) {
  const { rules } = app;
  return app.windows.open({
    id: 'smith', title: `${town.name}: the smith`, size: 'narrow', cls: 'fw-smithwin',
    render(body) {
      const char = app.char, bag = char.bag || [];
      const common = bag.filter(it => (it.rarity || 'normal') === 'normal');
      body.innerHTML = `<div class="fw-smith"><p class="fw-say">${esc(app.D.towns.smith.say)}</p>
        <button type="button" class="uk-btn fw-main fw-wide" data-forge>${icon('hammer', 18)} The forge: make weapons, armour and shields</button>
        <p class="fw-h">You carry ${fmt(bag.length)} piece${bag.length === 1 ? '' : 's'} <span class="fw-dim">${fmt(char.gold || 0)} gold</span></p>
        ${common.length ? `<button type="button" class="uk-btn fw-wide" data-common>Sell all ${fmt(common.length)} common piece${common.length === 1 ? '' : 's'} (${fmt(common.reduce((s, it) => s + sellPrice(rules, char, it), 0))} gold)</button>` : ''}
        <ul class="fw-sell">${bag.map(it => `<li class="fw-r-${rarityOf(it)}">${itemIcon(it, 44) || ''}<div><b>${esc(it.name)}</b><small>${esc(it.ilvl ? `item level ${fmt(it.ilvl)}` : '')}</small></div><button type="button" class="uk-btn" data-sell="${esc(it.id)}">${icon('coin', 16)} ${fmt(sellPrice(rules, char, it))}</button></li>`).join('') || '<li class="fw-dim">Your bag is empty.</li>'}</ul></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.forge != null) { app.windows.find('smith')?.close(); app.openStation?.('forge', town); return; }
        const sell = list => { let g = 0; for (const it of list) { g += sellPrice(rules, char, it); } char.bag = (char.bag || []).filter(x => !list.includes(x)); char.gold = (char.gold || 0) + g; app.cue('pickup.normal'); app.toast(`Sold for ${fmt(g)} gold.`, 'good', 1800); };
        if (b.dataset.common != null) sell(common);
        else if (b.dataset.sell) { const it = bag.find(x => x.id === b.dataset.sell); if (it) sell([it]); }
        app.save?.(); app.windows.find('smith')?.render();
      };
    },
  });
}

// ------------------------------------------------------------------ the stable (#361: a mount early, but earned)
export function openStable(app, town) {
  const S = app.D.travel.stable;
  return app.windows.open({
    id: 'stable', title: `${town.name}: the stable`, size: 'narrow', cls: 'fw-innwin fw-stablewin',
    render(body) {
      const char = app.char, t = travelState(char.fw), has = t.pets.some(p => p.id === 'pet-stable'), why = stableRefusal(app.D, char.fw, char);
      const call = app.controls.state.device === 'touch' ? 'the Mount button' : app.controls.state.device === 'pad' ? `${padName(app.controls.bindings.mount.pad[0])} on the controller` : `the ${keyName(app.controls.bindings.mount.keys[0])} key`;
      const speed = mountSpeed(app.D, char.fw, S.kind);
      body.innerHTML = `<div class="fw-inn"><p class="fw-say">${esc(S.say)}</p>
        <article class="fw-card"><header>${icon('ride', 40)}<div><h3>${esc(S.name)}</h3><p>Yours for good</p></div></header>
          <ul class="fw-rows"><li><span>Speed</span><b>${fmt(speed, { decimals: 1 })} times your running pace</b></li><li><span>Price</span><b>${fmt(S.gold)} gold</b></li><li><span>Needs</span><b>level ${fmt(S.level)}</b></li><li><span>You carry</span><b>${fmt(char.gold || 0)} gold</b></li></ul>
          ${has ? `<p>It is yours. Call it with ${esc(call)}, wherever you are.</p>` : `<footer class="fw-card-foot"><button type="button" class="uk-btn fw-main fw-wide" data-buy ${why ? 'disabled' : ''}>${icon('coin', 18)} Buy the horse</button>${why ? `<p class="fw-why">${esc(why)}</p>` : ''}</footer>`}</article></div>`;
      body.onclick = e => {
        if (!e.target.closest('[data-buy]')) return;
        const r = buyHorse(app.D, char.fw, char); if (!r.ok) { app.toast(r.why, 'bad', 2200); return; }
        app.cue('levelup'); app.toast(`The horse is yours. Call it with ${call}.`, 'good', 4600);
        app.play?.travel?.warmMount?.(); app.save?.();
        app.windows.find('stable')?.render();
      };
    },
  });
}

// ------------------------------------------------------------------ the inn
export function openInn(app, town) {
  return app.windows.open({
    id: 'inn', title: `${town.name}: the inn`, size: 'narrow', cls: 'fw-innwin',
    render(body) {
      const home = app.char.fw.home === town.id || (!app.char.fw.home && town.start);
      body.innerHTML = `<div class="fw-inn"><p class="fw-say">A warm fire, a hot meal and a bed.</p>
        <p>${home ? `You get back on your feet here when you fall.` : `You get back on your feet in ${esc(app.town.homeTown()?.name || 'Hearthstead')} now. Rest here to make this your home.`}</p>
        <button type="button" class="uk-btn fw-main fw-wide" data-rest>${icon('bed', 20)} Rest by the fire</button>
        ${outerKind(app.D, town) ? `<button type="button" class="uk-btn fw-wide" data-works>${icon('project', 18)} Town works: help ${esc(town.name)} grow</button>` : ''}
        <button type="button" class="uk-btn fw-wide" data-loadout>${icon('skill', 18)} Your spells</button></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.loadout != null) { openLoadout(app); return; }
        if (b.dataset.works != null) { app.windows.find('inn')?.close(); openTownWorks(app, town); return; }
        const P = app.play, h = P.hero;
        h.hp = h.maxHp; h.mp = h.maxMp; if (h.stamina != null) h.stamina = h.maxStamina ?? h.stamina;
        app.char.fw.home = town.id; app.homeName = town.name;
        app.toast(app.D.towns.inn.rest, 'good', 3200); app.cue('heal'); app.save?.();
        app.windows.find('inn')?.render();
      };
    },
  });
}

// ------------------------------------------------------------------ a waystone
export function openWaystone(app, stone) {
  return app.windows.open({
    id: 'waystone', title: stone.name, size: 'narrow', cls: 'fw-waywin',
    render(body) {
      const fw = app.char.fw, TS = app.town, start = app.play.start;
      const list = TS.stones.filter(s => fw.lit.includes(s.id) && s.id !== stone.id).sort((a, b) => distanceOf(a.x, a.z, start) - distanceOf(b.x, b.z, start));
      body.innerHTML = `<div class="fw-way"><p>${fw.lit.includes(stone.id) ? 'The stone is lit. Step to any other lit stone, or change your spells here.' : 'Touch the stone to light it.'}</p>
        <div class="fw-row2"><button type="button" class="uk-btn" data-loadout>${icon('skill', 18)} Your spells</button><button type="button" class="uk-btn" data-map>${icon('map', 18)} Map</button></div>
        <h4 class="fw-h">Travel <span class="fw-dim">${fmt(fw.lit.length)} of ${fmt(TS.stones.length)} lit</span></h4>
        <ul class="fw-travel">${app.base?.live ? `<li><div><b>${esc(app.base.live.name)}</b><small>Your base · ${fmt(Math.round(Math.hypot(app.base.live.x - stone.x, app.base.live.z - stone.z) / 100) / 10, { decimals: 1 })} km away</small></div><button type="button" class="uk-btn fw-main" data-gobase>Travel</button></li>` : ''}${list.map(s => `<li><div><b>${esc(s.name)}</b><small>${esc(ringAt(app.D, distanceOf(s.x, s.z, start)).name)} · ${fmt(Math.round(Math.hypot(s.x - stone.x, s.z - stone.z) / 100) / 10, { decimals: 1 })} km away</small></div><button type="button" class="uk-btn fw-main" data-go="${esc(s.id)}">Travel</button></li>`).join('') || '<li class="fw-dim">No other stone is lit yet. Every town has one; more stand out in the wilds (see the map).</li>'}</ul></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.loadout != null) openLoadout(app);
        else if (b.dataset.map != null) { app.windows.find('waystone')?.close(); app.act('map'); }
        else if (b.dataset.gobase != null) { if (app.base.travelBase()) app.windows.find('waystone')?.close(); }
        else if (b.dataset.go) { if (TS.travel(b.dataset.go)) app.windows.find('waystone')?.close(); }
      };
    },
  });
}

// ------------------------------------------------------------------ achievements
export function openAchievements(app) {
  const { D } = app;
  return app.windows.open({
    id: 'achievements', title: 'Achievements', size: 'narrow', cls: 'fw-achwin',
    render(body) {
      const ctx = { allTowns: app.town?.towns.length || 6 };
      const R = achievementRows(D, app.profile, ctx), got = R.filter(r => r.done).length;
      const groups = [...new Set(R.map(r => r.group))];
      const locked = Object.keys(D.unlocks.classes).map(c => ({ c, lock: classLock(D, app.profile, c) }));
      body.innerHTML = `<div class="fw-ach"><p class="fw-h">${fmt(got)} of ${fmt(R.length)} earned <span class="fw-dim">· kept on this device for every hero</span></p>
        ${locked.map(({ c, lock }) => `<article class="fw-lockcard${lock ? '' : ' fw-open'}">${icon(lock ? 'lock' : 'trophy', 30)}<div><h4>${esc(classDef(app.rules, c).name)}${lock ? ' is locked' : ' is open'}</h4><p>${lock ? `Opens with: ${lock.needs.map(n => `<b>${esc(n.name)}</b> (${esc(n.about.replace(/\.$/, ''))})`).join(' or ')}.` : 'You can train it at its trainer.'}</p>${lock?.hint ? `<p class="fw-dim">${esc(lock.hint)}</p>` : ''}</div></article>`).join('')}
        ${groups.map(g => `<h4 class="fw-h">${esc(D.achievements.groups[g])}</h4><ul class="fw-achlist">${R.filter(r => r.group === g).map(r => `<li class="${r.done ? 'fw-got' : ''}">${icon(r.done ? 'trophy' : 'lock', 26)}<div><b>${esc(r.name)}</b><span>${esc(r.about)}</span>${r.done ? `<small>Earned ${esc(new Date(r.at).toLocaleDateString())}</small>` : r.need ? `<div class="fw-achbar"><i style="width:${Math.round(r.have / r.need * 100)}%"></i></div><small>${fmt(r.have)} / ${fmt(r.need)}</small>` : ''}</div></li>`).join('')}</ul>`).join('')}</div>`;
    },
  });
}
