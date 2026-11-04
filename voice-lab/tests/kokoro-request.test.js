// Unit tests for the Kokoro voice service's request checking (no model needed). Run: node --test voice-lab/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest, VOICES, MAX_TEXT } from '../server/request.mjs';

test('fills in defaults', () => {
  assert.deepEqual(parseRequest({ text: ' Hello ' }), { text: 'Hello', voice: 'af_heart', mix: '', mixAmt: 0, speed: 1 });
});
test('rejects empty and over-long text', () => {
  assert.throws(() => parseRequest({ text: '   ' }), /empty/);
  assert.throws(() => parseRequest({}), /empty/);
  assert.throws(() => parseRequest({ text: 'a'.repeat(MAX_TEXT + 1) }), /longer/);
});
test('unknown voices fall back, never reach the file system', () => {
  assert.equal(parseRequest({ text: 'x', voice: '../../etc/passwd' }).voice, 'af_heart');
  assert.equal(parseRequest({ text: 'x', mix: 'nope', mixAmt: 0.5 }).mix, '');
});
test('blend is dropped when it would do nothing, and clamped otherwise', () => {
  assert.equal(parseRequest({ text: 'x', voice: 'bm_george', mix: 'bm_george', mixAmt: 0.5 }).mix, '');
  assert.equal(parseRequest({ text: 'x', mix: 'am_onyx', mixAmt: 0 }).mix, '');
  assert.deepEqual(parseRequest({ text: 'x', voice: 'bm_george', mix: 'am_onyx', mixAmt: 7 }), { text: 'x', voice: 'bm_george', mix: 'am_onyx', mixAmt: 1, speed: 1 });
});
test('speed is clamped to what the model handles and espeak brackets are stripped', () => {
  assert.equal(parseRequest({ text: 'x', speed: 9 }).speed, 2);
  assert.equal(parseRequest({ text: 'x', speed: 0.1 }).speed, 0.5);
  assert.equal(parseRequest({ text: "[[h@l'oU]]" }).text, "h@l'oU");
});
test('the voice list is the 28 English voices', () => { assert.equal(VOICES.length, 28); assert.ok(VOICES.every(v => /^[ab][fm]_[a-z]+$/.test(v))); });
