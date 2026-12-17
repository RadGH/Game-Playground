// R8: the reward at the end of a side path — each hero picks ONE of three pieces of gear for their class (js/sim/sides.js
// rolls them: different slots, Rare or better the first time, Fine or better on a replay). Drawn by the shared chooser
// (shared/rewards.js `choose`: the chest opens, three cards, nothing can be dismissed empty-handed) with the game's own
// words on every card — the item's baked picture, its rarity, what it does to your buttons ("Defend: Block") and its
// numbers. The picked piece goes into the bag (a full bag sells it to the Peddler, as loot does).
//
//   const it = await pickSideReward(app, hero, chapterId, { first })   → the item taken (already in the bag), or null
import { showRewards, rewardsOpen } from '../../../../shared/rewards.js';
import { sideReward } from '../sim/sides.js';
import { baseOf, itemStats, sellPrice } from '../sim/items.js';
import { BAG_SIZE } from '../save.js';
import { holdLine, rarityName, SLOT_NAMES, STAT_ORDER, statLine } from './text.js';
import { renderItemIcon } from '../render/item-icons.js';

const RW = { common: 'normal', fine: 'magic', rare: 'rare', storied: 'epic', legendary: 'legendary' };
let cssIn = false;
function ensureCss() {
  if (cssIn) return; cssIn = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../../../shared/rewards.css', import.meta.url).href; document.head.append(l);
}
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

/** The card the chooser shows for one item (the game's words, never an id). */
export function sideCard(data, it, picture = null) {
  const b = baseOf(data.items, it), st = itemStats(data.items, it);
  const lines = [holdLine(data.items, it, data.classes.spells), ...STAT_ORDER.filter(k => st[k]).slice(0, 2).map(k => statLine(k, st[k]))];
  return { name: b?.name || 'Gear', rarity: RW[it.rarity] || 'normal', tag: rarityName(data.items, it), slot: SLOT_NAMES[b?.slot] || '', lines, picture };
}

export async function pickSideReward(app, hero, chapterId, { first = true, rand = Math.random } = {}) {
  const { data } = app, ch = data.chapters.chapters.find(c => c.id === chapterId);
  const items = sideReward(data, hero, chapterId, { first, rand });
  if (!items.length) return null;
  ensureCss();
  while (rewardsOpen()) await new Promise(r => setTimeout(r, 120));        // one chooser at a time (a party picks in turn)
  const pics = await Promise.all(items.map(it => within(renderItemIcon(data, it), 2500)));
  const idx = await showRewards({
    title: `${hero.name}: pick one`, subtitle: `${ch?.name || 'The side path'} is cleared. Take one piece of gear.`,
    items: items.map((it, i) => sideCard(data, it, pics[i])), choose: { prompt: 'Pick one' },
  }, { base: new URL('../../../../assets/data/ui', import.meta.url).href, sounds: { open: () => app.audio?.play?.('coin'), item: () => app.audio?.play?.('ui.click'), close: () => app.audio?.play?.('equip') } });
  const it = items[Math.max(0, Math.min(items.length - 1, idx ?? 0))];
  if (hero.bag.length >= BAG_SIZE) hero.gold = (hero.gold || 0) + sellPrice(data.items, it);
  else hero.bag.push(it);
  app.saveNow?.();
  return it;
}
