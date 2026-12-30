// Far Wilds F5 — the windows for gathering, crafting, the home town, sets and spellcrafting. Phone first (lessons 10: a
// pick shows its whole card inline, never a hover); every number through shared/format.js.
//   openMaterials(app)             ☰ Materials: the five gathering skills (level, blows a node, bonus) and what you carry,
//                                  tier by tier; which draught sits on the belt
//   openStation(app, station, town)  a crafting station: tiers of material, the recipes by group with their costs, the
//                                  chosen recipe's card (item level, rarity chances, what it needs), Make it
//   openSteward(app, town)         Hearthstead's steward: claim the town, its tier, the next tier's projects (cost, what
//                                  you carry toward it, Fund, the build's stage and time), what each opens
//   openTownWorks(app, town)       C1: an outer town's works (at its innkeeper): its projects, the stations they opened
//   openTrader(app, town)          sell materials, buy the first two tiers (Hearthstead tier 4)
//   openChapel(app, town)          the blessing
//   openCollection(app)            ☰ Collection: every biome set by ring, its pieces found, its 2 / 4 piece bonuses
//   openSpellcraft(app, town)      shape a spell from parts (delivery, element, size, effect, flourish), its numbers, Make
//                                  it into a slot, put it on Skill tap or Skill hold, Show me
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemIcon } from '../../../oathwild/js/client/ui/icons.js';
import { describeItem, modLine } from '../../../oathwild/js/rules/describe.js';
import { plainTerms } from '../../../oathwild/js/rules/terms.js';
import { powerLine } from '../../../oathwild/js/rules/uniques.js';
import { canWear } from '../../../oathwild/js/rules/proficiency.js';
import { slotFor } from '../../../oathwild/js/game/gear.js';
import { KINDS, TIERS, matId, matOf, skillRows, gatherState, countOf } from '../rules/gather.js';
import { recipesAt, recipeOf, craftRefusal, craft, craftLevel, goldFor, rarityWeights, beltState, potionOf, potionId, craftState, tierBands, craftSkill, craftSkillRows, skillBonus } from '../rules/craft.js';
import { homeState, claim, projectsOf, projectRow, fund, fundRefusal, tierInfo, topTier, opened, bless, blessed, outerView } from '../rules/homestead.js';
import { collectionRows } from '../rules/sets.js';
import { choices, cleanRecipe, numbersOf, craftSpell, craftRefusal as spellRefusal, goldOf, craftedState, SLOT_IDS, autoName } from '../rules/spellcraft.js';
import { setLoadoutSlot, effectiveLoadout } from '../rules/trainers.js';
import { icon } from './icons.js';
import { rarityOf } from './drops.js';

const KIND_ICON = { wood: 'log', ore: 'ore', herb: 'herb', crystal: 'crystal', hide: 'hide' };
const RARITY_NAME = { normal: 'Plain', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', set: 'Set', unique: 'Unique' };
const pct = v => `${fmt(Math.round(v * 100))}%`;
const tierName = (app, t) => app.D.crafting.tierWords[t];
const ringName = (app, t) => app.D.bands.rings[t]?.name || '';
/** a material chip: its glyph, the count you have (/ the count needed), its name */
function chip(app, kind, tier, need = null, have = null) {
  const m = matOf(app.D, matId(kind, tier)), h = have ?? (gatherState(app.char.fw).mats[m.id] || 0);
  const short = need != null && h < need;
  return `<span class="fw-mat fw-mat-${kind}${short ? ' fw-short' : ''}">${icon(KIND_ICON[kind], 16)}<b>${need != null ? `${fmt(h)} / ${fmt(need)}` : fmt(h)}</b><small>${esc(need != null && need === 1 ? m.one : m.name)}</small></span>`;
}
const sample = new Map();
/** a plain item of a base (its name and picture for the recipe list), made once */
function sampleOf(app, base) {
  if (sample.has(base)) return sample.get(base);
  let it = null; try { it = app.rules.rpg.loot.generate(base, 'magic', 'medium', { rng: () => 0.5, ilvl: 1, level: 1 }); } catch { it = null; }
  const s = it ? { name: it.baseName?.replace(/^(Masterwork|Fine|Crude|Sturdy) /, '') || it.name, it } : { name: base.replace(/_/g, ' '), it: null };
  sample.set(base, s); return s;
}
function recipeTitle(app, r) {
  if (r.potion) return app.D.crafting.potions[r.potion].name;
  if (r.travel) return app.D.crafting.travel[r.travel].name;
  return sampleOf(app, r.base).name;
}
function recipePic(app, r, size = 40) {
  if (r.potion) return `<i class="fw-rpic fw-pot" style="--c:${app.D.crafting.potions[r.potion].colour}">${icon('flask', size * 0.6)}</i>`;
  if (r.travel) return `<i class="fw-rpic">${icon({ glider: 'glide', claws: 'climb', fins: 'swim', tack: 'ride' }[r.travel] || 'skill', size * 0.6)}</i>`;
  const s = sampleOf(app, r.base);
  return (s.it && itemIcon({ ...s.it, rarity: 'magic' }, size)) || `<i class="fw-rpic">${icon('hammer', size * 0.6)}</i>`;
}

// ------------------------------------------------------------------ materials and gathering skills
export function openMaterials(app) {
  return app.windows.open({
    id: 'materials', title: 'Materials and gathering', size: 'narrow', cls: 'fw-matwin',
    render(body) {
      const { D } = app, fw = app.char.fw, mats = gatherState(fw).mats, B = beltState(fw);
      const skills = skillRows(D, fw).map(s => `<li class="fw-gskill">${icon(s.icon, 24)}<div><b>${esc(s.name)} <span class="fw-lv">${fmt(s.level)}</span></b>
        <div class="fw-bar fw-sbar"><i style="width:${s.need ? Math.round(s.into / s.need * 100) : 100}%"></i></div>
        <small>${esc(s.verb)}: ${fmt(s.hits)} blow${s.hits === 1 ? '' : 's'} a node · +${fmt(s.bonus)}% a piece more${s.up ? ` · ${fmt(Math.round(s.up * 100))}% a piece of the next tier` : ''}</small></div></li>`).join('');
      const crafts = craftSkillRows(D, fw).map(s => `<li class="fw-gskill">${icon(D.crafting.stations[s.station].icon, 24)}<div><b>${esc(s.name)} <span class="fw-lv">${fmt(s.level)}</span></b>
        <div class="fw-bar fw-sbar"><i style="width:${s.need ? Math.round(s.into / s.need * 100) : 100}%"></i></div>
        <small>${esc(s.stationName)}: ${esc(skillWords(app, s.level, s.station))}</small></div></li>`).join('');
      const table = KINDS.map(k => {
        const cells = Array.from({ length: TIERS }, (_, t) => mats[matId(k, t)] ? chip(app, k, t) : '').filter(Boolean).join('');
        return `<li><h4>${icon(KIND_ICON[k], 18)} ${esc(D.gather.kinds[k].name)} <span class="fw-dim">${fmt(countOf(fw, k))}</span></h4><div class="fw-matrow">${cells || `<span class="fw-dim">None yet: ${esc(k === 'wood' ? 'Attack a tree.' : k === 'hide' ? 'Attack a beaten beast.' : 'Attack a node on the land.')}</span>`}</div></li>`;
      }).join('');
      const belt = ['healing', 'mana', 'swiftness'].map(k => { const n = Object.entries(B.potions).filter(([id]) => id.startsWith(k)).reduce((s, [, v]) => s + v, 0); return `<button type="button" aria-pressed="${B.pick === k}" data-pick="${k}">${icon('flask', 16)} ${esc(D.crafting.potions[k].name)} <b>${fmt(n)}</b></button>`; }).join('');
      body.innerHTML = `<div class="fw-mats">
        <section><h3 class="fw-h">Gathering</h3><ul class="fw-gskills">${skills}</ul></section>
        <section><h3 class="fw-h">Crafting</h3><ul class="fw-gskills">${crafts}</ul><p class="fw-dim">Each thing you make raises its station's skill: better chances of rare and legendary pieces, higher quality, a few item levels more.</p></section>
        <section><h3 class="fw-h">On your belt</h3><div class="fw-seg fw-beltpick">${belt}</div><p class="fw-dim">The flask by your frame drinks it (1 on the keyboard, up on a controller).</p></section>
        <section><h3 class="fw-h">You carry</h3><ul class="fw-matlist">${table}</ul></section></div>`;
      body.onclick = e => { const b = e.target.closest('[data-pick]'); if (!b) return; B.pick = b.dataset.pick; app.hud.beltChanged?.(); app.windows.find('materials')?.render(); };
    },
  });
}

// ------------------------------------------------------------------ a crafting station
/** #357: can this hero wear what a recipe makes? → { ok, why } or null (potions, travel gear) */
function wearOf(app, r) {
  if (!r?.base) return null;
  const s = sampleOf(app, r.base); if (!s.it) return null;
  try { const w = canWear(app.rules, app.char, s.it, { slot: slotFor(s.it, app.char) }); return { ok: !!w.ok, why: w.why || '' }; } catch { return null; }
}
const wearTag = w => (w ? `<span class="fw-wear${w.ok ? '' : ' fw-no'}">${icon(w.ok ? 'check' : 'lock', 13)} ${w.ok ? 'You can wear it' : 'Your class can’t wear it'}</span>` : '');

export function openStation(app, station, town) {
  const st = { group: null, recipe: null, tier: null, made: null };
  const S = app.D.crafting.stations[station];
  return app.windows.open({
    id: 'station', title: `${town?.name ? `${town.name}: ` : ''}${S.name}`, size: 'wide', cls: 'fw-stationwin',
    render(body) {
      const { rules, D } = app, char = app.char, fw = char.fw;
      const stations = app.homestead?.stations(town) || ['forge'];
      const groups = recipesAt(D, station);
      st.group ||= groups[0]?.group;
      const G = groups.find(g => g.group === st.group) || groups[0];
      // the tier: the best one you carry enough of for the picked recipe, else the best one you carry anything of
      const has = t => KINDS.some(k => (gatherState(fw).mats[matId(k, t)] || 0) > 0);
      if (st.tier == null) { st.tier = 0; for (let t = TIERS - 1; t >= 0; t--) if (has(t)) { st.tier = t; break; } }
      const tiers = Array.from({ length: TIERS }, (_, t) => `<button type="button" aria-pressed="${st.tier === t}" data-tier="${t}" class="${has(t) ? '' : 'fw-none'}"><b>${esc(tierName(app, t))}</b><small>${esc(ringName(app, t))}</small></button>`).join('');
      const wears = G.list.map(r => wearOf(app, r)), someNot = wears.some(w => w && !w.ok), only = someNot && !!app.store.get('farwilds.craftMine');
      const list = G.list.filter((r, i) => !only || !wears[i] || wears[i].ok).map(r => {
        const why = craftRefusal(rules, D, char, r.id, st.tier, stations);
        return `<button type="button" class="fw-recipe${st.recipe === r.id ? ' fw-sel' : ''}${why ? ' fw-cant' : ''}" data-recipe="${esc(r.id)}">${recipePic(app, r, 40)}<div><b>${esc(recipeTitle(app, r))}</b>${wearTag(wearOf(app, r))}<span class="fw-costs">${Object.entries(r.cost).map(([k, n]) => chip(app, k, st.tier, n)).join('')}</span></div></button>`;
      }).join('');
      let card = '<p class="fw-dim fw-bag-hint">Pick something to make.</p>';
      const r = st.recipe && recipeOf(D, st.recipe);
      if (r) {
        const why = craftRefusal(rules, D, char, r.id, st.tier, stations), gold = goldFor(D, st.tier);
        let what = '';
        if (r.base) {
          const sk0 = craftSkill(D, fw, station), lv = Math.min(tierBands(D, D.T)[st.tier][1], craftLevel(D, D.T, st.tier, char.level) + skillBonus(D, sk0.level).ilvl), w = rarityWeights(D, st.tier, sk0.level), tot = Object.values(w).reduce((s, v) => s + v, 0);
          const wr = wearOf(app, r), wearNote = wr ? `<p class="fw-wearnote${wr.ok ? '' : ' fw-no'}">${icon(wr.ok ? 'check' : 'lock', 15)} ${wr.ok ? 'Your class can wear it.' : 'Your class can’t wear this kind. You could still make it to sell.'}</p>` : '';
          what = `${wearNote}<ul class="fw-rows"><li><span>Item level</span><b>${fmt(lv)}</b></li><li><span>Rarity</span><b>${Object.entries(w).map(([k, v]) => `${RARITY_NAME[k]} ${pct(v / tot)}`).join(' · ')}</b></li></ul><p class="fw-dim">${esc(tierName(app, st.tier))} materials make item levels ${esc(levelBand(app, st.tier))}.</p>`;
        } else if (r.potion) {
          const p = potionOf(D, potionId(r.potion, st.tier));
          const fx = p.heals ? `Gives back ${pct(p.amount + p.perTier * p.tier)} of your ${p.heals === 'hp' ? 'health' : 'mana'} at once.` : `You move ${pct(p.speed + p.perTier * p.tier)} faster for ${fmt(p.seconds + p.secondsPerTier * p.tier)} seconds.`;
          what = `<p>${esc(fx)}</p><p class="fw-dim">Makes ${fmt(r.makes || 1)}. You carry ${fmt(beltState(fw).potions[p.id] || 0)} of the ${fmt(D.crafting.potions.max)} the belt holds.</p>`;
        } else if (r.travel) {
          const T = D.crafting.travel[r.travel], have = craftState(fw).travel[r.travel];
          what = `<p>${esc(T.about)} ${Object.entries(T.adds).map(([k, v]) => /Ward$/.test(k) ? `${esc(TRAVEL_WORD[k] || k)} ${pct(Math.min(0.85, v * (st.tier + 1)))}` : `${esc(TRAVEL_WORD[k] || k)} ${v > 0 ? '+' : ''}${fmt(v * (st.tier + 1), { decimals: 2 })}`).join(', ')}.</p><p class="fw-dim">${have != null ? `You have ${esc(tierName(app, have).toLowerCase())} ${esc(T.name.toLowerCase())} now.` : 'Kept for good: it works for every class.'}</p>`;
        }
        card = `<article class="fw-card fw-craftcard"><header>${recipePic(app, r, 52)}<div><h3>${esc(tierName(app, st.tier))} ${esc(recipeTitle(app, r).toLowerCase())}</h3><p>${esc(S.name)} · ${esc(ringName(app, st.tier))} materials</p></div></header>
          ${what}<div class="fw-costs fw-costs-big">${Object.entries(r.cost).map(([k, n]) => chip(app, k, st.tier, n)).join('')}<span class="fw-mat fw-gold${(char.gold || 0) < gold ? ' fw-short' : ''}">${icon('coin', 16)}<b>${fmt(gold)}</b><small>gold</small></span></div>
          <footer class="fw-card-foot"><button type="button" class="uk-btn fw-main" data-make ${why ? 'disabled' : ''}>${icon(S.icon, 18)} Make it</button>${why ? `<p class="fw-why">${esc(why)}</p>` : ''}</footer></article>`;
      }
      if (st.made) card = `${madeCard(app, st.made)}${card}`;
      body.innerHTML = `<div class="fw-station">
        <p class="fw-say">${esc(S.about)}</p>
        ${(() => { const k = craftSkill(D, fw, station); return `<p class="fw-skillline">${icon(S.icon, 16)} <b>${esc(k.name)} ${fmt(k.level)}</b> <span class="fw-dim">${esc(skillWords(app, k.level, station))}</span></p>`; })()}
        <section><h3 class="fw-h">Materials <span class="fw-dim">${fmt(char.gold || 0)} gold</span></h3><div class="fw-seg fw-tiers">${tiers}</div></section>
        ${groups.length > 1 ? `<div class="fw-seg fw-groups">${groups.map(g => `<button type="button" aria-pressed="${g.group === G.group}" data-group="${g.group}">${esc(g.name)}</button>`).join('')}</div>` : ''}
        ${someNot ? `<label class="fw-onlymine"><input type="checkbox" data-mine ${only ? 'checked' : ''}> Only what I can wear</label>` : ''}
        <div class="fw-craftgrid"><div class="fw-recipes">${list || '<p class="fw-dim">Nothing your class can wear in this group.</p>'}</div><section class="fw-pick" data-pick>${card}</section></div></div>`;
      body.onchange = e => { if (e.target.dataset.mine != null) { app.store.set('farwilds.craftMine', e.target.checked); app.windows.find('station')?.render(); } };
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.tier) { st.tier = Number(b.dataset.tier); st.made = null; }
        else if (b.dataset.group) { st.group = b.dataset.group; st.recipe = null; st.made = null; }
        else if (b.dataset.recipe) { st.recipe = b.dataset.recipe; st.made = null; requestAnimationFrame(() => body.querySelector('[data-pick]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }
        else if (b.dataset.make != null) {
          const res = craft(rules, D, D.T, char, st.recipe, st.tier, app.play.world.rng, stations);
          if (!res.ok) { app.toast(res.why, 'bad', 2600); return; }
          st.made = res; app.cue('equip'); app.onCrafted?.(res);
          if (res.skill?.up) app.toast(`${res.skill.name} ${res.skill.level}: better pieces from now on.`, 'good', 2600);
          if (res.travel) app.play?.travel?.refreshStats?.();
          app.save?.();
        } else if (b.dataset.bagopen != null) { app.windows.find('station')?.close(); app.bag.open(b.dataset.bagopen); return; }
        app.windows.find('station')?.render();
      };
    },
  });
}
const TRAVEL_WORD = { glideSink: 'Fall while gliding (m/s)', climbStamina: 'Climbing stamina (s)', swimSpeed: 'Swimming speed', breath: 'Breath (s)', rideSpeed: 'Riding speed', glareWard: 'Thirst builds slower by', heatWard: 'Heat builds slower by', gloomWard: 'Dread builds slower by' };
function levelBand(app, t) { const [lo, hi] = tierBands(app.D, app.D.T)[t]; return Number.isFinite(hi) ? `${fmt(lo)} to ${fmt(hi)}` : `${fmt(lo)} and up`; }
function madeCard(app, res) {
  if (res.item) {
    const it = res.item, d = describeItem(app.rules, app.char, it, {}), r = rarityOf(it);
    const rows = (d.rows || []).slice(0, 5).map(x => `<li><span>${esc(plainTerms(x.label))}</span><b>${esc(plainTerms(String(x.value)))}</b></li>`).join('');
    const lines = (d.lines || []).slice(0, 6).map(l => `<li>${esc(plainTerms(l))}</li>`).join('');
    return `<article class="fw-card fw-made fw-r-${r}"><header>${itemIcon(it, 52) || ''}<div><small class="fw-madetag">${icon('check', 14)} Made</small><h3>${esc(it.name)}</h3><p>${esc(RARITY_NAME[r] || r)} · item level ${fmt(it.ilvl)}</p></div></header>${rows ? `<ul class="fw-rows">${rows}</ul>` : ''}${lines ? `<ul class="fw-lines">${lines}</ul>` : ''}<footer class="fw-card-foot"><button type="button" class="uk-btn" data-bagopen="${esc(it.id)}">${icon('bag', 16)} See it in your bag</button></footer></article>`;
  }
  if (res.potion) return `<article class="fw-card fw-made"><header><i class="fw-rpic fw-pot" style="--c:${res.potion.colour}">${icon('flask', 30)}</i><div><small class="fw-madetag">${icon('check', 14)} Made</small><h3>${fmt(res.made)} × ${esc(res.potion.label)}</h3><p>On your belt.</p></div></header></article>`;
  if (res.travel) return `<article class="fw-card fw-made"><header><i class="fw-rpic">${icon('check', 30)}</i><div><small class="fw-madetag">Made</small><h3>${esc(res.travel.name)}</h3><p>${esc(res.travel.about)}</p></div></header></article>`;
  return '';
}

// ------------------------------------------------------------------ Hearthstead's steward
export function openSteward(app, town) {
  return app.windows.open({
    id: 'steward', title: `${town?.name || 'Hearthstead'}: the steward`, size: 'wide', cls: 'fw-stewardwin',
    render(body) {
      const { D } = app, char = app.char, fw = char.fw, h = homeState(fw), now = Date.now();
      const T = tierInfo(D, h.tier), top = topTier(D);
      const steps = D.homestead.tiers.map(t => `<li class="${t.tier <= h.tier ? 'fw-on' : ''}${t.tier === h.tier + 1 ? ' fw-next' : ''}"><b>${fmt(t.tier)}</b><span>${esc(t.name)}</span></li>`).join('');
      if (!h.claimed) {
        body.innerHTML = `<div class="fw-steward"><p class="fw-say">${esc(D.homestead.steward.say)}</p>
          <ol class="fw-tiersteps">${steps}</ol>
          <p>Make Hearthstead your home town: fund its projects with what you gather and it grows, tier by tier, with new workshops and people.</p>
          <button type="button" class="uk-btn fw-main fw-wide" data-claim>${icon('home', 18)} Make Hearthstead my home</button></div>`;
      } else {
        const list = h.tier >= top ? [] : projectsOf(D, h.tier + 1).map(p => {
          const r = projectRow(D, fw, p, now), why = r.done || r.building ? null : fundRefusal(D, fw, char, p.id);
          const costs = Object.entries(p.cost).map(([k, n]) => { const paid = r.paid[k] || 0, carry = countOf(fw, k, r.minTier); return `<span class="fw-mat fw-mat-${k}${paid >= n ? ' fw-paid' : carry + paid < n ? ' fw-short' : ''}">${icon(KIND_ICON[k], 16)}<b>${fmt(paid)} / ${fmt(n)}</b><small>${esc(D.gather.kinds[k].name.toLowerCase())}${r.minTier ? `, ${esc(tierName(app, r.minTier).toLowerCase())}+` : ''} · you carry ${fmt(carry)}</small></span>`; }).join('');
          const STAGES = ['Not started', 'Staked out', 'Foundation', 'Frame and scaffold', 'Walls', 'Finished'];
          const state = r.done ? `<p class="fw-ok">${icon('check', 16)} Finished</p>` : r.building ? `<div class="fw-build"><div class="fw-bar fw-sbar"><i style="width:${Math.round(r.stage / 5 * 100)}%"></i></div><small>${esc(STAGES[r.stage])} · ready in ${fmt(r.secondsLeft)} s</small></div>` : `<div class="fw-bar fw-sbar"><i style="width:${Math.round(r.share * 100)}%"></i></div>`;
          return `<li class="fw-project${r.done ? ' fw-done' : ''}"><header>${icon('project', 26)}<div><b>${esc(p.name)}</b><small>${esc(p.gives)}</small></div></header>
            ${r.done || r.building ? '' : `<div class="fw-costs">${costs}<span class="fw-mat fw-gold${r.gold > (char.gold || 0) ? ' fw-short' : ''}">${icon('coin', 16)}<b>${fmt(r.goldAll - r.gold)} / ${fmt(r.goldAll)}</b><small>gold</small></span></div>`}
            ${state}${r.done || r.building ? '' : `<button type="button" class="uk-btn${why ? '' : ' fw-main'}" data-fund="${esc(p.id)}" ${why ? 'disabled' : ''}>${icon('project', 16)} Give what I carry</button>${why ? `<p class="fw-why">${esc(why)}</p>` : ''}`}</li>`;
        }).join('');
        const O = opened(D, fw, now);
        body.innerHTML = `<div class="fw-steward"><p class="fw-say">${h.tier >= top ? 'Hearthstead is a town now, and it is yours.' : `Hearthstead is a ${esc(T.name.toLowerCase())}. Next: ${esc(tierInfo(D, h.tier + 1).name.toLowerCase())}.`}</p>
          <ol class="fw-tiersteps">${steps}</ol>
          ${list ? `<section><h3 class="fw-h">Projects for the ${esc(tierInfo(D, h.tier + 1).name.toLowerCase())} <span class="fw-dim">${fmt(char.gold || 0)} gold</span></h3><ul class="fw-projects">${list}</ul><p class="fw-dim">Materials of any tier count (the lowest you carry goes first). Paid in full, the builders take about a minute and a half.</p></section>` : ''}
          ${O.projects.length ? `<section><h3 class="fw-h">Built</h3><ul class="fw-built">${O.projects.map(id => { const p = D.homestead.projects.find(x => x.id === id); return `<li>${icon('check', 14)} <b>${esc(p.name)}</b> <span class="fw-dim">${esc(p.gives)}</span></li>`; }).join('')}</ul></section>` : ''}</div>`;
      }
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.claim != null) { const r = claim(fw); if (r.ok) { app.toast('Hearthstead is your home. Its first projects are staked out.', 'good', 3600); app.cue('levelup'); app.homestead?.refresh(); app.onClaimed?.(); app.save?.(); } }
        else if (b.dataset.fund) {
          const r = fund(D, fw, char, b.dataset.fund, Date.now());
          if (!r.ok) { app.toast(r.why, 'bad', 2600); return; }
          const parts = Object.entries(r.paid).map(([k, n]) => `${fmt(n)} ${D.gather.kinds[k].name.toLowerCase()}`);
          if (r.gold) parts.push(`${fmt(r.gold)} gold`);
          app.toast(r.started ? 'Paid in full: the builders start now.' : `You gave ${parts.join(', ')}.`, 'good', 2600);
          app.cue(r.started ? 'levelup' : 'pickup.normal'); app.homestead?.refresh(); app.onFunded?.(r); app.repGain?.(town, 'fund'); app.save?.();
        }
        app.windows.find('steward')?.render();
      };
      clearTimeout(app._stewardT); app._stewardT = setTimeout(() => { if (app.windows.find('steward')) app.windows.find('steward').render(); }, 2000);
    },
  });
}

/** C1: what a crafting skill level gives, in a few words. */
function skillWords(app, level, station) {
  const B = skillBonus(app.D, level);
  if (level <= 1) return 'Make things to get better at it.';
  if (station === 'alchemy') return B.brew ? `${fmt(B.brew)} more draught${B.brew === 1 ? '' : 's'} a brew` : 'A little better each level: more a brew from level 16.';
  return ['better odds of rare and legendary pieces', B.ilvl ? `+${fmt(B.ilvl)} item level${B.ilvl === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
}

// ------------------------------------------------------------------ C1: an outer town's works
export function openTownWorks(app, town) {
  return app.windows.open({
    id: 'works', title: `${town.name}: town works`, size: 'wide', cls: 'fw-stewardwin',
    render(body) {
      const { D } = app, char = app.char, fw = char.fw, now = Date.now();
      const v = outerView(D, fw, town);
      if (!v) { body.innerHTML = '<p class="fw-dim">This town has nothing to build.</p>'; return; }
      const h = v.ofw.homestead, D2 = v.D2, T = tierInfo(D2, h.tier);
      const steps = D2.homestead.tiers.filter(t => t.tier >= (town.tier || 1)).map(t => `<li class="${t.tier <= h.tier ? 'fw-on' : ''}${t.tier === h.tier + 1 ? ' fw-next' : ''}"><b>${fmt(t.tier)}</b><span>${esc(t.name)}</span></li>`).join('');
      const STAGES = ['Not started', 'Staked out', 'Foundation', 'Frame and scaffold', 'Walls', 'Finished'];
      const list = h.tier >= v.top ? '' : projectsOf(D2, h.tier + 1).map(p => {
        const r = projectRow(D2, v.ofw, p, now), why = r.done || r.building ? null : fundRefusal(D2, v.ofw, char, p.id);
        const costs = Object.entries(p.cost).map(([k, n]) => { const paid = r.paid[k] || 0, carry = countOf(fw, k, r.minTier); return `<span class="fw-mat fw-mat-${k}${paid >= n ? ' fw-paid' : carry + paid < n ? ' fw-short' : ''}">${icon(KIND_ICON[k], 16)}<b>${fmt(paid)} / ${fmt(n)}</b><small>${esc(D.gather.kinds[k].name.toLowerCase())}${r.minTier ? `, ${esc(tierName(app, r.minTier).toLowerCase())}+` : ''} · you carry ${fmt(carry)}</small></span>`; }).join('');
        const state = r.done ? `<p class="fw-ok">${icon('check', 16)} Finished</p>` : r.building ? `<div class="fw-build"><div class="fw-bar fw-sbar"><i style="width:${Math.round(r.stage / 5 * 100)}%"></i></div><small>${esc(STAGES[r.stage])} · ready in ${fmt(r.secondsLeft)} s</small></div>` : `<div class="fw-bar fw-sbar"><i style="width:${Math.round(r.share * 100)}%"></i></div>`;
        return `<li class="fw-project${r.done ? ' fw-done' : ''}"><header>${icon('project', 26)}<div><b>${esc(p.name)}</b><small>${esc(p.gives)}</small></div></header>
          ${r.done || r.building ? '' : `<div class="fw-costs">${costs}<span class="fw-mat fw-gold${r.gold > (char.gold || 0) ? ' fw-short' : ''}">${icon('coin', 16)}<b>${fmt(r.goldAll - r.gold)} / ${fmt(r.goldAll)}</b><small>gold</small></span></div>`}
          ${state}${r.done || r.building ? '' : `<button type="button" class="uk-btn${why ? '' : ' fw-main'}" data-fund="${esc(p.id)}" ${why ? 'disabled' : ''}>${icon('project', 16)} Give what I carry</button>${why ? `<p class="fw-why">${esc(why)}</p>` : ''}`}</li>`;
      }).join('');
      const st = (app.homestead?.stations(town) || ['forge']);
      body.innerHTML = `<div class="fw-steward"><p class="fw-say">${h.tier >= v.top ? `${esc(town.name)} has all it needs, thanks to you.` : `The innkeeper keeps the town's plans. ${esc(town.name)} is a ${esc(T.name.toLowerCase())}; help it grow and its workshops are yours to use.`}</p>
        <ol class="fw-tiersteps">${steps}</ol>
        ${list ? `<section><h3 class="fw-h">Projects <span class="fw-dim">${fmt(char.gold || 0)} gold</span></h3><ul class="fw-projects">${list}</ul><p class="fw-dim">Materials of any tier at or above the one shown count. Paid in full, the builders take about a minute.</p></section>` : ''}
        <section><h3 class="fw-h">Work here</h3><div class="fw-seg fw-groups">${st.map(k => `<button type="button" data-station="${k}">${icon(D.crafting.stations[k].icon, 16)} ${esc(D.crafting.stations[k].name)}</button>`).join('')}</div></section></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.station) { app.windows.find('works')?.close(); app.openStation?.(b.dataset.station, town); return; }
        if (b.dataset.fund) {
          const r = fund(D2, v.ofw, char, b.dataset.fund, Date.now());
          if (!r.ok) { app.toast(r.why, 'bad', 2600); return; }
          const parts = Object.entries(r.paid).map(([k, n]) => `${fmt(n)} ${D.gather.kinds[k].name.toLowerCase()}`);
          if (r.gold) parts.push(`${fmt(r.gold)} gold`);
          app.toast(r.started ? 'Paid in full: the builders start now.' : `You gave ${parts.join(', ')}.`, 'good', 2600);
          app.cue(r.started ? 'levelup' : 'pickup.normal'); app.homestead?.refreshOuter?.(); app.repGain?.(town, 'fund'); app.save?.();
        }
        app.windows.find('works')?.render();
      };
      clearTimeout(app._worksT); app._worksT = setTimeout(() => { if (app.windows.find('works')) app.windows.find('works').render(); }, 2000);
    },
  });
}

// ------------------------------------------------------------------ the trader
export function openTrader(app, town) {
  return app.windows.open({
    id: 'trader', title: `${town?.name || 'Hearthstead'}: the trader`, size: 'narrow', cls: 'fw-traderwin',
    render(body) {
      const { D } = app, fw = app.char.fw, TR = D.homestead.trader, mats = gatherState(fw).mats;
      const sell = Object.entries(mats).filter(([, n]) => n > 0).map(([id, n]) => { const m = matOf(D, id); const price = TR.buy * (m.tier + 1); return `<li>${chip(app, m.kind, m.tier)}<button type="button" class="uk-btn" data-sell="${id}">${icon('coin', 14)} ${fmt(price)} each</button><button type="button" class="uk-btn" data-sellall="${id}">All ${fmt(n * price)}</button></li>`; }).join('');
      const buy = TR.sells.flatMap(t => KINDS.map(k => { const price = TR.sell * (t + 1) * (t + 1); return `<li>${chip(app, k, t)}<button type="button" class="uk-btn" data-buy="${matId(k, t)}" ${(app.char.gold || 0) < price ? 'disabled' : ''}>Buy one ${icon('coin', 14)} ${fmt(price)}</button></li>`; })).join('');
      body.innerHTML = `<div class="fw-trader"><p class="fw-say">Materials bought and sold. Far ones fetch more.</p>
        <section><h3 class="fw-h">Sell <span class="fw-dim">${fmt(app.char.gold || 0)} gold</span></h3><ul class="fw-sell fw-matsell">${sell || '<li class="fw-dim">You carry no materials.</li>'}</ul></section>
        <section><h3 class="fw-h">Buy</h3><ul class="fw-sell fw-matsell">${buy}</ul></section></div>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        const id = b.dataset.sell || b.dataset.sellall || b.dataset.buy, m = matOf(D, id); if (!m) return;
        if (b.dataset.buy) { const price = TR.sell * (m.tier + 1) * (m.tier + 1); if ((app.char.gold || 0) < price) return; app.char.gold -= price; mats[id] = (mats[id] || 0) + 1; }
        else { const n = b.dataset.sellall ? mats[id] : 1; app.char.gold = (app.char.gold || 0) + n * TR.buy * (m.tier + 1); mats[id] -= n; if (mats[id] <= 0) delete mats[id]; }
        app.cue('pickup.normal'); app.save?.(); app.windows.find('trader')?.render();
      };
    },
  });
}

// ------------------------------------------------------------------ the chapel
export function openChapel(app, town) {
  return app.windows.open({
    id: 'chapel', title: `${town?.name || 'Hearthstead'}: the chapel`, size: 'narrow', cls: 'fw-chapelwin',
    render(body) {
      const { D } = app, fw = app.char.fw, now = Date.now(), on = blessed(D, fw, now), left = Math.max(0, Math.round((homeState(fw).blessUntil - now) / 60000));
      body.innerHTML = `<div class="fw-chapel"><p class="fw-say">Go out with a blessing, and come home again.</p>
        <p>${on ? `You are blessed: +${pct(on)} experience for ${fmt(left)} more minute${left === 1 ? '' : 's'}.` : `A blessing gives +${pct(D.homestead.blessing.xp)} experience for ${fmt(D.homestead.blessing.seconds / 60)} minutes.`}</p>
        <button type="button" class="uk-btn fw-main fw-wide" data-bless>${icon('bless', 18)} ${on ? 'Bless me again' : 'Bless me'}</button></div>`;
      body.onclick = e => { if (!e.target.closest('[data-bless]')) return; bless(D, fw, Date.now()); app.toast('Blessed: more experience for half an hour.', 'good', 2600); app.cue('heal'); app.save?.(); app.windows.find('chapel')?.render(); };
    },
  });
}

// ------------------------------------------------------------------ the collection of biome sets
export function openCollection(app) {
  const st = { ring: null };
  return app.windows.open({
    id: 'collection', title: 'Collection: sets of the lands', size: 'wide', cls: 'fw-collwin',
    render(body) {
      const { rules, D } = app, rows = collectionRows(rules, D, app.char.fw, app.char);
      st.ring ||= rows[0].ring;
      const R = rows.find(r => r.ring === st.ring) || rows[0];
      const total = rows.reduce((s, r) => s + r.sets.reduce((a, x) => a + x.found, 0), 0), all = rows.reduce((s, r) => s + r.sets.reduce((a, x) => a + x.pieces.length, 0), 0);
      const bonus = b => [...Object.entries(b.mods).map(([k, v]) => modLine(rules, k, v)), b.power ? powerLine(rules, b.power) : null].filter(Boolean).map(t => esc(plainTerms(t))).join('; ');
      const sets = R.sets.map(s => `<article class="fw-setcard${s.worn >= 2 ? ' fw-on' : ''}"><header>${icon('set', 26)}<div><h3>${esc(s.name)}</h3><p class="fw-dim">${esc(s.about)}</p></div><span class="fw-setn">${fmt(s.found)} / ${fmt(s.pieces.length)} found${s.worn ? ` · ${fmt(s.worn)} worn` : ''}</span></header>
        <ul class="fw-setpieces">${s.pieces.map(p => { const smp = sampleOf(app, p.base); return `<li class="${p.found ? 'fw-found' : ''}">${(smp.it && itemIcon({ ...smp.it, rarity: p.found ? 'set' : 'normal' }, 44)) || ''}<b>${esc(p.found ? p.name : '?')}</b><small>${esc(smp.name)}</small></li>`; }).join('')}</ul>
        <ul class="fw-setbonus">${s.bonuses.map(b => `<li class="${b.on ? 'fw-on' : ''}"><b>${fmt(b.pieces)} pieces</b> ${bonus(b)}</li>`).join('')}</ul></article>`).join('');
      body.innerHTML = `<div class="fw-coll"><p class="fw-dim">${fmt(total)} of ${fmt(all)} pieces found. Each land has two sets of its own; elites, bosses, dragons and dungeon chests drop them more often.</p>
        <div class="fw-seg">${rows.map(r => `<button type="button" aria-pressed="${r.ring === R.ring}" data-ring="${r.ring}">${esc(r.name)} <small>${fmt(r.sets.reduce((a, x) => a + x.found, 0))}</small></button>`).join('')}</div>
        <div class="fw-sets">${sets}</div></div>`;
      body.onclick = e => { const b = e.target.closest('[data-ring]'); if (!b) return; st.ring = b.dataset.ring; app.windows.find('collection')?.render(); };
    },
  });
}

// ------------------------------------------------------------------ spellcrafting
export function openSpellcraft(app, town) {
  const { D } = app;
  const list = craftedState(app.char.fw).list;
  const st = { slot: Math.max(0, list.findIndex(r => !r)), recipe: cleanRecipe(D, list[0] || null), named: false };
  if (st.slot < 0 || st.slot >= D.spellcraft.slots) st.slot = 0;
  if (list[st.slot]) st.recipe = cleanRecipe(D, list[st.slot]);
  return app.windows.open({
    id: 'spellcraft', title: 'Shape a spell', size: 'wide', cls: 'fw-spellwin',
    render(body) {
      const { rules } = app, char = app.char, tower = !!app.homestead?.towerOpen?.();
      const C = choices(D, { tower }), r = st.recipe = cleanRecipe(D, st.recipe), N = numbersOf(rules, D, r, char);
      const why = spellRefusal(rules, D, char, { ...r, tower }, { place: app.town?.place?.() });
      const L = effectiveLoadout(rules, D, char), ids = SLOT_IDS(D);
      const slots = ids.map((id, k) => { const x = list[k]; const on = L.tap === id ? 'Skill tap' : L.hold === id ? 'Skill hold' : ''; return `<button type="button" class="fw-sslot${st.slot === k ? ' fw-sel' : ''}" data-slot="${k}">${icon('spark', 22)}<div><b>${esc(x ? (x.name || autoName(D, x)) : 'Empty')}</b><small>${esc(x ? `${D.spellcraft.deliveries[x.delivery].name} · ${D.spellcraft.elements[x.element].name}${on ? ` · on ${on}` : ''}` : `Slot ${k + 1}`)}</small></div></button>`; }).join('');
      const del = D.spellcraft.deliveries[r.delivery];
      const seg = (key, items, cur, extra = () => '') => `<div class="fw-seg fw-parts">${items.map(i => `<button type="button" aria-pressed="${String(cur) === String(i.id)}" data-${key}="${i.id}" ${extra(i)}>${esc(i.name)}</button>`).join('')}</div>`;
      const sizes = Object.entries(D.spellcraft.sizes).filter(([id]) => (del.sizes || Object.keys(D.spellcraft.sizes)).includes(id)).map(([id, s]) => ({ id, name: s.name, locked: s.tower && !tower }));
      const effect = D.spellcraft.effects[r.effect];
      body.innerHTML = `<div class="fw-spellcraft">
        <section><h3 class="fw-h">Your shaped spells <span class="fw-dim">${fmt(char.gold || 0)} gold</span></h3><div class="fw-sslots">${slots}</div></section>
        <div class="fw-scgrid"><div class="fw-scparts">
          <h4>How it gets there</h4>${seg('delivery', C.deliveries, r.delivery)}<p class="fw-dim">${esc(del.about)}</p>
          <h4>Element</h4>${seg('element', C.elements, r.element)}
          <h4>Size</h4><div class="fw-seg fw-parts">${sizes.map(s => `<button type="button" aria-pressed="${r.size === s.id}" data-size="${s.id}" ${s.locked ? 'disabled' : ''}>${s.locked ? icon('lock', 14) : ''}${esc(s.name)}</button>`).join('')}</div>${C.sizes.some(s => s.tower) && !tower ? '<p class="fw-dim">Large and huge need the mage tower in Hearthstead.</p>' : ''}
          <h4>Where it lands</h4>${seg('effect', C.effects, r.effect)}<p class="fw-dim">${esc(effect.about)}</p>
          <h4>Flourish</h4>${seg('flourish', C.flourishes, r.flourish)}
          <label class="fw-field"><span>Name</span><input type="text" maxlength="22" value="${esc(r.name || '')}" placeholder="${esc(autoName(D, r))}" data-f="sname" autocomplete="off"></label>
        </div>
        <article class="fw-card fw-spellcard" data-pick><header><i class="fw-rpic fw-el-${r.element}">${icon('spark', 30)}</i><div><h3>${esc(N.name)}</h3><p>${esc(del.name)} · ${esc(D.spellcraft.elements[r.element].name)} · ${esc(D.spellcraft.sizes[r.size].name)} · ${esc(effect.name)}</p></div></header>
          <ul class="fw-rows"><li><span>Damage</span><b>${pct(N.mult)} of your spell power</b></li><li><span>Mana</span><b>${fmt(N.mp)}</b></li><li><span>Cast time</span><b>${N.row.cast ? `${fmt(N.row.cast, { decimals: 2 })} s` : 'at once'}</b></li>${N.cooldown > 1 ? `<li><span>Wait</span><b>${fmt(N.cooldown, { decimals: 1 })} s</b></li>` : ''}${N.size ? `<li><span>Size</span><b>${fmt(N.size, { decimals: 1 })} m</b></li>` : ''}${N.range ? `<li><span>Reach</span><b>${fmt(N.range)} m</b></li>` : ''}<li><span>Grows with</span><b>your level, in every class</b></li></ul>
          <p class="fw-dim">Drawn by the Spell Kit from these parts: ${esc(del.name.toLowerCase())}, ${esc(D.spellcraft.elements[r.element].name.toLowerCase())}, ${esc(D.spellcraft.sizes[r.size].name.toLowerCase())}, ${esc(effect.name.toLowerCase())}, ${esc(D.spellcraft.flourishes[r.flourish].toLowerCase())} flourish.</p>
          <footer class="fw-card-foot">
            <button type="button" class="uk-btn fw-main" data-make ${why ? 'disabled' : ''}>${icon('spark', 18)} Shape it into slot ${st.slot + 1} (${fmt(goldOf(D, char))} gold)</button>
            ${list[st.slot] ? `<div class="fw-row2"><button type="button" class="uk-btn" data-put="tap">Put on Skill tap</button><button type="button" class="uk-btn" data-put="hold">Put on Skill hold</button></div><button type="button" class="uk-btn uk-ghost" data-show>Show me</button>` : ''}
            ${why ? `<p class="fw-why">${esc(why)}</p>` : ''}</footer></article></div></div>`;
      body.oninput = e => { if (e.target.dataset.f === 'sname') { st.recipe.name = e.target.value; } };
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        const d = b.dataset;
        if (d.slot) { st.slot = Number(d.slot); if (list[st.slot]) st.recipe = cleanRecipe(D, list[st.slot]); }
        else if (d.delivery) st.recipe.delivery = d.delivery;
        else if (d.element) st.recipe.element = d.element;
        else if (d.size) st.recipe.size = d.size;
        else if (d.effect) st.recipe.effect = d.effect;
        else if (d.flourish != null) st.recipe.flourish = Number(d.flourish);
        else if (d.make != null) {
          const res = craftSpell(rules, D, char, st.slot, st.recipe, { tower, place: app.town?.place?.() || 'town' });
          if (!res.ok) { app.toast(res.why, 'bad', 2600); return; }
          app.onSpellShaped?.(res); app.cue('levelup');
          app.toast(`${res.numbers.name} is shaped. Put it on Skill tap or Skill hold.`, 'good', 3000);
          app.save?.();
        } else if (d.put) {
          const id = ids[st.slot], r2 = setLoadoutSlot(rules, D, char, d.put, id, app.town?.place?.() || 'town');
          if (!r2.ok) { app.toast(r2.why, 'bad', 2600); return; }
          app.play?.classChanged(); app.toast(`${list[st.slot].name || autoName(D, list[st.slot])} is on Skill ${d.put}.`, 'good', 2400); app.save?.();
        } else if (d.show != null) { app.windows.closeAll?.(); app.showSpell?.(ids[st.slot]); return; }
        app.windows.find('spellcraft')?.render();
      };
    },
  });
}
