#!/usr/bin/env node
// R5 in a real browser, desktop and phone, played the way a person does where it matters (the wagon's Unpack and the
// strength chooser, the lab's card and the research screen, the town panel): the empire's strength, the science lab and
// the research screen (both pages, a project under way), a power cut and the power back (the Steam Age opened with the
// tuning, as R5 built its power line ahead), each era's town look (the bot's town at the Wild, Bronze, Guild and Clockwork
// Ages; walls in three tiers), the new units close and at the play zoom (cavalry, priests, assassins, musketeers,
// sharpshooters, the airship aloft and carrying people, the repair wagon with its team, the bigger catapults), a late-age
// battle. Zero console errors. Pictures in tests/shots/r5/. Browsers take the machine-wide heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r5-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part strength,research,power,eras,units,battle]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null;
const OUT = join(HERE, 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const R = report[V.id] = {};
    const open = async (q = '') => {
      const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
      await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
      await page.waitForFunction(() => ['title', 'play'].includes(window.gameEye?.state().mode), null, { timeout: 300000 });
      await page.waitForTimeout(1200);
      return { ctx, page };
    };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (page, f, a) => page.evaluate(f, a);
    const test = (page, m) => page.evaluate(m => window.crownmarch.units.test(m), m);
    const cmd = (page, m) => page.evaluate(m => window.crownmarch.units.cmd(0, m), m);
    const look = (page, x, z, dist = 70, yaw = null) => ev(page, ([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const settle = (page, ms = 1800) => page.waitForTimeout(ms);
    const closeWins = page => ev(page, () => window.crownmarch.windows.closeAll());
    const pickB = (page, id) => ev(page, id => { const a = window.crownmarch, b = [...a.town.buildings.values()].find(q => q.id === id); a.chooseBuilding(b); }, id);
    const field = page => ev(page, () => { const c = window.crownmarch.M.places.crossing.at; return { x: c[0] + 70, z: c[1] + 40 }; });

    // ---------------------------------------------------------------- 1. the strength at the wagon, the lab, the research screen
    if (want('strength') || want('research')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      await settle(page, 1500);
      // the wagon is chosen at the start: Unpack opens the strength chooser
      await press(page, '[data-cmd=unpack]');
      await page.waitForSelector('.cm-str-card', { timeout: 10000 });
      await settle(page, 500);
      const cards = await page.locator('.cm-str-card').count();
      check(cards === 5, `${V.id}: five strengths to choose from (${cards})`);
      await shot(page, '01-strength');
      await press(page, '.cm-str-card[data-str=foot]');
      await page.waitForFunction(() => window.gameEye.state().empire?.profile === 'foot', null, { timeout: 15000 }).catch(() => {});
      check((await ev(page, () => window.gameEye.state().empire?.profile)) === 'foot', `${V.id}: Foot Soldiers taken, the wagon unpacked`);
      // a town hall and a science lab (Stone Age), people, a fifth of them to science
      const F = await field(page);
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      const hall = await test(page, { what: 'raise', kind: 'townhall', x: F.x - 40, z: F.z, age: 3 });
      const fnd = await test(page, { what: 'raise', kind: 'foundation', x: F.x - 24, z: F.z + 14 });
      const up = await cmd(page, { t: 'upgrade', id: fnd.id, to: 'lab' });
      check(up?.ok, `${V.id}: a foundation becomes the Science Lab (${up?.reason || 'ok'})`);
      for (let k = 0; k < 4; k++) await test(page, { what: 'raise', kind: 'hut', x: F.x - 30 + k * 9, z: F.z - 16 });
      await page.waitForTimeout(500);
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 12 }));
      await page.waitForFunction(() => window.gameEye.state().empire?.lab != null, null, { timeout: 60000, polling: 300 }).catch(() => {});
      await test(page, { what: 'people', tier: 3 });
      await cmd(page, { t: 'econ', split: { science: 25 } });
      await page.waitForFunction(() => (window.gameEye.state().empire?.sci || 0) >= 20, null, { timeout: 60000, polling: 300 }).catch(() => {});
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      const st = await ev(page, () => window.gameEye.state().empire);
      check(st?.lab != null && st.sci >= 20, `${V.id}: the lab stands, ${st?.sci} people in science`);
      // the lab's card → Choose research
      await look(page, F.x - 24, F.z + 14, V.mobile ? 50 : 40);
      await pickB(page, st.lab);
      await settle(page, 700);
      const lc = await page.locator('.cm-card').innerText();
      check(/idle|Researching/.test(lc) && /people in science/.test(lc), `${V.id}: the lab's card says what it does`);
      await shot(page, '02-lab-card');
      await press(page, '[data-cmd=research]');
      await page.waitForSelector('.cm-rs-line', { timeout: 10000 });
      await settle(page, 500);
      const lines = await page.locator('.cm-rs-line').count();
      check(lines === 11, `${V.id}: the research page shows its 11 lines (${lines})`);
      const locked = await page.locator('.cm-rs-locked').count();
      check(locked === 2, `${V.id}: two army lines wait, with why (the four least advanced are offered) (${locked})`);
      await shot(page, '03-research');
      await press(page, '[data-rs-start=weapons]');
      await settle(page, 2500);
      const now = await ev(page, () => window.gameEye.state().empire?.research?.proj?.line);
      check(now === 'weapons', `${V.id}: Weapons research under way`);
      await shot(page, '04-research-running');
      if (V.mobile) await page.locator('.cm-rs-grid').evaluate(el => el.scrollIntoView({ block: 'end' }));
      await press(page, '[data-rs-page=tech]');
      await settle(page, 600);
      check((await page.locator('.cm-rs-tiers').count()) === 5, `${V.id}: the tech page: five lines, each with its three tiers`);
      await shot(page, '05-research-tech');
      await closeWins(page);
      await settle(page, 400);
      await pickB(page, st.lab);
      await settle(page, 600);
      await shot(page, '06-lab-card-running');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 2. power: a powered tower, a cut, a plant, the power back
    if (want('power')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      const F = await field(page);
      await cmd(page, { t: 'unpack', profile: 'walls' });
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0, ageCap: 13 } });
      await ev(page, () => { Object.assign(window.crownmarch.tuning, { ageCap: 13 }); });
      await test(page, { what: 'raise', kind: 'townhall', x: F.x - 40, z: F.z, age: 13 });
      const tw = await test(page, { what: 'raise', kind: 'stoneshooter', x: F.x - 18, z: F.z - 6, age: 13 });
      await test(page, { what: 'raise', kind: 'wall', x: F.x - 18, z: F.z - 2 });
      await test(page, { what: 'raise', kind: 'wall', x: F.x - 18, z: F.z - 10 });
      await page.waitForFunction(() => window.gameEye.state().empire?.power?.off === true, null, { timeout: 30000, polling: 300 }).catch(() => {});
      check((await ev(page, () => window.gameEye.state().empire?.power?.off)) === true, `${V.id}: a powered tower and no plant: a power cut`);
      await look(page, F.x - 18, F.z - 6, V.mobile ? 50 : 40);
      await pickB(page, tw.id);
      await settle(page, 900);
      const card = await page.locator('.cm-card').innerText();
      check(/power cut/i.test(card), `${V.id}: the tower's card says it has stopped in the power cut`);
      await shot(page, '10-power-cut-card');
      await press(page, '[data-tool=town]');
      await page.waitForSelector('.cm-tp-power');
      await settle(page, 500);
      await ev(page, () => document.querySelector('.cm-tp-power')?.scrollIntoView({ block: 'center' }));
      check(/Power cut/.test(await page.locator('.cm-tp-power').innerText()), `${V.id}: the town panel shows the cut`);
      await shot(page, '11-power-cut-panel');
      await closeWins(page);
      // a small power plant: 2 power, the tower back on
      await test(page, { what: 'raise', kind: 'smallplant', x: F.x - 30, z: F.z + 14, age: 13 });
      await page.waitForFunction(() => window.gameEye.state().empire?.power?.off === false, null, { timeout: 30000, polling: 300 }).catch(() => {});
      check((await ev(page, () => window.gameEye.state().empire?.power?.off)) === false, `${V.id}: a plant: the power is back`);
      await pickB(page, tw.id);
      await settle(page, 800);
      await shot(page, '12-power-back-card');
      await look(page, F.x - 24, F.z + 4, V.mobile ? 70 : 55);
      await ev(page, () => window.crownmarch.chooseBuilding(null));
      await settle(page, 1500);
      await shot(page, '13-power-plant-tower');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 3. eras: the bot's town at four ages; walls in three tiers
    if (want('eras')) {
      // the instant bot builds the town (and, collecting, one of every building each age opens); the last age it may reach is
      // opened a band at a time so each band's town stands a while before the picture
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1&bot=instant&collect=1&speed=8`);
      const cap = n => page.evaluate(n => { Object.assign(window.crownmarch.tuning, { ageCap: n }); return window.crownmarch.units.test({ what: 'tune', values: { ageCap: n, waves: 0, lairs: 0 } }); }, n);
      await cap(4);
      await page.waitForFunction(() => window.gameEye.state().buildings > 70, null, { timeout: 300000, polling: 500 });
      const hallAt = () => ev(page, () => { const b = [...window.crownmarch.town.buildings.values()].find(q => q.seat === 0 && ['townhall', 'stonehall', 'steelhall'].includes(q.kind)); return b ? { x: b.x, z: b.z, id: b.id } : null; });
      const hall = await hallAt();
      check(!!hall, `${V.id}: the bot's town hall`);
      const band = async (n, tag, secs) => {
        await cap(n);
        await page.waitForFunction(n => (window.gameEye.state().empire?.age || 0) >= n, n, { timeout: 300000, polling: 500 }).catch(() => {});
        await page.waitForTimeout(secs * 1000 / 8);      // game seconds at 8×
        await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
        await look(page, hall.x + 6, hall.z + 10, V.mobile ? 110 : 90, 0.6);
        await page.waitForTimeout(5000);
        await shot(page, `20-era-${n}-${tag}`);
        await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 8 }));
      };
      await band(4, 'copper', 120);
      await band(8, 'knight', 360);
      // walls: some runs a Strong Wall, some Reinforced; their gates too (the House Kit's three styles side by side)
      await cap(12);
      await page.waitForFunction(() => (window.gameEye.state().empire?.age || 0) >= 9, null, { timeout: 300000, polling: 500 }).catch(() => {});
      const walls = (await ev(page, () => [...window.crownmarch.town.buildings.values()].filter(q => q.seat === 0 && ['wall', 'gate', 'wall2', 'gate2'].includes(q.kind) && !q.site && !q.upgrading).map(q => ({ id: q.id, kind: q.kind, x: q.x, z: q.z })))).sort((a, b) => a.x - b.x);
      let ups = 0;
      for (const w of walls.slice(0, Math.floor(walls.length * 2 / 3))) { const r = await cmd(page, { t: 'upgrade', id: w.id, to: w.kind.startsWith('gate') ? (w.kind === 'gate' ? 'gate2' : 'gate3') : (w.kind === 'wall' ? 'wall2' : 'wall3') }); if (r?.ok) ups++; }
      await page.waitForTimeout(2500);
      for (const w of walls.slice(Math.floor(walls.length / 3), Math.floor(walls.length * 2 / 3))) { const r = await cmd(page, { t: 'upgrade', id: w.id, to: w.kind.startsWith('gate') ? 'gate3' : 'wall3' }); if (r?.ok) ups++; }
      check(ups > 4, `${V.id}: walls and gates raised a tier (${ups})`);
      await band(12, 'clockwork', 480);
      const wl = walls[Math.floor(walls.length / 3)] || walls[0];
      if (wl) { await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 })); await look(page, wl.x, wl.z, 50, 1.2); await page.waitForTimeout(4000); await shot(page, '21-wall-tiers'); }
      // the age 5-12 buildings the bot raised (cards with their pictures): the stables, the cloister, the training grounds, the lab
      const kinds = await ev(page, () => [...new Set([...window.crownmarch.town.buildings.values()].filter(q => q.seat === 0 && !q.site).map(q => q.kind))]);
      R.kinds = kinds;
      check(['stables', 'cloister', 'training', 'lab', 'steelhall'].every(k => kinds.includes(k)), `${V.id}: the bot's town has stables, a cloister, training grounds, the lab, a steel hall (${kinds.length} kinds)`);
      for (const k of ['lab', 'stables', 'theatre']) {
        const b = await ev(page, k => { const b = [...window.crownmarch.town.buildings.values()].find(q => q.seat === 0 && q.kind === k && !q.site); return b ? { id: b.id, x: b.x, z: b.z } : null; }, k);
        if (!b) continue;
        await look(page, b.x, b.z, 34, 0.9); await pickB(page, b.id); await page.waitForTimeout(3500); await shot(page, `22-building-${k}`);
      }
      await ctx.close();
    }

    // ---------------------------------------------------------------- 3b. walls in three tiers, side by side (palisade, stone town wall, castle)
    if (want('walls')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      const F = await field(page);
      await cmd(page, { t: 'unpack', profile: 'walls' });
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      await test(page, { what: 'raise', kind: 'townhall', x: F.x - 40, z: F.z + 20, age: 9 });
      // a wall line of 15 cells along x with a gate in each third, a tower at each end and between the thirds
      const [ci, cj] = await ev(page, ([x, z]) => { const g = window.crownmarch.M.grid; return g.ij(g.cellAt(x, z)); }, [F.x - 14, F.z]);
      const cells = []; for (let k = 0; k < 18; k++) cells.push([ci + k, cj]);
      const L = await cmd(page, { t: 'line', kind: 'wall', cells, ids: [] });
      check(L?.ok, `${V.id}: a wall line laid (${L?.reason || L?.ids?.length})`);
      await test(page, { what: 'finish' });
      const list = await ev(page, ([ci, cj]) => { const a = window.crownmarch, g = a.M.grid; return [...a.town.buildings.values()].filter(b => b.seat === 0 && b.kind === 'wall' && b.j0 === cj).map(b => ({ id: b.id, i: b.i0 })).sort((p, q) => p.i - q.i); }, [ci, cj]);
      const why = [];
      for (const k of [2, 8, 14]) { const w = list.find(q => q.i === ci + k); if (w) { const r = await cmd(page, { t: 'build', kind: 'gate', ci: ci + k, cj, ids: [] }); if (!r?.ok) why.push('gate: ' + r?.reason); } }
      await test(page, { what: 'finish' });
      // the page's copy catches up a step or two after the sim (slower on a throttled phone): finish again until the tier shows
      const until = async want => { for (let t = 0; t < 40; t++) { const k = (await now()).map(b => b.kind); if (want.every(w => k.includes(w))) return; await test(page, { what: 'finish' }); await page.waitForTimeout(500); } };
      const now = () => ev(page, ([cj]) => [...window.crownmarch.town.buildings.values()].filter(b => b.seat === 0 && b.j0 === cj && (b.kind.startsWith('wall') || b.kind.startsWith('gate'))).map(b => ({ id: b.id, i: b.i0, kind: b.kind })), [cj]);
      await until(['wall', 'gate']);
      for (const b of await now()) if (b.i >= ci + 6) { const r = await cmd(page, { t: 'upgrade', id: b.id, to: b.kind.startsWith('gate') ? 'gate2' : 'wall2' }); if (!r?.ok) why.push('tier 2: ' + r?.reason); }
      await until(['wall2', 'gate2']);
      for (const b of await now()) if (b.i >= ci + 12) { const r = await cmd(page, { t: 'upgrade', id: b.id, to: b.kind.startsWith('gate') ? 'gate3' : 'wall3' }); if (!r?.ok) why.push('tier 3: ' + r?.reason); }
      await until(['wall3', 'gate3']);
      const kinds = (await now()).map(b => b.kind);
      check(['wall', 'wall2', 'wall3', 'gate', 'gate2', 'gate3'].every(k => kinds.includes(k)), `${V.id}: walls and gates in all three tiers (${[...new Set(kinds)].join(', ')})${why.length ? ' — ' + [...new Set(why)].join('; ') : ''}`);
      await look(page, F.x + 22, F.z + 4, V.mobile ? 70 : 60, 0.35);
      await page.waitForTimeout(4500);
      await shot(page, '23-walls-three-tiers');
      await look(page, F.x + 30, F.z + 2, 30, 0.6);
      await page.waitForTimeout(3000);
      await shot(page, '24-walls-tiers-close');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 4. the new units, close and at the play zoom; the airship carries
    if (want('units')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      const F = await field(page);
      await cmd(page, { t: 'unpack', profile: 'skyfleet' });
      await test(page, { what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
      await test(page, { what: 'raise', kind: 'townhall', x: F.x - 60, z: F.z, age: 12 });
      const rows = [['swordsman3', 'horseman', 'cavalier', 'cavalier2'], ['horsearcher', 'horsearcher2', 'archer3', 'priest', 'priest2'], ['assassin', 'assassin2', 'musketeer', 'musketeer2', 'sharpshooter'], ['catapult2', 'catapult3', 'repairwagon']];
      const ids = {};
      for (let r = 0; r < rows.length; r++) for (let k = 0; k < rows[r].length; k++) ids[rows[r][k]] = (await test(page, { what: 'spawn', kind: rows[r][k], n: 1, x: F.x - 8 + k * 4.5, z: F.z - 8 + r * 6, seatOf: 0 }))[0];
      const ship = (await test(page, { what: 'spawn', kind: 'airship', n: 1, x: F.x + 18, z: F.z, seatOf: 0 }))[0];
      await page.waitForFunction(() => window.gameEye.stats().pendingKinds === 0, null, { timeout: 180000, polling: 500 }).catch(() => {});
      await page.waitForTimeout(2500);
      // face the camera (yaw 0 = north up the screen: they face south, toward the camera)
      await ev(page, () => { for (const r of window.crownmarch.units.list) if (r && r.seat === 0) { /* their facing comes from the sim */ } });
      for (let r = 0; r < rows.length; r++) {
        await look(page, F.x - 8 + (rows[r].length - 1) * 2.25, F.z - 8 + r * 6, 18, 0);
        await ev(page, ids => window.crownmarch.select(new Set(ids)), rows[r].map(k => ids[k]));
        await page.waitForTimeout(3500);
        await shot(page, `30-units-close-${r + 1}`);
      }
      // the guns up close: the musketeers and the sharpshooter firing at a creep (the camera let in to 8 m for the picture)
      const gunners = ['musketeer', 'musketeer2', 'sharpshooter'].map(k => ids[k]);
      const target = (await test(page, { what: 'spawn', kind: 'goblin_boss', n: 1, x: F.x + 6, z: F.z - 30, seatOf: -3 }))[0];
      await test(page, { what: 'tough', ids: [target], k: 1000 });
      await ev(page, ([g, t]) => window.crownmarch.units.attack(g, t), [gunners, target]);
      await ev(page, () => { window.crownmarch.tuning.camMinDist = 6; });
      await ev(page, ids => window.crownmarch.select(new Set(ids)), gunners);
      await page.waitForTimeout(5000);
      const at = ids => ev(page, ids => { const rs = ids.map(id => window.crownmarch.units.byId.get(id)).filter(Boolean); return [rs.reduce((a, r) => a + r.x, 0) / rs.length, rs.reduce((a, r) => a + r.z, 0) / rs.length]; }, ids);
      const gp = await at(gunners);
      await look(page, gp[0], gp[1] - (V.mobile ? 4 : 6), V.mobile ? 20 : 13, Math.PI);   // a phone's view is narrow: further back
      await page.waitForTimeout(3000);
      await shot(page, '34-guns-close');
      const rp = await at(['horseman', 'cavalier2', 'horsearcher2', 'priest2'].map(k => ids[k]));
      await look(page, rp[0], rp[1] + (V.mobile ? 2 : 6), V.mobile ? 24 : 14, 0);
      await ev(page, ids => window.crownmarch.select(new Set(ids)), ['horseman', 'cavalier2', 'horsearcher2', 'priest2'].map(k => ids[k]));
      await page.waitForTimeout(3500);
      await shot(page, '35-riders-priests-close');
      await ev(page, () => { window.crownmarch.tuning.camMinDist = 22; });
      await ev(page, () => window.crownmarch.select(new Set()));
      await look(page, F.x + 2, F.z + 2, 70, 0);
      await page.waitForTimeout(3000);
      await shot(page, '31-units-play-zoom');
      // the airship takes three swordsmen aboard and flies them over
      const crew = await test(page, { what: 'spawn', kind: 'swordsman3', n: 3, x: F.x + 12, z: F.z + 6, seatOf: 0 });
      await ev(page, ([s, c]) => window.crownmarch.select(new Set([s, ...c])), [ship, crew]);
      await settle(page, 500);
      await shot(page, '32-airship-card');
      const b = await cmd(page, { t: 'board', ship, ids: crew });
      check(b?.ok, `${V.id}: three swordsmen go to board the airship`);
      await page.waitForFunction(ids => ids.every(id => window.crownmarch.units.byId.get(id)?.aboard), crew, { timeout: 30000, polling: 200 }).catch(() => {});
      check(await ev(page, ids => ids.every(id => window.crownmarch.units.byId.get(id)?.aboard), crew), `${V.id}: they are aboard (hidden from the ground)`);
      // fly it 40 m to open sky (no tree within 30 m), the camera behind and below its line
      const sky = await ev(page, ([x0, z0]) => { const T = window.crownmarch.M.trees; for (let r = 30; r < 200; r += 10) for (let k = 0; k < 16; k++) { const x = x0 + Math.cos(k / 16 * 6.283) * r, z = z0 + Math.sin(k / 16 * 6.283) * r; if (!T.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 32 * 32)) return { x, z }; } return { x: x0 + 40, z: z0 }; }, [F.x + 18, F.z]);
      await ev(page, ([s, x, z]) => window.crownmarch.units.order([s], x, z, 'move'), [ship, sky.x, sky.z]);
      await page.waitForTimeout(9000);
      await look(page, sky.x, sky.z - 20, 50, 0);
      await page.waitForTimeout(1500);
      await shot(page, '33-airship-flying');
      await ctx.close();
    }

    // ---------------------------------------------------------------- 5. a late-age battle at the play zoom
    if (want('battle')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1`);
      await page.waitForFunction(() => window.gameEye.state().mode === 'play');
      const set = await page.evaluate(async () => {
        const a = window.crownmarch, U = a.units, c = a.M.places.crossing.at, x0 = c[0] + 70, z0 = c[1] + 40;
        await U.cmd(0, { t: 'unpack', profile: 'foot' });
        await U.test({ what: 'tune', values: { grace: 0, lairs: 0, waves: 0 } });
        await U.test({ what: 'raise', kind: 'townhall', x: x0 - 60, z: z0, age: 12 });
        for (let k = 0; k < 5; k++) await U.test({ what: 'raise', kind: 'guardtower3', x: x0 - 8, z: z0 - 24 + k * 12 });
        const mine = [], foes = [];
        for (const [kind, n, dz] of [['musketeer2', 30, -16], ['sharpshooter', 15, -4], ['cavalier2', 25, 8], ['priest2', 8, 2], ['swordsman3', 30, 18], ['catapult3', 4, -24], ['airship', 2, 30]]) mine.push(...await U.test({ what: 'spawn', kind, n, x: x0 - 22, z: z0 + dz - 10, seatOf: 0 }));
        for (const [kind, n, dz, seat] of [['grey_wolf', 25, -20, -3], ['goblin_boss', 35, -8, -3], ['rebel_fighter', 35, 4, -1], ['keep_soldier', 20, 14, -2], ['crown_guard', 15, 22, -2]]) foes.push(...await U.test({ what: 'spawn', kind, n, x: x0 + 24, z: z0 + dz - 10, seatOf: seat }));
        await U.test({ what: 'tough', k: 200 });
        U.order(mine, x0 + 20, z0, 'amove'); U.order(foes, x0 - 20, z0, 'amove');
        return { x0, z0, mine: mine.length, foes: foes.length };
      });
      await page.evaluate(([x, z]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = 70; }, [set.x0, set.z0]);
      await page.waitForFunction(() => window.gameEye.stats().pendingKinds === 0, null, { timeout: 240000, polling: 500 }).catch(() => {});
      await page.waitForTimeout(6000);
      await shot(page, '40-battle-play');
      await page.evaluate(([x, z]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = 30; }, [set.x0 - 4, set.z0]);
      await page.waitForTimeout(2500);
      await shot(page, '41-battle-close');
      const st = await ev(page, () => window.gameEye.stats());
      R.battle = { ...set, draws: st.draws, triangles: st.triangles };
      check(set.mine >= 100 && set.foes >= 100, `${V.id}: a late-age battle of ${set.mine} against ${set.foes}`);
      await ctx.close();
    }
    R.errors = errors;
    check(!errors.length, `${V.id}: no console errors (${errors.slice(0, 3).join(' | ')})`);
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ report, fail }, null, 1));
console.log(fail.length ? `${fail.length} FAILED` : 'all passed');
process.exitCode = fail.length ? 1 : 0;
