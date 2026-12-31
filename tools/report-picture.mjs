#!/usr/bin/env node
// report-picture.mjs <game…> [--live] [--base URL] [--phone] [--title] — is the picture in a game's bug report the game, or black?
// Owner 2026-12-30: "There are black screenshots." Lessons rule 121. Opens the game, starts playing (its tests/walk.mjs
// screens), opens Report a bug as a player would, writes a line, presses Send and reads the picture out of the message.
// NOTHING LEAVES THIS PC: every POST / PUT / DELETE is answered here, and no web socket is connected.
//   node tools/report-picture.mjs fellhost larkfield            the dev server (http://localhost:8401)
//   node tools/report-picture.mjs fellhost --live               games.radgh.com
//   --title   report from the title screen only                 --phone   an iPhone-sized touch screen
// Pictures land in test-results/report-picture/. Exit 1 when a picture is missing or (nearly) all black.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'test-results', 'report-picture');
const args = process.argv.slice(2), has = f => args.includes(f), val = f => (has(f) ? args[args.indexOf(f) + 1] : null);
const LIVE = has('--live'), BASE = (val('--base') || (LIVE ? 'https://games.radgh.com/playground' : 'http://localhost:8401')).replace(/\/$/, '');
const games = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--base');
if (!games.length) { console.error('usage: node tools/report-picture.mjs <game…> [--live] [--base URL] [--phone] [--title]'); process.exit(2); }

// How each game gets into play: the walk screens to open, in order. A game not listed reports from its title screen.
const PLAY = {
  girderfall: ['jobs', 'job-card', 'play'], fellhost: ['create', 'map'], wyrmroad: ['creator', 'map', 'story', 'play'], larkfield: [],
  crownmarch: ['play-as', 'difficulty', 'hero-choose', 'play'], deepmark: ['create', 'play'], dighaul: ['play'], farwilds: ['new-hero', 'play'], farhaul: ['new-world', 'play'],
  cairnhollow: ['new-settlement', 'play'], towercity: ['levels', 'play'], railbloom: ['new-region', 'play'], hullforge: ['new-game', 'fly'], voidwright: ['new-game', 'fly'],
  phaseglass: ['title', 'levels', 'play'], arcline: ['new-world', 'world-map', 'landing'], oathwild: ['chars', 'creator', 'worlds', 'play'], 'overdrive-frame': ['first-frame', 'contracts', 'mission'],
};
// Games with no walk for it: the buttons a player presses, one after the other ('wait' = nothing, a function gets the page).
const START = {
  spirehold: ['^(continue|found your city)', '^found it'], stoneward: ['^new world', '^make the world', 'wait', page => page.mouse.click(640, 440), '^found here', 'wait'],
  kindlewild: [page => page.evaluate(() => { window.gameEye.sandbox(); })], hullforge: ['^new game', '^(start|begin|launch)', '^launch'],
  larkfield: ['^\\W*(play|new farm|start)', 'new farm|start a farm', 'next|continue|start', 'next|start|begin', 'start farming', 'start farming'],
};
// Games on their own server: their live page (rooms never open here, so they report from the title screen).
const HOSTS = ['thousandvale', 'rogueloot', 'roverlands', 'knockabout', 'tumblefair'], KITS_WAIT = 25000;
// Games whose walk has no usable "report" step (or needs a menu first): the buttons to press instead.
const REPORT = { arcline: null, grimring: null, hullforge: null, voidwright: null, larkfield: null };

/** Mean brightness 0-255 and the share of (nearly) black pixels of an image. */
const measure = url => new Promise((ok, bad) => { const im = new Image(); im.onerror = () => bad(new Error('not a picture')); im.onload = () => {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let sum = 0, dark = 0, max = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; sum += l; if (l < 8) dark++; if (l > max) max = l; }
  ok({ w: im.width, h: im.height, mean: +(sum / n).toFixed(1), dark: +(100 * dark / n).toFixed(1), max: Math.round(max) });
}; im.src = url; });

/** A picture that can't be the game view: a corner map or a portrait (Far Wilds and Crownmarch sent those, 2026-12-30). */
const small = (m, { w, h }) => m.w * m.h < w * h * 0.25;
/** Presses the last visible control whose words / label match. */
async function press(page, re) {
  return page.evaluate(([src]) => {
    const r = new RegExp(src, 'i'), seen = e => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && getComputedStyle(e).visibility !== 'hidden'; };
    const all = [...document.querySelectorAll('button, [role=button], a, .btn')].filter(seen).filter(e => r.test((e.textContent || '').trim()) || r.test(e.getAttribute('aria-label') || '') || r.test(e.dataset.act || ''));
    const e = all.at(-1); if (!e) return false; e.click(); return true;
  }, [re]);
}
const typed = page => page.evaluate(() => [...document.querySelectorAll('textarea')].some(t => t.offsetParent && !t.readOnly));

async function openReport(page, cfg, name, ctx) {
  const step = name in REPORT ? null : cfg?.screens?.find(s => /^report/.test(s.name));
  if (step?.open) { try { await step.open(page, ctx); } catch { /* the buttons, below */ } if (await typed(page)) return; }
  for (let i = 0; i < 4 && !await typed(page); i++) {
    if (!await press(page, '^\\W*(report a (bug|problem)|suggest something)')) await press(page, '^(☰|menu|open the menu|open menu|main menu|settings and more)');
    await page.waitForTimeout(900);
    if (i === 1 && !await typed(page)) { await page.keyboard.press('Escape'); await page.waitForTimeout(600); }   // (a pause menu on Esc)
  }
  if (!await typed(page)) throw new Error('could not open Report a bug');
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
for (const name of games) {
  const phone = has('--phone'), view = phone ? { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } };
  const bc = await browser.newContext({ ...view, serviceWorkers: 'block', ignoreHTTPSErrors: true }), sent = [];
  await bc.route('**/*', route => {
    const q = route.request(), m = q.method(); if (m === 'GET' || m === 'HEAD') return route.fallback();
    const o = q.headers().origin || '*', headers = { 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': '*' };
    if (m !== 'OPTIONS') sent.push({ url: q.url(), body: q.postData() });
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{"ok":true,"id":0}' });
  });
  await bc.routeWebSocket(/.*/, () => {});
  const page = await bc.newPage(), errs = []; page.setDefaultTimeout(45000); page.on('pageerror', e => errs.push(e.message.split('\n')[0]));
  const ctx = { phone, w: view.viewport.width, h: view.viewport.height };
  let cfg = null; const walk = join(ROOT, 'prototypes', name, 'tests', 'walk.mjs'); if (existsSync(walk)) cfg = (await import(pathToFileURL(walk).href)).default;
  const kit = !existsSync(join(ROOT, 'prototypes', name)), t0 = Date.now(); let where = 'title', line;
  try {
    await page.goto(LIVE && HOSTS.includes(name) ? `https://${name}.games.radgh.com/` : `${BASE}/${(kit ? `${name}/` : cfg?.path && !/dev-screens/.test(cfg.path) ? cfg.path : `prototypes/${name}/`)}`, { waitUntil: 'load', timeout: 90000 });
    if (cfg?.ready && !/dev-screens/.test(cfg.path)) await cfg.ready(page, ctx).catch(e => errs.push('ready: ' + e.message.split('\n')[0])); else await page.waitForTimeout(kit ? KITS_WAIT : 6000);
    if (!has('--title')) for (const s of PLAY[name] || []) { const st = cfg?.screens?.find(x => x.name === s); if (!st) break; try { await st.open?.(page, ctx); await st.close?.(page, ctx); where = s; } catch (e) { errs.push(`${s}: ${e.message.split('\n')[0]}`); break; } }
    if (START[name] && !has('--title')) {
      for (const re of START[name]) {
        await page.evaluate(() => { const i = [...document.querySelectorAll('input')].find(x => x.offsetParent && x.placeholder === 'Robin'); if (i && !i.value) { i.value = 'Robin'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
        if (typeof re === 'function') await re(page); else if (re !== 'wait') await press(page, re); await page.waitForTimeout(3500);
      }
      where = await page.evaluate(() => { const g = window.gameEye?.state?.() || {}; return g.mode || g.screen || window.larkfield?.screen?.() || '?'; }).catch(() => '?');
      if (name === 'larkfield') await page.waitForFunction(() => window.larkfield?.screen?.() === 'play', null, { timeout: 60000 }).then(() => { where = 'play'; }, () => {});
    }
    // (Wyrmroad shows its chapter card until the street is built: nothing is drawn yet, so no picture is right then)
    if (name === 'wyrmroad') await page.waitForFunction(() => !/chapter \d+ of \d+/i.test(document.body.innerText), null, { timeout: 90000 }).catch(() => errs.push('still loading'));
    await page.waitForTimeout(1200);
    const screenPng = (await page.screenshot({ timeout: 90000 })).toString('base64'); writeFileSync(join(OUT, `${name}-screen.png`), Buffer.from(screenPng, 'base64'));
    const eye = await page.evaluate(measure, 'data:image/png;base64,' + screenPng).catch(() => null);
    await openReport(page, cfg, name, ctx);
    await page.waitForTimeout(500);
    await page.evaluate(() => { const t = [...document.querySelectorAll('textarea')].filter(x => x.offsetParent && !x.readOnly).at(-1); t.value = 'Automatic picture check (never sent)'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    if (!await press(page, '^\\W*send( report)?\\W*$')) throw new Error('no Send button');
    let rep = null; for (let i = 0; i < 40 && !rep; i++) { await page.waitForTimeout(200); rep = sent.map(s => { try { return JSON.parse(s.body); } catch { return null; } }).find(b => b && /Automatic picture check/.test(b.text || '')); }
    if (!rep) throw new Error('no report was posted');
    if (!rep.shot) line = { ok: false, text: 'NO PICTURE in the report' };
    else {
      const m = await page.evaluate(measure, rep.shot); writeFileSync(join(OUT, `${name}${LIVE ? '-live' : ''}${phone ? '-phone' : ''}.${rep.shot.startsWith('data:image/png') ? 'png' : 'jpg'}`), Buffer.from(rep.shot.split(',')[1], 'base64'));
      line = { ok: (m.dark < 99 || m.max > 40) && !small(m, ctx), text: `${small(m, ctx) ? 'WRONG PICTURE (a small part of the page, not the game): ' : ''}picture ${m.w}x${m.h} ${Math.round(rep.shot.length / 1024)} kB: ${m.dark}% black, brightness ${m.mean}` };
    }
    line.text += eye ? `  (screen: ${eye.dark}% black, brightness ${eye.mean})` : '';
  } catch (e) { line = { ok: false, text: 'NOT TESTED: ' + e.message.split('\n')[0] }; await page.screenshot({ path: join(OUT, `${name}-stuck.png`) }).catch(() => {}); }
  if (!line.ok) bad++;
  console.log(`${line.ok ? 'ok' : '!!'} ${name} [${where}] ${line.text}  ${((Date.now() - t0) / 1000).toFixed(0)} s`); for (const e of errs.slice(0, 4)) console.log('     ' + e);
  await bc.close();
}
await browser.close(); process.exit(bad ? 1 : 0);

