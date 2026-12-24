// Deepmark — the character sheet (round D3, D2's leftover): the hero's portrait and level, the six attributes with
// where every point comes from (green when raised, red when lowered — lessons rule 5) and the points to spend BY HAND
// (round D3: no longer spent automatically), then every number Oathwild's sheet works out (js/rules/sheet.js sheetOf,
// imported, one printer: each stat with its unit) — body, defence and resistances, attack, magic — and Deepmark's rank
// layer: skill points, every learned skill's rank (points + gear) and every +skills line the worn gear carries.
//   const S = createSheet(app, ui)   S.open()
import { fmt, sign, range } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { registerTip } from '../../../../shared/tooltip.js';
import { sheetOf } from '../../../oathwild/js/rules/sheet.js';
import { ATTRS, attrPointsLeft, spendAttrPoint } from '../../../oathwild/js/rules/attributes.js';
import { refreshPlayer } from '../../../oathwild/js/rules/combat.js';
import { xpToReach } from '../../../oathwild/js/rules/levels.js';
import { classDef } from '../../../oathwild/js/rules/classes.js';
import { treesOf, treeRows, skillName, hardRank, plusRanks, effectiveRank, pointsLeft, pointsSpent, plusLines } from '../rules/ranks.js';
import { paint } from './portraits.js';
import { sheetRecord } from './deeprecord.js';

const SCHOOL = { fire: 'Fire', ice: 'Frost', lightning: 'Lightning', arcane: 'Arcane', shadow: 'Shadow', holy: 'Holy', nature: 'Nature', poison: 'Poison', physical: 'Physical' };
const pc = (v, d = 1) => `${fmt(v, { decimals: d })}%`;

export function createSheet(app, ui) {
  const W = app.windows, rules = app.rules, D = app.D, AD = rules.data.attributes;
  const P = () => app.play;
  /** What one point of each attribute gives right now, in plain words with numbers (the tooltip on its row). */
  function attrSays(k) {
    const per = AD.perPoint[k] || {}, out = [];
    if (per.heavyShare) out.push(`+${pc(per.heavyShare * 100)} damage with heavy weapons`);
    if (per.lightShare) out.push(`+${pc(per.lightShare * 100)} damage with light weapons`);
    if (per.rangedShare) out.push(`+${pc(per.rangedShare * 100)} damage with bows`);
    if (per.critChance) out.push(`+${pc(per.critChance)} critical chance`);
    if (per.dodge) out.push(`+${pc(per.dodge)} dodge`);
    if (per.hpFlat) out.push(`+${fmt(per.hpFlat)} health, +${fmt(per.hpPerLevel)} more a level`);
    if (per.spellShare) out.push(`+${pc(per.spellShare * 100)} spell power`);
    if (per.healShare) out.push(`+${pc(per.healShare * 100)} healing`);
    if (per.mp) out.push(`+${fmt(per.mp)} mana`);
    if (per.mpRegen) out.push(`+${fmt(per.mpRegen, { decimals: 2 })} mana a second`);
    if (per.magicResist) out.push(`+${fmt(per.magicResist, { decimals: 1 })} magic resistance`);
    if (per.petShare) out.push(`+${pc(per.petShare * 100)} companion damage`);
    if (per.stamina) out.push(`+${fmt(per.stamina)} stamina`);
    if (per.carry) out.push(`+${fmt(per.carry)} kg carried`);
    return `Each point above ${fmt(AD.average)}: ${out.join(', ')}.`;
  }
  registerTip('dmattr', el => `<div class="dm-tipcard"><b>${esc(AD.names[el.dataset.attr])}</b><p>${esc(attrSays(el.dataset.attr))}</p></div>`);
  registerTip('dmstat', el => `<div class="dm-tipcard"><b>${esc(el.dataset.label)}</b><p>${esc(el.dataset.says)}</p></div>`);

  function open() {
    const p = P(); if (!p) return;
    W.open({
      id: 'sheet', title: 'Character', size: 'wide', cls: 'dm-sheetwin', foot: () => {},
      render(body, t, w) {
        const c = p.char, s = sheetOf(rules, c), cls = classDef(rules, c.dm.cls);
        const left = attrPointsLeft(rules, c);
        const lo = xpToReach(rules, c.level), hi = xpToReach(rules, c.level + 1), xpK = hi > lo ? ((c.xp || 0) - lo) / (hi - lo) : 1;
        const attrs = ATTRS.map(k => {
          const b = s.attrs[k], mine = b.base + b.level, diff = b.total - mine;
          const parts = [b.level ? `${sign(b.level, { decimals: 0 })} points` : '', b.class ? `${sign(b.class, { decimals: 0 })} class` : '', b.gear ? `${sign(b.gear, { decimals: 0 })} gear` : '', b.bonus ? `${sign(b.bonus, { decimals: 0 })} other` : ''].filter(Boolean);
          return `<div class="dm-sh-attr"><span class="dm-sh-attrname" tabindex="0" data-tip-render="dmattr" data-attr="${k}"><b>${esc(AD.names[k])}</b><small>${esc(parts.join(' · ') || 'as you started')}</small></span><b class="dm-sh-val${diff > 0 ? ' dm-good' : diff < 0 ? ' dm-badv' : ''}">${fmt(b.total)}</b>${left > 0 ? `<button type="button" class="dm-btn dm-small dm-sh-plus" data-shattr="${k}" aria-label="Raise ${esc(AD.names[k])}">+</button>` : ''}</div>`;
        }).join('');
        const row = (label, value, tip = '') => `<div class="dm-sh-stat"${tip ? ` tabindex="0" data-tip-render="dmstat" data-label="${esc(label)}" data-says="${esc(tip)}"` : ''}><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
        const res = s.resistAll ? row('All resistances', `+${pc(s.resistAll)}`, 'Takes this share off every element\'s damage.') : '';
        const spellRows = [['int', 'Arcane, fire, frost, storm and shadow'], ['wis', 'Holy and nature'], ['cha', 'Songs and companions']].map(([k, what]) => row(`Spell power (${AD.names[k]})`, range(s.spell[k][0], s.spell[k][1]), `${what} spells roll from this range before their own power.`));
        const schools = Object.entries(s.school || {}).filter(([, v]) => v).map(([k, v]) => row(`${SCHOOL[k]} damage`, `${sign(v, { decimals: 1 })}%`));
        // the rank layer: points, every learned skill's rank, the gear's +skills
        const known = treesOf(D, c.dm.cls).flatMap(tr => treeRows(tr).map(([id, , passive]) => ({ id, tree: passive ? `${tr.name} · passive` : tr.name }))).filter(x => hardRank(c, x.id) > 0);
        const skills = known.map(({ id, tree }) => { const h = hardRank(c, id), pl = plusRanks(D, c, id), r = effectiveRank(D, c, id); return `<div class="dm-sh-skill">${ui.skillIcon(id, 36, c.dm.cls)}<span><b>${esc(skillName(rules, D, c.dm.cls, id))}</b><small>${esc(tree)}</small></span><b class="dm-sh-rank${pl ? ' dm-plus' : ''}">${fmt(r)}</b><small class="dm-sh-rk">${id === c.dm.free && h === 1 ? 'Your starting skill' : `${fmt(h)} ${h === 1 ? 'rank' : 'ranks'}`}${pl ? ` + ${fmt(pl)} from gear` : ''}</small></div>`; }).join('');
        const gearPlus = Object.values(c.gear || {}).filter(Boolean).flatMap(it => plusLines(D, it).map(pq => ({ pq, it })));
        const plusList = gearPlus.length ? `<ul class="dm-lines">${gearPlus.map(({ pq, it }) => `<li class="dm-plus">${esc(ui.plusText(pq))} <span class="dm-dim">· ${esc(it.name)}</span></li>`).join('')}</ul>` : '<p class="dm-dim">No +skills on your gear yet. "+1 to one skill" appears on pieces from item level 4.</p>';
        body.innerHTML = `<div class="dm-sheet">
          <section class="dm-sh-head">
            <canvas data-shpic width="220" height="220" aria-hidden="true"></canvas>
            <div class="dm-sh-who"><h3>${esc(c.name)}</h3><p>Level ${fmt(c.level)} ${esc(cls?.name || '')} · ${fmt(c.gold || 0)} gold</p>
              <div class="dm-bar dm-sh-xp"><i data-xpk></i></div><small class="dm-dim">${fmt((c.xp || 0) - lo)} of ${fmt(hi - lo)} experience to level ${fmt(c.level + 1)}</small></div>
          </section>
          <section class="dm-sh-col"><h3>Attributes${left > 0 ? ` <span class="dm-sh-pts">${fmt(left)} ${left === 1 ? 'point' : 'points'} to spend</span>` : ''}</h3><div class="dm-sh-attrs">${attrs}</div>
            <h3>Skills <span class="dm-sh-pts2">${fmt(pointsSpent(c))} points spent${pointsLeft(D, c) > 0 ? ` · <b>${fmt(pointsLeft(D, c))} to spend</b>` : ''}</span></h3><div class="dm-sh-skills">${skills || '<p class="dm-dim">No skills yet.</p>'}</div>
            <h4>From your gear</h4>${plusList}
            <h3>The Endless Deep</h3><div class="dm-sh-stats" data-shdeep>${sheetRecord(D, c).map(([l, v, tip]) => row(l, v, tip)).join('')}</div></section>
          <section class="dm-sh-col"><h3>Body</h3><div class="dm-sh-stats">
              ${row('Health', fmt(s.maxHp))}${row('Mana', fmt(s.maxMp))}${row('Health back', `${fmt(s.hpRegen, { decimals: 1 })} a second`)}${row('Mana back', `${fmt(s.mpRegen, { decimals: 1 })} a second`)}${row('Move speed', `${fmt(s.moveSpeed, { decimals: 1 })} m/s`)}</div>
            <h3>Defence</h3><div class="dm-sh-stats">
              ${row('Armour', fmt(s.armor), 'Takes a share off every physical blow.')}${row('Magic resistance', fmt(s.magicResist), 'Takes a share off every spell that hits you.')}${res}${row('Dodge', pc(s.dodge), 'The chance a blow misses you outright.')}${s.blockChance > 0 ? row('Block chance', pc(s.blockChance), `Your shield stops ${pc(s.blockStops * 100, 0)} of a blow from the front.`) : ''}${s.thorns ? row('Thorns', fmt(s.thorns), 'Damage back to whoever hits you in melee.') : ''}</div>
            <h3>Attack</h3><div class="dm-sh-stats">
              ${row('Weapon damage', range(s.melee[0], s.melee[1]))}${s.ranged ? row('Bow damage', range(s.ranged[0], s.ranged[1])) : ''}${s.offhand ? row('Off-hand damage', range(s.offhand[0], s.offhand[1])) : ''}${row('Attacks', `every ${fmt(s.attackEvery, { decimals: 2 })} s`)}${row('Critical chance', pc(s.critChance))}${row('Critical damage', `+${pc(s.critDamage, 0)}`)}${s.lifeSteal ? row('Life steal', pc(s.lifeSteal)) : ''}${s.hastePct ? row('Haste', `${sign(s.hastePct, { decimals: 1 })}%`) : ''}</div>
            <h3>Magic</h3><div class="dm-sh-stats">${spellRows.join('')}${row('Healing power', range(s.heal[0], s.heal[1]))}${s.castSpeedPct ? row('Cast speed', `${sign(s.castSpeedPct, { decimals: 1 })}%`) : ''}${s.cooldownPct ? row('Faster cooldowns', pc(s.cooldownPct)) : ''}${schools.join('')}</div>
          </section></div>`;
        body.querySelector('[data-xpk]').style.width = `${Math.round(Math.max(0, Math.min(1, xpK)) * 100)}%`;
        const a = p.actors.get('hero');
        if (a?.body) paint(body.querySelector('[data-shpic]'), app.portraits.of('hero', a.body, { preset: 'party', expression: 'neutral' }, `${a.gearKey || ''}|true`));
        if (w.footEl) w.footEl.innerHTML = `<button type="button" class="dm-btn" data-shgo="bag">Bag and gear</button><button type="button" class="dm-btn" data-shgo="skills">Skills</button>`;
      },
    }).render();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-shattr]'), g = e.target.closest('[data-shgo]');
    if (a) {
      const p = P(); if (!p) return;
      const r = spendAttrPoint(rules, p.char, a.dataset.shattr);
      if (!r.ok) { app.toast(r.why, 'bad', 2200); return; }
      refreshPlayer(p.world, 'hero'); p.gearChanged(); app.cue('skill.point'); app.save?.();
      W.find('sheet')?.render();
    } else if (g) { W.find('sheet')?.close(); if (g.dataset.shgo === 'bag') app.bag(); else app.skills(); }
  });
  return { open };
}
