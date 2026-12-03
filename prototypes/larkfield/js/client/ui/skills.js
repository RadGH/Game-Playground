// Skills (PLAN §3.15, §2.13, §2.14): the Farm Level card on top (level, a bar with the number, the earliest day when the
// points are there but the day is not, "Next unlocks" with the exact list), then the seven skill rows — level, an XP bar
// with "620 / 700 XP", the small gain every level brings (from skills.json perLevel numbers), and the perk rows at
// levels 3, 6 and 9 (● chosen with its effect, ○ "choose at level 6"). A level with a choice waiting pulses gently and
// opens the perk pick: two cards side by side (stacked on a phone), each with the exact effect and its own Choose, then
// a confirm in the game's own dialog. Reads only the folded state (me.skills, me.perkWaiting, farmLevel) + data files.
//
//   farmLevelView(data, fl, clock) → { level, points, into, need, max, waitDay, opens: [words], nextLevel }
//   skillRows(data, me)            → [{ id, name, level, xp, into, need, max, gain, perks: [{ at, chosen, options, state }] }]
//   waitingPerks(data, me)         → [{ skill, level, options }] (the sim's list when sent, else worked out)
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc, ask } from './kit.js';
import { glyph, itemIcon } from './icons.js';
import { skillName, perkName, perkText, itemName, seasonName, plain, dateText } from './names.js';
import { registerWindow } from './index.js';
import { skillLevel, SKILLS } from '../../sim/skills.js';

export const PERK_LEVELS = [3, 6, 9];
const tvk = (t, k) => { const v = t?.[k]; return v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v.value : v; };
const SEASON_I = { spring: 0, summer: 1, autumn: 2, winter: 3 };

// what a Farm Level opens, in words (item ids go through names.js; these are the feature ids in farm-level.json)
const FEATURES = {
  field: 'the home field', bin: 'the shipping bin', start_tools: 'hoe, watering can, axe and scythe', forage_map: 'foraging spots on the map',
  stall: 'your market stall', sturdy_tools: 'Sturdy tool upgrades', sprinkler: 'the Sprinkler', pickup: 'the pickup', cottage: 'the Cottage',
  seed_bag: 'the Seed bag', grow_feed: 'Grow feed', soil_words: 'soil words on tiles', ring_sprinkler: 'the Ring sprinkler', jeep: 'the jeep',
  trailer: 'the trailer', hives: 'bee hives', coop: 'the coop', log_mushrooms: 'log mushrooms', garage_extension: 'the garage extension',
  tractor: 'the tractor', tiller: 'the tiller', seeder: 'the seeder', barn: 'the barn', soil_map: 'the soil map', waterer: 'the waterer',
  mower: 'the mower', log_grapple: 'the log grapple', stable: 'the stable', horse: 'a horse', sheep: 'sheep', master_tools: 'Master tool upgrades',
  harvester: 'the harvester', big_sprinkler: 'the Big sprinkler', rabbits: 'rabbits', pigs: 'pigs', prize_feed: 'Prize feed', quick_grow: 'Quick grow',
  porch_house: 'the farmhouse with porch', box_truck: 'the box truck', wide_tiller: 'the wide tiller', drip_line: 'the drip line',
  snow_plough: 'the snow plough', glasshouse_bay2: 'the second glasshouse bay', farm_sign: 'the farm sign', seed_preview: "a look at next year's seeds",
  chickens: 'chickens', ducks: 'ducks', cows: 'cows', goats: 'goats',
};
export function unlockWord(id, data) {
  if (FEATURES[id]) return FEATURES[id];
  if (data?.items?.[id]) return itemName(id);
  if (data?.crops?.[id]) return data.crops[id].name || itemName(id);
  return plain(id).toLowerCase();
}

// the small gain every level (skills.json perLevel → a sentence from the number; rule 3)
const GAIN = {
  qualityScore: n => `+${fmt(n)} crop quality score`,
  axeEnergy: n => `axe and maul energy −${fmt(pctOf(n))}%`,
  contentment: n => `+${fmt(n)} contentment a day for each animal you pet`,
  reelSpeed: n => `reel speed +${fmt(pctOf(n))}%`,
  glint: n => `forage glints show ${fmt(n)} m farther`,
  glintRange: n => `forage glints show ${fmt(n)} m farther`,
  dishEnergy: n => `dish energy +${fmt(pctOf(n))}%`,
  stallPrice: n => `market stall prices +${fmt(pctOf(n))}%`,
};
const pctOf = n => (Math.abs(n) < 1 ? Math.round(n * 1000) / 10 : n);
export function gainLine(row) {
  const parts = [];
  for (const [k, n] of Object.entries(row?.perLevel || {})) if (GAIN[k] && typeof n === 'number') parts.push(GAIN[k](n));
  return parts.length ? `Each level: ${parts.join(', ')}` : '';
}
const energyLine = row => { const at = Object.entries(row?.energyAt || {}).filter(([, n]) => n > 0); return at.length ? `+${fmt(at[0][1])} max energy at level ${at.map(([l]) => fmt(+l)).join(' and ')}` : ''; };

/** The Farm Level card's numbers: points into this level, the next level's need, the earliest day if it is waiting. */
// fl comes in two shapes: welcome.farm.farmLevel { level, points, next: points } and the sim's me.farmLevel (farm-level.js
// progress) { level, points, next: level | null, need: points | null, waiting, earliestDay: day of the year, opens: [ids] }
const yearDay = d => ({ year: Math.floor((d - 1) / 112) + 1, season: Object.keys(SEASON_I)[Math.floor(((d - 1) % 112) / 28)], day: ((d - 1) % 28) + 1 });
export function farmLevelView(data, fl = {}, clock = null) {
  const table = data?.['farm-level'] || {};
  const levels = Object.keys(table).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  const level = Math.max(1, fl.level | 0 || 1), points = Math.max(0, +fl.points || 0);
  const nextRow = table[String(level + 1)];
  const sim = 'need' in fl;
  const curve = tvk(data?.tuning, 'farm.levelPoints');
  const here = table[String(level)]?.points ?? (Array.isArray(curve) ? curve[level - 1] : null) ?? 0;
  const nextPts = sim ? fl.need : nextRow?.points ?? fl.next ?? null;
  const hasNext = sim ? fl.next != null && fl.need != null : !!nextRow || fl.next != null;
  const max = levels.length ? levels[levels.length - 1] : level;
  const out = { level, points, max: !hasNext && level >= max, nextLevel: hasNext ? level + 1 : null, into: points - here, need: nextPts != null ? nextPts - here : 0, nextPoints: nextPts, waitDay: null, opens: [] };
  if (sim && hasNext) {
    out.opens = (fl.opens || nextRow?.opens || []).map(id => unlockWord(id, data));
    if (fl.waiting && fl.earliestDay) out.waitDay = yearDay(fl.earliestDay);
  } else if (nextRow) {
    out.opens = (nextRow.opens || []).map(id => unlockWord(id, data));
    const e = fl.earliest || nextRow.earliest;
    if (e && points >= nextPts) {
      const cur = clock ? (clock.year - 1 || 0) * 112 + SEASON_I[clock.season] * 28 + clock.day : 0;
      const at = (e.year ? e.year - 1 : clock?.year ? clock.year - 1 : 0) * 112 + SEASON_I[e.season] * 28 + e.day;
      if (!clock || at > cur) out.waitDay = e;
    }
  }
  return out;
}

const chosenOf = (me, skill, at) => me?.skills?.[skill]?.perks?.[String(at)] || me?.perks?.[skill]?.[String(at)] || null;

/** The seven skill rows (SKILLS order), levels from the sim's own curve (js/sim/skills.js — one function, rule 64). */
export function skillRows(data, me = {}) {
  return SKILLS.map(id => {
    const row = data?.skills?.[id] || {};
    const xp = me?.skills?.[id]?.xp | 0;
    const lv = skillLevel(xp, data);
    const level = me?.skills?.[id]?.level || lv.level;
    const perks = PERK_LEVELS.map(at => {
      const options = row.perks?.[String(at)] || [];
      const chosen = chosenOf(me, id, at);
      return { at, options, chosen, state: chosen ? 'chosen' : level >= at && options.length ? 'waiting' : 'later' };
    });
    return { id, name: skillName(id), level, xp, into: lv.into, need: lv.need, max: level >= 10, gain: gainLine(row), energy: energyLine(row), trophy: row.trophy || null, perks };
  });
}

/** Perk choices waiting: the sim's list when it sends one, else every reached 3 / 6 / 9 with nothing chosen. */
export function waitingPerks(data, me = {}) {
  // the sim's offers: me.perkOffers [{ skill, level, options: [{ id, name, text }] }] (older: perkWaiting with ids)
  const sim = me?.perkOffers || me?.perkWaiting;
  if (Array.isArray(sim)) return sim.filter(p => p?.options?.length).map(p => ({ skill: p.skill, level: p.level, options: p.options.map(o => (typeof o === 'string' ? o : o.id)) }));
  const out = [];
  for (const r of skillRows(data, me)) for (const p of r.perks) if (p.state === 'waiting') out.push({ skill: r.id, level: p.at, options: p.options });
  return out;
}

function flCardHtml(ui) {
  const v = ui.state.v;
  const fl = farmLevelView(ui.data, v.farmLevel || v.farm?.farmLevel || {}, v.clock);
  const pct = fl.need > 0 ? Math.max(0, Math.min(100, Math.round((fl.into / fl.need) * 100))) : 100;
  return `<section class="lf-sk-fl" aria-label="Farm Level">
    <div class="lf-sk-fl-badge" aria-hidden="true"><b>${fmt(fl.level)}</b></div>
    <div class="lf-sk-fl-main"><h3 class="lf-sk-fl-h">Farm Level ${fmt(fl.level)}</h3>
      ${fl.max ? '<p class="lf-sk-fl-line"><b>The highest Farm Level</b></p>' : `<div class="lf-bar lf-sk-bar is-fl" role="progressbar" aria-valuemin="0" aria-valuemax="${fl.need}" aria-valuenow="${Math.min(fl.into, fl.need)}"><i style="width:${pct}%"></i></div>
      <p class="lf-sk-fl-line"><b>${fmt(fl.points)} / ${fmt(fl.nextPoints)} farm points</b>${fl.waitDay ? `<span class="lf-sk-wait">${glyph('clock', 16)} Farm Level ${fmt(fl.nextLevel)} arrives on ${esc(dateText(fl.waitDay))}</span>` : ''}</p>`}
      ${fl.opens.length ? `<p class="lf-sk-opens"><span>Next unlocks</span> ${fl.opens.map(o => `<em>${esc(o)}</em>`).join('')}</p>` : ''}
    </div></section>`;
}

function skillRowHtml(r) {
  const pct = r.need > 0 ? Math.max(0, Math.min(100, Math.round((r.into / r.need) * 100))) : 100;
  const waiting = r.perks.find(p => p.state === 'waiting');
  return `<li class="lf-sk-row${waiting ? ' is-waiting' : ''}" data-skill="${esc(r.id)}">
    <div class="lf-sk-top"><b class="lf-sk-name">${esc(r.name)}</b><span class="lf-sk-lv">Level ${fmt(r.level)}</span>
      ${r.max ? '<span class="lf-sk-xp">Highest level</span>' : `<div class="lf-bar lf-sk-bar" role="progressbar" aria-label="${esc(r.name)} XP" aria-valuemin="0" aria-valuemax="${r.need}" aria-valuenow="${Math.min(r.into, r.need)}"><i style="width:${pct}%"></i></div><span class="lf-sk-xp">${fmt(r.into)} / ${fmt(r.need)} XP</span>`}</div>
    ${r.gain || r.energy ? `<p class="lf-sk-gain">${esc([r.gain, r.energy].filter(Boolean).join(' · '))}</p>` : ''}
    <ul class="lf-sk-perks">${r.perks.map(p => `<li class="lf-sk-perk is-${p.state}">
      <span class="lf-sk-dot" aria-hidden="true"></span><span class="lf-sk-at">Level ${fmt(p.at)}</span>
      ${p.state === 'chosen' ? `<span class="lf-sk-ptext"><b>${esc(perkName(r.id, p.chosen))}</b>${perkText(r.id, p.chosen) ? ': ' + esc(perkText(r.id, p.chosen)) : ''}</span>`
        : p.state === 'waiting' ? `<button type="button" class="lf-b is-small is-main lf-sk-choose" data-pick-skill="${esc(r.id)}" data-pick-level="${p.at}">${glyph('star', 16)}<span>Choose a perk</span></button>`
        : `<span class="lf-sk-ptext lf-dim">${p.options.length ? esc(p.options.map(o => perkName(r.id, o)).join(' or ')) : 'A choice of two perks'}</span>`}</li>`).join('')}</ul>
    ${r.trophy ? `<p class="lf-sk-trophy">${itemIcon(r.trophy, 20)}<span>Level 10: a trophy for the farmhouse wall and the ${esc(itemName(r.trophy))}</span></p>` : ''}
  </li>`;
}

function openSkills(ui, opts = {}) {
  const w = openWin({
    id: 'skills', title: 'Skills', size: 'wide', cls: 'lf-sk', menu: () => ui.open('menu'),
    render(body) {
      const rows = skillRows(ui.data, ui.state.v.me || {});
      body.innerHTML = flCardHtml(ui) + `<ul class="lf-sk-list">${rows.map(skillRowHtml).join('')}</ul>`;
      body.querySelectorAll('[data-pick-skill]').forEach(b => { b.onclick = () => {
        const p = waitingPerks(ui.data, ui.state.v.me || {}).find(x => x.skill === b.dataset.pickSkill && x.level === +b.dataset.pickLevel)
          || { skill: b.dataset.pickSkill, level: +b.dataset.pickLevel, options: ui.data.skills?.[b.dataset.pickSkill]?.perks?.[b.dataset.pickLevel] || [] };
        openPerk(ui, p);
      }; });
    },
  });
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.me?.skills, ui.state.v.me?.perks, ui.state.v.me?.perkWaiting, ui.state.v.me?.perkOffers, ui.state.v.farmLevel, ui.state.v.farm?.farmLevel, ui.state.v.clock?.day]));
  if (opts.perk) { const p = waitingPerks(ui.data, ui.state.v.me || {}).find(x => x.skill === opts.perk) || waitingPerks(ui.data, ui.state.v.me || {})[0]; if (p) openPerk(ui, p); }
  return w;
}

/** The perk desk words: changeable at the library once its shelf project opened (§2.13), said plainly either way. */
export function perkChangeLine(ui) {
  const open = ui.state?.v?.stateLayer?.open || [];
  return open.includes('library_shelf') ? 'You can change this once a season at the library perk desk for 1,000 coins.' : 'This stays your choice. Later, the library perk desk lets you change it once a season for 1,000 coins.';
}

/** The perk pick (PLAN §3.15): two cards with the exact effect, each with its own Choose, then a confirm. */
export function openPerk(ui, perk) {
  return openWin({
    id: 'perk', title: `${skillName(perk.skill)} level ${fmt(perk.level)}`, sub: 'Choose one', size: 'narrow', cls: 'lf-perk',
    render(body, tab, w) {
      body.innerHTML = `<div class="lf-perk-cards">${perk.options.map((o, i) => `
        <article class="lf-perk-card"><h3>${esc(perkName(perk.skill, o))}</h3><p>${esc(perkText(perk.skill, o) || 'Its effect is written when the skill opens.')}</p>
        <button type="button" class="lf-b is-main" data-pick="${esc(o)}" ${i === 0 ? 'data-primary' : ''}>Choose ${esc(perkName(perk.skill, o))}</button></article>`).join('')}</div>`;
      body.querySelectorAll('[data-pick]').forEach(b => { b.onclick = async () => {
        const id = b.dataset.pick;
        if (await ask({ title: `Choose ${perkName(perk.skill, id)}?`, text: `${perkText(perk.skill, id)}\n\n${perkChangeLine(ui)}`, ok: 'Choose' })) {
          ui.send({ type: 'ui', op: 'perk', skill: perk.skill, perk: id, value: perk.level });
          w.close();
        }
      }; });
    },
  });
}

registerWindow('skills', openSkills);
registerWindow('perk', (ui, opts) => { const p = opts?.skill ? opts : waitingPerks(ui.data, ui.state.v.me || {})[0]; return p ? openPerk(ui, p) : openSkills(ui); });
