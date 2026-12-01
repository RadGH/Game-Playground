// Oathwild — who the Revive prompt (E / the phone's Use button) may offer to bring back. Pure, so the node tests read it.
// Report #227 (2026-12-01): a beaten arena champion is built like a hero (kind 'player') but fights on the monsters'
// side; it lay downed on the sand after the bout and the prompt offered "Revive", which the server (rightly) refused.
// Only a downed hero of YOUR side, not you, and never a champion.
//
//   revivable(u, { meId, side }) → true when `u` (a snapshot unit: { id, downed, info: { k, side, champ } }) can be revived
export function revivable(u, { meId, side = 'heroes' } = {}) {
  if (!u || !u.downed || u.id === meId) return false;
  const i = u.info || {};
  if (i.k !== 'player' || i.champ) return false;
  return (i.side || 'heroes') === side;
}
