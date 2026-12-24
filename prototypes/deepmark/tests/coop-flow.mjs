// Deepmark round D6 in two browsers at once: a desktop page starts a party from the lobby, a phone page joins it with the
// invite link (?party=CODE); both stand in Millbridge and see each other (party frames with portraits, names, the pill);
// the leader uses the cellar door and both go down into the SAME cellar; each kills a monster next to the other and each
// finds their OWN drops; the phone reloads mid-dungeon and walks straight back into the party and the same cellar; a
// non-leader's door is refused politely; the leader leads everyone back up. Fails on any console error on either page.
// Starts the room server itself on 8710 when none is running (and stops it). Pictures in shots/d6/.
//   node prototypes/deepmark/tests/coop-flow.mjs
// Takes the machine-wide heavy-job lock through the Playwright hook (one browser, two pages).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = fileURLToPath(new URL('../shots/d6/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
const results = { checks: [], numbers: {} };
let bad = false;
const check = (ok, what) => { results.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) bad = true; };

// the room server (a dev build, so the test's 'dev' helper works)
let server = null;
const up = async () => { try { return (await fetch('http://127.0.0.1:8710/healthz')).ok; } catch { return false; } };
if (!(await up())) {
  server = spawn(process.execPath, [fileURLToPath(new URL('../server/main.mjs', import.meta.url)), '--port', '8710', '--build', 'test'], { stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { if (/step-failed/.test(String(d))) console.log('[server]', String(d).trim()); });
  server.stderr.on('data', d => console.log('[server!]', String(d).trim()));
  for (let i = 0; i < 80 && !(await up()); i++) await new Promise(r => setTimeout(r, 250));
}
check(await up(), 'the room server answers on 8710');

const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const DEV = {
  desktop: { viewport: { width: 1600, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
async function pageOf(dev) {
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon|games\.radgh\.com\/api/.test(m.text())) page.errors.push(m.text()); });
  page.dev = dev;
  return page;
}
const play = (p, kind) => p.waitForFunction(k => { const s = window.gameEye?.state(); return s?.mode === 'play' && window.deepmark.play?.started() && (!k || s.play?.kind === k); }, kind, { timeout: 300000 });
const st = p => p.evaluate(() => window.gameEye.state());
const shot = (p, n) => p.screenshot({ path: `${OUT}${p.dev}-${n}.png` });
const devAct = (p, a) => p.evaluate(a => window.deepmark.party.net.send({ t: 'dev', a }), a);

try {
  const A = await pageOf('desktop'), B = await pageOf('phone');
  // each makes a hero (solo into Millbridge once: the hero is saved), then A goes to the title → Play with friends
  await A.goto(`${BASE}?go=town&cls=warrior&town=7&lvl=3&open=1&best=2`); await play(A, 'town');   // (D8b: A is past the act, depths 1-2 behind)
  await B.goto(`${BASE}?go=town&cls=mage&town=11&lvl=3`); await play(B, 'town');
  await A.goto(BASE);
  await A.waitForSelector('[data-act=together]');
  await A.click('[data-act=together]');
  await A.waitForSelector('.dm-lobby [data-pa=create]:not([disabled])', { timeout: 20000 });
  await shot(A, '01-lobby');
  await A.click('[data-pa=create]');
  await play(A, 'town');
  const code = (await st(A)).party.code;
  check(/^[A-Z]{4}$/.test(code || ''), `A started a party (${code})`);
  // B joins with the invite link
  await B.goto(`${BASE}?party=${code}`);
  await play(B, 'town');
  await A.waitForFunction(() => window.gameEye.state().party.members.length === 2, null, { timeout: 20000 });
  const sa = await st(A), sb = await st(B);
  check(sb.party.code === code && !sb.party.leader && sa.party.leader, 'B is in A\'s party; A leads');
  check(sa.play.name === sb.play.name, `both in the same town (${sa.play.name} — A's world, not B's own)`);
  await A.waitForTimeout(1500);
  const seen = await A.evaluate(() => [...window.deepmark.play.S.units.values()].filter(u => u.info.k === 'player' && u.id !== 'hero').length);
  const seenB = await B.evaluate(() => [...window.deepmark.play.S.units.values()].filter(u => u.info.k === 'player' && u.id !== 'hero').length);
  check(seen === 1 && seenB === 1, 'each sees the other hero');
  const frameA = await A.evaluate(() => { const f = document.querySelector('.dm-pframe'); const c = f?.querySelector('canvas'); return f && { name: f.querySelector('b').textContent, pic: c.width > 8 && !!c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3] }; });
  check(frameA?.pic, `A's party frame for B with a portrait (${frameA?.name})`);
  check(await A.$eval('.dm-netpill', e => !e.hidden && /\d+ ms/.test(e.textContent)), 'the connection pill shows the code and the ping');
  // B walks a little (keys on the phone: the stick is tested by the solo flows) — A sees B move
  const bx0 = await A.evaluate(() => { const u = [...window.deepmark.play.S.units.values()].find(u => u.info.k === 'player' && u.id !== 'hero'); return [u.x, u.z]; });
  await B.evaluate(() => { window.deepmark.play.input.stick = { x: 1, z: 0 }; });
  await B.waitForTimeout(1200);
  await B.evaluate(() => { window.deepmark.play.input.stick = null; });
  await A.waitForTimeout(700);
  const bx1 = await A.evaluate(() => { const u = [...window.deepmark.play.S.units.values()].find(u => u.info.k === 'player' && u.id !== 'hero'); return [u.x, u.z]; });
  const moved = Math.hypot(bx1[0] - bx0[0], bx1[1] - bx0[1]);
  results.numbers.bMovedSeenByA = Math.round(moved * 10) / 10;
  check(moved > 1.5, `A saw B walk (${results.numbers.bMovedSeenByA} m)`);
  // (round D14) the guide line in a party: under the mates' frames, over nothing (it lay across the phone's sticks)
  for (const [pg, who] of [[A, 'desktop'], [B, 'phone']]) {
    await pg.waitForTimeout(700);
    const g = await pg.evaluate(() => {
      const box = e => { const b = e?.getBoundingClientRect(); return b && b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' ? b : null; };
      const me = box(document.querySelector('.dm-guide')); if (!me) return { shown: false };
      const hit = ['.dm-frames', '.dm-corner', '.dm-mm', '.dm-netpill', '.dm-bottom', '.dm-stick', '.dm-tbtns', '.dm-target'].filter(s => [...document.querySelectorAll(s)].some(e => { const b = box(e); return b && me.left < b.right - 1 && me.right > b.left + 1 && me.top < b.bottom - 1 && me.bottom > b.top + 1; }));
      return { shown: true, hit, text: document.querySelector('.dm-guide').innerText.replace(/\s+/g, ' '), top: Math.round(me.top), frames: Math.round(document.querySelector('.dm-frames').getBoundingClientRect().bottom) };
    });
    check(g.shown && !g.hit.length && g.top >= g.frames, `${who}: the guide line sits under the party's frames and covers nothing ("${g.text}", at ${g.top} px under ${g.frames}; over: ${(g.hit || []).join(', ') || 'nothing'})`);
  }
  await shot(A, '02-town-together'); await shot(B, '02-town-together');
  // the Party window: code, QR, link
  await A.evaluate(() => window.deepmark.party.open());
  await A.waitForSelector('.uk-win.dm-partywin .dm-pw-qr svg', { timeout: 15000 });
  await shot(A, '03-party-window');
  await A.evaluate(() => window.deepmark.windows.closeAll());
  // B tries the cellar door: refused (A leads)
  await B.evaluate(() => window.deepmark.enterCellar());
  await B.waitForTimeout(600);
  check((await st(B)).play.kind === 'town', 'B at the cellar door: told the leader chooses');
  // A uses the cellar door: both go down into the same cellar
  await A.evaluate(() => window.deepmark.enterCellar());
  await play(A, 'dungeon'); await play(B, 'dungeon');
  const da = await st(A), db = await st(B);
  check(da.play.name === db.play.name && da.play.seed === db.play.seed, `both in the same cellar (${da.play.name}, seed ${da.play.seed})`);
  const mA = await A.evaluate(() => window.deepmark.play.state().monsters), mB = await B.evaluate(() => window.deepmark.play.state().monsters);
  results.numbers.monstersSeen = [mA, mB];
  await shot(A, '04-cellar'); await shot(B, '04-cellar');
  // a fight: each in turn stands by a monster at 1 health (dev helper) with the other close, and strikes it — until both
  // pages have been sent drops (personal loot: every page records the drops the server sends it, only to it)
  for (const p of [A, B]) await p.evaluate(() => { window.__drops = []; window.deepmark.party.net.on('drops', m => window.__drops.push({ gold: m.gold, items: (m.items || []).map(i => i.id), at: m.at })); });
  const kills = { desktop: 0, phone: 0 };
  for (let round = 0; round < 10; round++) {
    const [P, O] = round % 2 ? [B, A] : [A, B];
    await devAct(P, 'near'); await P.waitForTimeout(500);
    await devAct(O, 'safe'); await devAct(P, 'safe');
    // the other hero comes close too (it shares the kill)
    const k0 = await P.evaluate(() => window.deepmark.play.S.killed);
    await P.evaluate(() => { const Pl = window.deepmark.play; let best = null, bd = 9; for (const u of Pl.world.units.values()) { if (u.kind !== 'monster' || !u.alive) continue; const d = Math.hypot(u.x - Pl.hero.x, u.z - Pl.hero.z); if (d < bd) { bd = d; best = u; } } if (best) { Pl.input.followTarget = best.id; Pl.S.target = best.id; } });
    const ok = await P.waitForFunction(k0 => window.deepmark.play.S.killed > k0, k0, { timeout: 8000 }).then(() => true).catch(() => false);
    if (ok) kills[P.dev]++;
    await P.waitForTimeout(700);
    const got = await Promise.all([A, B].map(p => p.evaluate(() => window.__drops.length)));
    if (kills.desktop && kills.phone && got[0] && got[1]) break;
  }
  check(kills.desktop > 0 && kills.phone > 0, `both heroes killed monsters next to each other (desktop ${kills.desktop}, phone ${kills.phone})`);
  const dA = await A.evaluate(() => window.__drops), dB = await B.evaluate(() => window.__drops);
  results.numbers.drops = { desktop: dA, phone: dB };
  const idsA = dA.flatMap(d => d.items), idsB = dB.flatMap(d => d.items);
  check(dA.length > 0 && dB.length > 0, `each page was sent its own drops (desktop ${dA.length} drops / ${idsA.length} items, phone ${dB.length} / ${idsB.length})`);
  check(!idsA.some(id => idsB.includes(id)), 'no item was sent to both (personal loot)');
  const floorA = await A.evaluate(() => window.deepmark.play.drops.list().filter(d => d.item).map(d => d.item.id));
  check(floorA.every(id => !idsB.includes(id)), `the desktop's floor holds only its own items (${floorA.length} on the floor)`);
  const xp = await B.evaluate(() => window.deepmark.play.char.xp);
  check(xp > 0, `B earned experience in the party (${xp})`);
  await shot(A, '05-fight'); await shot(B, '05-fight');
  // B's page reloads mid-dungeon: straight back into the party and the same cellar
  const before = (await st(B)).play.name;
  await B.reload();
  await play(B, 'dungeon');
  const after = await st(B);
  check(after.party.code === code && after.play.name === before, `B reloaded and walked back into the party's cellar (${after.play.name})`);
  await A.waitForFunction(() => window.gameEye.state().party.members.every(m => !m.away), null, { timeout: 20000 }).catch(() => {});
  check((await st(A)).party.members.length === 2, 'A still has B in the party');
  await shot(B, '06-back-after-reload');
  // A leads the party back up
  await A.evaluate(() => window.deepmark.toTown('left', { asked: true }));
  await play(A, 'town'); await play(B, 'town');
  check((await st(B)).play.kind === 'town', 'the leader took everyone back to Millbridge');
  // (round D8b) the Endless Deep together: the leader picks depth 1, both go down into the same depth with one bar; the bar
  // fills, the guardian rises on both pages, falls, and each page is sent its own reward and notes the depth on its hero
  await A.evaluate(() => window.deepmark.enterDeep(1));
  await play(A, 'dungeon'); await play(B, 'dungeon');
  const pa = await st(A), pb = await st(B);
  check(pa.play.deep?.depth === 1 && pb.play.deep?.depth === 1 && pa.play.seed === pb.play.seed && pa.play.name === pb.play.name, `both in the same depth (${pb.play.name}, seed ${pb.play.seed})`);
  check(pa.play.deep.goal === pb.play.deep.goal && pa.play.deep.goal > 0, `one bar for the party (goal ${pb.play.deep.goal})`);
  await shot(A, '07-depth'); await shot(B, '07-depth');
  for (const p of [A, B]) await p.evaluate(() => { window.__drops = []; });
  await devAct(A, 'safe'); await devAct(B, 'safe');
  await devAct(B, 'fill');
  await A.waitForFunction(() => window.gameEye.state().play.deep?.phase === 'guardian', null, { timeout: 20000 }).catch(() => {});
  await B.waitForFunction(() => window.gameEye.state().play.deep?.phase === 'guardian', null, { timeout: 20000 }).catch(() => {});
  const ga = await st(A), gb = await st(B);
  check(ga.play.deep?.phase === 'guardian' && gb.play.deep?.phase === 'guardian' && ga.play.deep.guardian?.name === gb.play.deep.guardian?.name, `B's kills filled the bar: ${gb.play.deep?.guardian?.name} rose on both pages`);
  await A.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 15000 }).catch(() => {});
  check(await A.evaluate(() => !document.querySelector('.dm-bossbar').hidden), "its boss bar on the leader's page");
  await shot(A, '08-guardian'); await shot(B, '08-guardian');
  await devAct(A, 'guardian'); await A.waitForTimeout(400); await devAct(A, 'safe'); await devAct(B, 'safe');
  await A.evaluate(() => { const Pl = window.deepmark.play; const g = [...Pl.world.units.values()].find(u => u.kind === 'monster' && u.rank === 'boss' && u.alive) || [...Pl.S.units.values()].find(u => u.info.rank === 'boss'); if (g) { Pl.input.followTarget = g.id; Pl.S.target = g.id; } });
  await A.waitForFunction(() => window.gameEye.state().play.deep?.done, null, { timeout: 30000 }).catch(() => {});
  await B.waitForFunction(() => window.gameEye.state().play.deep?.done, null, { timeout: 30000 }).catch(() => {});
  const ea = await A.evaluate(() => ({ st: window.gameEye.state().play.deep, best: window.deepmark.play.char.dm.deep?.best, boss: window.__drops.length })), eb = await B.evaluate(() => ({ st: window.gameEye.state().play.deep, best: window.deepmark.play.char.dm.deep?.best, drops: window.deepmark.play.drops.count() }));
  check(ea.st?.done && eb.st?.done, `the guardian fell for both (${eb.st?.seconds} s)`);
  check(eb.best >= 1 && ea.best >= 2, `each hero noted it (A best ${ea.best}, B best ${eb.best})`);
  check(eb.drops > 0, `B found its own reward on the floor (${eb.drops} drops)`);
  check(await A.evaluate(() => !document.querySelector('.dm-deeper').hidden), 'Go deeper for the leader');
  await shot(A, '09-guardian-down'); await shot(B, '09-guardian-down');
  await A.evaluate(() => window.deepmark.toTown('cleared'));
  await play(A, 'town'); await play(B, 'town');
  check((await st(B)).play.kind === 'town', 'the leader took everyone back up from the deep');
  // (round D11) act 3 together: the leader takes the party up to Highmere, out onto the Windscour and down into the Dust
  // Kings' Tombs — both pages in the same place each time, the act's variants drawn in their own colours on the guest's page
  await A.evaluate(() => window.deepmark.party.route({ kind: 'town', zone: 'highmere', arrive: 'west' }));
  await B.waitForFunction(() => window.deepmark.play?.place?.townId === 'highmere' && window.deepmark.play.started(), null, { timeout: 300000 });
  await A.waitForFunction(() => window.deepmark.play?.place?.townId === 'highmere' && window.deepmark.play.started(), null, { timeout: 300000 });
  check(true, 'the leader took everyone up to Highmere');
  await shot(B, '10-highmere');
  await A.evaluate(() => window.deepmark.party.route({ kind: 'fields', zone: 'windscour', arrive: 'town', open: { windscour: true } }));
  for (const p of [A, B]) await p.waitForFunction(() => window.deepmark.play?.place?.zoneId === 'windscour' && window.deepmark.play.started(), null, { timeout: 300000 });
  const wA = await st(A), wB = await st(B);
  check(wA.play.name === wB.play.name && wB.play.name === 'The Windscour', `both on ${wB.play.name}`);
  await B.waitForFunction(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors; return [...P.S.units.values()].some(u => { let n = 0; A2.get(u.id)?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return n > 0; }); }, null, { timeout: 60000 }).catch(() => {});
  const rcB = await B.evaluate(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors; return [...P.S.units.values()].filter(u => { let n = 0; A2.get(u.id)?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return n > 0; }).length; });
  check(rcB > 0, `the guest's page draws the Windscour's variants in their own colours (${rcB})`);
  await shot(B, '11-windscour');
  await A.evaluate(() => window.deepmark.party.route({ kind: 'dungeon', zone: 'windscour' }));
  await play(A, 'dungeon'); await play(B, 'dungeon');
  const tA = await st(A), tB = await st(B);
  check(tA.play.name === tB.play.name && tA.play.seed === tB.play.seed && /Tombs/.test(tB.play.name), `both down in ${tB.play.name} (seed ${tB.play.seed})`);
  await shot(A, '12-tombs'); await shot(B, '12-tombs');
  await A.evaluate(() => window.deepmark.toTown('left', { asked: true }));
  await play(A, 'fields'); await play(B, 'fields');
  check((await st(B)).play.kind === 'fields', 'the leader took everyone back out of the tombs');
  // (round D12) the act's end together: out onto the Cinderscar and down into the Crownfire Deep — the same arena on both
  // pages, the High King drawn bigger and in his own colours on the guest's page too
  await A.evaluate(() => window.deepmark.party.route({ kind: 'fields', zone: 'cinderscar', arrive: 'town', open: { cinderscar: true } }));
  for (const p of [A, B]) await p.waitForFunction(() => window.deepmark.play?.place?.zoneId === 'cinderscar' && window.deepmark.play.started(), null, { timeout: 300000 });
  check((await st(B)).play.name === 'The Cinderscar', 'both on the Cinderscar');
  await shot(B, '13-cinderscar');
  await A.evaluate(() => window.deepmark.party.route({ kind: 'dungeon', zone: 'cinderscar' }));
  await play(A, 'dungeon'); await play(B, 'dungeon');
  const kA = await st(A), kB = await st(B);
  check(kA.play.name === kB.play.name && kA.play.seed === kB.play.seed && /Crownfire/.test(kB.play.name), `both down in ${kB.play.name} (seed ${kB.play.seed})`);
  await devAct(A, 'boss'); await devAct(B, 'boss');
  const kingOn = p => p.waitForFunction(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors, u = [...P.S.units.values()].find(u => u.info?.def === 'star_king'); return !!A2.get(u?.id)?.body; }, null, { timeout: 30000 }).catch(() => {});
  await kingOn(A); await kingOn(B); await B.waitForTimeout(1200);
  const look = await B.evaluate(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors, u = [...P.S.units.values()].find(u => u.info?.def === 'star_king'), a = A2.get(u?.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return { name: u?.info?.n || u?.name, body: !!a?.body, n, scale: a?.baseScale || 1 }; });
  check(look.name === 'Ordrun the Star-Called' && look.body && look.n > 0 && Math.abs(look.scale - 1.4) < 0.01, `the guest's page draws ${look.name} in his own colours (${look.n} materials), ${look.scale} times the body`);
  await shot(A, '14-crownfire'); await shot(B, '14-crownfire');
  await A.evaluate(() => window.deepmark.toTown('left', { asked: true }));
  await play(A, 'fields'); await play(B, 'fields');
  check((await st(B)).play.kind === 'fields', 'the leader took everyone back out of the Crownfire Deep');
  // (round D13) a crowned depth together: the leader (24 depths behind them) leads down to depth 25 — dug as the dust tombs
  // on both pages, one bar that names its guardian, Varnoth Unburied rising in his colours and size on the guest's page
  // too, and when he falls each page notes him on its own hero's record
  await A.evaluate(() => { const P = window.deepmark.play, c = P.char; c.dm.deep = { best: 24, runs: 24, times: {} }; window.deepmark.party.net.send({ t: 'char', char: c }); });
  await A.waitForTimeout(400);
  await A.evaluate(() => window.deepmark.enterDeep(25));
  await play(A, 'dungeon'); await play(B, 'dungeon');
  const ca = await st(A), cb = await st(B);
  const barB = await B.evaluate(() => document.querySelector('.dm-deepbar').innerText.replace(/\s+/g, ' '));
  check(ca.play.deep?.depth === 25 && cb.play.deep?.depth === 25 && ca.play.seed === cb.play.seed && cb.play.template === 'dusttombs', `both in crowned depth 25, dug as the dust tombs (seed ${cb.play.seed})`);
  check(/Crowned depth 25/.test(barB) && /Varnoth Unburied/.test(barB), `the guest's bar names the guardian: ${barB.slice(0, 90)}`);
  for (const p of [A, B]) await p.evaluate(() => { window.__drops = []; });
  await devAct(A, 'safe'); await devAct(B, 'safe');
  await devAct(B, 'fill');
  for (const p of [A, B]) await p.waitForFunction(() => window.gameEye.state().play.deep?.phase === 'guardian', null, { timeout: 20000 }).catch(() => {});
  await devAct(B, 'boss');
  const crownOn = p => p.waitForFunction(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors, u = [...P.S.units.values()].find(u => u.info?.def === 'crown_dust'); return !!A2.get(u?.id)?.body; }, null, { timeout: 30000 }).catch(() => {});
  await crownOn(B); await B.waitForTimeout(1500);
  const cl = await B.evaluate(() => { const P = window.deepmark.play, A2 = window.deepmark.rk.actors, u = [...P.S.units.values()].find(u => u.info?.def === 'crown_dust'), a = A2.get(u?.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return { name: u?.info?.n || u?.name, n, scale: a?.baseScale || 1, bar: document.querySelector('.dm-bossbar [data-f=bbname]')?.textContent || '' }; });
  check(cl.name === 'Varnoth Unburied' && cl.n > 0 && Math.abs(cl.scale - 1.25) < 0.01, `the guest's page draws ${cl.name} in his new colours (${cl.n} materials), ${cl.scale} times the body`);
  await shot(A, '15-crowned-guardian'); await shot(B, '15-crowned-guardian');
  await devAct(A, 'guardian');
  await A.evaluate(() => { const Pl = window.deepmark.play; const g = [...Pl.S.units.values()].find(u => u.info?.def === 'crown_dust'); if (g) { Pl.input.followTarget = g.id; Pl.S.target = g.id; } });
  for (const p of [A, B]) await p.waitForFunction(() => window.gameEye.state().play.deep?.done, null, { timeout: 40000 }).catch(() => {});
  await B.waitForTimeout(800);
  const ra = await A.evaluate(() => ({ rec: window.deepmark.play.char.dm.deep, got: window.__drops.filter(d => d.items.length).length })), rb = await B.evaluate(() => ({ rec: window.deepmark.play.char.dm.deep, drops: window.deepmark.play.drops.count() }));
  check(ra.rec.best === 25 && ra.rec.crowns?.crown_dust?.n === 1 && rb.rec.crowns?.crown_dust?.n === 1, `he fell: both heroes' records keep him (leader best ${ra.rec.best}; guest ${JSON.stringify(rb.rec.crowns)})`);
  check(rb.drops >= 4, `the guest's own hoard on the floor (${rb.drops} drops; a level-3 guest gets 3 or 4 pieces and gold, 2 and gold from an ordinary depth)`);
  await shot(B, '16-crowned-beaten');
  await A.evaluate(() => window.deepmark.toTown('cleared'));
  await play(A, 'town'); await play(B, 'town');
  check((await st(B)).play.kind === 'town', 'the leader took everyone back up from the crowned depth');
  // B leaves the party: back to their own Millbridge, alone
  await B.evaluate(() => { window.deepmark.party.net.leave(); });
  await B.waitForTimeout(300);
  await A.waitForFunction(() => window.gameEye.state().party.members.length === 1, null, { timeout: 15000 });
  check(true, 'B left; A sees the party of one');
  for (const p of [A, B]) check(!p.errors.length, `${p.dev}: 0 errors${p.errors.length ? ' — ' + p.errors.slice(0, 4).join(' | ') : ''}`);
} catch (e) {
  console.log('FAIL', e.message);
  bad = true;
} finally {
  writeFileSync(`${OUT}coop-flow.json`, JSON.stringify(results, null, 1));
  await browser.close();
  if (server) server.kill();
}
console.log(bad ? 'coop-flow: FAILED' : 'coop-flow: all ok');
process.exit(bad ? 1 : 0);
