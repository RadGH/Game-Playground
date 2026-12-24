// Deepmark round D16 in a browser:
//   reeds   Mirewood and Greymere wear the Reedwater's rule (round D15): the hero 9 m off the road among the reeds and
//           beside the nearest pack — low ground cover, a trodden ring, no tall clump by the road
//   wake    a hero who falls in act 2 wakes at Stonecross's chapel looking up the road he is on (east), not at the west gate
//   lever   the boss's gate of the first cellar: shut, the guide's hint, the arrow to the lever once the gate has been seen,
//           a tap on the arrow walks there and pulls it, the hero walks through
//   phone   the level card and the target's frame (a long name) at this size
// Fails on any console error. Pictures in shots/d16/ (reeds: <dev>-<tag>-…, --tag before|after), numbers in flow-<dev>.json.
//   node prototypes/deepmark/tests/d16-flow.mjs [--desktop|--phone] [--only reeds|wake|lever|phone] [--tag before|after]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const tag = args.includes('--tag') ? args[args.indexOf('--tag') + 1] : 'after';
const want = part => !only || only.split(',').includes(part);
const OUT = fileURLToPath(new URL('../shots/d16/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', r.dev, what); if (!ok) bad = true; };
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [], numbers: {} };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const playIn = kind => page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });

  if (want('reeds')) {
    r.numbers.reeds = {};
    for (const zone of ['mirewood', 'greymere']) {
      await page.goto(`${BASE}?go=${zone}&open=1&lvl=14&cls=warrior&town=7`);
      await playIn('fields'); await safe(); await page.waitForTimeout(1500);
      // off the road, where the packs stand: 9 m to the side, among the most reeds of four spots along it
      const SPOT = { mirewood: [128.75, -5.75], greymere: [67.75, -11.25] };   // (seed 7: the spots of the before pictures)
      const at = await page.evaluate(spot => {
        const P = window.deepmark.play, F = P.place.plan, pts = F.road.pts, reeds = F.biome.props.filter(p => p.kind === 'reeds');
        let best = null;
        for (const share of [0.2, 0.35, 0.5, 0.65]) for (const sideK of [-1, 1]) {
          const i = Math.floor(pts.length * share), a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
          const st = P.walk.standAt(a[0] - dz / l * 9 * sideK, a[1] + dx / l * 9 * sideK); if (!st) continue;
          const near = reeds.filter(p => Math.hypot(p.x - st.x, p.z - st.z) < 8).length;
          if (!best || near > best.near) best = { x: st.x, z: st.z, near };
        }
        if (spot) { const st = P.walk.standAt(spot[0], spot[1]); if (st) best = { x: st.x, z: st.z, near: reeds.filter(p => Math.hypot(p.x - st.x, p.z - st.z) < 8).length }; }
        P.hero.x = best.x; P.hero.z = best.z; P.input.moveTo = null;
        const tall = reeds.reduce((m, p) => Math.max(m, p.scale || p.size || 1), 0);
        return { ...best, cover: F.cover, reeds: reeds.length, tallest: tall };
      }, SPOT[zone]);
      await page.waitForTimeout(2500);
      await shot(`${tag}-${zone}-hero`);
      const foe = await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; if (!m) return null; const st = P.walk.standAt(m.x + 3, m.z + 1); P.hero.x = st.x; P.hero.z = st.z; return m.name; });
      await page.waitForTimeout(2500);
      await shot(`${tag}-${zone}-foes`);
      r.numbers.reeds[zone] = { ...at, foe };
      if (tag === 'after') check(r, at.cover?.scale < 0.8 && at.cover?.push >= 2 && at.tallest <= 1.25, `${zone}: low cover (× ${at.cover?.scale}) with a trodden ring, ${at.reeds} reed clumps, the tallest × ${at.tallest}`);
      else console.log('    ', dev, zone, JSON.stringify(at));
    }
  }

  if (want('wake')) {
    // a level-12 hero falls out on the Reedwater and presses the fallen panel's own button
    await page.goto(`${BASE}?go=reedwater&open=1&lvl=12&cls=warrior&town=7`);
    await playIn('fields'); await page.waitForTimeout(1500);
    await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; const st = P.walk.standAt(m.x + 1.2, m.z); P.hero.x = st.x; P.hero.z = st.z; P.hero.safeUntil = 0; });
    await page.waitForFunction(() => { const P = window.deepmark.play; if (P.hero.hp > 1) P.hero.hp = 1; return P.S.dead; }, null, { timeout: 60000, polling: 100 });
    await page.waitForFunction(() => window.deepmark.play.canRespawn(), null, { timeout: 30000 });
    await page.waitForTimeout(600);
    const rise = page.locator('[data-act="rise"]'); if (dev === 'phone') await rise.tap(); else await rise.click();
    await playIn('town'); await page.waitForTimeout(3000);
    const w = await page.evaluate(() => {
      const P = window.deepmark.play, h = P.hero, west = P.place.plan.west?.at, g = window.deepmark.hud.guide();
      const a = P.actors.get('hero'), root = a.root || a.body.group;
      return { town: P.place.townId, x: h.x, z: h.z, facing: h.facing, yaw: root.rotation?.y, fromWest: west ? Math.hypot(h.x - west[0], h.z - west[1]) : null, why: P.place.arriveWhy, guide: g.step?.text || g.text || '', hp: h.hp, max: h.maxHp };
    });
    r.numbers.wake = w;
    await shot(`${tag}-wake-stonecross`);
    if (tag === 'after') {
      check(r, w.town === 'stonecross' && /chapel/.test(w.why), `a fall on the Reedwater wakes the hero in Stonecross ("${w.why}")`);
      check(r, w.fromWest >= 18, `${Math.round(w.fromWest)} m from the west gate (it was 12)`);
      check(r, Math.abs(w.facing - Math.PI / 2) < 0.2, `looking east, up the street to the marshal and the fens (facing ${w.facing.toFixed(2)})`);
    } else console.log('    ', dev, JSON.stringify(w));
  }

  if (want('lever')) {
    // the first cellar (a fixed seed): the boss's gate is shut; the guide hints, then shows the lever; walking up pulls it
    await page.goto(`${BASE}?go=1&cls=warrior&seed=46887&town=7`);
    await playIn('dungeon'); await safe(); await page.waitForTimeout(1500);
    const guide = () => page.evaluate(() => window.deepmark.hud.guide());
    let g = await guide();
    check(r, /lever in a side room/.test(g.step?.text || '') && !g.pointer, `on the way in the guide hints: "${g.step?.text}" (no arrow yet)`);
    const spots = await page.evaluate(() => { const P = window.deepmark.play, Dg = P.place.sim.Dg, b = P.place.barred(), boss = P.world.units.get(P.S.boss); const dx = b.gate.x - boss.x, dz = b.gate.z - boss.z, l = Math.hypot(dx, dz) || 1; const st = P.walk.standAt(b.gate.x + dx / l * 5, b.gate.z + dz / l * 5); const lv = P.walk.standAt(b.lever.x + 5, b.lever.z + 4); return { gate: [st.x, st.z], lever: [lv.x, lv.z], cost: Dg.pather.cost({ x: st.x, z: st.z }, boss) === Infinity }; });
    check(r, spots.cost, 'the boss cannot be walked to while the gate is shut');
    await page.evaluate(([x, z]) => { const P = window.deepmark.play; P.hero.x = x; P.hero.z = z; P.input.moveTo = null; }, spots.gate);
    await page.waitForTimeout(1600); await safe();
    g = await guide();
    check(r, /gate is shut/.test(g.step?.text || '') && g.step?.to?.name === 'The lever' && !!g.pointer, `at the shut gate: "${g.step?.text}" with the arrow (${g.pointer})`);
    await shot('01-gate-shut');
    await page.evaluate(([x, z]) => { const P = window.deepmark.play; P.hero.x = x; P.hero.z = z; P.input.moveTo = null; }, spots.lever);
    await page.waitForTimeout(1500); await safe();
    await shot('02-near-lever');
    const ptr = page.locator('.dm-gptr'); if (dev === 'phone') await ptr.tap(); else await ptr.click();
    const opened = await page.waitForFunction(() => !window.deepmark.play.place.barred(), null, { timeout: 30000 }).then(() => true).catch(() => false);
    await page.waitForTimeout(500);
    const t = await page.evaluate(() => [...document.querySelectorAll('.uk-toasts > *')].map(t => t.textContent).join(' | '));
    check(r, opened && /pull the lever/.test(t), `a tap on the arrow walks to the lever and it is pulled ("${t.slice(0, 70)}")`);
    await shot('03-lever-pulled');
    await page.evaluate(([x, z]) => { const P = window.deepmark.play; P.hero.x = x; P.hero.z = z; P.input.moveTo = null; }, spots.gate);
    await page.waitForTimeout(2200); await safe();
    g = await guide();
    const after = await page.evaluate(() => { const P = window.deepmark.play, boss = P.world.units.get(P.S.boss); P.input.moveTo = { x: boss.x, z: boss.z }; return P.place.sim.Dg.pather.cost(P.hero, boss); });
    await shot('04-gate-open');
    await page.waitForTimeout(3500);
    const through = await page.evaluate(([x, z]) => { const P = window.deepmark.play; return Math.hypot(P.hero.x - x, P.hero.z - z); }, spots.gate);
    check(r, after < 1e9 && through > 8 && /^Fight down/.test(g.step?.text || ''), `the gate is up: the hero walks through towards the master (${Math.round(through)} m in 3.5 s), the guide: "${g.step?.text}"`);
    await page.evaluate(() => { window.deepmark.play.input.moveTo = null; });
  }

  if (want('phone')) {
    // the level card and the target's frame at this size
    await page.goto(`${BASE}?go=1&cls=ranger&seed=46887&town=7&lvl=3`);
    await playIn('dungeon'); await safe(); await page.waitForTimeout(1500);
    await page.evaluate(() => window.deepmark.hud.levelCard(3, ['hands']));
    await page.waitForTimeout(700);
    const card = await page.evaluate(() => { const b = document.querySelector('[data-f=levelcard]').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), l: b.left, r: innerWidth - b.right, t: Math.round(b.top), text: document.querySelector('[data-f=levelcard]').innerText.replace(/\s+/g, ' ') }; });
    await shot('05-level-card');
    check(r, card.l >= 0 && card.r >= 0 && (dev !== 'phone' || (card.w > 340 && card.h < 240)), `the level card: ${card.w} × ${card.h} px at ${card.t} (${dev === 'phone' ? 'it was 190 × 370 over the hero' : 'as it was'})`);
    await page.waitForTimeout(4500);
    const fr = await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive && u.rank === 'champion') || [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive); m.name = 'Quick Ossel the Unwashed'; const st = P.walk.standAt(m.x + 3, m.z + 1); P.hero.x = st.x; P.hero.z = st.z; P.S.target = m.id; P.input.followTarget = m.id; return m.name; });
    await page.waitForTimeout(1500);
    const box = await page.evaluate(() => { const e = document.querySelector('.dm-target'); const b = e.getBoundingClientRect(), bar = e.querySelector('.dm-bar')?.getBoundingClientRect(), nm = e.querySelector('.dm-fname')?.getBoundingClientRect(); return { hidden: e.hidden, r: innerWidth - b.right, barR: bar ? innerWidth - bar.right : null, nameR: nm ? innerWidth - nm.right : null, text: e.innerText.replace(/\s+/g, ' ') }; });
    await shot('06-target-frame');
    check(r, !box.hidden && box.r >= 0 && box.barR >= 0 && box.nameR >= 0, `the target's frame with a long name stays on the screen (frame ${Math.round(box.r)} px, bar ${Math.round(box.barR)} px, name ${Math.round(box.nameR)} px from the right edge): "${box.text.slice(0, 60)}"`);
  }

  //PARTS

  const side = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check(r, !side, 'no sideways scroll');
  check(r, errors.length === 0, `no errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
  r.errors = errors;
  if (tag === 'after') writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
