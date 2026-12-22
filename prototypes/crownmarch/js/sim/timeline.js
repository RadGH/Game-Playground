// Crownmarch — the session timeline (R10, long sessions): what happened in a world and when — every empire's ages, the
// Black Keep's war bands and great armies held off, quests done, the towns' defences and the cargo wagon, obelisks and
// rebel camps, the Iron Regent's fights, heroes' levels by tens, and (from the room server) who came in, went away and came
// back. Kept in the world's save, read by the timeline window and the win screen. Pure (sim, server, tests).
//
//   const TL = createTimeline(ctx)       ctx: { time(), foes, seats }
//   TL.take(events, from)                after each sim step: the step's events (from index `from` on)
//   TL.add(entry)                        the room's own entries: { k: 'join' | 'away' | 'back' | 'bot', s, a }
//   TL.list(since) → entries             TL.totals() → counts      TL.saveState() / TL.loadState(st)
//   dayClock(time) → { day, dayNo, minute }   the March's day clock (below)
//
// An entry: { t: game seconds, k: kind, s?: seat, n?: number, a?: words (a name, an army, a town) }. The words a player
// reads are made on the page (js/client/timeline-ui.js), with the seats' names as they are now.

/** A day on the March: 48 minutes of play — the Schedule Kit's own pace for townsfolk (0.5 game minutes a real second), so
 *  its days (shared/schedule.js: createTownLife.update(dt, { day, minute })) fit the world's clock. The first day starts at
 *  06:00 when the wagon rolls in. */
export const DAY_SECS = 2880, DAY_START = 360;
export function dayClock(t) {
  const m = DAY_START + Math.max(0, t) / DAY_SECS * 1440;
  const day = Math.floor(m / 1440);
  return { day, dayNo: day + 1, minute: m - day * 1440 };
}
/** "Day 3, 14:05" */
export function dayText(t) { const c = dayClock(t), h = Math.floor(c.minute / 60), mm = Math.floor(c.minute % 60); return `Day ${c.dayNo}, ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; }

export const TIMELINE_MAX = 800;
/** Entries a long world lets go of first when it holds too many (the rest are its story). */
const MINOR = new Set(['level', 'strength', 'quest', 'obelisk', 'rebelCamp']);

export function createTimeline(ctx) {
  let list = [{ t: 0, k: 'start' }];
  const open = new Map();                  // a war band / great army on the march: army key → { t, n }
  let checkAt = 0;
  const r = v => Math.round(v);
  function add(e) {
    const o = { t: r(e.t ?? ctx.time()), k: e.k };
    if (e.s != null) o.s = e.s; if (e.n != null) o.n = e.n; if (e.a != null) o.a = String(e.a).slice(0, 60);
    list.push(o);
    if (list.length > TIMELINE_MAX) {
      const k = list.findIndex((x, i) => i > 0 && MINOR.has(x.k));
      list.splice(k > 0 ? k : 1, 1);
    }
    return o;
  }
  /** The step's events into entries. */
  function take(events, from = 0) {
    for (let i = from; i < events.length; i++) {
      const e = events[i];
      switch (e.t) {
        case 'age': add({ k: 'age', s: e.seat, n: e.age }); break;
        case 'wave': if (e.army) { open.set(e.army, { t: ctx.time(), n: e.n }); add({ k: 'wave', n: e.n, a: e.army }); } break;
        case 'quest': if (e.q?.state === 'done') add({ k: 'quest', s: e.q.seat, a: e.q.name }); break;
        case 'campEnd': add({ k: e.ok ? 'campSaved' : 'campLost', a: e.town || null }); break;
        case 'wagonEnd': add({ k: e.ok ? 'wagonSafe' : 'wagonLost' }); break;
        case 'obelisk': if (e.phase === 'up' || e.phase === 'broken' || e.phase === 'done') add({ k: 'obelisk', a: e.phase }); break;
        case 'rebelCamp': add({ k: 'rebelCamp', a: e.phase }); break;
        case 'bossFight': add({ k: e.on ? 'bossOn' : 'bossOff', a: e.on ? null : e.why || null }); break;
        case 'bossPhase': add({ k: 'bossPhase', n: e.phase, a: e.name }); break;
        case 'victory': add({ k: 'victory', s: e.by ?? null }); break;
        case 'defeat': add({ k: 'defeat' }); break;
        case 'levelup': if (e.level % 10 === 0) add({ k: 'level', s: e.seat, n: e.level }); break;
        case 'strength': if (e.value % 5 === 0) add({ k: 'strength', n: e.value }); break;
        case 'launched': add({ k: 'wonder', s: e.seat, a: 'star' }); break;
        case 'fallen': add({ k: 'fallen', s: e.seat }); break;
        case 'heroFallen': add({ k: 'heroFallen', s: e.seat }); break;
        case 'voteOver': add({ k: 'difficulty', a: e.name }); break;
      }
    }
    // a war band or great army whose every soldier is dead: held off (looked at every 2 s)
    const t = ctx.time();
    if (t >= checkAt && open.size && ctx.foes) {
      checkAt = t + 2;
      for (const [key, w] of open) {
        const left = (ctx.foes.armies[key] || []).filter(id => { const u = ctx.byId.get(id); return u && !u.dead; }).length;
        if (!left) { open.delete(key); add({ k: 'held', n: w.n, a: key, s: null }); list[list.length - 1].d = r(t - w.t); }
      }
    }
  }
  function totals() {
    const c = {};
    for (const e of list) c[e.k] = (c[e.k] || 0) + 1;
    return c;
  }
  return {
    take, add, totals,
    list: (since = -1) => (since < 0 ? list : list.filter(e => e.t > since)),
    get size() { return list.length; },
    saveState: () => ({ list: list.map(e => ({ ...e })), open: [...open].map(([k, w]) => [k, { ...w }]), checkAt }),
    loadState(st) {
      if (!st) return;          // (an older world: its story starts when this build first loads it)
      list = (st.list || []).map(e => ({ ...e })); if (!list.length) list = [{ t: 0, k: 'start' }];
      open.clear(); for (const [k, w] of st.open || []) open.set(k, { ...w });
      checkAt = st.checkAt || 0;
    },
  };
}
