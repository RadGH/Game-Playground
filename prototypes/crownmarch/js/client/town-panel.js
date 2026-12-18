// Crownmarch — the town panel (R2): one window with the empire's numbers and its two hands on the town — rations and
// tax, and the work split (industry, commerce, science; the rest relax and the houses grow). Every number is worked out
// by the sim's own formulas (js/sim/empire.js — lessons rule 64: what the panel says is what the next tick does), with a
// bar to the next tick (rule 63). The age and the next one, with its price and what it opens.
//
//   const P = createTownPanel({ app, data, ages, windows })
//   P.open() · P.refresh() (the window redraws in place when the empire's numbers change)
import { fmt, pct } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { foodNeeded, happyStep, goldIncome, woodIncome, workforce, houseGrowth, happyBand, foodMade, HAPPY_BANDS } from '../sim/empire.js';

export function createTownPanel({ app, data, ages, windows, research = null }) {
  const K = data.kinds, TIERS = data.houses.tiers;
  let w = null, sig = '';

  /** What one tick will do with these numbers (the same functions the sim runs). */
  function preview(e, over = {}) {
    const x = { ...e, ...over, split: { ...e.split, ...(over.split || {}) } };
    const people = e.people, work = workforce(people, x.split);
    const happyNext = Math.max(0, Math.min(1000, x.happy + happyStep(x.rations, x.tax)));
    return {
      made: foodMade(e.farms, e.research?.lv?.grain || 0, e.profile), need: foodNeeded(people, x.rations), happy: happyStep(x.rations, x.tax),
      gold: goldIncome(people, x.tax, happyNext, work.commerce, e.profile), wood: woodIncome(work.industry, e.profile), work,
      grow: houseGrowth(x.happy, x.split.relax),
    };
  }
  const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v));
  const opensText = list => list.map(id => (id.startsWith('house:') ? TIERS[+id.slice(6)].name + 's' : K[id]?.plural || id)).join(', ');

  function render(body) {
    const e = app.empire;
    if (!e) { body.innerHTML = '<p class="cm-dim">Unpack your wagon and raise a town hall: the town begins there.</p>'; return; }
    const P = preview(e), age = ages.ages[e.age - 1], next = ages.ages[e.age];
    const tickIn = Math.max(0, e.nextEcon - (app.simTime || e.time));
    const cap = app.tuning.ageCap ?? 4;
    const ageBtn = !next ? '' : e.ageUp
      ? `<div class="cm-tp-prog"><span>Reaching the ${esc(next.name)}</span><i style="width:${Math.round(100 * Math.min(1, ((app.simTime || e.time) - e.ageUp.at) / (e.ageUp.done - e.ageUp.at)))}%"></i></div>`
      : e.age >= cap ? `<p class="cm-dim cm-tp-note">The ${esc(next.name)} opens in a later update.</p>`
      : `<button type="button" class="cm-btn cm-primary cm-tp-age" data-tp="age"${e.gold < next.gold || e.wood < next.wood || !e.started ? ' aria-disabled="true"' : ''}><b>Enter the ${esc(next.name)}</b><small>${fmt(next.gold)} gold · ${fmt(next.wood)} wood · ${fmt(ages.secs)} s at the town hall${next.opens.length ? ' · opens ' + esc(opensText(next.opens)) : ''}</small></button>
         ${!e.started ? '<p class="cm-tp-why">Build a town hall first.</p>' : e.gold < next.gold || e.wood < next.wood ? `<p class="cm-tp-why">Needs ${[next.gold > e.gold ? fmt(next.gold - e.gold) + ' more gold' : '', next.wood > e.wood ? fmt(next.wood - e.wood) + ' more wood' : ''].filter(Boolean).join(' and ')}.</p>` : ''}`;
    const step = (key, v, label, sub, min, max, by = 1) => `<div class="cm-tp-row">
        <div class="cm-tp-lab"><b>${esc(label)}</b><small>${sub}</small></div>
        <div class="cm-step"><button type="button" class="cm-btn cm-small" data-tp="${key}" data-by="${-by}"${v <= min ? ' aria-disabled="true"' : ''} aria-label="Less ${esc(label)}">−</button><output>${fmt(v)}${by === 5 ? '%' : ''}</output><button type="button" class="cm-btn cm-small" data-tp="${key}" data-by="${by}"${v >= max ? ' aria-disabled="true"' : ''} aria-label="More ${esc(label)}">+</button></div>
      </div>`;
    const net = P.made - P.need;
    body.innerHTML = `<div class="cm-tp">
      <section class="cm-tp-age-card">
        <div class="cm-tp-agehead"><span class="cm-tp-k">Age</span><b>${esc(age.name)}</b><span class="cm-tp-n">${fmt(e.age)} of ${fmt(ages.ages.length)}</span></div>
        ${ageBtn}
      </section>
      <section class="cm-tp-sec">
        <h3>Your people</h3>
        <div class="cm-tp-big"><div><b>${fmt(e.people)}</b><span>people</span></div><div><b>${fmt(e.houses)}</b><span>${e.houses === 1 ? 'house' : 'houses'}</span></div><div><b>${fmt(e.room)}</b><span>room</span></div></div>
        <div class="cm-tp-mood"><div class="cm-tp-moodbar" role="img" aria-label="Happiness ${fmt(e.happy)} of 1,000"><i style="width:${Math.round(e.happy / 10)}%"></i>${HAPPY_BANDS.slice(0, -1).map(([v]) => `<em style="left:${v / 10}%"></em>`).join('')}</div>
          <div class="cm-tp-moodtxt"><b>${esc(e.mood)}</b> <span>${fmt(e.happy)} of 1,000 · ${signed(P.happy)} a tick</span></div></div>
        <p class="cm-tp-line">Each house grows <b>${signed(Math.round(P.grow * 10) / 10)}</b> people a tick from happiness and rest, and 0.8 a second by itself.${e.happy < 200 ? ' <span class="cm-bad">Under 200 your soldiers go over to the Rebels.</span>' : ''}</p>
      </section>
      <section class="cm-tp-sec">
        <h3>Food <span class="cm-tp-stock">${fmt(e.food)} in store</span></h3>
        <p class="cm-tp-line">Farms <b class="cm-good">+${fmt(P.made)}</b> · eaten <b class="cm-bad">−${fmt(P.need)}</b> · in all <b class="${net < 0 ? 'cm-bad' : 'cm-good'}">${signed(net)}</b> a tick${e.starving ? ' · <span class="cm-bad">Your people are starving!</span>' : ''}</p>
        ${step('rations', e.rations, 'Rations', `Each person eats ${fmt(e.rations * e.rations / 100)} a tick; happiness ${signed(6 * e.rations)} a tick`, 0, 20)}
      </section>
      <section class="cm-tp-sec">
        <h3>Gold and wood <span class="cm-tp-stock">${fmt(e.gold)} gold · ${fmt(e.wood)} wood</span></h3>
        <p class="cm-tp-line">Next tick <b class="cm-good">+${fmt(P.gold)}</b> gold and <b class="cm-good">+${fmt(P.wood)}</b> wood (chopped wood comes in as it is carried home)</p>
        ${step('tax', e.tax, 'Tax', `Happiness ${signed(-10 * e.tax)} a tick`, 0, 20)}
      </section>
      <section class="cm-tp-sec">
        <h3>Work <span class="cm-tp-stock">${fmt(e.split.relax)}% rest</span></h3>
        ${step('industry', e.split.industry, 'Industry', `${fmt(P.work.industry)} people · +${fmt(Math.floor(P.work.industry / 5))} wood a tick`, 0, 100, 5)}
        ${step('commerce', e.split.commerce, 'Commerce', `${fmt(P.work.commerce)} people · more gold, more with happiness and tax`, 0, 100, 5)}
        ${step('science', e.split.science, 'Science', `${fmt(P.work.science)} people · ${e.lab == null ? 'nothing until you have a science lab' : P.work.science < 20 ? 'under 20: no research moves' : `${fmt(Math.floor(P.work.science / 20))} research points and ${fmt(Math.floor(P.work.science / 25))} gold every 2 s`}`, 0, 100, 5)}
        <p class="cm-tp-line cm-dim">The people resting make the houses grow: every 5% put to work slows each house by ${fmt(houseGrowth(0, 5) - houseGrowth(0, 0))} people a tick.</p>
      </section>
      ${powerSec(e)}
      ${marchSec(e)}
      ${research && e.profile ? `<section class="cm-tp-sec"><h3>Strength</h3><p class="cm-tp-line">${app.RU ? app.RU.strengthLine(e) : esc(e.profile)}</p></section>` : ''}
      <div class="cm-tp-tick" aria-label="Next tick"><span>Next tick</span><i style="width:${Math.round(100 * (1 - Math.min(1, tickIn / (app.tuning.econTick || 5))))}%"></i><b>${fmt(Math.ceil(tickIn))} s</b></div>
    </div>`;
  }

  /** R7: what is happening on the March — plague or a baby boom (and how long), the Black Obelisk, rebel camps, a town under
   *  attack, the cargo wagon; nothing when all is quiet. */
  function marchSec(e) {
    const h = e.happen, q = e.quests, lines = [];
    const mmss = s => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
    if (h?.plague) lines.push(h.plague.kind === 'plague' ? `<span class="cm-bad">Plague</span>: every house loses 2% of its people every 7.5 s — ${mmss(h.plague.left)} left` : `<span class="cm-good">A baby boom</span>: every house gains 3% every 7.5 s — ${mmss(h.plague.left)} left`);
    if (h?.obelisk) lines.push(`<span class="cm-bad">The Black Obelisk</span> stands: break it within ${mmss(h.obelisk.left)} or the Regent's Strength grows by 2`);
    if (h?.camps?.length) lines.push(`${fmt(h.camps.length)} rebel ${h.camps.length === 1 ? 'camp sends' : 'camps send'} war bands until burnt`);
    if (q?.camp) lines.push(`<span class="cm-bad">${esc(q.camp.name)} is under attack</span> — ${fmt(q.camp.kids)} of ${fmt(q.camp.of)} children alive`);
    if (q?.wagon) lines.push(`A cargo wagon: ${esc(q.wagon.fromName)} → ${esc(q.wagon.toName)}`);
    if (h?.deserters) lines.push(`<span class="cm-bad">${fmt(h.deserters)} of your former soldiers fight for the Rebels</span>`);
    if (!lines.length) return '';
    return `<section class="cm-tp-sec cm-tp-march"><h3>On the March</h3>${lines.map(l => `<p class="cm-tp-line">${l}</p>`).join('')}</section>`;
  }
  /** R5: power — what your plants make, what your buildings need, a bar, and what a cut stops. */
  function powerSec(e) {
    const P = e.power || { supply: 0, need: 0, off: false };
    const first = ages.ages.find(a => a.opens.some(id => data.kinds[id]?.supply));
    if (!P.supply && !P.need) return `<section class="cm-tp-sec cm-tp-power"><h3>Power <span class="cm-tp-stock">none needed yet</span></h3><p class="cm-tp-line cm-dim">Power plants come with the ${esc(first?.name || 'Steam Age')}. Buildings that need power stop while your plants make less than they need.</p></section>`;
    const share = P.supply > 0 ? Math.min(1, P.need / P.supply) : 1;
    return `<section class="cm-tp-sec cm-tp-power"><h3>Power <span class="cm-tp-stock${P.off ? ' cm-bad' : ''}">${P.off ? 'Power cut' : 'On'}</span></h3>
      <div class="cm-tp-pbar${P.off ? ' cm-off' : ''}" role="img" aria-label="Needs ${fmt(P.need)} of ${fmt(P.supply)} power"><i style="width:${Math.round(share * 100)}%"></i></div>
      <p class="cm-tp-line">Plants make <b>${fmt(P.supply)}</b> · buildings need <b>${fmt(P.need)}</b>${P.off ? ` · <span class="cm-bad">every powered building has stopped until you make ${fmt(P.need - P.supply)} more</span>` : P.need > P.supply * 0.8 ? ' · close to a cut: build a plant' : ''}</p></section>`;
  }

  async function act(t) {
    const e = app.empire; if (!e) return;
    const k = t.dataset.tp, by = +t.dataset.by || 0;
    if (t.getAttribute('aria-disabled') === 'true' && k !== 'age') return;
    let res;
    if (k === 'age') res = await app.units.cmd(app.seat, { t: 'age' });
    else if (k === 'rations' || k === 'tax') res = await app.units.cmd(app.seat, { t: 'econ', [k]: e[k] + by });
    else res = await app.units.cmd(app.seat, { t: 'econ', split: { ...e.split, [k]: e.split[k] + by } });
    if (res && !res.ok) app.toast(res.reason, 'bad');
    else if (k !== 'age') { // show it at once (the sim's numbers follow within half a second)
      if (k === 'rations' || k === 'tax') e[k] = Math.max(0, Math.min(20, e[k] + by));
      else { e.split[k] = Math.max(0, Math.min(100, e.split[k] + by)); const work = e.split.industry + e.split.commerce + e.split.science; if (work > 100) e.split[k] -= work - 100; e.split.relax = 100 - (e.split.industry + e.split.commerce + e.split.science); }
      w?.render();
    }
  }

  return {
    open() {
      w = windows.open({ id: 'town', title: 'Your town', size: 'wide', cls: 'cm-townwin', render(body) { render(body); body.onclick = ev => { const t = ev.target.closest('[data-tp]'); if (t) act(t); }; }, onClose: () => { w = null; } });
      sig = '';
      return w;
    },
    /** Redraw only when something it shows changed (lessons rule 12b). */
    refresh() {
      if (!w || !windows.find('town')) { w = null; return; }
      const e = app.empire; if (!e) return;
      const s = JSON.stringify([e.gold, e.wood, e.food, e.people, e.happy, e.rations, e.tax, e.split, e.age, e.ageUp, e.houses, e.room, e.started, Math.ceil(Math.max(0, e.nextEcon - (app.simTime || e.time))), e.power, e.profile, e.lab]);
      if (s !== sig) { sig = s; w.render(); }
    },
    get isOpen() { return !!w; },
    pct,
  };
}
