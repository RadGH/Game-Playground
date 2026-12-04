// Heroes with Tabard's extra clips in a real browser (2026-12-03): seeds a warrior with a horse into a throw-away saves
// folder, starts this tree's world server, and on desktop and phone: into the world; the new run while moving (its
// play speed follows the ground speed); a real swing with the starting weapon (the server's 'swing' event); then
// swings with a sword, an axe, a spear, a great sword, two swords, a bow, a crossbow and a staff cast (the weapon put in
// the hero's hand on this page only) — each plays its own clip; an emote from the Emotes window (G on desktop, the ☰
// menu on the phone); mounting the horse plays the riding clip with the rider on the saddle. Then frame time with 12
// more heroes running and swinging: extra clips vs the library clips. Screenshots shots/hero-anims/. Zero errors.
//   node prototypes/oathwild/tests/ui/hero-anims-look.mjs [--base http://localhost:8401]   (page server 8401; own world server on 8661)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { bootRules } from '../../js/rules/boot.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { makeRng } from '../../js/rules/farhold.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'hero-anims'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-hero-anims'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const DEVICE = 'hero-anims-0000001';
const rules = await bootRules({ seed: 7 });
const made = createCharacter(rules, { id: 'canim1', name: 'Wren', look: { body: 'female' }, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
made.char.horse = true; made.char.created = new Date().toISOString();
writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));

const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8661', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

// weapon kind -> the Tabard items held for it (main, off) and the clips that kind's chain may play
const KINDS = [['sword', 'sword_arming', null], ['axe', null, null, 'haft'], ['spear', null, null, 'spear'], ['great sword', null, null, 'twohander'],
  ['two swords', 'sword_arming', null, null, 'sword'], ['bow', null, null, 'bow'], ['crossbow', null, null, 'crossbow'], ['sword + shield', 'sword_arming', null, null, 'shield']];
const browser = await chromium.launch();
const results = [];
let failed = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, DEVICE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`) });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  const key = (code, ms = 120) => page.evaluate(([c, ms]) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c })), ms); }, [code, ms]);
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => { const s = window.gameEye.state(); const a = s.me && window.app.actors.get(s.me.id); return a?.body?._extra; }, null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    // the run (desktop: hold W; the phone has the same body code, drive the key the same way)
    if (!phone) await page.mouse.click(640, 400);
    await page.keyboard.down('KeyD');   // (the spawn faces a wall to the north: run right, onto the green)
    await page.waitForTimeout(1600);
    const run = await page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id), x = a.body._extra; const act = x.current === 'run' ? a.body._mixer._actions.find(q => q.getClip().name.endsWith('run') && q.isRunning()) : null; return { clip: a.clip, extra: x.current, rate: act ? +act.timeScale.toFixed(2) : null, speed: +(a.speed || 0).toFixed(2) }; });
    await shot('1-run');
    await page.keyboard.up('KeyD');
    results.push(`${tag} run: clip ${run.clip} (extra ${run.extra}), play speed ${run.rate}`);
    if (run.clip !== 'run' || run.extra !== 'run') errors.push('the new run is not playing while moving: ' + JSON.stringify(run));
    await page.waitForTimeout(900);
    // a real swing with the starting weapon (server swing event -> render/swings.js -> the chain's clip)
    if (!phone) { await page.mouse.move(640, 300); await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up(); }
    else await page.locator('[data-tb="attack"]').first().tap().catch(e => errors.push('attack button: ' + e.message));
    await page.waitForTimeout(150);
    const real = await page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return { clip: a.clip, extra: a.body._extra.current, held: a.body.worn.mainhand }; });
    results.push(`${tag} real swing with ${real.held}: ${real.clip}`);
    await page.waitForTimeout(800);
    // each weapon kind: put it in the hand (this page only) and swing the hero's attack clip
    const kinds = await page.evaluate(async KINDS => {
      const { weaponKind } = await import('/avatar-3d/tabard/js/anims-catalog.js');
      const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
      const { rewarm, setDual } = await import('/prototypes/oathwild/js/client/render/hero-anims.js');
      const D = await loadTabardData(), items = D.items.items;
      const first = (slot, k) => Object.keys(items).find(id => items[id].slot === slot && weaponKind(id, items[id].name) === k);
      const a = window.app.actors.get(window.gameEye.state().me.id), b = a.body, out = [];
      for (const [label, main0, off0, mk, ok] of KINDS) {
        const main = items[main0] ? main0 : first('mainhand', mk || label.split(' ')[0].replace('axe', 'haft').replace('two', 'sword'));
        const off = ok ? first('offhand', ok) : null;   // two swords: a real off-hand blade ('off:<id>', Tabard P1a), not a mirrored copy
        await b.equip('mainhand', main); await b.equip('offhand', off); setDual(b, label === 'two swords'); rewarm(b);
        // (out of combat the weapons hang at the hips — Tabard sheathe — so the holder is looked for by its name anywhere)
        const leftHeld = []; b.group.traverse(c => { if (c.userData?.tbExtra === 'offcopy') leftHeld.push('copy'); else if (!c.isBone && c.name?.endsWith('@hand_l')) leftHeld.push(c.name); });
        await b._extra.warm(['slash']); await new Promise(r => setTimeout(r, 400));
        const clips = [];
        for (let i = 0; i < 3; i++) {
          a.once = null; a.act('attack'); clips.push(a.clip);
          await new Promise(r => setTimeout(r, i === 0 ? 260 : 700));
          if (i === 0) out.push({ label, main, off, leftHeld, shotAt: true });
        }
        out[out.length - 1].clips = clips;
      }
      // a staff cast (moves.js 'wand' style -> castStaff)
      setDual(b, false); await b.equip('offhand', null); await b.equip('mainhand', first('mainhand', 'staff')); rewarm(b); await b._extra.warm(['castStaff']);
      window.app.play?.moves?.play?.(a.id, 'wand');
      const caster = window.app.play?.moves ? a.clip : '(moves not reachable)';
      return { out, caster };
    }, KINDS);
    for (const k of kinds.out) {
      results.push(`${tag} ${k.label.padEnd(15)} (${k.main}${k.off ? ' + ' + k.off : ''}): ${k.clips.join(' -> ')}`);
      if (!k.clips.every(c => c && !['attack', 'idle', 'walk'].includes(c))) errors.push(`${k.label}: library clip played: ${k.clips.join(',')}`);
      if (k.label === 'two swords' && !(k.off?.startsWith('off:') && k.leftHeld.length === 1 && k.leftHeld[0] !== 'copy' && k.clips.some(c => /^dual|crossSlash/.test(c))))
        errors.push(`two swords: the off hand should hold its own blade and play the dual chain: ${JSON.stringify(k)}`);
    }
    results.push(`${tag} staff cast: ${kinds.caster}`);
    await shot('2-weapons');
    // weapon idles (Tabard js/anims-stance.js, 2026-12-03): standing with the weapon out plays that weapon's own idle
    // (Z draws the weapons when they are put away; nothing in this game asks for it — Tabard picks it from the hands)
    for (const [label, kind, want] of [['bow', 'bow', 'bowIdle'], ['crossbow', 'crossbow', 'crossbowIdle'], ['great sword', 'twohander', 'twohandIdle'], ['staff', 'staff', 'poleIdle']]) {
      await page.evaluate(async kind => {
        const { weaponKind } = await import('/avatar-3d/tabard/js/anims-catalog.js');
        const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
        const { rewarm, setDual } = await import('/prototypes/oathwild/js/client/render/hero-anims.js');
        const items = (await loadTabardData()).items.items;
        const b = window.app.actors.get(window.gameEye.state().me.id).body;
        setDual(b, false); await b.equip('offhand', null);
        await b.equip('mainhand', Object.keys(items).find(id => items[id].slot === 'mainhand' && weaponKind(id, items[id].name) === kind)); rewarm(b);
      }, kind);
      if (await page.evaluate(() => window.app.actors.get(window.gameEye.state().me.id).body.sheathed)) await key('KeyZ');
      await page.waitForTimeout(1600);
      const st = await page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return { clip: a.clip, stance: a.body._extra.current, sheathed: a.body.sheathed, held: a.body.worn.mainhand }; });
      await shot(`2b-stand-${label.replace(' ', '-')}`);
      results.push(`${tag} standing with a ${label} (${st.held}): ${st.stance}${st.sheathed ? ' (put away!)' : ''}`);
      if (st.stance !== want) errors.push(`standing with a ${label}: ${st.stance} instead of ${want} ${JSON.stringify(st)}`);
    }
    // an emote from the Emotes window
    if (!phone) await key('KeyG');
    else { await tap('.ow-hud-menu, [data-act="menu"], button[aria-label="Menu"]'); await page.waitForSelector('[data-m="emotes"]', { timeout: 8000 }); await tap('[data-m="emotes"]'); }
    await page.waitForSelector('[data-emote="wave"]', { timeout: 8000 });
    await shot('3-emotes-window');
    await tap('[data-emote="wave"]');
    await page.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a.clip === 'wave'; }, null, { timeout: 10000 });
    await page.waitForTimeout(700); await shot('4-wave');
    results.push(`${tag} emote: wave plays`);
    await page.waitForTimeout(2500);
    // the horse
    await key('KeyR');
    await page.waitForFunction(() => window.gameEye.state().me?.mounted, null, { timeout: 20000 });
    await page.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a.mountBody && a.seat; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const ride = await page.evaluate(() => {
      const a = window.app.actors.get(window.gameEye.state().me.id);
      let pel = null; a.body.group.traverse(o => { if (!pel && o.isBone && o.name === 'pelvis') pel = o; });
      return { clip: a.clip, off: +pel.getWorldPosition(a.seat.seatWorld.clone()).distanceTo(a.seat.seatWorld).toFixed(3) };
    });
    await shot('5-riding');
    results.push(`${tag} riding: clip ${ride.clip}, pelvis ${(ride.off * 100).toFixed(1)} cm off the saddle point`);
    if (!/^ride/.test(ride.clip)) errors.push('riding clip not used: ' + ride.clip);
    if (ride.off > 0.12) errors.push('rider off the saddle');
    await key('KeyR'); await page.waitForTimeout(1200);
    // frame time: 12 more heroes running + swinging, extra clips vs library clips (desktop only: one number per machine)
    if (!phone) {
      const perf = await page.evaluate(async () => {
        const { createTabard } = await import('/avatar-3d/tabard/js/tabard.js');
        const { giveExtras, nextAttack } = await import('/prototypes/oathwild/js/client/render/hero-anims.js');
        const { BUILD_STATS } = await import('/avatar-3d/tabard/js/anims-extra.js');
        const me = window.app.actors.get(window.gameEye.state().me.id), scene = window.app.view.scene;
        const { weaponKind } = await import('/avatar-3d/tabard/js/anims-catalog.js');
        const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
        const I = (await loadTabardData()).items.items, firstOf = (s, k) => Object.keys(I).find(id => I[id].slot === s && weaponKind(id, I[id].name) === k);
        const sw = firstOf('mainhand', 'sword');
        const sets = [[sw, null], [firstOf('mainhand', 'haft'), null], [firstOf('mainhand', 'spear'), null], [sw, firstOf('offhand', 'sword') || null]];
        async function crowd(extra) {
          const list = [];
          const b0 = { ...BUILD_STATS }, t0 = performance.now();
          for (let i = 0; i < 12; i++) {
            const t = await createTabard({ body: i % 2 ? 'female' : 'male', items: [], clip: 'idle' });
            await t.wearSet(['leather', 'mail', 'cloth', 'plate'][i % 4]);
            await t.equip('mainhand', sets[i % 4][0]); await t.equip('offhand', sets[i % 4][1]);
            if (extra) await giveExtras(t);
            t.group.position.set(me.root.position.x + (i % 4 - 1.5) * 1.6, me.root.position.y, me.root.position.z + 3 + Math.floor(i / 4) * 1.6);
            scene.add(t.group); list.push(t);
          }
          const setup = performance.now() - t0;
          if (extra) await Promise.all(list.map(t => t._extra.warm(['slash', 'chop', 'thrust2h', 'dualR'])));
          // drive them: run, a swing every 0.8 s; measure their update cost and the frame interval for 4 s
          let upd = 0, frames = 0, last = performance.now(); const gaps = [];
          let k = 0;
          const drive = () => { for (const t of list) { const c = extra ? nextAttack(t) || 'attack' : 'attack'; t.play(k++ % 2 ? c : 'run', 0.15); } };
          const iv = setInterval(drive, 800); drive();
          await new Promise(res => {
            const end = performance.now() + 4000;
            const tick = () => {
              const t0 = performance.now(); for (const t of list) t.update(1 / 60); upd += performance.now() - t0; frames++;
              const now = performance.now(); gaps.push(now - last); last = now;
              if (now < end) requestAnimationFrame(tick); else res();
            };
            requestAnimationFrame(tick);
          });
          clearInterval(iv);
          for (const t of list) { scene.remove(t.group); t.dispose(); }
          gaps.sort((a, b) => a - b);
          return { setupMs: Math.round(setup), updateMsPerFrame: +(upd / frames).toFixed(2), frameMs: +(gaps.reduce((s, g) => s + g, 0) / gaps.length).toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), built: BUILD_STATS.built - b0.built, shared: BUILD_STATS.shared - b0.shared, buildMs: Math.round(BUILD_STATS.ms - b0.ms) };
        }
        const lib = await crowd(false);
        const ext = await crowd(true);
        return { lib, ext };
      });
      results.push(`frame time, 12 more heroes running + swinging: library clips ${JSON.stringify(perf.lib)}`);
      results.push(`                                         extra clips   ${JSON.stringify(perf.ext)}`);
      writeFileSync(join(OUT, 'perf.json'), JSON.stringify(perf, null, 1));
    }
  } catch (e) { errors.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
  results.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 10)) results.push('   ' + e.slice(0, 300));
  failed += errors.length;
  await ctx.close();
}
await browser.close();
server.kill();
console.log(results.join('\n'));
process.exit(failed ? 1 : 0);
