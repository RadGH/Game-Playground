// Larkfield — the journal's Log (PLAN §2.21). PURE. Everything routine lands here, never as a toast:
// { day (absolute), minute, kind: 'farm' | 'money' | 'people' | 'animals' | 'town', key, text?, data, player? }.
//   addLog(save, entry)   keeps the newest LOG_MAX
//   logFor(save, player)  the entries a player sees (theirs + the farm's)
export const LOG_MAX = 300;
export const LOG_KINDS = Object.freeze(['farm', 'money', 'people', 'animals', 'town']);

export function addLog(save, { day, minute = 0, kind = 'farm', key, text = null, data = null, player = null }) {
  save.log ||= [];
  const e = { day, minute: Math.floor(minute), kind: LOG_KINDS.includes(kind) ? kind : 'farm', key, ...(text ? { text } : {}), ...(data ? { data } : {}), ...(player ? { player } : {}) };
  save.log.push(e);
  if (save.log.length > LOG_MAX) save.log.splice(0, save.log.length - LOG_MAX);
  return e;
}

export const logFor = (save, player) => (save.log || []).filter(e => !e.player || e.player === player);
