// The arena's "quests" in the quest log and the HUD tracker (owner 2026-11-28: loot "by turning in the arena quest"):
// each win waiting to be handed in is a row in the Hand in tab, its goal the Arena Master (the guide's gold diamond
// and the ? over his head lead there). The rewards themselves live on the server (server/arena.js); the arena's match
// view tells this page which are waiting (`app.arena.rewards`). Pure apart from reading app.
//
//   withArenaRewards(app, log) → the same log with the waiting arena rewards first in `ready`
export function withArenaRewards(app, log) {
  const list = app.arena?.rewards || [];
  if (!list.length || !app.W?.book) return log;
  const master = Object.values(app.W.book.npcs).find(n => n.services?.some(s => s.kind === 'arena'));
  if (!master) return log;
  const at = app.arena.master || master.at;
  const rows = list.map(r => ({
    id: r.id, title: `Arena: ${r.title}`, kind: 'arena', region: null, level: app.me?.char?.level || 1, status: 'ready',
    summary: 'You won. The Arena Master has your reward: gold and gear rolled for you alone.',
    giver: null, turnIn: { id: master.id, name: `the ${master.name}`, at },
    steps: [{ id: 'win', text: r.goal || `Win the ${r.title}`, done: true, current: false }],
    progress: null, marker: null, rewards: [], rewardWaiting: false,
  }));
  return { ...log, ready: [...rows, ...log.ready] };
}
