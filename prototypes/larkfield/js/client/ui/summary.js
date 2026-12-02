// End-of-day summary (PLAN §3.11). After bed (or passing out) the farm shows from above at night, then one scroller with
// a sticky Continue. Lines count up one by one (soft coin clinks — the lead's sound listens to ui 'clink'); a tap
// finishes the count; A / Space / Continue moves on. THE SAVE HAPPENS BEFORE THIS SHEET SHOWS (endOfDay), so quitting
// here is safe and there is never a save toast. "Choose a perk" shows only when a level was reached.
//
//   summaryPlan(summary) → { rows: [{ section, label, value?, text?, at }], total, duration }   pure, tested
//   endOfDay({ save, show }) → awaits save() and only then calls show() (tested: never the other way round)
import { fmt, sign } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, weatherIcon, itemIcon, hearts } from './icons.js';
import { itemName, personName, skillName, perkName, perkText, qualityWord, dateText, weatherWord, sureWord, bandName } from './names.js';
import { registerWindow } from './index.js';

export const STEP_MS = 320;          // between lines
export const COUNT_MS = 520;         // one number counting up

/** Pure: every line of the sheet in order, with when it starts counting (ms from the open). */
export function summaryPlan(s) {
  const rows = [];
  let at = 300;
  const push = (r, counts = true) => { rows.push({ ...r, at }); at += counts ? STEP_MS : 120; };
  for (const x of s.shipped || []) push({ section: 'shipped', item: x.item, q: x.q, label: `${itemName(x.item)}${x.q ? ` (${qualityWord(x.q)})` : ''} × ${fmt(x.n)}`, value: x.coins });
  if ((s.shipped || []).length) push({ section: 'shipped', label: 'Total', value: s.shippedTotal ?? (s.shipped || []).reduce((n, x) => n + x.coins, 0), total: true });
  if (s.market) push({ section: 'market', label: 'Market sales today', value: s.market, signed: true });
  for (const k of s.skills || []) push({ section: 'skills', skill: k.skill, label: skillName(k.skill), value: k.xp, signed: true, level: k.level, up: k.to > k.from });
  for (const p of s.people || []) push({ section: 'people', person: p.id, label: personName(p.id), hearts: p.hearts, value: p.delta, signed: true, note: p.note }, false);
  if (s.farmPoints) push({ section: 'farm', label: 'Farm points', value: s.farmPoints, signed: true });
  if (s.farmLevel) push({ section: 'farm', label: `Farm Level ${fmt(s.farmLevel)}`, text: 'reached' }, false);
  const t = s.tomorrow || {};
  if (t.weather) push({ section: 'tomorrow', weather: t.weather, label: weatherWord(t.weather.kind), text: `TV: ${sureWord(t.weather.sure)}` }, false);
  for (const r of t.ripen || []) push({ section: 'tomorrow', label: `${fmt(r.n)} ${itemName(r.crop)} ripen` }, false);
  for (const b of t.birthdays || []) push({ section: 'tomorrow', label: `${personName(b)}'s birthday` }, false);
  for (const e of t.events || []) push({ section: 'tomorrow', label: typeof e === 'string' ? e : e.text || '' }, false);
  for (const n of s.notes || []) push({ section: 'notes', label: typeof n === 'string' ? n : n.text || '' }, false);
  const total = (s.purse?.after ?? 0) - (s.purse?.before ?? 0);
  return { rows, total, duration: at + COUNT_MS };
}

/** The order that keeps quitting safe: the day is saved first, then the sheet is shown. */
export async function endOfDay({ save, show }) {
  await save();
  return show();
}

const SECTION = { shipped: 'Shipped', market: 'Market', skills: 'Skills', people: 'People', farm: 'Farm', tomorrow: 'Tomorrow', notes: 'Notes' };
const ease = k => 1 - (1 - k) ** 3;

function openSummary(ui, opts = {}) {
  const s = opts.summary || ui.state.v.summary;
  if (!s) return null;
  const plan = summaryPlan(s);
  let start = null, done = false;
  const valueText = (r, v) => (r.signed ? sign(Math.round(v), { decimals: 0 }) : fmt(Math.round(v))) + (r.section === 'shipped' || r.section === 'market' ? ' ◉' : r.section === 'skills' ? ' XP' : '');
  const w = openWin({
    id: 'summary', title: `${dateText(s.date)} is done`, size: 'narrow', cls: 'lf-sum', back: 'Continue',
    render(body) {
      let last = null, h = '';
      for (const [i, r] of plan.rows.entries()) {
        if (r.section !== last) { if (last) h += '</ul>'; h += `<h3 class="lf-h3">${esc(SECTION[r.section])}</h3><ul class="lf-sum-list">`; last = r.section; }
        const pic = r.item ? itemIcon(r.item, 22, ui.data) : r.weather ? weatherIcon(r.weather.kind, 22) : r.skill ? glyph('sprout', 20) : r.person ? glyph('people', 20) : '';
        h += `<li class="lf-sum-row${r.total ? ' is-total' : ''}${r.up ? ' is-up' : ''}" data-i="${i}">${pic}<span class="lf-sum-label">${esc(r.label)}${r.person ? ` ${hearts(r.hearts, 12)} <small>${esc(bandName(r.hearts))}${r.note ? `, ${esc(r.note === 'loved' ? 'loved your gift' : r.note)}` : ''}</small>` : ''}${r.up ? ` <small class="lf-good-t">level ${fmt(r.level)}</small>` : ''}</span>`
          + `<span class="lf-sum-dots"></span><b class="lf-sum-val" data-v="${i}">${r.value != null ? valueText(r, 0) : esc(r.text || '')}</b></li>`;
      }
      if (last) h += '</ul>';
      h += `<p class="lf-sum-purse">Coins: ${fmt(s.purse?.before)} → <b>${fmt(s.purse?.after)} ◉</b> <span class="${plan.total >= 0 ? 'lf-good-t' : 'lf-bad-t'}">(${sign(plan.total, { decimals: 0 })})</span></p>`;
      body.innerHTML = h;
    },
    foot(f, win) {
      const perk = (s.perks || [])[0];
      f.innerHTML = `${perk ? `<button type="button" class="lf-b" data-perk>${glyph('star', 18)}<span>Choose a perk (${esc(skillName(perk.skill))} ${fmt(perk.level)})</span></button>` : ''}<button type="button" class="lf-b is-main" data-continue data-primary>Continue</button>`;
      f.querySelector('[data-continue]').onclick = () => { if (!done) { finish(); return; } win.close(); };
      f.querySelector('[data-perk]')?.addEventListener('click', () => openPerk(ui, perk));
    },
    onClose() { ui.frames.delete(tick); ui.emit('summary-done', s); },
  });
  w.body.addEventListener('click', () => finish());
  w.padButton = b => (b === 'start' ? (finish(), true) : false);
  const keys = e => { if ((e.code === 'Space' || e.code === 'Enter') && w.open) { e.preventDefault(); if (!done) finish(); else w.close(); } };
  addEventListener('keydown', keys); const offKeys = () => removeEventListener('keydown', keys);
  w._offs = [...(w._offs || []), offKeys];
  let clinked = -1;
  function paint(t) {
    for (const [i, r] of plan.rows.entries()) {
      const k = Math.max(0, Math.min(1, (t - r.at) / COUNT_MS));
      const row = w.body.querySelector(`[data-i="${i}"]`); if (!row) continue;
      row.classList.toggle('is-shown', t >= r.at);
      if (r.value != null) w.body.querySelector(`[data-v="${i}"]`).textContent = valueText(r, r.value * ease(k));
      if (k > 0 && i > clinked && r.value != null) { clinked = i; ui.emit('clink', r); }
    }
  }
  function tick(now) { if (start == null) start = now; const t = now - start; paint(t); if (t >= plan.duration) { done = true; ui.frames.delete(tick); } }
  function finish() { done = true; ui.frames.delete(tick); paint(1e9); }
  if (ui.settings?.reduceMotion) finish(); else ui.frames.add(tick);
  return w;
}

/** The perk pick (PLAN §3.15): two cards with the exact effect, each with its own Choose, then a confirm. */
export function openPerk(ui, perk) {
  return openWin({
    id: 'perk', title: `${skillName(perk.skill)} level ${fmt(perk.level)}`, size: 'narrow', cls: 'lf-perk',
    render(body, tab, w) {
      body.innerHTML = `<div class="lf-perk-cards">${perk.options.map((o, i) => `
        <article class="lf-perk-card"><h3>${esc(perkName(perk.skill, o))}</h3><p>${esc(perkText(perk.skill, o))}</p>
        <button type="button" class="lf-b is-main" data-pick="${esc(o)}" ${i === 0 ? 'data-primary' : ''}>Choose ${esc(perkName(perk.skill, o))}</button></article>`).join('')}</div>`;
      body.querySelectorAll('[data-pick]').forEach(b => { b.onclick = async () => {
        const { ask } = await import('./kit.js');
        if (await ask({ title: `Choose ${perkName(perk.skill, b.dataset.pick)}?`, text: perkText(perk.skill, b.dataset.pick), ok: 'Choose' })) { ui.send({ type: 'ui', op: 'perk', skill: perk.skill, perk: b.dataset.pick }); w.close(); }
      }; });
    },
  });
}

registerWindow('summary', openSummary);
