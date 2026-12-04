// Sky storms in the real game (owner 2026-12-04: "spells like blizzard to create a cloud above that rains down
// instead of a ground effect, and a similar meteor storm ability for another class"). A new hero learns Blizzard and
// Meteor Storm (dev-only devSpells), still dummies stand ahead (devDummy), and both are cast THROUGH THE SERVER with
// the real keys (desktop: hold to aim, let go to cast) / the bar buttons (phone: tap the button, then touch the ground). Pictures from the
// game camera mid-storm; then the frame cost of 4 storms at once (2 Blizzards + 2 Meteor Storms drawn the way the
// client draws them for 4 heroes: kit.area + the server-style stone drops every 0.25 s) against 3 s of the same scene
// before. Zero page errors.
//   node prototypes/oathwild/tests/ui/storm-shots.mjs [--phone] [--base http://localhost:8401] [--quality high|medium|low]
//   (needs the Oathwild world server on :8661, dev build). Pictures: prototypes/oathwild/shots/storms/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), phone = process.argv.includes('--phone');
const quality = arg('quality', phone ? 'low' : 'high');
const SPOT = arg('at', '-330,-30').split(',').map(Number);   // Larkford's west meadow
const FACE = Number(arg('face', String(-Math.PI / 2)));          // the dummies (and the camera) look west, away from the town walls
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/storms/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 120000 }).then(() => log(`shot ${tag}-${n}`));

await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Storm Check', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Storms', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  window.__ev = []; window.__sfx = [];
  const play = app.sfx; app.sfx = (id, ...a) => { window.__sfx.push(id); return play?.call(app, id, ...a); };   // K10: which cues the game plays
  app.on('s', m => { for (const ev of m.ev || []) if (['cast', 'meteor', 'channel', 'channelEnd', 'refused', 'hit'].includes(ev.t)) window.__ev.push({ t: ev.t, spell: ev.spell, at: ev.at, ms: Math.round(performance.now()) }); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
// the west meadow (--at x,z, --face radians), the spells learned, dummies ahead
await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), SPOT);
await page.waitForTimeout(5000);
await page.evaluate(() => window.app.net.send({ t: 'devSpells', nodes: ['stormcaller/thunderstorm', 'warlock/meteor_storm', 'mage/blizzard'] }));
await page.waitForFunction(() => { const b = window.app.me?.char?.bar || []; return b[0] === 'blizzard' && b[1] === 'meteor_storm' && b[2] === 'thunderstorm'; }, null, { timeout: 30000 });
await page.evaluate(FACE => { const p = window.app.play; window.app.net.send({ t: 'devDummy', n: 5, r: 11, face: FACE, clear: true }); }, FACE);
await page.waitForFunction(() => window.app.actors?.shown?.(window.app.play?.S?.meId ?? window.gameEye.state().me?.id), null, { timeout: 180000, polling: 500 }).catch(() => errors.push('my hero never drew'));
await page.waitForTimeout(2500);
log('in the meadow with both spells');
if (!(await page.evaluate(() => !!window.app.fx?.kit))) errors.push('the Spell Kit did not load (fx.kit is null): spells are drawn with the old fallback');

/** face the dummies, the default play pitch (0.18 rad, nearly level: what a player sees) */
async function faceDummies(pitch = 0.18) {
  await page.evaluate(pitch => {
    const p = window.app.play, me = p.meState();
    const foes = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    const f = foes[0] || { x: me.x, z: me.z + 10 };
    p.cam.setYaw(Math.atan2(f.x - me.x, f.z - me.z)); p.cam.setPitch(pitch);
  }, pitch);
  await page.waitForTimeout(600);
}
/** hold the spell's key / button (the aim circle shows), picture it, let go (the server casts) */
async function castSlot(slot, name) {
  await faceDummies(0.3);
  await page.evaluate(() => { window.__ev = []; });
  if (phone) {
    const b = await page.$(`.hud-slot[data-slot="${slot}"]`);
    const box = await b.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);   // a tap on a ground spell's button aims it…
    await page.waitForTimeout(700);
    await shot(`${name}-0-aim`);
    await page.touchscreen.tap(195, 420);   // …a touch on the ground among the dummies places it there (play.js placeSlot)
  } else {
    await page.keyboard.down(`Digit${slot + 1}`);
    await page.waitForTimeout(700);
    await shot(`${name}-0-aim`);
    await page.keyboard.up(`Digit${slot + 1}`);
  }
  await faceDummies(0.18);
  const ok = await page.waitForFunction(spell => window.__ev.some(e => e.t === 'cast' && e.spell === spell), name, { timeout: 15000 }).then(() => true).catch(() => false);
  if (!ok) errors.push(`${name}: no cast from the server (${JSON.stringify(await page.evaluate(() => window.__ev.slice(-4)))})`);
  return ok;
}

// ---- Blizzard: the cloud forms, snow and shards fall, the ground keeps only a faint rim
if (await castSlot(0, 'blizzard')) {
  await page.waitForTimeout(1300); await shot('blizzard-1');
  await page.waitForTimeout(1200); await shot('blizzard-2');
  await page.waitForTimeout(2500);
}
const bliz = await page.evaluate(() => ({ hits: window.__ev.filter(e => e.t === 'hit' && e.spell === 'blizzard').length }));
log(`blizzard: ${bliz.hits} hits on the dummies`);
await page.evaluate(() => window.app.net.send({ t: 'devSpells', nodes: ['stormcaller/thunderstorm', 'warlock/meteor_storm', 'mage/blizzard'] }));   // full mana, cooldowns clear
await page.waitForTimeout(800);

// ---- Meteor Storm: the rift opens, stones fall onto marked spots
if (await castSlot(1, 'meteor_storm')) {
  await page.waitForFunction(() => window.__ev.filter(e => e.t === 'meteor').length >= 3, null, { timeout: 15000 }).catch(() => {});
  await shot('meteor_storm-1');
  await page.waitForTimeout(1100); await shot('meteor_storm-2');
  await page.waitForTimeout(3500);
}
const met = await page.evaluate(() => ({ marks: window.__ev.filter(e => e.t === 'meteor').length, hits: window.__ev.filter(e => e.t === 'hit' && e.spell === 'meteor_storm').length }));
log(`meteor storm: ${met.marks} marks, ${met.hits} hits`);
await page.evaluate(() => window.app.net.send({ t: 'devSpells', nodes: ['stormcaller/thunderstorm', 'warlock/meteor_storm', 'mage/blizzard'] }));
await page.waitForTimeout(800);
// ---- Thunderstorm (K10: on the kit's area look — a dark cloud, lightning striking out of it)
if (await castSlot(2, 'thunderstorm')) { await page.waitForTimeout(2600); await shot('thunderstorm-1'); await page.waitForTimeout(3500); }
const thu = await page.evaluate(() => ({ hits: window.__ev.filter(e => e.t === 'hit' && e.spell === 'thunderstorm').length }));
log(`thunderstorm: ${thu.hits} hits`);
// K10: the game played each spell's own Sound Lab cues (the catalogue's), not the old generic 'cast.start' for all
const heard = await page.evaluate(() => window.__sfx);
const want = { 'ice.form': 'Blizzard wind-up', 'spell.ice.launch': 'Blizzard cast', 'meteor.fall': 'Meteor Storm stones', 'thunder': 'Thunderstorm impact' };
for (const [id, what] of Object.entries(want)) if (!heard.includes(id)) errors.push(`no ${id} (${what}) heard; heard: ${[...new Set(heard)].join(', ')}`);
log('sounds heard: ' + [...new Set(heard)].join(', '));

// ---- frame cost: 3 s of the scene, then 4 storms at once (2 + 2, drawn as for 4 heroes), measured over their busiest 3 s
const perf = await page.evaluate(async () => {
  const app = window.app, kit = app.fx.kit, p = app.play, me = p.meState();
  const frames = async sec => { const out = []; let last = performance.now(); const end = last + sec * 1000; while (performance.now() < end) { await new Promise(r => requestAnimationFrame(r)); const t = performance.now(); out.push(t - last); last = t; } return out; };
  const sum = a => { const s = [...a].sort((x, y) => x - y); const q = k => s[Math.min(s.length - 1, Math.floor(s.length * k))]; return { n: a.length, avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), max: +s.at(-1).toFixed(2) }; };
  await new Promise(r => setTimeout(r, 1500));
  const before = sum(await frames(3));
  const f = { x: Math.sin(me.facing || 0), z: Math.cos(me.facing || 0) };
  const spots = [[10, -5], [12, 5], [16, -2], [9, 2]].map(([d, s]) => ({ x: me.x + f.x * d + f.z * s, z: me.z + f.z * d - f.x * s }));
  const H = [];
  spots.forEach((c, i) => {
    const vis = i % 2 ? 'meteor_storm' : 'blizzard_storm';
    const h = kit.area([c.x, app.ground.y(c.x, c.z), c.z], vis, { radius: 7, seconds: 4.5, warn: 0, drops: vis === 'blizzard_storm', mark: 3, seed: i + 1 });
    H.push(h);
    if (vis === 'meteor_storm') for (let k = 0; k < 14; k++) setTimeout(() => { const a = k * 2.4, r = 6 * Math.sqrt((k + 0.5) / 14); h.drop([c.x + Math.sin(a) * r, c.z + Math.cos(a) * r], { warn: 0.7, mark: 3 }); }, 300 + k * 250);
  });
  await new Promise(r => setTimeout(r, 700));
  let peak = { particles: 0 };
  const watch = setInterval(() => { const s = kit.stats(); if (s.particles > peak.particles) peak = s; }, 100);
  const during = sum(await frames(3));
  clearInterval(watch);
  await new Promise(r => setTimeout(r, 3000));
  const after = kit.stats();
  return { before, during, peak: { particles: peak.particles, budget: peak.budget, draws: peak.draws, effects: peak.effects, stolen: peak.stolen, refused: peak.refused }, leftAfter: { particles: after.particles, effects: after.effects }, quality: kit.quality };
});
log('frame ms before ' + JSON.stringify(perf.before) + ' during 4 storms ' + JSON.stringify(perf.during) + ' peak ' + JSON.stringify(perf.peak));
writeFileSync(`${OUT}${tag}-perf.json`, JSON.stringify({ when: new Date().toISOString(), quality, viewport: phone ? '390x844' : '1366x860', blizzard: bliz, meteorStorm: met, ...perf }, null, 2));

await browser.close();
if (errors.length) { console.log('ERRORS\n' + errors.join('\n')); process.exitCode = 1; }
else console.log(`OK ${tag}: 0 errors; blizzard ${bliz.hits} hits; meteor storm ${met.marks} marks / ${met.hits} hits; thunderstorm ${thu.hits} hits`);
