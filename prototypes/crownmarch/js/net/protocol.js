// Crownmarch online (R4): the wire between a browser and the room server. JSON frames both ways for everything but the
// units, which travel as a small binary frame (js/net/snap.js). Every frame from a browser is checked field by field
// against CLIENT_MSGS (unknown type, unknown field, wrong type or too long → dropped and counted) and rate-limited per
// type before a room sees it. Pure: the server, the page and the tests import it. Copied from Wyrmroad's protocol.js
// (protocol versions, the token-bucket limits) and Deepmark's (codes, the public list, account tickets).
//
// A client says hello { v, token, ticket? } and gets welcome { token, build }; an older page (another PROTOCOL) gets
// err { code: 'version' } and the page tells the player to reload.
export const PROTOCOL = 7;                    // 1: R4 — rooms, seats, the binary unit stream, co-op orders; 2: R5 — research, strengths, power, the airship; 3: R6 — hero classes and ways, skills, items, shops, the camp, mercenaries; 4: R7 — quests (take, hand in), the random events; 5: R8 — the difficulty vote, the whole Keep and its fight, the foes' powers, the shared win / lose summary; 6: R9 — the late ages (the two wonders: launch, rift; blasts, walking bombs, flyers that fight); 7: R10 — long sessions (the session pace, the timeline, "While you were away", Repair, units' slots reused)
export const STEP_HZ = 20;                    // the sim's own step (js/sim/sim.js STEP = 0.05 s)
export const SNAP_EVERY = 2;                  // a unit update every 2nd step: 10 a second
export const FAR_EVERY = 5;                   // your own units out of your view: every 5th update (2 a second)
export const BLIPS_EVERY = 40;                // the corner map's dots for units out of view: every 2 s
export const EMP_EVERY = 10;                  // the town numbers: twice a second (only what changed)
export const SAVE_EVERY_MS = 30000;           // autosave (owner: long sessions; PLAN "Multiplayer")
export const MAX_FRAME = 16 * 1024;
export const PORTS = { dev: 8730, devTls: 8731, stable: 8732, stableTls: 8733 };     // reserved in R0 (docs/projects.md)
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';      // no I or O (they read as 1 and 0)
export const CODE_LENGTH = 4;
export const ROLES = ['both', 'empire', 'hero'];
export const HERO_CLASSES = ['warrior', 'ranger', 'necromancer', 'monk', 'cleric', 'wizard', 'trader'];     // R6 (data/heroes.json classOrder)
export const HERO_WAYS = ['freelancer', 'builder', 'general'];
export const CARE = ['bot', 'idle'];          // a player who leaves: the helper keeps the town going (R10: the full caretaker), or the town waits
export const PACE_NAMES = ['map', 'steady', 'long'];   // R10: the session pace (js/sim/foes.js PACES: the foes' clocks at 1, 0.75, 0.5)
export const VIEW = { min: 50, max: 420, margin: 30 };       // the interest circle round a client's view (metres)

export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH); return c.length === CODE_LENGTH && [...c].every(ch => CODE_ALPHABET.includes(ch)) ? c : null; };
export const newCode = rand => { let c = ''; for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]; return c; };
/** A player's or a game's name: 1–20 visible characters, no control characters or markup, spaces collapsed. */
export const cleanName = (s, max = 20) => { const n = String(s ?? '').replace(/[\u0000-\u001f\u007f<>&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); return n.length ? n : null; };
export const cleanText = s => cleanName(s, 140);

// ------------------------------------------------------------------------------------------------ messages
// field types: int, num, bool, str:N, obj, arr:N (ints), any, '?type' = optional, 'a|b' = either
const R = '?int';                              // a request number: the answer comes back as { t: 'res', ref, res }
export const CLIENT_MSGS = Object.freeze({
  hello:  { fields: { v: 'int', token: '?str:64', ticket: '?str:256' }, rate: 2, burst: 4 },
  ping:   { fields: { at: 'num' }, rate: 2, burst: 6 },
  // the front desk
  games:  { fields: {}, rate: 1, burst: 4 },                                   // the public list
  mine:   { fields: { codes: '?arr:24' }, rate: 1, burst: 4 },                 // your games (seats this browser or account holds)
  create: { fields: { name: '?str:24', pname: '?str:24', public: '?bool', bots: '?int', botRole: '?str:8', care: '?str:8', pace: '?str:8', difficulty: '?int', role: '?str:8', cls: '?str:12', way: '?str:12' }, rate: 0.3, burst: 2 },
  join:   { fields: { code: 'str:8', pname: '?str:24', role: '?str:8', take: '?int', cls: '?str:12', way: '?str:12' }, rate: 1, burst: 6 },
  leave:  { fields: {}, rate: 1, burst: 3 },
  watch:  { fields: { code: 'str:8', seat: 'int' }, rate: 1, burst: 3 },    // tools only (the R10 soak): refused unless the server runs with tools on
  // in a room
  view:   { fields: { x: 'num', z: 'num', r: 'num' }, rate: 12, burst: 24 },   // where your camera looks (what you are sent)
  order:  { fields: { ids: 'arr:400', x: 'num', z: 'num', mode: '?str:8', ref: R }, rate: 8, burst: 16 },
  attack: { fields: { ids: 'arr:400', target: 'int|str:12', ref: R }, rate: 8, burst: 16 },
  stop:   { fields: { ids: 'arr:400' }, rate: 8, burst: 16 },
  hold:   { fields: { ids: 'arr:400' }, rate: 8, burst: 16 },
  cmd:    { fields: { seat: '?int', msg: 'obj', ref: R }, rate: 12, burst: 30 },   // an empire's order (seat: a town shared with you)
  hero:   { fields: { msg: 'obj', ref: R }, rate: 12, burst: 24 },
  coop:   { fields: { msg: 'obj', ref: R }, rate: 4, burst: 10 },             // hire / fire / pay / giveFood / giveTp / share
  unit:   { fields: { id: 'int', ref: R }, rate: 6, burst: 12 },              // a unit's numbers for its card
  chat:   { fields: { text: 'str:160' }, rate: 1, burst: 5 },
  vote:   { fields: { level: '?int', ref: R }, rate: 1, burst: 4 },
  timeline: { fields: { since: '?num', ref: R }, rate: 1, burst: 4 },          // R10: the session's story (entries after a time)               // R8: the difficulty vote (level 0–7; none = no vote)
  mark:   { fields: { x: 'num', z: 'num' }, rate: 1, burst: 4 },              // a ping on everyone's corner map
  // the host's tools
  kick:   { fields: { seat: 'int' }, rate: 2, burst: 4 },
  pause:  { fields: { on: 'bool' }, rate: 1, burst: 4 },
  save:   { fields: {}, rate: 0.2, burst: 2 },
  end:    { fields: {}, rate: 0.2, burst: 2 },
  opt:    { fields: { key: 'str:16', value: 'bool|str:8|int' }, rate: 3, burst: 8 },
  bot:    { fields: { add: '?str:8', remove: '?int' }, rate: 1, burst: 4 },
});
/** What each message may carry inside its `msg` (cmd / hero / coop): the sim checks every value again. */
export const CMD_TYPES = new Set(['unpack', 'build', 'line', 'chop', 'work', 'upgrade', 'age', 'train', 'untrain', 'econ', 'gate', 'pulldown', 'research', 'abort', 'profile', 'board', 'land', 'launch', 'rift', 'retire',
  // R10: workers repair a hurt building
  'mend']);
export const HERO_TYPES = new Set(['spend', 'camp', 'taunt',
  // R6: skills, the bag, shops, the Builder's camp, mercenaries, the hero's way
  'cast', 'toggle', 'type', 'buy', 'sell', 'use', 'drop', 'put', 'take', 'hire', 'combine', 'pitch', 'enter', 'leave', 'travel', 'forge', 'brew', 'sacrifice', 'gift', 'temple', 'up',
  // R7: take a quest (walk to its giver), hand a quest's item to a Captain
  'quest', 'handin']);
export const COOP_TYPES = new Set(['hire', 'fire', 'pay', 'giveFood', 'giveTp', 'share']);

function typeOk(v, type) {
  for (const t of type.split('|')) {
    if (t === 'int' && Number.isInteger(v)) return true;
    if (t === 'num' && typeof v === 'number' && Number.isFinite(v)) return true;
    if (t === 'bool' && typeof v === 'boolean') return true;
    if (t === 'obj' && v && typeof v === 'object' && !Array.isArray(v)) return true;
    if (t.startsWith('arr:') && Array.isArray(v) && v.length <= +t.slice(4) && v.every(x => Number.isInteger(x) || (typeof x === 'string' && x.length <= 8))) return true;
    if (t.startsWith('str:') && typeof v === 'string' && v.length <= +t.slice(4)) return true;
  }
  return false;
}
/** null when the message is well formed, else a short reason. */
export function validate(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string') return 'shape';
  const spec = Object.hasOwn(CLIENT_MSGS, msg.t) && CLIENT_MSGS[msg.t];
  if (!spec) return 'type';
  for (const k of Object.keys(msg)) if (k !== 't' && !(k in spec.fields)) return 'extra:' + k;
  for (const [k, type] of Object.entries(spec.fields)) {
    const opt = type[0] === '?', v = msg[k];
    if (v === undefined || v === null) { if (opt) continue; return 'field:' + k; }
    if (!typeOk(v, opt ? type.slice(1) : type)) return 'field:' + k;
  }
  if ((msg.t === 'cmd' && !CMD_TYPES.has(msg.msg.t)) || (msg.t === 'hero' && !HERO_TYPES.has(msg.msg.t)) || (msg.t === 'coop' && !COOP_TYPES.has(msg.msg.t))) return 'msg';
  if (msg.msg && JSON.stringify(msg.msg).length > 8000) return 'msg-size';
  return null;
}
export function parseFrame(data) {
  if (typeof data !== 'string') return { bad: 'binary' };
  if (data.length > MAX_FRAME) return { bad: 'size' };
  let msg; try { msg = JSON.parse(data); } catch { return { bad: 'json' }; }
  const why = validate(msg);
  return why ? { bad: why } : { msg };
}
/** A token bucket per message type for one socket: take(type) is false when that type is being sent too fast. */
export function createBuckets(now) {
  const b = new Map();
  return { take(type) {
    const spec = CLIENT_MSGS[type]; if (!spec) return false;
    const t = now(); let s = b.get(type); if (!s) { s = { n: spec.burst, at: t }; b.set(type, s); }
    s.n = Math.min(spec.burst, s.n + (t - s.at) / 1000 * spec.rate); s.at = t;
    if (s.n < 1) return false; s.n -= 1; return true;
  } };
}

// ------------------------------------------------------------------------------------------------ who gets which event
// The sim's events (js/sim/*.js events.push) as the server routes them to each page (room.js):
//   ALL   — the world everyone keeps a copy of (buildings, gates, trees, the Keep, waves, the co-op news)
//   SEAT  — only the seat it names (its town numbers, its toasts, its hero's moments)
//   NEAR  — only pages whose view is near where it happened (missiles, hits, deaths far off) — or about their own seat
//   DROP  — never sent (the sim's own bookkeeping: formation slots, settling)
export const EVENT_ROUTE = {
  ALL: new Set(['item+', 'item-', 'b+', 'b-', 'b', 'gate', 'tree', 'cell', 'fire+', 'fire-', 'wave', 'strength', 'victory', 'defeat', 'defeatSoon', 'boss', 'hero', 'empire', 'hired', 'fired', 'pay', 'gift', 'share', 'paid', 'fallen', 'heroFallen', 'deserted', 'era',
    // R7: the quest givers, the towns' events, the Black Obelisk, rebel camps and their war bands
    'giver', 'giver-', 'campAttack', 'campEnd', 'wagon', 'wagonEnd', 'obelisk', 'rebelCamp', 'rebelBand',
    // R8: the vote, the Iron Regent's fight (its phases, his advisers, the Judgement rings)
    'vote', 'voteOver', 'difficulty', 'bossFight', 'bossPhase', 'bossCall', 'bossWarn', 'bossJudge',
    // R9: the wonders' warnings (everyone sees the Falling Star coming and a rift opening), great blasts
    'wonder', 'launched', 'blast', 'rift-']),
  SEAT: new Set(['emp', 'say', 'tick', 'age', 'ageStart', 'spent', 'book', 'built', 'unpacked', 'trained', 'wood', 'rank', 'levelup', 'heroDown', 'camp', 'rested', 'revived', 'taunt', 'research', 'researched', 'profile', 'power', 'boarded', 'landed',
    'bag', 'bought', 'sold', 'used', 'combined', 'pitched', 'forged', 'brewed', 'sacrificed', 'gifted', 'towerUp', 'hiredMerc', 'tp', 'toggled', 'heroType', 'inv', 'spirit',
    'quest', 'questMonster', 'handIn', 'rats', 'plague', 'boom', 'plagueEnd', 'boomEnd']),
  NEAR: new Set(['shot', 'boom', 'dmg', 'died', 'creeps', 'respawn', 'grew', 'shrank', 'upgraded', 'miss', 'stun', 'heal',
    'cast', 'pulse', 'wave', 'ray', 'burst', 'trap', 'buff', 'seen', 'inside', 'outside', 'travelled', 'called', 'templeSpell',
    'questPaid', 'rebelBuild',
    // R8: the foes' casts, falling fire, a Spell Shield's block
    'fcast', 'fwarn', 'fland', 'blocked',
    // R10: a building repaired to full life
    'mended']),
  DROP: new Set(['order', 'reface', 'settled', 'attack', 'bp', 'roll']),
};

// ------------------------------------------------------------------------------------------------ seat looks
/** Each seat's cloth colour (seat % 8; seat 0 is solo's red). Seats beyond eight share colours: their names tell them apart. */
export const SEAT_TEAMS = ['#d23a30', '#2f6fd0', '#3a9a3a', '#d0a020', '#8a4ac0', '#2aa0a0', '#e0702a', '#d8d8d0'];
/** The mark under an ally's people (yours are always blue, foes red / orange — lessons rule 104a: never those). */
export const ALLY_MARKS = ['#46d06a', '#3fd8e0', '#b07aff', '#f0f0f0', '#a8e04a', '#ff8ad8', '#c8b0ff', '#e0c8a0'];
export const MINE_MARK = '#2f8cff';
