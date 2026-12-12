// Farhaul — health, death, waking up and Return to bed / base (docs/haulroad.md §5.1, §5.5). PURE (changes the state it
// is given).
//
// Death (owner 2026-12-11): nothing is lost. Only in a world made with "Drop carried goods on death" on, the bag's goods
// (raw, refined, parts, rare) go into a sack where you fell; tools, weapons, outfits, chips and ammo always stay.
// You wake after death.respawnSeconds at your bed, else at the Landing.
// Return home: free, a home.windupSeconds wind-up (moving or being hit cancels it, and then costs nothing), then you are
// at your bed (else the Landing) and the home.cooldownSeconds cooldown starts.
//
//   homeSpot(state, player)          { at, where: 'bed' | 'landing' }
//   die(state, data, player, now)    → events
//   hurt(state, data, player, amount, now) → events (cancels a wind-up; 0 health → die)
//   startReturn / cancelReturn(state, data, player, now, why) → { events } | { refused }
//   moveTo(state, data, player, at)  → events (a wind-up is cancelled when you move away)
//   advanceLife(state, data, now)    wake the knocked out, finish wind-ups, clear old sacks → events
import { isGood } from './items.js';
import { newSlots, add } from './bag.js';
import { tune, tuneMs, tuneMinutesMs } from './tuning.js';
import { nextId } from './world.js';
import { flatDist } from './drops.js';
import { clinicSpot } from './towns.js';

export function homeSpot(state, player, data = null, waking = false) {
  if (player.bed) return { at: [...player.bed.at], where: 'bed' };
  // H10: with no bed, a fall wakes you at the Landing's clinic once it is open (design §12.2, tier 4)
  const c = waking && data ? clinicSpot(state, data) : null;
  return c ? { at: c, where: 'clinic' } : { at: [...state.world.landing], where: 'landing' };
}

export function die(state, data, player, now) {
  player.dead = true;
  player.health = 0;
  player.respawnAt = now + tuneMs(data, 'death.respawnSeconds');
  const events = [];
  if (player.returning) { player.returning = null; events.push({ type: 'returnCancelled', player: player.id, why: 'died' }); }
  let sack = null;
  if (state.world.settings.dropGoodsOnDeath) {
    const slots = newSlots(player.bag.length);
    let any = false;
    for (let i = 0; i < player.bag.length; i++) {
      const s = player.bag[i];
      if (s && isGood(data, s.item)) { add(data, slots, s.item, s.n); player.bag[i] = null; any = true; }
    }
    if (any) {
      sack = {
        id: nextId(state, 's'),
        owner: player.id,
        at: [...player.at],
        slots,
        createdAt: now,
        expiresAt: state.online ? now + tuneMinutesMs(data, 'death.sackMinutesOnline') : null,
      };
      state.sacks.push(sack);
    }
  }
  events.push({ type: 'died', player: player.id, at: [...player.at], sack: sack ? sack.id : null, wakesAt: player.respawnAt });
  return events;
}

export function hurt(state, data, player, amount, now) {
  const events = [];
  if (player.returning) { player.returning = null; events.push({ type: 'returnCancelled', player: player.id, why: 'hit' }); }
  player.health = Math.max(0, player.health - amount);
  events.push({ type: 'hurt', player: player.id, amount, health: player.health });
  if (player.health <= 0) events.push(...die(state, data, player, now));
  return events;
}

export function startReturn(state, data, player, now) {
  if (player.returning) return { refused: 'busy' };
  if (now < player.homeReadyAt) return { refused: 'cooldown', readyAt: player.homeReadyAt };
  const doneAt = now + tuneMs(data, 'home.windupSeconds');
  player.returning = { startedAt: now, doneAt, from: [...player.at] };
  const events = [{ type: 'returnStarted', player: player.id, doneAt, to: homeSpot(state, player).where }];
  if (doneAt <= now) events.push(...finishReturn(state, data, player, now));
  return { events };
}

export function cancelReturn(state, data, player, why = 'cancelled') {
  if (!player.returning) return { refused: 'notReturning' };
  player.returning = null;
  return { events: [{ type: 'returnCancelled', player: player.id, why }] };
}

function finishReturn(state, data, player, now) {
  const home = homeSpot(state, player);
  player.returning = null;
  player.at = home.at;
  player.homeReadyAt = now + tuneMs(data, 'home.cooldownSeconds');
  return [{ type: 'returned', player: player.id, at: [...home.at], where: home.where, readyAt: player.homeReadyAt }];
}

export function moveTo(state, data, player, at) {
  player.at = [...at];
  if (player.returning && flatDist(player.returning.from, at) > tune(data, 'home.cancelMove')) {
    player.returning = null;
    return [{ type: 'returnCancelled', player: player.id, why: 'moved' }];
  }
  return [];
}

export function advanceLife(state, data, now) {
  const events = [];
  for (const player of Object.values(state.players)) {
    if (player.dead && now >= player.respawnAt) {
      const home = homeSpot(state, player, data, true);
      player.dead = false;
      player.respawnAt = null;
      player.health = tune(data, 'player.health');
      player.at = home.at;
      events.push({ type: 'woke', player: player.id, at: [...home.at], where: home.where });
    }
    if (player.returning && now >= player.returning.doneAt) events.push(...finishReturn(state, data, player, now));
  }
  const kept = [];
  for (const sack of state.sacks) {
    if (sack.expiresAt != null && now >= sack.expiresAt) events.push({ type: 'sackGone', sack: sack.id, owner: sack.owner });
    else kept.push(sack);
  }
  state.sacks = kept;
  return events;
}
