#!/usr/bin/env node
// R3's phone frame check (PLAN "Performance budget": median ≤ 20 ms, triangles ≤ 700k, draws ≤ 150): a battle of 300+
// units — 150 of yours (swordsmen, archers, mace men) against 150 foes (wolves, goblins, Rebels, the Keep's soldiers) —
// across a line of six watch towers, everyone made tough so the fight lasts, arrows and boulders in the air; the page at
// 390 × 844, Graphics Low, Chrome's processor slowed 4× (CDP; the desktop graphics card is not slowed). Frame times with
// the frame cap lifted, three zooms. Writes tests/shots/r3/frame-<label>.json and a picture per zoom.
//   node prototypes/crownmarch/tools/frame-battle.mjs [--cpu 4] [--secs 8] [--q low] [--w 390 --h 844] [--label phone-battle]
// R5: --late = a Clockwork Age army (musketeers, sharpshooters, heavy cavaliers on horses, battle priests, master
// swordsmen, steel war catapults, two airships aloft, five Royal Guard Towers) — the new kinds and machines; --out r5
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), CPU = +flag('--cpu', 4), SECS = +flag('--secs', 8);
const Q = flag('--q', 'low'), W = +flag('--w', 390), H = +flag('--h', 844), LABEL = flag('--label', 'phone-battle');
const LATE = args.includes('--late');
// R9: --future = a Bright Age army: tanks, laser tanks, walkers, helicopters, jets, bomber helicopters, field guns, troopers,
// laser soldiers, snipers, medics; Gatling, Cannon and Storm Coil towers on a Star Furnace's power; --out r9
const FUTURE = args.includes('--future');
// R6: --heroes = three heroes of book level 10 (a Wizard, a Necromancer with his servants, a Ranger) casting every skill they
// have, in turn, into the battle the whole time (volcanoes, chain lightning, fire and thorn rings, Death Quake…); --out r6
const HEROES = args.includes('--heroes');
// R7: --camp = a rebel camp beside the battle, grown at once (tent, guard tower, barracks, watch tower, long tower, guards,
// a worker) and its war band marching into the fight; the view between the two; --out r7
const CAMP = args.includes('--camp');
// R8: --keep = at the Black Keep: the whole garrison (244 + the Iron Regent) standing, a company of 120 of yours before his
// door, a war band with all four captains casting coming up behind them, and the Iron Regent fighting (his advisers called,
// the Judgement rings); the view between your company and him; --out r8
const KEEP = args.includes('--keep');
// --bare (with --keep): the Keep's land emptied of every foe, nothing spawned — what the castle and its land cost alone; --idle: the
// garrison standing, nothing else (no company, no band, no fight)
const BARE = args.includes('--bare'), IDLE = args.includes('--idle'), BIG = args.includes('--big'),      // --big: a company of 120 (else 60, a late empire's army at the Keep)
  PROF = args.includes('--prof');      // --prof: where the play-distance frame's time goes (top functions)
const OUT = join(HERE, '../tests/shots/' + flag('--out', 'r3')); mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--enable-precise-memory-info', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const out = { cpu: CPU, quality: Q, size: [W, H], views: {} };
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e.message).slice(0, 600)));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/prototypes/crownmarch/?q=${Q}&play=1${HEROES ? '&hero=wizard:freelancer' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await page.waitForTimeout(2000);
  // the field: open meadow east of the Crossing; a line of towers between the sides; the armies 46 m apart
  const set = KEEP ? await page.evaluate(async ([BARE, IDLE, BIG]) => {
    const a = window.crownmarch, U = a.units;
    await U.test({ what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
    const b = await U.test({ what: 'boss' }), kc = a.M.places.keep.keepAt || a.M.places.keep.at;
    let dx = b.x - kc[0], dz = b.z - kc[1]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const cx0 = b.x + dx * 8, cz0 = b.z + dz * 8;
    if (BARE || IDLE) { if (BARE) for (const r of a.units.list) if (r && r.seat < 0 && !r.dead) await U.test({ what: 'kill', id: r.id }); return { keep: true, bare: BARE, idle: IDLE, cx: cx0, cz: cz0, x0: cx0, z0: cz0, kinds: [...new Set(a.units.list.filter(r => r && !r.dead).map(r => r.kind))].length }; }
    const x0 = b.x + dx * 14, z0 = b.z + dz * 14, mine = [];
    for (const [kind, n, off] of (BIG ? [['swordsman2', 50, 0], ['archer2', 30, 6], ['maceman', 40, -6]] : [['swordsman2', 25, 0], ['archer2', 15, 6], ['maceman', 20, -6]])) mine.push(...await U.test({ what: 'spawn', kind, n, x: x0 + dz * off, z: z0 - dx * off, seatOf: 0 }));
    const band = await U.test({ what: 'raid', kinds: ['troll', 'troll', 'skeleton_guard', 'stone_warden', 'stone_warden', 'rebel_captain', 'grave_lord', 'dark_sage', 'hourkeeper'], x: x0 + dx * 30, z: z0 + dz * 30, tx: x0, tz: z0, level: 8 });
    await U.test({ what: 'tough', ids: [...mine, ...band], k: 100000 });
    U.order(mine, b.x, b.z, 'amove');
    await U.test({ what: 'bossAt', share: 0.6, now: true, regen: 0 });
    for (const id of band) await U.test({ what: 'cast', id });
    a.select(new Set(mine.slice(0, 20)));
    const cx = cx0, cz = cz0;
    return { keep: true, cx, cz, x0: cx, z0: cz, mine: mine.length, band: band.length, garrison: (await U.test({ what: 'boss' })).spots.length, kinds: [...new Set(a.units.list.filter(r => r && !r.dead).map(r => r.kind))].length };
  }, [BARE, IDLE, BIG]) : await page.evaluate(async ([LATE, HEROES, CAMP, FUTURE]) => {
    const a = window.crownmarch, U = a.units, c = a.M.places.crossing.at, x0 = c[0] + 70, z0 = c[1] + 40;
    await U.cmd(0, { t: 'unpack' });
    await U.test({ what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
    const hall = await U.test({ what: 'raise', kind: 'townhall', x: x0 - 60, z: z0, age: FUTURE ? 20 : LATE ? 12 : 6 });
    const towers = [];
    if (FUTURE) { await U.test({ what: 'levels', lv: { towers: 10, infantry: 10, machines: 10, flight: 10, destruction: 10 } }); await U.test({ what: 'raise', kind: 'fusionplant', x: x0 - 70, z: z0 + 30 }); }
    const TW = FUTURE ? ['gatling', 'cannontower', 'stormcoil', 'cannontower', 'gatling'] : null;
    for (let k = 0; k < (LATE || FUTURE ? 5 : 6); k++) towers.push(await U.test({ what: 'raise', kind: FUTURE ? TW[k] : LATE ? 'guardtower3' : 'tower', x: x0 - 8, z: z0 - 30 + k * 12 }));
    const mine = [], foes = [];
    const army = FUTURE ? [['tank', 10, -20], ['assaulttank', 6, -14], ['lasertank', 6, -8], ['walker2', 6, -2], ['heli2', 8, 4], ['fighter2', 6, 10], ['bomberheli', 3, 16], ['fieldgun2', 4, -26], ['trooper', 30, 20], ['lasersoldier', 30, 26], ['sniper', 10, 30], ['medic', 6, 22], ['commando', 25, 34]] : LATE ? [['musketeer2', 30, -16], ['sharpshooter', 15, -4], ['cavalier2', 25, 8], ['priest2', 10, 2], ['swordsman3', 60, 18], ['catapult3', 6, -24], ['airship', 2, 28], ['horsearcher2', 2, 24]] : [['swordsman2', 60, -14], ['archer2', 40, 0], ['maceman', 50, 14]];
    for (const [kind, n, dz] of army) mine.push(...await U.test({ what: 'spawn', kind, n, x: x0 - 22, z: z0 + dz - 12, seatOf: 0 }));
    for (const [kind, n, dz, seat] of [['grey_wolf', 30, -20, -3], ['goblin_boss', 40, -8, -3], ['rebel_fighter', 40, 4, -1], ['keep_soldier', 20, 14, -2], ['crown_guard', 20, 22, -2]]) foes.push(...await U.test({ what: 'spawn', kind, n, x: x0 + 24, z: z0 + dz - 10, seatOf: seat }));
    await U.test({ what: 'tough', k: 400 });
    U.order(mine, x0 + 20, z0, 'amove'); U.order(foes, x0 - 20, z0, 'amove');
    a.select(new Set(mine.slice(0, 20)));
    let heroes = 0;
    if (HEROES) {
      const list = [[0, 'wizard']];
      for (const cls of ['necromancer', 'ranger']) { const seat = await new Promise(res => { const ref = Math.random(); const on = e => { if (e.data.t === 'seat') { U.worker.removeEventListener('message', on); res(e.data.seat); } }; U.worker.addEventListener('message', on); U.worker.postMessage({ t: 'seat', seat: { name: cls, empire: false }, ref }); }); await U.addHero(seat, cls, [x0 - 14, z0 + list.length * 6], 'freelancer'); list.push([seat, cls]); }
      for (const [seat, cls] of list) {
        await U.test({ what: 'xp', seat, n: 3e7 });
        const main = cls === 'ranger' ? 'hand' : 'elemental'; for (let k = 0; k < 100; k++) await U.hero(seat, { t: 'spend', skill: main }); for (let k = 0; k < 100; k++) await U.hero(seat, { t: 'spend', skill: 'axe' });
      }
      const h0 = a.units.byId.get(a.heroId); if (h0) await U.test({ what: 'place', id: h0.id, x: x0 - 14, z: z0 - 6 });
      // every 0.8 s each hero tries his next skill (the sim says no when it is not ready)
      const order = ['servants', 'fireball', 'chain', 'volcano', 'firenova', 'thornring', 'mark', 'souldrain', 'deathquake', 'spiritshield'];
      let k = 0; setInterval(() => { for (const [seat] of list) U.hero(seat, { t: 'cast', skill: order[k++ % order.length], at: [x0 + 6 + (k % 5) * 3, z0 + (k % 7) * 3 - 9] }); }, 800);
      heroes = list.length;
      a.select(new Set([a.heroId]));          // (you cast with your hero chosen: his card is up — the one full body)
    }
    let camp = null;
    if (CAMP) camp = await U.test({ what: 'camp', x: x0 + 34, z: z0 - 30, band: [x0, z0] });
    const cx = CAMP ? x0 + 16 : x0, cz = CAMP ? z0 - 4 : z0;
    return { camp, cx, cz, heroes, x0, z0, mine: mine.length, foes: foes.length, towers: towers.filter(Boolean).length, hall: !!hall, kinds: [...new Set(a.units.list.filter(r => r && !r.dead).map(r => r.kind))].length };
  }, [LATE, HEROES, CAMP, FUTURE]);
  set.x0 = set.cx; set.z0 = set.cz;
  out.setup = set; out.heroes = HEROES;
  console.log('setup', JSON.stringify(set));
  // every troop type baked before measuring
  await page.evaluate(([x, z]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = 70; }, [set.x0, set.z0]);
  await page.waitForFunction(() => window.gameEye.stats().pendingKinds === 0, null, { timeout: 180000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(4000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  for (const [view, dist] of [['zoomed-out', 140], ['play-distance', 70], ['zoomed-in', 30]]) {
    await page.evaluate(([d, x, z, K]) => { const a = window.crownmarch; a.settings.fps = 0; a.jumpTo(x, z); a.cam.dist = d; if (K) { const kc = a.M.places.keep.keepAt || a.M.places.keep.at, dx = x - kc[0], dz = z - kc[1]; a.cam.yaw = Math.atan2(-dx, dz); } }, [dist, set.x0, set.z0, KEEP]);
    await page.waitForTimeout(2500);
    const r = await page.evaluate(async secs => {
      const a = window.crownmarch, ts = [];
      let last = performance.now(), on = true;
      const f = t => { ts.push(t - last); last = t; if (on) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      await new Promise(res => setTimeout(res, secs * 1000)); on = false;
      const s = [...ts].sort((x, y) => x - y), pick = p => s[Math.min(s.length - 1, Math.floor(s.length * p))];
      const st = window.gameEye.stats();
      return { frames: ts.length, median: +pick(0.5).toFixed(1), p90: +pick(0.9).toFixed(1), worst: +s[s.length - 1].toFixed(1), draws: st.draws, triangles: st.triangles, near: st.near, mid: st.mid, far: st.far, missiles: st.missiles,
        alive: a.units.list.filter(u => u && !u.dead && !u.gone).length, spells: a.spellLook?.stats?.() || null, ground: a.groundItems ? { all: a.groundItems.count(), shown: a.groundItems.shown() } : null, kinds: [...new Set(a.units.list.filter(u => u && !u.dead).map(u => u.kind))].length, fighting: a.units.list.filter(u => u && u.fight).length, foes: a.units.list.filter(u => u && u.foe && !u.dead).length };
    }, SECS);
    if (PROF && view === 'play-distance') {
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
      await page.waitForTimeout(4000);
      const { profile } = await cdp.send('Profiler.stop'), byId = new Map(profile.nodes.map(n => [n.id, n])), self = new Map();
      profile.samples.forEach((id, i) => { const f = byId.get(id).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber}`; self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0)); });
      const tot = [...self.values()].reduce((a, b) => a + b, 0);
      r.profile = [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, t]) => `${(100 * t / tot).toFixed(1)}% ${k}`);
      console.log(r.profile.join(String.fromCharCode(10)));
    }
    out.views[view] = { dist, ...r };
    console.log(view, JSON.stringify(r));
    await page.screenshot({ path: join(OUT, `frame-${LABEL}-${view}.png`) });
  }
  out.memory = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
  out.errors = errors;
} finally { await browser.close(); }
writeFileSync(join(OUT, `frame-${LABEL}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ errors: out.errors, memoryMB: out.memory }));
