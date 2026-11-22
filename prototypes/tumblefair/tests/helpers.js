// A pretend server for tests: a hub on a clock the test moves by hand, and fake phones that record what they are sent.
import { readFileSync } from 'node:fs';
import { phaseAt as ccPhaseAt } from '../js/games/copycat-cha-cha/sim.js';
import { fileURLToPath } from 'node:url';
import { createHub } from '../js/sim/hub.js';
import { createProfiles } from '../js/sim/profiles.js';
import { cleanLook } from '../../thousandvale/js/sim/looks.js';
import { PROTOCOL, TICK_MS } from '../js/shared/protocol.js';
import { GAMES } from '../js/games/index.js';
import { runBall as prRun } from '../js/games/portal-routing/sim.js';
import { RULE as wrRule } from '../js/games/word-relay/sim.js';
import { WORDS as wrWords } from '../js/games/word-relay/words.js';
import { createSpinner as mwSpinner, angleAt as mwAngle, judge as mwJudge, LEVEL as mwLevel } from '../js/games/mummy-wrap/sim.js';
import { SPOTS as hfSpots, PLAY as hfPlay } from '../js/games/hoop-frenzy/sim.js';
import { SPOTS as lsSpots, PH as lsPH } from '../js/games/letter-shot/sim.js';
import { idealPower as hkIdeal } from '../js/games/hoops-kit.js';
import { balloonAt as bdAt, FLY_S as bdFly } from '../js/games/balloon-darts/sim.js';
import { targetAt as ptAt } from '../js/games/pie-toss/sim.js';
import { shift as rtShift, TW as rtTW, AIM_X as rtAimX } from '../js/games/ring-toss/sim.js';
import { appleX as abX, settle as abSettle, bite as abBite, newLane as abLane } from '../js/games/apple-bobbing/sim.js';
import { perfectPizza as pzPerfect } from '../js/games/pizza-chef/sim.js';
import { critterAt as wtCritter } from '../js/games/wagon-trail/sim.js';

import { bestTime as fdBest } from '../js/games/fair-darts/sim.js';
import { legal as tpLegal } from '../js/games/tower-pull/sim.js';
import { aimAt as caAim, goblinAt as caAt } from '../js/games/castle-archers/sim.js';
import { buildTrack as ddTrack, slopeAt as ddSlope } from '../js/games/dirt-dash/sim.js';
import { bestTarget as ccBest } from '../js/games/crane-claw/sim.js';
import { ballAfter as cbBall } from '../js/games/cups-and-ball/sim.js';
import { buildPath as ptrBuild, newTracer as ptrNew, traceStep as ptrStep, advance as ptrAdv } from '../js/games/path-trace/sim.js';
import { bestFor as pfBest } from '../js/games/pumpkin-fling/sim.js';
import { answerOf as mlAnswer, LEVELS as mlLevels } from '../js/games/monster-line-up/sim.js';
import { bestOutfit as mmBest, SLOTS as mmSlots } from '../js/games/monster-makeover/sim.js';
import { eyeX as cbEyeX, eyeD as cbEyeD, settle as cbSettle, bite as cbBite, newLane as cbLane } from '../js/games/cauldron-bobbing/sim.js';
import { moved as pwMoved } from '../js/games/patchwork-pal/sim.js';
import { planShot as fgPlan } from '../js/games/fairway-golf/sim.js';
import { hydrate as fgHydrate, LIES as fgLies } from '../js/games/fairway-golf/course.js';
import { THEMES as ssThemes, SLOTS as ssSlots, OPTIONS as ssOptions, fits as ssFits } from '../js/games/snowman-styling/sim.js';
import { picOf as pkPicOf } from '../js/games/present-peek/sim.js';
const json = p => JSON.parse(readFileSync(fileURLToPath(new URL('../' + p, import.meta.url)), 'utf8'));
export const DATA = { boards: { fairground: json('data/boards/fairground.json'), pier: json('data/boards/pier.json') }, chance: json('data/chance.json'), cosmetics: json('data/cosmetics.json') };

export function world({ seed = 7, report = () => {}, start = 1000, ratings = undefined, fresh = undefined } = {}) {
  let t = start, n = 0;
  const profiles = createProfiles({ cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'tok' + (++n), now: () => t });
  const hub = createHub({ now: () => t, data: DATA, profiles, seed, report, ...(ratings ? { ratings: () => ratings } : {}), ...(fresh ? { fresh: () => fresh } : {}) });
  const phones = [];
  /** A fake phone. `bot: true` makes it play: it rolls, votes and presses things so a match can run to the end. */
  function phone({ token = null, bot = true } = {}) {
    const P = { got: [], last: {}, room: null, me: null, pid: null, phase: null, open: true, bot, seq: 0, game: null };
    const h = hub.accept({ ip: '10.0.0.' + (phones.length + 1), send: s => { if (!P.open) return; const m = JSON.parse(s); P.got.push(m); P.last[m.t] = m; on(m); } });
    P.send = m => h.message(JSON.stringify(m));
    P.close = () => { P.open = false; h.close(); };
    function on(m) {
      if (m.t === 'welcome') { P.token = m.token; P.me = m; }
      if (m.t === 'me') P.me = { ...P.me, ...m };
      if (m.t === 'wallet') P.me = { ...P.me, coins: m.coins };
      if (m.t === 'room') { P.room = m; P.pid = m.you; P.phase = m.phase; }
      if (m.t === 'phase') { P.phase = m.phase; if (m.phase === 'intro') P.game = m.game; }
    }
    /** What a bot does each tick. */
    P.act = () => {
      if (!P.bot || !P.open || !P.room) return;
      const seat = P.room.members.find(x => x.pid === P.pid)?.seat;
      if (seat == null) return;
      if (P.phase === 'board') { const b = P.last.bd; if (b?.ev === 'turn' && b.pid === P.pid) { P.last.bd = null; P.send({ t: 'roll' }); } if (b?.ev === 'ask' && b.pid === P.pid) { P.last.bd = null; P.send({ t: 'choose', i: 0 }); } }
      if (P.phase === 'vote' && !P.voted) { P.voted = true; P.send({ t: 'vote', i: (P.pid + P.room.match.round) % P.last.phase.options.length }); }
      if (P.phase !== 'vote') P.voted = false;
      if (P.phase === 'intro' || P.phase === 'results' || P.phase === 'final') { if (P.skipFor !== P.last.phase) { P.skipFor = P.last.phase; P.send({ t: 'skip' }); } }
      if (P.phase === 'game') {
        const meta = GAMES[P.game].meta;
        if (meta.kind === 'arena') { const a = (t / 700 + P.pid * 2.1); P.send({ t: 'in', s: ++P.seq, mx: Math.sin(a), mz: Math.cos(a * 0.7), b: (P.seq % 9 === 0) ? 1 : 0 }); }
        else P.botAct?.(P, meta);
      }
    };
    P.send({ t: 'hello', v: PROTOCOL, ...(token ? { token } : {}) });
    phones.push(P); return P;
  }
  function run(ms, until = null) {
    for (let e = 0; e < ms; e += TICK_MS) { t += TICK_MS; for (const p of phones) p.act(); hub.tick(); if (until && until()) return true; }
    return !until;
  }
  return { hub, profiles, phone, run, phones, get now() { return t; }, advance: ms => { t += ms; } };
}
/** Presses that make sense in each non-arena game, so bots can finish them. One entry per game id. */
export const UI_BOTS = {
  // ---- Expansion 1, M5 (more of what you love) ----
  // funhouse-mirrors: one warp (different per player), Done; then votes for the next mirror along that is not its own
  'funhouse-mirrors': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me) return;
    if (g.phase === 'warp' && !k.fmW) { k.fmW = true; const q = P.pid % 4; P.send({ t: 'act', a: 'warp', d: { tall: q - 1, wide: 1 - q, bulge: q % 3, twist: 0, wobble: q % 2, tint: q, prop: q + 1 } }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.fmV && me.mine != null && g.show?.length > 1) { k.fmV = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.show.length }); }
  },
  // mystic-fortunes: picks a card for every blank (a different card per player), Done; then votes for the next fortune along
  'mystic-fortunes': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me?.hand) return;
    if (g.phase === 'fill' && !k.mfF) { k.mfF = true; me.hand.forEach((h, b) => P.send({ t: 'act', a: 'pick', d: { b, c: h[P.pid % h.length] } })); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.mfV && me.mine != null && me.mine >= 0 && g.list?.length > 1) { k.mfV = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.list.length }); }
  },
  // tip-the-scales: one guess a round (a different number per player, it cannot see the answer), locked in
  'tip-the-scales': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'guess' || !g.thing || !k || k.tsR === g.round) return; k.tsR = g.round; P.send({ t: 'act', a: 'guess', d: { n: 10 * (P.pid % 4 + 1) + g.round * 7, ok: true } }); },
  // ---- Winter Fair (Expansion 1, M6) ----
  // cocoa-pour: pours once a round, a little off the line (a different miss per player, so the scores differ)
  'cocoa-pour': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'pour' || !g.pot || !k || k.cpR === g.round) return; k.cpR = g.round; const [kind, rate, line] = g.pot; let lo = 0, hi = 12000; const lv = ms => { const t = ms / 1000; return kind === 'speedy' ? rate * 0.55 * t * t : kind === 'glug' ? rate * (t + 0.85 * Math.sin(t * 7) / 7) : rate * t; }; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (lv(m) < line + (P.pid % 4) * 2) lo = m; else hi = m; } P.send({ t: 'act', a: 'pour', d: Math.round(lo) }); },
  // snowman-styling: wears a theme-fitting piece in every slot (every third slot a different one), says ready; then
  // votes for the next snowman along that is not its own
  'snowman-styling': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me) return;
    if (g.phase === 'dress' && !k.ssDone) { k.ssDone = true; const th = ssThemes[g.th]; ssSlots.forEach((s, i) => { const n = ssOptions[s.id].length, fit = ssOptions[s.id].findIndex((o, j) => ssFits(th, i, j)); P.send({ t: 'act', a: 'wear', d: { s: i, i: (P.pid + i) % 3 === 0 ? (fit + 1) % n : fit } }); }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.ssVoted && me.mine != null && g.show) { k.ssVoted = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.show.length }); }
  },
  // present-peek: once 2-3 strips are off, reads the toy from the picture key and taps it (every third present a wrong one)
  'present-peek': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'peek' || !k || k.pkR === g.r || (g.off ?? 0) < 2 + (P.pid % 2)) return;
    const init = k.pkInit || (k.pkInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.pkR = g.r; const a = g.opts.indexOf(pkPicOf(g.k, g.r, init.salt));
    P.send({ t: 'act', a: 'pick', d: (P.pid + g.r) % 3 === 0 ? (a + 1) % 4 : a });
  },
  // twinkle-tree: remembers the pattern while the tree shows it, then taps it back every 0.3 s (even players slip on
  // the last light of every other round)
  'twinkle-tree': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'show' && g.pat) k.twPat = g.pat;
    if (g.phase !== 'play' || !k.twPat || !g.p?.[P.pid]) return;
    const [pos, st] = g.p[P.pid]; if (st !== 0 || k.twSent === g.r + ':' + pos) return;
    k.twT = (k.twT || 0) + 1; if (k.twT % 6) return;
    k.twSent = g.r + ':' + pos; const want = +k.twPat[pos], slip = P.pid % 2 === 0 && pos === g.len - 1 && g.r % 2 === 1;
    P.send({ t: 'act', a: 'tap', d: slip ? (want + 1) % 6 : want });
  },
  // ---- round 12 memory games ----
  // prize-shelf: writes down the shelf while it is shown, then taps the tray prizes it saw (even players get one wrong
  // first whenever two or more are missing, so the scores differ)
  'prize-shelf': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'study' && g.shelf) { k.psMem = g.shelf; k.psR = g.round; }
    if (g.phase !== 'pick' || !g.tray || k.psDone === g.round) return; k.psDone = g.round;
    const saw = k.psR === g.round ? k.psMem : [], right = g.tray.map((p, i) => (saw.includes(p) ? i : -1)).filter(i => i >= 0);
    const wrong = g.tray.findIndex(p => !saw.includes(p)), picks = P.pid % 2 === 0 && g.need > 1 && wrong >= 0 ? [wrong, ...right] : right;
    for (const i of picks.slice(0, g.need)) P.send({ t: 'act', a: 'pick', d: i });
  },
  // pair-panic: remembers every card it has seen face up (the peek and every flip); flips a known pair, else a card it
  // has not seen, about every 0.4 s (odd players remember only half the peek)
  'pair-panic': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    const mem = k.ppMem || (k.ppMem = new Map());
    if (g.b !== k.ppB) { k.ppB = g.b; mem.clear(); }
    if (g.phase === 'peek' && g.peek) g.peek.forEach((p, i) => { if (P.pid % 2 === 0 || i % 2 === 0) mem.set(i, p); });
    if (g.phase !== 'play' || !g.up) return;
    for (const [i, p] of g.up) mem.set(i, p); for (const i of g.gone) mem.delete(i);
    k.ppT = (k.ppT || 0) + 1; if (k.ppT % 8 || g.lock.includes(P.pid)) return;
    const init = k.ppInit || (k.ppInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const busy = new Set(g.up.map(u => u[0])), gone = new Set(g.gone), free = [...Array(init.cols * init.rows).keys()].filter(i => !busy.has(i) && !gone.has(i));
    if (!free.length) return;
    const mine = g.up.filter(u => u[2] === P.pid), unk = free.filter(i => !mem.has(i)), any = (unk.length ? unk : free)[(k.ppT + P.pid) % (unk.length || free.length)];
    let pick = any;
    if (mine.length === 1) pick = free.find(i => mem.get(i) === mine[0][1]) ?? any;
    else if (!mine.length) { const seen = new Map(); for (const i of free) if (mem.has(i)) { if (seen.has(mem.get(i))) { pick = seen.get(mem.get(i)); break; } seen.set(mem.get(i), i); } }
    else return;
    P.send({ t: 'act', a: 'flip', d: pick });
  },
  // order-up: reads every bubble while they are up, then serves each customer at the counter what it read, one order
  // a second (even players forget the last item of every third order)
  'order-up': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'show' && g.orders) { k.ouMem = new Map(g.who.map((c, i) => [c, g.orders[i]])); k.ouR = g.round; }
    if (g.phase !== 'serve' || !g.k || k.ouR !== g.round) return;
    const kk = g.k[P.pid]; if (kk >= g.n || k.ouSent === g.round + ':' + kk) return;
    k.ouT = (k.ouT || 0) + 1; if (k.ouT % 20) return; k.ouSent = g.round + ':' + kk;
    let items = k.ouMem.get(g.who[g.queue[kk]]) || [0]; if (P.pid % 2 === 0 && kk % 3 === 2 && items.length > 1) items = items.slice(0, -1);
    P.send({ t: 'act', a: 'serve', d: { r: g.round, k: kk, items } });
  },
  // ---- round 12 Halloween games (fork A) ----
  // cauldron-bobbing: counts its own clock from 'play', bites when its eyeball is under its face AND up (every fourth
  // eyeball it ignores the bob, so it gets a "too deep" now and then), and leaves the toad alone
  'cauldron-bobbing': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || g.phase === 'count' || !k) return;
    const init = k.cbInit || (k.cbInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.cbT = (k.cbT ?? -0.05) + 0.05; const t = Math.max(0, k.cbT - 0.05); if (t > init.play) return;
    const L = k.cbLane || (k.cbLane = cbLane()); cbSettle(L, init.eyes, t);
    const e = init.eyes[L.k]; if (!e || e.kind === 'toad' || t < L.from || t < L.stun) return;
    const s = t - L.from, x = Math.abs(cbEyeX(e, s)), d = cbEyeD(e, s), z = init.zone[e.kind], sloppy = (L.k + P.pid) % 4 === 0 && L.deep < 5;
    if (x > z * 0.8 || (!sloppy && d < init.surface[e.kind] + 0.08)) return;
    const kk = L.k; cbBite(L, init.eyes, t, init.zone); P.send({ t: 'act', a: 'bite', d: { k: kk, t } });
  },
  // shifty-portraits: remembers the wall it studied, then taps the portraits that differ (player 2 of every pair
  // taps one wrong portrait on two-change rounds, so the scores are not all equal)
  'shifty-portraits': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'study' && g.wall) k.spMem = g.wall;
    if (g.phase !== 'guess' || !g.wall || !k.spMem || k.spR === g.round) return; k.spR = g.round;
    const d = g.wall.map((p, i) => p.join() !== k.spMem[i].join() ? i : -1).filter(i => i >= 0);
    const picks = P.pid % 2 === 0 && g.need > 1 ? [d[0], g.wall.findIndex((_, i) => !d.includes(i))] : d;
    for (const i of picks.slice(0, g.need)) P.send({ t: 'act', a: 'tap', d: i });
  },
  // patchwork-pal: remembers where each part was shown, then pins it there (on the face as it now hangs), a few units
  // off (more off for some players)
  'patchwork-pal': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'show' && g.parts) k.pwMem = g.parts;
    if (g.phase !== 'place' || !k.pwMem || k.pwN === `${g.round}:${g.n}`) return; k.pwN = `${g.round}:${g.n}`;
    const q = k.pwMem.find(x => x.k === g.cur); if (!q) return;
    const t = pwMoved([q.x, q.y], g.hang), off = 1 + (P.pid % 4) * 2.5;
    P.send({ t: 'act', a: 'pin', d: { n: g.n, p: [Math.min(159, t[0] + off), Math.max(1, t[1] - off / 2)] } });
  },
  // ---- round 12 Halloween games (fork B) ----
  // pumpkin-fling: aims a little short of the wall (or at the bucket), with this fling's wind, once its pumpkin has landed
  'pumpkin-fling': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g?.go || g.busy?.[P.pid] || (g.n?.[P.pid] ?? 3) >= 3 || !k) return;
    const init = k.pfInit || (k.pfInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    P.pfT = (P.pfT || 0) + 1; if (P.pfT % 5) return;
    const n = g.n[P.pid], target = (P.pid + n) % 3 === 0 ? init.buckets[n] : init.wall - 6 - (P.pid % 3) * 4, b = pfBest(target, init.winds[n]);
    P.send({ t: 'act', a: 'fling', d: { p: b.p, a: b.a } });
  },
  // monster-line-up: counts (reads the monsters in the state) and taps the answer, wrong about one time in four
  'monster-line-up': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'q' || !k || k.mlR === g.round) return; k.mlR = g.round;
    const a = mlAnswer(g.ms, g.q, 1, 0.01), i = (P.pid + g.round) % 4 === 0 ? (a + 1) % g.ms.length : a;
    P.send({ t: 'act', a: 'pick', d: { i: Math.max(0, i), ms: 1200 + (P.pid % 3) * 500 } });
  },
  // monster-makeover: dresses every wish from the shared tray (some players skip one), says done, then votes for the next look along
  'monster-makeover': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me?.outfit) return;
    const init = k.mmInit || (k.mmInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init?.tray) return;
    if (g.phase === 'dress' && !k.mmDressed) { k.mmDressed = true; const o = mmBest(init.tray, init.req); mmSlots.forEach((s, j) => { if (o[s] >= 0 && (j + P.pid) % 5) P.send({ t: 'act', a: 'wear', d: { s, i: o[s] } }); }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.mmVoted && me.mine != null && me.mine >= 0) { k.mmVoted = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.show.length }); }
  },
  // ---- round 12 new games, batch 3 (flood-rush, monster-rampage, zombie-survival are arena games) ----
  // crane-claw: when its claw is free, drops on the middle of the best prize (every other bot a little off centre)
  'crane-claw': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k || (g.gl?.[P.pid] ?? 0) <= 0 || g.gr?.[P.pid] || g.el < (k.ccNext ?? 0.8)) return;
    const heap = g.hp?.[P.pid]; if (!heap?.length) return;
    const best = ccBest(heap.map(([id, kk, x, y]) => ({ id, k: kk, x, y }))); if (!best) return;
    k.ccNext = g.el + 1.4 + (P.pid % 3) * 0.3; P.send({ t: 'act', a: 'drop', d: { x: best.x + (P.pid % 2) * 2.5, y: best.y } });
  },
  // cups-and-ball: follows the ball through the moves in the state and taps that cup; even pids slip every third round
  'cups-and-ball': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.ph !== 'guess' || !k || k.cbDone === g.r) return;
    P.cbT = (P.cbT || 0) + 1; if (P.cbT % (4 + P.pid)) return;
    const right = cbBall({ n: g.n, start: g.st, mv: g.mv }), slip = P.pid % 2 === 0 && g.r % 3 === 2;
    k.cbDone = g.r; P.send({ t: 'act', a: 'pick', d: { i: slip ? (right + 1) % g.n : right, r: g.r } });
  },
  // path-trace: steers its own dot (the sim's advance, as a phone does) up the middle of the path, a tick at a time
  'path-trace': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'go' || !k) return;
    const init = k.ptrInit || (k.ptrInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (k.ptrR !== g.r) { k.ptrR = g.r; k.ptrP = ptrBuild(init.specs[g.r], init.level); k.ptrT = ptrNew(k.ptrP); k.ptrK = 0; }
    const out = [], k0 = k.ptrK;
    while (k.ptrK <= g.tick && out.length < 6) { const d = ptrStep(k.ptrP, k.ptrT, { speed: 40 + (P.pid % 3) * 5, rnd: () => 0.5 }); ptrAdv(k.ptrT, d[0], d[1], k.ptrP, init.level); out.push(d); k.ptrK++; }
    if (out.length) P.send({ t: 'act', a: 'tr', d: { k: k0, d: out } });
  },
  // ---- round 12 new games, batch 1 (wizard-duel is an arena game) ----
  // fair-darts: throws at the moment (in the last half second) its aim ring was closest to the bull, every 1.2 s or so
  'fair-darts': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.fdInit || (k.fdInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const n = g.n?.[P.pid] ?? 0; if (n >= init.darts || g.el < (k.fdNext ?? 0.5)) return;
    const path = init.paths[init.order.indexOf(P.pid)]?.[n]; if (!path) return;
    const t = fdBest(path, Math.max(0, g.el - 0.4, (k.fdLast ?? -9) + init.cool + 0.02), g.el);
    k.fdLast = t; k.fdNext = g.el + 1 + (P.pid % 3) * 0.2; P.send({ t: 'act', a: 'throw', d: { t: Math.round(t * 1000) / 1000 } });
  },
  // tower-pull: on its turn grabs the safest block, then pulls with the marker in the middle (a quarter period later)
  'tower-pull': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'turn' || g.who !== P.pid || !k) return;
    const init = k.tpInit || (k.tpInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (!g.pk && k.tpTurn !== g.k) { const o = tpLegal(g.tw.split('').map(Number))[P.pid % 2]; if (!o) return; k.tpTurn = g.k; P.send({ t: 'act', a: 'pick', d: { lv: o[0], s: o[1], t: g.el } }); return; }
    if (g.pk && k.tpPulled !== g.k && g.el >= g.pk[2] + 0.5) { k.tpPulled = g.k; P.send({ t: 'act', a: 'pull', d: { t: Math.round((g.pk[2] + init.level.period / 4) * 1000) / 1000 } }); }
  },
  // castle-archers: about once a second, a solved arc at the goblin nearest the gate (a different one per player)
  'castle-archers': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k || !g.gb?.length || g.el < (k.caNext ?? 0)) return;
    const init = k.caInit || (k.caInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.caNext = g.el + 0.9 + (P.pid % 3) * 0.15;
    const list = g.gb.map(r => init.goblins[r[0]]).sort((a, b) => caAt(a, g.el, init.level).x - caAt(b, g.el, init.level).x), gb = list[P.pid % Math.min(2, list.length)];
    const aim = caAim(gb, init.archers[P.pid], g.el, init.winds[g.w] || 0, init.level);
    if (aim) P.send({ t: 'act', a: 'shoot', d: { a: aim.a, p: aim.p } });
  },
  // dirt-dash: gas all the way, LEAN when the front lifts, in the air spins back to level with the ground
  'dirt-dash': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.ddInit || (k.ddInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const H = k.ddH || (k.ddH = ddTrack(init.features)), row = g.bk?.[P.pid]; if (!row) return;
    k.ddT = (k.ddT || 0) + 1; if (k.ddT % 2) return;
    const [x, , ang, flags] = row, d = Math.atan2(Math.sin(ang - ddSlope(H, x)), Math.cos(ang - ddSlope(H, x)));
    const inp = flags & 1 ? { g: d < -0.25 ? 1 : 0, l: d > 0.25 ? 1 : 0 } : { g: 1, l: flags & 8 ? 1 : 0 };
    P.send({ t: 'act', a: 'in', d: { k: Math.round(g.el / 0.05), ...inp } });
  },
  // ---- round 11 fair games (bumper-boats + downhill-derby are arena games; these three are screens) ----
  // carousel-recall: writes down each lit animal during the show, then taps them back (every second player slips at 5)
  'carousel-recall': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return; const seen = k.crSeen || (k.crSeen = []);
    if (g.phase === 'show' && g.lit >= 0) seen[g.k] = g.lit;
    if (g.phase !== 'go' || g.out.includes(P.pid) || g.done.includes(P.pid)) return;
    P.crT = (P.crT || 0) + 1; if (P.crT % 5) return;
    const i = g.prog[P.pid], slip = P.pid % 2 === 0 && i >= 4, n = (k.crInit || (k.crInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init))?.animals || 5;
    P.send({ t: 'act', a: 'tap', d: { r: g.round, i: slip ? ((seen[i] ?? 0) + 1) % n : seen[i] ?? 0 } });
  },
  // pie-toss: about once a second, throws where a face that is up WILL be when the pie lands (never at Granny)
  'pie-toss': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.ptInit || (k.ptInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (k.ptLast != null && g.el - k.ptLast < 1) return;
    const t = g.el, T = t + init.flight;
    const c = init.targets.map(c2 => [c2, ptAt(c2, T)]).find(([c2, p]) => p && p.up >= 1 && c2.kind !== 'granny' && p.x > 6 && p.x < init.bw - 6); if (!c) return;
    k.ptLast = t; P.send({ t: 'act', a: 'throw', d: { x: c[1].x + (P.pid % 3) * 3, y: c[1].y, t } });
  },
  // ring-toss: aims for a bottle where it will be when the ring lands; one ring a second and a half
  'ring-toss': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k || (g.n?.[P.pid] ?? 0) >= 8) return;
    const init = k.rtInit || (k.rtInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (k.rtLast != null && g.el - k.rtLast < 1.5) return;
    const t = g.el, n = g.n?.[P.pid] ?? 0, b = init.bottles[(P.pid * 3 + n * 5) % init.bottles.length];
    const x = b.x + rtShift(init.table, t + init.flight) - (init.winds[n] || 0) * (0.4 + 0.6 * (b.d + 8) / 72);
    k.rtLast = t; P.send({ t: 'act', a: 'toss', d: { aim: Math.max(-1, Math.min(1, (x - rtTW / 2) / rtAimX)), p: (b.d + 8) / 72, t } });
  },
  // ---- round 11 silly games (balloon-darts, photo-booth, duck-derby, sketchy-copy; water-balloon-ambush is arena) ----
  // balloon-darts: a dart about every 0.7 s at a balloon that is not BOOM, aimed where it will be when the dart lands
  'balloon-darts': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.bdInit || (k.bdInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (g.el < (k.bdNext ?? 0)) return; k.bdNext = g.el + 0.6 + (P.pid % 3) * 0.1;
    const gone = new Set(g.p.map(([id]) => id)), at = g.el + bdFly, b = init.balloons.find(x => !gone.has(x.id) && x.c !== 'boom' && bdAt(x, at) && bdAt(x, at)[1] < init.bh - 6);
    if (b) { const [x, y] = bdAt(b, at); P.send({ t: 'act', a: 'throw', d: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, t: g.el } }); }
  },
  // photo-booth: strikes the card's pose once a photo (every third photo, odd players get it a little wrong)
  'photo-booth': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'pose' || !k || k.pbR === g.round) return; k.pbR = g.round; P.send({ t: 'act', a: 'set', d: { m: (g.round % 3 === 0 && P.pid % 2) ? (g.card ^ 8) : g.card, t: g.el } }); },
  // duck-derby: a steady stroke every 0.35 s (left, right, left…), steering back when the current carries it off
  'duck-derby': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return; if (g.el < (k.ddNext ?? 0)) return; k.ddNext = g.el + 0.33 + (P.pid % 3) * 0.03;
    const x = g.d?.[P.pid]?.[1] ?? 0; let s = k.ddSide || 'L'; if (Math.abs(x) > 0.3) s = x > 0 ? 'L' : 'R'; else k.ddSide = s === 'L' ? 'R' : 'L'; P.send({ t: 'act', a: 'p', d: { s, t: g.el } }); },
  // sketchy-copy: draws a circle (a bigger one for each player) and says done, once a doodle
  'sketchy-copy': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'draw' || !k || k.skR === g.round) return; k.skR = g.round;
    const r = 40 + (P.pid % 4) * 15, hx = v => Math.round(v).toString(16).padStart(2, '0'); P.send({ t: 'act', a: 'ink', d: { s: 0, p: Array.from({ length: 24 }, (_, i) => hx(128 + Math.cos(i / 23 * 6.283) * r) + hx(128 + Math.sin(i / 23 * 6.283) * r)).join('') } }); P.send({ t: 'act', a: 'done', d: true }); },
  // letter-shot (basketball): the setter picks a mark by seat, anyone whose shot it is shoots near the ideal power
  'letter-shot': P => { const g = P.last.s?.g; if (!g || !g.r) return; const intro = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro'); if (P.lsFor !== intro) { P.lsFor = intro; P.lsI = intro?.init?.who?.findIndex(w => w.pid === P.pid); } const i = P.lsI; if (i == null || i < 0 || g.r[i][1]) return; P.lsT = (P.lsT || 0) + 1; if (P.lsT % 8) return;
    if (g.ph === lsPH.PICK && g.s === i) P.send({ t: 'act', a: 'pick', d: (P.pid + g.left) % lsSpots.length });
    else if ((g.ph === lsPH.SET && g.s === i) || (g.ph === lsPH.COPY && g.s !== i && !g.r[i][2])) P.send({ t: 'act', a: 'shoot', d: { p: Math.min(1, hkIdeal(lsSpots[g.sp].d) + ((P.pid % 3) - 1) * 0.05) } }); },
  // hoop-frenzy (basketball): shoot whenever the ball is back, close to this mark's ideal power (a little off per player)
  'hoop-frenzy': P => { const g = P.last.s?.g; if (!g?.go) return; const row = g.st?.[P.pid]; if (!row || row[2]) return; P.hfT = (P.hfT || 0) + 1; if (P.hfT % 4) return; P.send({ t: 'act', a: 'shoot', d: { p: Math.min(1, hkIdeal(hfSpots[row[0] % hfSpots.length]) + ((P.pid % 3) - 1) * 0.03), ht: Math.max(0, hfPlay - g.left) } }); },
  // pier-pressure (fishing): cast when idle, tap tap a snag, tap a fish once its bite time has come, dodge junk once it shows
  'pier-pressure': P => { const g = P.last.s?.g; if (!g || g.phase !== 'play') return; const row = g.l?.[P.pid]; if (!row) return; P.ppT = (P.ppT || 0) + 1; const [st, , , , , , v] = row;
    if (st === 0 || (st === 2 && P.ppT % 3 === 0)) { P.send({ t: 'act', a: 'tap' }); return; }
    if (st === 1 && v && P.ppV !== v[0]) { const junk = ['soggy-boot', 'rusty-kettle', 'weed-tangle'].includes(v[1]); if (g.el >= (junk ? v[2] : v[5] ?? Infinity)) { P.ppV = v[0]; P.send({ t: 'act', a: 'tap' }); } } },
  // long-drive (golf, port 8476): swings whenever its ball is down — a strong, slightly different strike per player
  // fairway-golf (Golf mode, 'fairway'): plans each shot with the real physics (planShot) and swings it a little
  // off, like a decent player: power within ~2%, the needle near the middle, the aim a hair out
  'fairway-golf': P => {
    const g = P.last.s?.g; if (!g?.go) return;
    const row = g.b?.find(r => r[0] === P.pid); if (!row || row[3] !== 0) return;
    if (P.fgSent === row[4] && (P.fgWait = (P.fgWait || 0) + 1) < 60) return;
    let m = null; for (let j = P.got.length - 1; j >= 0 && !m; j--) if (P.got[j].t === 'phase' && P.got[j].phase === 'intro') m = P.got[j];
    if (!m || m.game !== 'fairway-golf') return;
    if (P.fgIntro?.m !== m) P.fgIntro = { m, init: m.init, H: fgHydrate(m.init.layout) };
    const intro = P.fgIntro;
    const i = intro.init, k = (P.fgK = (P.fgK || 0) + 1), wob = j => Math.sin(k * 12.9898 + P.pid * 78.233 + j) * 0.5;
    const plan = fgPlan(intro.H, { x: row[1], y: row[2] }, fgLies[row[5]], i.wind, i.level);
    P.fgSent = row[4]; P.fgWait = 0;
    P.send({ t: 'act', a: 'swing', d: { c: plan.c, p: Math.max(0, Math.min(1, Math.round((plan.p + wob(1) * 0.03) * 1000) / 1000)), a: Math.round(wob(2) * 0.08 * 100) / 100, aim: Math.round((plan.aim + wob(3) * 0.004) * 10000) / 10000 } });
  },
  'long-drive': P => { const g = P.last.s?.g; if (!g?.go || g.busy?.[P.pid] || (g.n?.[P.pid] ?? 3) >= 3) return; P.ldT = (P.ldT || 0) + 1; if (P.ldT % 6) return; P.send({ t: 'act', a: 'swing', d: { p: 0.8 + (P.pid % 3) * 0.05, a: ((P.pid % 3) - 1) * 0.1, aim: 0 } }); },
  // ---- round 8 (port 8486): odd-one-out, crow-count, higher-or-lower, shape-sorter, number-climb, potion-mixer, mummy-wrap ----
  // odd-one-out: finds the odd one every half second or so (a different pace per player), now and then taps a wrong cell
  'odd-one-out': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.ooInit || (k.ooInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.ooT = (k.ooT || 0) + 1; if (k.ooT % (8 + P.pid % 4 * 3)) return;
    const at = g.at[P.pid], Q = init.puzzles[at]; if (!Q) return;
    k.ooN = (k.ooN || 0) + 1; P.send({ t: 'act', a: 'tap', d: { k: at, i: k.ooN % 7 === 0 ? (Q.o + 1) % (Q.n * Q.n) : Q.o } });
  },
  // crow-count: counts the crows from the script while watching, guesses that (off by one for every other player)
  'crow-count': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'watch' && g.script) { const sc = g.script; k.ccN = sc.start.length + sc.ev.filter(e => e[1] === 'i').length - sc.ev.filter(e => e[1] === 'o').length; }
    if (g.phase === 'guess' && k.ccR !== g.round && k.ccN != null) { k.ccR = g.round; P.send({ t: 'act', a: 'guess', d: { n: k.ccN + (P.pid % 2), ok: true } }); }
  },
  // higher-or-lower: low card -> higher, high card -> lower, a middle card banks (once a flip)
  'higher-or-lower': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'pick' || !k || k.hlF === g.flip) return;
    k.hlF = g.flip; P.send({ t: 'act', a: 'pick', d: g.card <= 6 ? 'hi' : g.card >= 8 ? 'lo' : 'bank' });
  },
  // shape-sorter: sorts the toy it is on every few ticks (a different pace per player), now and then into the wrong bin
  'shape-sorter': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.ssInit || (k.ssInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.ssT = (k.ssT || 0) + 1; if (k.ssT % (9 + P.pid % 4 * 2)) return;
    const at = Math.max(g.at[P.pid], k.ssAt ?? 0), b = init.toys[at]; if (b == null) return;
    k.ssAt = at + 1; P.send({ t: 'act', a: 'sort', d: { k: at, b: at % 11 === 10 ? (b + 1) % init.bins.length : b } });
  },
  // number-climb: taps its next number every few ticks
  'number-climb': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'climb' || !k) return;
    k.ncT = (k.ncT || 0) + 1; if (k.ncT % (4 + P.pid % 4)) return;
    if (k.ncR !== g.round) { k.ncR = g.round; k.ncN = 1; }
    k.ncN = Math.max(k.ncN, g.next[P.pid]); if (k.ncN > g.n * g.n) return;
    P.send({ t: 'act', a: 'tap', d: { r: g.round, n: k.ncN++ } });
  },
  // potion-mixer: adds the next ingredient of its recipe every few ticks (keeps its own place, like a phone does)
  'potion-mixer': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.pmInit || (k.pmInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.pmT = (k.pmT || 0) + 1; if (k.pmT % (6 + P.pid % 4 * 2)) return;
    if (!k.pmL) k.pmL = { at: g.at[P.pid], prog: g.prog[P.pid] };
    const L = k.pmL, r = init.recipes[L.at]; if (!r) return;
    P.send({ t: 'act', a: 'add', d: { k: L.at, s: L.prog, i: r[L.prog] } });
    if (++L.prog === r.length) { L.at++; L.prog = 0; }
  },
  // mummy-wrap: counts its own song clock from the first 'play' state, taps when the bandage is in its gap (by the same
  // rules the server uses), late every few gaps so it is not perfect
  'mummy-wrap': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.mwInit || (k.mwInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const L = mwLevel[init.diff], S = k.mwS || (k.mwS = mwSpinner(L, init.offsets));
    k.mwT = (k.mwT ?? -0.05) + 0.05; const t = k.mwT; if (t > init.play || t < S.fumble) return;
    const q = mwJudge(mwAngle(t, L), S.gap, L.half); if (!q || (S.k + P.pid) % 4 === 0 && q === 2) return;
    S.tap(t); P.send({ t: 'act', a: 'tap', d: { t: Math.round(t * 1000) / 1000 } });
  },
  // pumpkin-carve-off: carves two eyes and a smile, says done; then votes for the next lantern along that is not its own
  'pumpkin-carve-off': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g?.judge || !k) return;
    const hx = (x, y) => x.toString(16).padStart(2, '0') + y.toString(16).padStart(2, '0');
    if (g.phase === 'carve' && !k.pcDone) { k.pcDone = true; [[[90, 100], [100, 110]], [[156, 100], [166, 110]], [[80, 170], [128, 196 + P.pid * 4], [176, 170]]].forEach((pts, i) => P.send({ t: 'act', a: 'cut', d: { s: i + 1, w: i === 2 ? 0 : 1, p: pts.map(([x, y]) => hx(x, y)).join('') } })); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.pcVoted && me?.mine != null) { k.pcVoted = true; const n = P.room.members.filter(m => m.seat != null).length; P.send({ t: 'act', a: 'vote', d: n === 2 && P.pid % 2 ? 'both' : (me.mine + 1) % n }); }
  },
  // apple-bobbing: counts its own clock from the first 'play' state, bites when its apple is under its face (every
  // fourth apple a little late, so it splashes), and leaves the rubber spiders alone
  'apple-bobbing': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || g.phase === 'count' || !k) return;
    const init = k.abInit || (k.abInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.abT = (k.abT ?? -0.05) + 0.05; const t = Math.max(0, k.abT - 0.05); if (t > init.play) return;
    const L = k.abLane || (k.abLane = abLane()); abSettle(L, init.apples, t);
    const ap = init.apples[L.k]; if (!ap || ap.kind === 'spider' || t < L.from || t < L.stun) return;
    const x = Math.abs(abX(ap, t - L.from)), z = init.zone[ap.kind], sloppy = (L.k + P.pid) % 4 === 0 && L.splash < 6;
    if (sloppy ? x < z * 1.4 || x > z * 2.2 : x > z * 0.8) return;
    const kk = L.k; abBite(L, init.apples, t); P.send({ t: 'act', a: 'bite', d: { k: kk, t } });
  },
  // monster-mash: like the orchestra bot: judges each arrow just after its time (every sixth missed, every third good)
  'monster-mash': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.mmInit || (k.mmInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.mmT = (k.mmT || 0) + 0.05; k.mmN = k.mmN ?? -1;
    const ss = 30 / init.chart.bpm;
    while (k.mmN + 1 < init.chart.steps.length && init.chart.steps[k.mmN + 1] * ss < k.mmT - 0.05) { const n = ++k.mmN; if ((n + P.pid) % 6) P.send({ t: 'act', a: 'hit', d: { n, q: (n + P.pid) % 3 ? 0 : 1 } }); }
  },
  // jellybean-jar: one guess a round from what shows round the label (the count is never sent), locked in
  'jellybean-jar': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'guess' || !g.pic || !k || k.jjR === g.round) return; k.jjR = g.round; P.send({ t: 'act', a: 'guess', d: { n: Math.round(g.pic.items.length * 1.3) + (P.pid % 4) * 4, ok: true } }); },
  // quick-draw: taps once each bell (its own reaction time differs per player)
  'quick-draw': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'bell' || !k || k.qdR === g.round) return; k.qdR = g.round; P.send({ t: 'act', a: 'tap', d: { r: g.round, rt: 200 + (P.pid % 4) * 40 } }); },
  // pin-the-tail: one pin a round (by pid), then Done
  'pin-the-tail': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'guess' || !k || k.ptR === g.round) return; k.ptR = g.round; P.send({ t: 'act', a: 'pin', d: [30 + (P.pid % 4) * 25, 50] }); P.send({ t: 'act', a: 'done' }); },
  // size-up: one answer a question (by pid and round)
  'size-up': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'q' || !k || k.suR === g.round) return; k.suR = g.round; P.send({ t: 'act', a: 'pick', d: { i: (P.pid + g.round) % g.ids.length, ms: 600 } }); },
  // merry-go-guess (M5): rings once each dark spell (a different count per player)
  'merry-go-guess': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'dark' || !k || k.mgR === g.round) return; k.mgR = g.round; P.send({ t: 'act', a: 'ring', d: { r: g.round, ms: 1500 + (P.pid % 4) * 400 } }); },
  // storm-shelter: each beat plays its first card once (M4: one card each, solo too)
  'storm-shelter': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.ph !== 'beat' || !k || k.ssB === g.beat) return;
    k.ssB = g.beat; P.send({ t: 'act', a: 'play', d: 0 });
  },
  // defuse-together (M4: taps only): the holder calls the clue, the reader who has the line sends it, the holder cuts what it was sent
  'defuse-together': P => {
    const g = P.last.s?.g, me = P.last.gp?.d; if (!g || !me || g.phase !== 'go' || me.mod !== g.mod) return;
    P.dtTick = (P.dtTick || 0) + 1; if (P.dtTick % 6) return;
    if (me.role === 'op') {
      if (!g.called) P.send({ t: 'act', a: 'call' });
      else if (g.hint) P.send({ t: 'act', a: 'cut', d: g.dev.w.indexOf(g.hint.col) });
    } else if (g.called && !g.hint) {
      const i = me.lines.findIndex(l => l.v === g.dev.v); if (i >= 0) P.send({ t: 'act', a: 'tell', d: i });
    }
  },
  // alibi-assembly: picks its own slots while building, remembers the alibi, answers from memory (yes to every yes/no)
  'alibi-assembly': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    const init = k.aaInit || (k.aaInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    if (g.picks) k.aaPicks = g.picks;
    if (g.phase === 'build') init.slots.forEach((s, i) => { if (s.owner === P.pid && g.picks[i] == null && !(k.aaSent ||= new Set()).has(i)) { k.aaSent.add(i); P.send({ t: 'act', a: 'pick', d: { s: i, o: (P.pid + i) % 4 } }); } });
    const d = P.last.gp?.d;
    if (g.phase === 'ask' && d?.q && k.aaQ !== d.qi) {
      k.aaQ = d.qi; const si = init.slots.findIndex(s => s.ask === d.q.text), pk = k.aaPicks?.[si];
      P.send({ t: 'act', a: 'ans', d: { i: d.qi, o: si >= 0 && pk != null ? Math.max(0, d.q.opts.indexOf(init.slots[si].opts[pk])) : 0 } });
    }
  },
  // secret-architect: the Architect drops a pin and says a line; builders tap six cells (by pid and round), then Done
  'secret-architect': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'build' || !k || k.saR === g.round) return;
    k.saR = g.round;
    if (g.arch === P.pid) { P.send({ t: 'act', a: 'mark', d: { c: 14, k: 'p' } }); P.send({ t: 'act', a: 'say', d: 'warm' }); return; }
    for (let j = 0; j < 6; j++) P.send({ t: 'act', a: 'tap', d: (P.pid * 7 + g.round * 3 + j * 5) % 36 });
    P.send({ t: 'act', a: 'done', d: true });
  },
  // two-truths-one-goblin (M4): the Teller plants the second lie while the stall shows; guessers pick a card (by pid and round) once a round
  'two-truths-one-goblin': P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k) return;
    if (g.phase === 'show' && g.teller === P.pid && k.tgP !== g.round) { k.tgP = g.round; P.send({ t: 'act', a: 'plant', d: 1 }); }
    if (g.phase === 'guess' && g.teller !== P.pid && k.tgG !== g.round) { k.tgG = g.round; P.send({ t: 'act', a: 'guess', d: (P.pid + g.round) % 3 }); }
  },
  // auction-of-chaos: bids a little on each lot (by pid and lot, never more than it has) and locks in
  'auction-of-chaos': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'bid' || !k || k.acL === g.lot) return;
    k.acL = g.lot; P.send({ t: 'act', a: 'bid', d: Math.min(g.chips[P.pid], (P.pid + g.lot) % 4 + 1) }); P.send({ t: 'act', a: 'lock', d: true });
  },
  // treasure-map-bluff: says one thing, picks a route (by pid and round), locks in — once a round
  'treasure-map-bluff': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'plan' || !k || k.tmR === g.round) return;
    k.tmR = g.round; P.send({ t: 'act', a: 'say', d: { k: 'safe', r: P.pid % 4 } });
    P.send({ t: 'act', a: 'pick', d: (P.pid + g.round) % 4 }); P.send({ t: 'act', a: 'lock', d: true });
  },
  // portal-routing (M4, a race on your own board): finds the gate settings that roll the marble home (tries them all), flips to match
  'portal-routing': P => {
    const g = P.last.s?.g, k = P.last.phase, r = g?.r?.[P.pid]; if (!r || !k || r[1] === 'clear' || r[1] === 'done') return;
    const init = k.prInit || (k.prInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    P.prTick = (P.prTick || 0) + 1; if (P.prTick % 4) return;
    const si = r[0], s = init.stages[si], n = s.gates.length;
    if (k.prStage !== si) { k.prStage = si; k.prPlan = null; for (let m = 0; m < 1 << n && !k.prPlan; m++) { const st = [...Array(n).keys()].map(i => (m >> i) & 1); if (prRun(s, st) === 'goal') k.prPlan = st; } }
    const i = k.prPlan ? k.prPlan.findIndex((v, j) => +r[2][j] !== v) : -1;
    if (i >= 0) P.send({ t: 'act', a: 'flip', d: i });
  },
  // word-relay: sends a dictionary word that fits the letter and rule (a different one per player), once a link, after a pause
  'word-relay': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'go' || !k) return;
    if (k.wrLink !== g.link) { k.wrLink = g.link; k.wrWait = 20 + P.pid * 7; k.wrTry = 0; }
    if (--k.wrWait > 0 || k.wrTry >= 3 || g.got.some(x => x[0] === P.pid)) return;
    k.wrWait = 12; const t = wrRule[g.rule].test, seen = new Set([...g.chain.map(c => c[0]), ...g.got.map(x => x[1])]);
    const fits = wrWords.split(' ').filter(w => w[0] === g.letter && w.length >= 3 && t(w) && !seen.has(w));
    if (fits.length) P.send({ t: 'act', a: 'word', d: fits[(P.pid * 5 + k.wrTry++) % fits.length] });
  },
  // safecracker: follows the lamp — turns one way (5 notches while cold, 1 once warm), turns back when it got colder,
  // presses SET on CLICK; acts only once the dial it last moved has come back
  'safecracker': P => {
    const me = P.last.gp?.d, k = P.last.phase; if (!me || me.dial == null || !k || me.lock) return;
    const key = me.dial + ':' + me.heat + ':' + me.step + ':' + me.safes; if (k.scKey === key) return;
    if (me.heat === 4) { k.scKey = key; k.scPrev = null; P.send({ t: 'act', a: 'set' }); return; }
    if (k.scPrev != null && me.heat < k.scPrev) k.scDir = -(k.scDir || 1);
    k.scDir = k.scDir || 1; k.scPrev = me.heat; k.scKey = key;
    P.send({ t: 'act', a: 'turn', d: k.scDir * (me.heat <= 1 ? 5 : 1) });
  },
  // monster-forecast: one pick a round while the tell plays (not always the right one)
  'monster-forecast': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'tell' || !k || k.mfR === g.round) return; k.mfR = g.round; P.send({ t: 'act', a: 'pick', d: ['dodge', 'block', 'counter'][(P.pid + g.round) % 3] }); },
  // tile-flip-race: picks the first tile it may take (a different one by pid), skipping every third flip
  'tile-flip-race': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k || k.tfF === g.flip) return;
    const init = k.tfInit || (k.tfInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.tfF = g.flip; if ((g.flip + P.pid) % 3 === 0) return;
    const me = String(init.who.findIndex(w => w.pid === P.pid)), homes = init.who.map(w => w.home), W = init.w, N = W * init.h;
    const near = i => [i - W, i + W, i % W ? i - 1 : -1, (i + 1) % W ? i + 1 : -1].some(j => j >= 0 && j < N && g.o[j] === me);
    const ok = []; for (let i = 0; i < N; i++) if (init.values[i] > 0 && g.o[i] !== me && !homes.includes(i) && near(i)) ok.push(i);
    if (ok.length) P.send({ t: 'act', a: 'pick', d: ok[P.pid % ok.length] });
  },
  // costume-catwalk: wears one piece in four slots, picks a pose, says ready; then votes for the next look along
  'costume-catwalk': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me?.tray) return;
    if (g.phase === 'dress' && !k.ckDressed) { k.ckDressed = true; for (const s of ['hat', 'top', 'bottom', 'prop']) P.send({ t: 'act', a: 'wear', d: { s, i: P.pid % me.tray[s].length } }); P.send({ t: 'act', a: 'pose', d: P.pid % 4 }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.ckVoted && me.mine != null && g.show.length > 1) { k.ckVoted = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.show.length }); }
  },
  // copycat-cha-cha: dances each copy slot once, at the state's song time (every fourth move wrong)
  'copycat-cha-cha': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.ph !== 'copy' || !g.seq || !k) return;
    const init = k.ccInit || (k.ccInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const at = ccPhaseAt(g.el, init.lens); if (at.ph !== 'copy') return;
    const key = at.r * 100 + at.j; if (k.ccDone === key) return; k.ccDone = key;
    P.send({ t: 'act', a: 'move', d: { t: g.el, m: (g.seq[at.j] + ((at.j + P.pid) % 4 === 0 ? 1 : 0)) % 4 } });
  },
  // one-button-orchestra: counts its own clock from the first 'play' state and judges each note just after its time
  // (every seventh one missed, every third one only good)
  'one-button-orchestra': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.obInit || (k.obInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    k.obT = (k.obT || 0) + 0.05; k.obN = k.obN ?? -1;
    const ss = 30 / init.chart.bpm;
    while (k.obN + 1 < init.chart.steps.length && init.chart.steps[k.obN + 1] * ss < k.obT - 0.05) { const n = ++k.obN; if ((n + P.pid) % 7) P.send({ t: 'act', a: 'hit', d: { n, q: (n + P.pid) % 3 ? 0 : 1 } }); }
  },
  // going-going-gone: rummages a little, bids a small amount, locks in — once a round
  'going-going-gone': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'bid' || !k || k.ggR === g.round) return;
    k.ggR = g.round; P.send({ t: 'act', a: 'mash' });
    P.send({ t: 'act', a: 'bid', d: Math.min(g.energy[P.pid], (P.pid + g.round) % 5 + 1) }); P.send({ t: 'act', a: 'lock', d: true });
  },
  'trapdoor-treasury': P => { const g = P.last.s?.g; if (g?.phase === 'pick' && P.pickedRound !== g.round) { P.pickedRound = g.round; P.send({ t: 'act', a: 'pick', d: g.round % 3 === 0 ? 'bank' : (P.pid + g.round) % 3 }); } },
  // draws three lines and says done, then votes for the next picture along that is not its own
  'draw-the-disaster': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g?.judge || !k) return;
    if (g.phase === 'draw' && !k.ddDrew) { k.ddDrew = true; for (let s = 1; s <= 3; s++) P.send({ t: 'act', a: 'ink', d: { s, c: (P.pid + s) % 8, w: s & 1, p: [0, 1, 2, 3].map(i => ((P.pid * 37 + s * 50 + i * 20) & 255).toString(16).padStart(2, '0') + ((s * 60 + i * 15) & 255).toString(16).padStart(2, '0')).join('') } }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.ddVoted && me?.mine != null) { k.ddVoted = true; const n = P.room.members.filter(m => m.seat != null).length; P.send({ t: 'act', a: 'vote', d: n === 2 && P.pid % 2 ? 'both' : (me.mine + 1) % n }); }
  },
  // answers each question once, not always right
  'memory-heist': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase === 'q' && g.q && k && k.mhQ !== g.qi) { k.mhQ = g.qi; P.send({ t: 'act', a: 'ans', d: (P.pid + g.qi) % g.q.opts.length }); } },
  // works out a rotation for every tile where all wire ends meet (a small backtracking search), then turns its own
  // tiles towards it a few times a second
  // writes a caption (a short one, then submits), then votes for the next caption along that is not its own
  'caption-clash': P => {
    const g = P.last.s?.g, k = P.last.phase, me = P.last.gp?.d; if (!g || !k || !me?.starters) return;
    if (g.phase === 'write' && !k.ccWrote) { k.ccWrote = true; P.send({ t: 'act', a: 'cap', d: `${me.starters[0]} bot ${P.pid}` }); P.send({ t: 'act', a: 'done', d: true }); }
    if (g.phase === 'vote' && !k.ccVoted && me.mine != null && g.caps.length > 1) { k.ccVoted = true; P.send({ t: 'act', a: 'vote', d: (me.mine + 1) % g.caps.length }); }
  },
  // taps one tile per round (not always the right one)
  'pattern-impostor': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase === 'play' && g.items && k && k.piR !== g.round) { k.piR = g.round; P.send({ t: 'act', a: 'tap', d: (P.pid * 3 + g.round) % g.items.split(',').length }); } },
  // a different split each round, then locks in
  'coinstorm': P => { const g = P.last.s?.g, k = P.last.phase; if (g?.phase === 'pick' && k && k.cnR !== g.round) { k.cnR = g.round; const m = (P.pid + g.round) % 5, c = g.f >= 50 ? 3 : 0; P.send({ t: 'act', a: 'set', d: [10 - m - c, m, c] }); P.send({ t: 'act', a: 'lock', d: true }); } },
  'circuit-scramble': P => {
    const g = P.last.s?.g; if (g?.phase !== 'play' || !g.o) return;
    P.csTick = (P.csTick || 0) + 1; if (P.csTick % 3) return;
    const key = g.stage + g.t; if (P.csKey !== key) { P.csKey = key; P.csPlan = solveWires(g); }
    const seat = String(P.room.members.find(m => m.pid === P.pid)?.seat);
    const i = [...g.o].findIndex((o, j) => o === seat && P.csPlan && +g.r[j] !== P.csPlan[j]);
    if (i >= 0) P.send({ t: 'act', a: 'rot', d: i });
  },
  // ---- round 12 new games, batch 2 (hide-and-seek + floor-is-lava are arena games; these three are screens) ----
  // pizza-chef: slides the ticket's pizza in at once, pulls it out in the golden band (every second cook a little late)
  'pizza-chef': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.phase !== 'play' || !k) return;
    const init = k.pzInit || (k.pzInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const n = g.k?.[P.pid], ov = g.ov?.[P.pid]; if (n == null || n >= init.orders.length) return;
    if (ov == null && k.pzOven !== n) { k.pzOven = n; P.send({ t: 'act', a: 'oven', d: { p: pzPerfect(init.orders[n]), t: g.el } }); }
    else if (ov != null && k.pzPull !== n && g.el >= ov + init.bakeT * (P.pid % 2 ? 0.7 : 0.82)) { k.pzPull = n; P.send({ t: 'act', a: 'pull', d: { t: Math.max(ov + 0.05, g.el) } }); }
  },
  // wagon-trail: plays whichever challenge is on (the safe crossing, the first critter, the lit bolt, a vote, the flash, a food sack)
  'wagon-trail': P => {
    const g = P.last.s?.g, k = P.last.phase; if (g?.ph !== 'go' || !k) return;
    const init = k.wtInit || (k.wtInit = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro')?.init); if (!init) return;
    const t = g.el - g.t0, done = g.dn?.includes(P.pid); P.wtT = (P.wtT || 0) + 1;
    if (g.c === 'river' && !done && t >= 1) P.send({ t: 'act', a: 'ford', d: { c: 0, t: g.el } });
    else if (g.c === 'hunt' && P.wtT % 8 === 0) { const c = init.critters.find(c2 => !g.hit?.includes(c2.i) && wtCritter(c2, t)?.x > 5 && wtCritter(c2, t)?.x < 95); if (c) { const p = wtCritter(c, t); P.send({ t: 'act', a: 'shot', d: { x: p.x, y: p.y, t: g.el } }); } }
    else if (g.c === 'wheel' && P.wtT % 4 === 0 && g.pr?.[P.pid] < init.seq.length) P.send({ t: 'act', a: 'bolt', d: { i: init.seq[g.pr[P.pid]] } });
    else if (g.c === 'storm' && !g.rt && g.vt?.[P.pid] == null && k.wtV !== g.ci) { k.wtV = g.ci; P.send({ t: 'act', a: 'vote', d: { r: P.pid % 2 } }); }
    else if (g.c === 'storm' && g.rt) { const fl = init.flashes[g.rt], j = fl.findIndex(f => t >= f && t - f <= 0.7); if (j >= 0 && k['wtG' + g.ci + ':' + j] !== 1) { k['wtG' + g.ci + ':' + j] = 1; P.send({ t: 'act', a: 'grab', d: { t: g.el } }); } }
    else if (g.c === 'post' && !done && t >= 1) P.send({ t: 'act', a: 'buy', d: { it: 1, t: g.el } });
  },
  // jousting: cheers for a knight before the charge; riding, steadies 1.2 s early and lets go at the crossing
  jousting: P => {
    const g = P.last.s?.g, k = P.last.phase; if (!g || !k || !g.rd) return;
    if (g.ph === 'intro' && !g.rd.includes(P.pid) && g.ch?.[P.pid] == null && k.jtC !== g.b) { k.jtC = g.b; P.send({ t: 'act', a: 'cheer', d: P.pid % 2 }); }
    if ((g.ph === 'charge' || g.ph === 'ready') && g.rd.includes(P.pid) && !g.sn?.includes(P.pid) && g.el >= g.cr - 0.1 && k.jtL !== g.b + ':' + g.k) { k.jtL = g.b + ':' + g.k; P.send({ t: 'act', a: 'lance', d: { h: Math.round((g.cr - 1.2) * 100) / 100, t: Math.max(g.t0, Math.min(g.el, g.cr + 0.3)) } }); }
  },
};
/** Test-bot helper: turns (0-3) for every Circuit Scramble tile so every wire end meets another and none leaves the board. */
function solveWires(g) {
  const w = g.w, h = g.h, base = [...g.t].map(c => parseInt(c, 16)), fixed = [...g.o].map(o => o === '-');
  const turn = (m, r) => { for (let k = 0; k < r; k++) m = ((m << 1) | (m >> 3)) & 15; return m; };
  const rot = new Array(w * h).fill(0), m = new Array(w * h).fill(0);
  const fits = i => { const x = i % w, y = (i / w) | 0, v = m[i];
    if ((y === 0 && v & 1) || (x === w - 1 && v & 2) || (y === h - 1 && v & 4) || (x === 0 && v & 8)) return false;
    if (y > 0 && !!(v & 1) !== !!(m[i - w] & 4)) return false;
    if (x > 0 && !!(v & 8) !== !!(m[i - 1] & 2)) return false;
    return true; };
  const go = i => { if (i === w * h) return true;
    for (const r of fixed[i] ? [0] : [0, 1, 2, 3]) { rot[i] = r; m[i] = turn(base[i], r); if (fits(i) && go(i + 1)) return true; }
    return false; };
  return go(0) ? rot : null;
}
export const withBots = P => { P.botAct = (p, meta) => UI_BOTS[meta.id]?.(p); return P; };
