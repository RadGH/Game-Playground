// Leaderboard Kit — a stand-in for the leaderboard server, kept in memory (the review page and the tests). It answers the
// same calls as rgs-api's /api/boards/* (rads-game-server docs/API.md "Leaderboards"): list, submit, the name check and
// remove my scores, with the same ranking (a higher, then b lower, then first) and one best entry per player per measure.
// Nothing leaves the page.
//
//   const api = createFakeApi({ rules: { score: (board, s) => ({ measures: { time: [-s.time * 10, 0] }, detail: s }) }, seed: 7, players: 30 });
//   createLeaderboard({ game, api })          api.request(method, path, body) · api.user() · api.signIn(name) · api.signOut()
//   api.offline = true                        every call fails as "no connection" (runs wait on the device)

const NAMES = ['Mole Rat', 'Deep Digger', 'Crane Queen', 'Lumpy', 'Belt Boss', 'Ore Nora', 'Gravel Gus', 'Shaft Sam', 'Pit Pony', 'Rocky Ro',
  'Haul Hal', 'Copper Kit', 'Drill Bill', 'Tunnel Tess', 'Bucket Bo', 'Slag Sal', 'Quarry Quin', 'Seam Sue', 'Lode Lou', 'Cart Carl',
  'Iron Ivy', 'Coal Cole', 'Rubble Rob', 'Pick Pat', 'Hopper Hope', 'Chute Chu', 'Dusty Di', 'Gem Gem', 'Clay Clay', 'Boulder Bea'];
const RUDE = /fuck|shit|cunt|bitch|admin|moderator|radley/i;

export function createFakeApi({ rules, seed = 1, players = 24, boards = [], makeRun = null, verifiedShare = 0.3 } = {}) {
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const rows = [];      // { id, game, board, player, measure, name, verified, a, b, detail, at }
  let nextId = 1, user = null;
  const err = (status, code, message) => Object.assign(new Error(message), { status, code });
  const score = (board, sc) => { const r = rules.score(board, sc); return { measures: r.measures || { score: [r.a, r.b] }, detail: r.detail || {} }; };
  const better = (x, y) => x.a > y.a || (x.a === y.a && (x.b < y.b || (x.b === y.b && (x.at < y.at || (x.at === y.at && x.id < y.id)))));
  const sorted = (game, board, measure, verified) => rows.filter(r => r.game === game && r.board === board && r.measure === measure && (!verified || r.verified)).sort((x, y) => (better(x, y) ? -1 : better(y, x) ? 1 : 0));
  const pub = (r, rank, me) => ({ id: String(r.id), rank, name: r.name, verified: r.verified, measure: r.measure, score: { a: r.a, b: r.b }, detail: r.detail, at: new Date(r.at).toISOString(), mine: !!me && r.player === me });
  function put(game, board, player, name, verified, sc, at = Date.now()) {
    const { measures, detail } = score(board, sc), out = { ok: true, improved: {}, ranks: {}, of: {}, above: {} };
    for (const [measure, [a, b]] of Object.entries(measures)) {
      let row = rows.find(r => r.game === game && r.board === board && r.player === player && r.measure === measure);
      if (!row) { row = { id: nextId++, game, board, player, measure, name, verified, a, b, detail, at }; rows.push(row); out.improved[measure] = true; }
      else if (a > row.a || (a === row.a && b < row.b)) { Object.assign(row, { a, b, detail, at, name, verified }); out.improved[measure] = true; }
      else { Object.assign(row, { name, verified }); out.improved[measure] = false; }
      const list = sorted(game, board, measure, false), i = list.indexOf(row);
      out.ranks[measure] = i + 1; out.of[measure] = list.length; out.above[measure] = i > 0 ? pub(list[i - 1], i, player) : null;
      if (measure === Object.keys(measures)[0]) { out.entry = pub(row, i + 1, player); out.rank = i + 1; }
    }
    return out;
  }
  // a crowd already on the boards
  const crowd = [];
  for (let i = 0; i < players; i++) crowd.push({ player: `d:fakeplayer${String(i).padStart(8, '0')}`, name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ''), verified: rnd() < verifiedShare });
  for (const [game, board] of boards) for (const p of crowd) if (rnd() < 0.85 && makeRun) put(game, board, p.player, p.name, p.verified, makeRun(rnd, board), Date.now() - Math.floor(rnd() * 20 * 864e5));

  const api = {
    offline: false,
    rows,
    get known() { return user; },
    async user() { return user; },
    signIn(name = 'TestPilot') { user = { id: `fake-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}-0001`, username: name, name }; return user; },
    signOut() { user = null; },
    async request(method, path, body) {
      await new Promise(r => setTimeout(r, 60 + Math.floor(rnd() * 120)));
      if (api.offline) throw err(0, 'network', 'No connection. Try again when you are online.');
      const u = new URL(path, 'http://fake.local');
      if (u.pathname === '/boards/name' && method === 'GET') {
        const n = String(u.searchParams.get('name') || '').replace(/\s+/g, ' ').trim();
        if ([...n].length < 3) return { ok: false, name: n, reason: 'too_short', message: 'A name needs at least 3 letters or numbers.' };
        if (RUDE.test(n)) return { ok: false, name: n, reason: 'rude', message: 'Please pick a friendlier name.' };
        return { ok: true, name: n, reason: null, message: '' };
      }
      if (u.pathname === '/boards/forget' && method === 'POST') {
        const who = new Set([user && `u:${user.id}`, body?.player].filter(Boolean));
        let removed = 0; const games = new Set();
        for (let i = rows.length - 1; i >= 0; i--) if (who.has(rows[i].player) && (!body?.game || rows[i].game === body.game)) { games.add(rows[i].game); rows.splice(i, 1); removed++; }
        return { ok: true, removed, games: [...games].sort() };
      }
      const m = /^\/boards\/([a-z0-9-]+)\/([a-z0-9][a-z0-9_.-]*)$/.exec(u.pathname);
      if (!m) throw err(404, 'not_found', 'Not found');
      const [, game, board] = m;
      if (method === 'POST') {
        const player = user ? `u:${user.id}` : body?.player;
        let name = user?.username;
        if (!name) { const n = String(body?.name || '').trim(); if (!n) throw err(400, 'name_too_short', 'A name needs at least 3 letters or numbers.'); if (RUDE.test(n)) throw err(400, 'name_rude', 'Please pick a friendlier name.'); name = n; }
        try { return put(game, board, player, name, !!user, body?.score); } catch (e) { throw err(400, 'bad_score', e.message || 'That score is not possible'); }
      }
      const by = u.searchParams.get('by') || 'score', verified = u.searchParams.get('verified') === '1', me = user ? `u:${user.id}` : u.searchParams.get('player');
      const measure = by;
      const list = sorted(game, board, measure, verified), all = sorted(game, board, measure, false);
      const entries = list.slice(0, 50).map((r, i) => pub(r, i + 1, me));
      const mine = rows.find(r => r.game === game && r.board === board && r.measure === measure && r.player === me);
      let meOut = null, above = null;
      if (mine) { const i = list.indexOf(mine); meOut = pub(mine, i >= 0 ? i + 1 : null, me); above = i > 0 ? pub(list[i - 1], i, me) : null; }
      return { game, board, measure, verified, total: all.length, totalVerified: all.filter(r => r.verified).length, entries, me: meOut, above };
    },
  };
  return api;
}
