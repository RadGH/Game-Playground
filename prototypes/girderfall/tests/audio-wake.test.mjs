// Sound comes back after the phone was away (owner 2026-12-30: "The sound dies if I tab over to Claude and back").
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepAudioAwake } from '../../../shared/audio-wake.js';
const wait = ms => new Promise(r => setTimeout(r, ms));
/** A phone: a page to leave and come back to, and a sound context that only starts from inside a finished tap. */
function phone({ dead = false, frozen = false } = {}) {
  const doc = new EventTarget(), win = new EventTarget(); doc.hidden = false; let gesture = false, made = 0;
  const make = (broken = {}) => { made++; return { state: 'running', born: Date.now(), get currentTime() { return broken.frozen && this.back ? 5 : (Date.now() - this.born) / 1000; }, suspend() { this.state = 'suspended'; return Promise.resolve(); }, resume() { if (!gesture || broken.dead) return Promise.reject(new Error('not allowed')); this.state = 'running'; this.back = true; return Promise.resolve(); } }; };
  const p = { ctx: make({ dead, frozen }), get made() { return made; } };
  keepAudioAwake({ context: () => p.ctx, revive: () => { p.ctx = make(); }, wait: 40, doc, win });
  p.leave = () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); p.ctx.state = 'interrupted'; };
  p.come = () => { doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); };
  p.tap = () => { win.dispatchEvent(new Event('pointerdown')); gesture = true; win.dispatchEvent(new Event('touchend')); gesture = false; };
  return p;
}
test('the first tap after coming back starts the sound again', async () => { const p = phone(); p.leave(); p.come(); assert.equal(p.ctx.state, 'interrupted'); p.tap(); assert.equal(p.ctx.state, 'running'); await wait(80); assert.equal(p.made, 1, 'the same context'); });
test('a context that will not start again is replaced', async () => { const p = phone({ dead: true }); p.leave(); p.come(); p.tap(); await wait(80); assert.equal(p.made, 2); assert.equal(p.ctx.state, 'running'); });
test('a context that says it runs but stands still is replaced', async () => { const p = phone({ frozen: true }); p.leave(); p.come(); p.tap(); await wait(80); assert.equal(p.made, 2); });
test('taps in normal play cost nothing', async () => { const p = phone(); for (let i = 0; i < 5; i++) p.tap(); await wait(80); assert.equal(p.made, 1); });
