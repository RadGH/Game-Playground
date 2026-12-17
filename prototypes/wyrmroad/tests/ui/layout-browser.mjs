// Layout checks in a real browser (owner reports, round 2):
//   #98  every place button on the chapter map sits on its drawn place, at many window sizes and after chapters are
//        cleared (the buttons were placed on the frame while the drawing was letterboxed inside it: ~40 px off)
//   #91  the street (the 3D canvas) never changes size when the enemy bar, the boss bar, the speech strip or a hero's
//        "down" note appears — they lie over the street
//   #103 the bag's stat list fits a 1280x720 desktop without scrolling, and each stat's details open by hover, by
//        keyboard/controller focus and by tap
//   #111 local co-op: the bag has a tab per hero, and Give moves an item to another hero's bag (and the save keeps it)
//   node prototypes/wyrmroad/tests/ui/layout-browser.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const BASE = (args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401').replace(/\/$/, '');
const URL = `${BASE}/prototypes/wyrmroad/`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; console.log('  ok  ', msg); } else { fails++; console.log('  FAIL', msg); } };
const errors = [];

async function open(w, h, phone = false) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
 
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|games\.radgh\.com/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
  const tap = sel => (phone ? page.locator(sel).first().tap() : page.locator(sel).first().click());
  await tap('[data-act="new"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
  await tap('[data-act="create"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'map');
  return { ctx, page, tap };
}
/** Centre of each place button minus the centre of its drawn disc, in px. */
const mapOffsets = page => page.evaluate(() => [...document.querySelectorAll('.wr-map-hit[data-ch]')].map((btn, i) => {
  const d = document.querySelectorAll('.wr-map-node .wr-map-disc')[i].getBoundingClientRect(), r = btn.getBoundingClientRect();   // buttons and drawn places come in the same order
  return Math.hypot((r.left + r.width / 2) - (d.left + d.width / 2), (r.top + r.height / 2) - (d.top + d.height / 2));
}));

// ------------------------------------------------------------------ shared account menu stays on screen
for (const [w, h, phone] of [[1280, 720, false], [390, 664, true]]) {
  console.log(`account menu on screen ${w}x${h}`);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
  await ctx.route('**/auth/session**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 'u-test', username: 'Wanderer' } }) }));
 
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
  const btn = page.locator('#ui .rgs-acct-btn').first();
  await btn.waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForFunction(() => /Wanderer/.test(document.querySelector('#ui .rgs-acct-btn')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  if (await btn.count()) {
    await (phone ? btn.tap() : btn.click()); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const m = document.querySelector('#ui .rgs-acct-menu'); if (!m || m.hidden) return null; const b2 = m.getBoundingClientRect(); return { l: Math.round(b2.left), r: Math.round(b2.right), t: Math.round(b2.top), btm: Math.round(b2.bottom), vw: innerWidth, vh: innerHeight }; });
    ok(r && r.l >= 0 && r.r <= r.vw && r.t >= 0 && r.btm <= r.vh, `the account menu opens fully on screen (${JSON.stringify(r)})`);
  } else ok(false, 'the title has an account button');
  await ctx.close();
}

// ------------------------------------------------------------------ #98 map buttons on their places
{
  console.log('map places line up (#98)');
  const { ctx, page } = await open(1280, 720);
  for (const [w, h] of [[1280, 720], [1920, 1080], [1707, 1187], [1500, 640], [1100, 900], [900, 1000], [402, 780], [390, 664]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const cleared of [0, 3]) {
      await page.evaluate(n => { const H = window.app.save.heroes[0]; H.story.reached = n; H.story.done = window.app.data.chapters.chapters.slice(0, n).map(c => c.id); window.app.go('map', { heroId: H.id }); }, cleared);
      await page.waitForTimeout(350);
      const off = await mapOffsets(page), drawn = await page.evaluate(() => document.querySelectorAll('.wr-map-node').length);   // R7/R8 added places: every drawn place has its button
      ok(off.length === drawn && drawn >= 8 && Math.max(...off) < 3, `${w}x${h}, ${cleared} cleared: every place button on its place (worst ${Math.max(...off).toFixed(1)} px)`);
    }
    // Acts II and III (batch 2): the forking roads, one act at a time
    await page.evaluate(() => { const H = window.app.save.heroes[0]; H.story.done = ['millbrook', 'thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow', 'kingsway', 'rookhaven', 'kiln']; H.story.choices = { act1: 'hold', act2: 'crown' }; window.app.go('map', { heroId: H.id }); });
    for (const act of [2, 3]) {
      await page.locator(`[data-actn="${act}"]`).click(); await page.waitForTimeout(300);
      const off = await mapOffsets(page), want = await page.evaluate(() => document.querySelectorAll('.wr-map-node').length);
      ok(off.length === want && want >= (act === 2 ? 7 : 14) && Math.max(...off) < 3, `${w}x${h}, Act ${act}: ${off.length} places, every button on its place (worst ${Math.max(...off).toFixed(1)} px)`);
    }
  }
  // the controller highlight lands on the second place where it is drawn
  await page.setViewportSize({ width: 1707, height: 1187 });
  await page.evaluate(() => window.app.go('map', { heroId: window.app.save.heroes[0].id })); await page.waitForTimeout(400);
  await page.locator('[data-actn="1"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-ch="thornwood"]').click(); await page.waitForTimeout(200);
  const off1 = (await mapOffsets(page))[1];
  ok(off1 < 3, `picked place 2 sits on its drawing (${off1.toFixed(1)} px)`);
  await page.locator('[data-actn="3"]').click(); await page.waitForTimeout(300);
  // spoilers: a road not walked shows no names (Act III on the hold + crown road: the free roads are unnamed)
  const { names, hidden } = await page.evaluate(() => ({
    names: [...document.querySelectorAll('.wr-map-hit')].map(b => b.getAttribute('aria-label').replace(/ \(locked\)$/, '')),
    hidden: window.app.data.chapters.chapters.filter(c => String(c.path || '').startsWith('free')).map(c => c.name),   // the free roads: never walked here
  }));
  const leaked = names.filter(n => hidden.includes(n));
  ok(!leaked.length && names.includes('Another road'), `roads not walked stay unnamed (${leaked.join(', ') || 'none named'})`);
  await ctx.close();
}

// ------------------------------------------------------------------ #91 the street never changes size
for (const [w, h, phone] of [[1280, 720, false], [402, 780, true]]) {
  console.log(`street size steady (#91) ${w}x${h}`);
  const { ctx, page, tap } = await open(w, h, phone);
  await tap('[data-act="start"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'story');
  await (phone ? tap('[data-act="skip"]') : page.keyboard.press('Escape'));
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().players.length);
  await page.waitForFunction(() => document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 30000 });
  ok(true, 'the cover over the new street lifts once it is built (#104)');
  const size = () => page.evaluate(() => { const c = document.getElementById('view').getBoundingClientRect(), s = document.querySelector('.wr-stage').getBoundingClientRect(), t = document.querySelector('.wr-hud-top').getBoundingClientRect(); return [c.width, c.height, c.top, s.height, t.height].map(Math.round).join(','); });
  const before = await size();
  // an enemy bar, a speech line and a downed hero's note, all at once
  await page.evaluate(() => {
    const app = window.app, G = app.session.G;
    const foe = G.foes.find(f => f.team === 1) || null;
    app.hud.handle([{ type: 'line', line: Object.keys(app.data.story.lines)[0] }, ...(foe ? [{ type: 'hit', id: foe.id, by: G.heroes[0].id }] : [])]);
    G.heroes[0].state = 'out'; G.heroes[0].downClock = 5;
  });
  await page.waitForTimeout(400);
  const mid = await size();
  const shown = await page.evaluate(() => ({ speech: !document.querySelector('.wr-speech').hidden, note: document.querySelector('.wr-hp-note').textContent }));
  ok(shown.speech && shown.note, `speech strip and down note are showing (${shown.note})`);
  ok(mid === before, `street and panels keep their size with the info row and note showing (${before} → ${mid})`);
  // the boss bar
  await page.evaluate(() => { const G = window.app.session.G; G.heroes[0].state = 'idle'; window.gameEye.test.boss(); });
  await page.keyboard.down('KeyD');   // walk into the boss's fight
  await page.waitForFunction(() => !!document.querySelector('.wr-bosses:not([hidden]) .wr-bossbar'), null, { timeout: 30000 }).catch(() => {});
  await page.keyboard.up('KeyD');
  const boss = await page.evaluate(() => !!document.querySelector('.wr-bosses:not([hidden]) .wr-bossbar'));
  const after = await size();
  ok(boss, 'the boss bar appeared');
  ok(after === before, `street keeps its size with the boss bar (${before} → ${after})`);
  const over = await page.evaluate(() => { const s = document.querySelector('.wr-stage').getBoundingClientRect(), i = document.querySelector('.wr-bossbar').getBoundingClientRect(); return i.top >= s.top - 1 && i.bottom <= s.bottom; });
  ok(over, 'the boss bar lies over the street');
  // a boss pair (batch 2: the second boss event carries partnerOf): two bars, stacked, nothing moves
  await page.evaluate(() => {
    const G = window.app.session.G, f = G.foes.filter(x => x.team === 1 && x.state !== 'dead');
    const a = f[0], b2 = f[1] || f[0];
    window.app.hud.handle([{ type: 'boss', id: a.id, boss: 'grell_last', name: 'Grell', title: 'The Last Hook' }, { type: 'boss', id: b2.id, boss: 'tamsin_last', name: 'Tamsin', title: 'Millbrook\'s Own', partnerOf: a.id }]);
  });
  await page.waitForTimeout(300);
  const pair = await page.evaluate(() => document.querySelectorAll('.wr-bosses .wr-bossbar').length);
  ok(pair === 2, `a boss pair shows two bars (${pair})`);
  ok((await size()) === before, 'the street keeps its size with two boss bars');
  await ctx.close();
}

// ------------------------------------------------------------------ #103 stats fit, details by hover / focus / tap
{
  console.log('bag stats (#103)');
  const { ctx, page } = await open(1280, 720);
  await page.locator('.wr-map-foot [data-act="bag"]').click(); await page.waitForSelector('.wr-inv .wr-stat');
  await page.waitForTimeout(600);
  const fit = await page.evaluate(() => { const body = document.querySelector('.wr-inv .wr-sheet-body'); const last = [...document.querySelectorAll('.wr-inv .wr-stat')].pop().getBoundingClientRect(); return { scroll: body.scrollHeight - body.clientHeight, bottom: Math.round(last.bottom), vh: innerHeight }; });
  ok(fit.scroll <= 2 && fit.bottom <= fit.vh, `bag fits 1280x720 without scrolling (scroll ${fit.scroll} px, last stat bottom ${fit.bottom}/${fit.vh})`);
  const first = page.locator('.wr-inv .wr-stat').first();
  await first.hover(); await page.waitForTimeout(450);
  const tipHover = await page.evaluate(() => { const t = document.getElementById('tipbox'); return t && !t.hidden ? t.textContent : ''; });
  ok(/\d/.test(tipHover) && tipHover.length > 12, `hover shows the stat's details (${tipHover.slice(0, 70)})`);
  await page.mouse.move(5, 5); await page.waitForTimeout(200);
  await first.focus(); await page.waitForTimeout(300);
  const tipFocus = await page.evaluate(() => { const t = document.getElementById('tipbox'); return t && !t.hidden ? t.textContent : ''; });
  ok(tipFocus.length > 12, 'keyboard / controller focus shows the details too');
  await ctx.close();
}
{
  const { ctx, page, tap } = await open(390, 664, true);
  await tap('.wr-map-foot [data-act="bag"]'); await page.waitForSelector('.wr-inv .wr-stat'); await page.waitForTimeout(500);
  await page.locator('.wr-inv .wr-stat').first().scrollIntoViewIfNeeded();
  await tap('.wr-inv .wr-stat');
  await page.waitForTimeout(300);
  const open1 = await page.evaluate(() => { const s = document.querySelector('.wr-inv .wr-stat'); return s.getAttribute('aria-expanded') === 'true' && getComputedStyle(s.querySelector('.wr-stat-more')).display !== 'none'; });
  ok(open1, 'a tap on a phone opens the stat details on the row');
  await ctx.close();
}

// ------------------------------------------------------------------ #111 co-op bag: hero tabs and Give
{
  console.log('co-op bag (#111)');
  const { ctx, page } = await open(1280, 800);
  await page.evaluate(() => {
    const app = window.app, a = app.save.heroes[0];
    a.bag.push({ uid: 'give1', base: app.data.items.items[0].id, rarity: 'fine', bonus: [] });
    app.go('join');
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'join');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.keyboard.press('KeyK'); await page.waitForTimeout(200);
  await page.locator('[data-seat="1"] [data-ready]').click(); await page.waitForTimeout(200);   // a quick hero for the right-keys seat
  await page.locator('[data-ready="1"]').click(); await page.locator('[data-ready="0"]').click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 10000 });
  const seated = await page.evaluate(() => window.app.party.map(s => s.device).join(','));
  ok(seated === 'kb,kbR', `mouse layout + right keys share one keyboard (${seated})`);
  await page.locator('.wr-map-foot [data-act="bag"]').click(); await page.waitForSelector('.wr-inv-tabs [data-hero]');
  const tabs = await page.locator('.wr-inv-tabs [data-hero]').count();
  ok(tabs === 2, `a tab for each hero (${tabs})`);
  await page.locator('.wr-bag [data-uid="give1"]').click();
  await page.locator('[data-give]').first().click(); await page.waitForTimeout(300);
  const moved = await page.evaluate(() => { const [a, b2] = window.app.party.map(s => window.app.hero(s.heroId)); return { a: a.bag.some(i => i.uid === 'give1'), b: b2.bag.some(i => i.uid === 'give1'), saved: JSON.parse(localStorage.getItem('wyrmroad.save.v1')).heroes.find(h => h.id === b2.id).bag.some(i => i.uid === 'give1') }; });
  ok(!moved.a && moved.b && moved.saved, `Give moved the item to the other hero, and the save has it (${JSON.stringify(moved)})`);
  await page.locator('.wr-inv-tabs [data-hero]').nth(1).click(); await page.waitForTimeout(300);
  const showing = await page.evaluate(() => !!document.querySelector('.wr-bag [data-uid="give1"]'));
  ok(showing, "the second hero's tab shows the given item");
  await ctx.close();
}

ok(!errors.length, `no console errors (${errors.slice(0, 3).join(' | ')})`);
await b.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
