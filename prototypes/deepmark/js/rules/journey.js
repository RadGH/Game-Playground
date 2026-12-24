// Deepmark — the hero's comings and goings (round D2): the town, the cellar, and back. Pure (node tests, the browser).
// Everything here lives on the saved hero (`char.dm.trip`), so the hero, bag, gear, gold, spare draughts and the quest
// carry over every load; a new page always starts in town.
//
//   ensureTrip(char, TOWN)            → char.dm.trip { worldSeed, draughts, flask, restock, bought, quests, trips }
//   questState(char, id)              → 'none' | 'active' | 'done' | 'rewarded'
//   acceptQuest(char, id) / claimQuest(rules, D, char, TOWN, choice, gainXp) → { ok, why, gold, xp, … }
//   afterDescent(char, TOWN, { cleared, died, owner }) (owner = whose dungeon: the reeve's task is the town's cellar only) → { arrive: 'back' | 'died', lines: [] }   (a new rack each trip)
//   arriveFor(how)                    → the town spot a hero walks in at: 'new' (the inn), 'died' (the chapel), 'back' (the waystone)

export function ensureTrip(char, TOWN = null) {
  char.dm ||= {};
  const t = char.dm.trip ||= {};
  t.worldSeed ??= char.dm.worldSeed ?? 1;
  t.draughts ??= TOWN?.draughts?.start ?? 4;
  t.flask ??= null;
  t.restock ??= 1;
  t.bought ||= [];
  t.quests ||= {};
  t.trips ??= 0;
  return t;
}

export const questState = (char, id) => char.dm?.trip?.quests?.[id]?.state || 'none';

export function acceptQuest(char, id) {
  const t = ensureTrip(char);
  if (questState(char, id) !== 'none') return { ok: false, why: 'You already have that task.' };
  t.quests[id] = { state: 'active' };
  return { ok: true, why: null };
}

/** The hero came back up. A cleared cellar finishes the reeve's task (handed in at the reeve); the smith restocks. */
export function afterDescent(char, TOWN, { cleared = false, died = false, owner = null, outdoors = false } = {}) {
  const t = ensureTrip(char, TOWN), lines = [];
  t.trips++;
  t.restock++;
  t.bought = [];
  const q = TOWN?.quest?.id;
  if (cleared && q && questState(char, q) === 'active' && (!owner || owner === (TOWN.quest.dungeon || 'millbridge'))) { t.quests[q].state = 'done'; lines.push(`${TOWN.quest.name}: done. Tell the reeve.`); }
  // (round D16) a fall out of doors has no cellar to dig anew (it said so in Stonecross after a fall on the fens)
  if (died) lines.push(`You wake in the chapel, your wounds tended.${outdoors ? '' : owner && owner !== 'millbridge' ? ' The way down will be new next time.' : ' The cellar will be dug anew.'}`);
  return { arrive: died ? 'died' : 'back', lines };
}

/**
 * Hand the task in and take ONE of the offered rewards (shop.js questRewards), plus the task's own gold and experience.
 * `offers` = questRewards(…) (passed in so this file needs no item maker), `gainXp(char, n)` = hero.js gainXp bound.
 */
export function claimQuest(char, TOWN, offers, choiceId, gainXp = null, quest = null) {
  const q = quest || TOWN.quest, t = ensureTrip(char, TOWN);   // (round D5: any quest of the chain, data/quests.json)
  if (questState(char, q.id) !== 'done') return { ok: false, why: 'The task is not finished yet.' };
  const pick = offers.find(o => o.id === choiceId);
  if (!pick) return { ok: false, why: 'Choose one of the rewards.' };
  if (pick.kind === 'item') (char.bag ||= []).push(pick.item);
  else if (pick.kind === 'gold') char.gold = (char.gold || 0) + pick.gold;
  else if (pick.kind === 'draughts') t.draughts = Math.min((TOWN.shop?.maxDraughts ?? 10) + pick.draughts, t.draughts + pick.draughts);
  char.gold = (char.gold || 0) + q.reward.gold;
  const levels = gainXp ? gainXp(char, q.reward.xp).levels : [];
  t.quests[q.id] = { state: 'rewarded', took: pick.id };
  return { ok: true, why: null, pick, gold: q.reward.gold, xp: q.reward.xp, levels };
}
