#!/usr/bin/env node
// sound-wake.mjs <url|slug> [more…] [--dev] — does a game's sound come back after the player leaves for another app?
// Owner 2026-12-30 (Girderfall on an iPhone): "The sound dies if I tab over to Claude and back to chrome". Lessons rule 139.
// A desktop browser forgives everything here, so the page gets an imitation of the iPhone's rules:
//   - a sound context starts, and starts again, only from inside a FINISHED tap (touchend / pointerup / click / a key), never pointerdown;
//   - leaving the page puts every context to 'interrupted';
//   - in the second round the old contexts never start again: the game has to build new ones.
// Runs by itself after every publish (tools/live-look.mjs --phone). A slug = https://games.radgh.com/<slug>/; --dev = the dev server.
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

/** Runs in the page before its own code. */
function iphoneRules() {
  const Real = window.AudioContext; if (!Real) return;
  let gesture = false; const made = [], W = window.__sound = { made };
  // Chrome fires pointerup before touchend; all of them count as the end of a tap
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(ev, () => { gesture = true; setTimeout(() => { gesture = false; }, 0); }, true);
  const resume = Real.prototype.resume, suspend = Real.prototype.suspend, state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state').get;
  class PhoneContext extends Real {
    constructor(...a) { super(...a); this.held = gesture ? '' : 'suspended'; if (this.held) suspend.call(this).catch(() => {}); made.push(this); }
    get state() { const s = state.call(this); return s === 'closed' ? s : this.held || s; }
    resume() { if (this.dead || !gesture) return Promise.reject(new DOMException('needs a finished tap', 'NotAllowedError')); this.held = ''; return resume.call(this); }
    suspend() { this.held = 'suspended'; return suspend.call(this); }
  }
  window.AudioContext = PhoneContext; window.webkitAudioContext = PhoneContext;
  // a context counts once something was told to play on it and it is wired to the speakers (libraries make spare ones to probe with)
  const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to === this.context.destination) this.context.wired = true; return connect.call(this, to, ...a); };
  for (const P of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) { const start = P.start; P.start = function (...a) { this.context.used = true; return start.apply(this, a); }; }
  let hidden = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  W.leave = dead => { hidden = true; document.dispatchEvent(new Event('visibilitychange')); for (const c of made) if (c.state !== 'closed') { c.held = 'interrupted'; if (dead) c.dead = true; suspend.call(c).catch(() => {}); } };
  W.back = () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); };
  // a context built to replace a closed one counts as soon as it is wired up: a game that only makes sound on events (a quiet title screen) has played nothing on it yet
  W.clocks = () => made.filter(c => (c.used || made.some(o => o.used && o.state === 'closed')) && c.wired && c.state !== 'closed').map(c => (c.state === 'running' ? c.currentTime : -1));
}

/** The sound contexts in use, and how many of them really play: 'running' and their clock moves. */
async function playing(page) { const a = await page.evaluate(() => window.__sound?.clocks() || []); await page.waitForTimeout(300); const b = await page.evaluate(() => window.__sound?.clocks() || []); return { live: b.length, on: b.filter((t, i) => t >= 0 && t > (a[i] ?? -1)).length }; }

/** -> { ok, checked, text }. `browser`: a Playwright Chromium. */
export async function checkSoundWake(browser, url, { settle = 4000 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage(); await page.addInitScript(iphoneRules); await page.goto(url, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(settle);
    const tap = async (ms = 1200) => { await page.touchscreen.tap(195, 6); await page.waitForTimeout(ms); };
    await tap(1500); await tap();
    const first = await playing(page); if (!first.on || first.on < first.live) {                                     // sound that waits for its first click: press the page's first big button
      const b = await page.evaluate(() => { const l = [...document.querySelectorAll('button, [role=button], a.button')].map(e => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width > 60 && r.height > 24 && r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button, [role=button], a') === e).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)[0]; return l ? [l[1].x + l[1].width / 2, l[1].y + l[1].height / 2] : null; });
      if (b) { await page.touchscreen.tap(...b); await page.waitForTimeout(4000); await tap(); }
    }
    const before = await playing(page);
    if (!before.live) return { ok: true, checked: false, text: 'no sound was made, so not checked' };
    if (before.on < before.live) return { ok: false, checked: true, text: `${before.live - before.on} of ${before.live} sound context(s) never start: tried only on pointerdown? Use shared/audio-wake.js (lessons rule 139)` };
    for (const [dead, what] of [[false, 'after leaving and coming back'], [true, 'when the phone killed the sound']]) {
      await page.evaluate(d => window.__sound.leave(d), dead); await page.waitForTimeout(700); await page.evaluate(() => window.__sound.back()); await page.waitForTimeout(500);
      await tap(); await tap(); const now = await playing(page);
      if (now.on < before.on) return { ok: false, checked: true, text: `sound is lost ${what}: ${now.on} of ${before.on} sound context(s) play after two taps. Use shared/audio-wake.js (lessons rule 139)` };
    }
    return { ok: true, checked: true, text: `sound comes back (${before.on} context${before.on > 1 ? 's' : ''})` };
  } finally { await ctx.close(); }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('@playwright/test'), args = process.argv.slice(2), dev = args.includes('--dev'), list = args.filter(a => !a.startsWith('--'));
  if (!list.length) { console.error('usage: node tools/sound-wake.mjs <url|slug>… [--dev]'); process.exit(2); }
  const browser = await chromium.launch(); let bad = 0;
  for (const t of list) { const url = /^https?:/.test(t) ? t : dev ? `http://localhost:8401/prototypes/${t}/` : `https://games.radgh.com/${t}/`; let r; try { r = await checkSoundWake(browser, url); } catch (e) { r = { ok: false, text: String(e.message).split('\n')[0] }; } if (!r.ok) bad++; console.log(`${r.ok ? 'ok' : '!!'} ${t}: ${r.text}`); }
  await browser.close(); process.exit(bad ? 1 : 0);
}
