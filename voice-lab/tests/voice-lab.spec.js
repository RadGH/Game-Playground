// Smoke tests for the Voice Lab. Run: npm test -- voice-lab
import { test, expect } from '@playwright/test';

test.describe('voice-lab', () => {
  test('loads without console errors and renders engines/presets', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    await expect(page.locator('.engine-list button')).toHaveCount(6);
    await expect(page.locator('.preset-grid button').first()).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  for (const engine of ['formant', 'espeak', 'babble']) {
    test(`synthesizes with ${engine}`, async ({ page }) => {
      await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
      const r = await page.evaluate(async (engine) => {
        const v = { ...window.voiceLab.voice, engine, variant: 'custom' };
        const res = await window.voiceLab.synthesize('Hello there, how are you?', v, { noCache: true });
        return { len: res.samples.length, sr: res.sampleRate, ms: res.info.totalMs, peak: Math.max(...Array.from(res.samples.slice(0, 200000)).map(Math.abs)) };
      }, engine);
      expect(r.len).toBeGreaterThan(5000);
      expect(r.sr).toBeGreaterThan(8000);
      expect(r.peak).toBeGreaterThan(0.05);
      console.log(`${engine}: ${r.len} samples @ ${r.sr} Hz in ${r.ms.toFixed(0)} ms, peak ${r.peak.toFixed(2)}`);
    });
  }

  test('effects chain changes the output and presets apply', async ({ page }) => {
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      const base = { ...window.voiceLab.voice, engine: 'babble', fx: {} };
      const a = await window.voiceLab.synthesize('Testing one two', base, { noCache: true });
      const b = await window.voiceLab.synthesize('Testing one two', { ...base, fx: { pitchShift: 7, robot: 0.5, reverb: 0.3 } }, { noCache: true });
      const robot = window.voiceLab.PRESETS.presets.find(p => p.id === 'robot');
      window.voiceLab.applyPreset(robot);
      return { aLen: a.samples.length, bLen: b.samples.length, engine: window.voiceLab.voice.engine, robotFx: window.voiceLab.voice.fx.robot };
    });
    expect(r.bLen).toBeGreaterThan(r.aLen); // reverb tail adds length
    expect(r.robotFx).toBe(0.8);
    expect(r.engine).toBe('espeak');
  });

  test('espeak phoneme input works', async ({ page }) => {
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      const v = { ...window.voiceLab.voice, engine: 'espeak', variant: 'custom' };
      const res = await window.voiceLab.synthesize("[[h@l'oU]]", v, { noCache: true });
      return res.samples.length;
    });
    expect(r).toBeGreaterThan(2000);
  });
});

test.describe('voice-lab quality checks', () => {
  // pitch estimate: normalized autocorrelation over the loudest 0.5 s, first strong peak (avoids octave errors)
  const pitchOf = `(res) => { const s = res.samples, sr = res.sampleRate; let best = 0, bi = 0; for (let i = 0; i + sr * 0.5 < s.length; i += sr * 0.1) { let e = 0; for (let j = 0; j < sr * 0.5; j++) e += s[i + j] * s[i + j]; if (e > best) { best = e; bi = i; } }
    const seg = s.slice(bi, bi + Math.floor(sr * 0.5)); const minLag = Math.floor(sr / 600), maxLag = Math.floor(sr / 35); const r = new Float32Array(maxLag + 1); let e = 0; for (let j = 0; j < seg.length; j++) e += seg[j] * seg[j];
    for (let lag = minLag; lag <= maxLag; lag++) { let c = 0; for (let j = 0; j < seg.length - lag; j++) c += seg[j] * seg[j + lag]; r[lag] = c / e; }
    let max = 0; for (let lag = minLag; lag <= maxLag; lag++) max = Math.max(max, r[lag]);
    for (let lag = minLag + 1; lag < maxLag; lag++) if (r[lag] > 0.7 * max && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) return sr / lag; return 0; }`;
  for (const engine of ['formant', 'espeak', 'babble']) {
    test(`${engine}: child preset is higher pitched than giant preset`, async ({ page }) => {
      await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
      const r = await page.evaluate(async ([engine, pitchOf]) => {
        const f = eval(pitchOf); const P = window.voiceLab.PRESETS.presets; const get = id => ({ ...P.find(p => p.id === id).voice, engine, variant: 'custom', fx: {} });
        const child = await window.voiceLab.synthesize('Hello there my friend', get('child_girl'), { noCache: true });
        const giant = await window.voiceLab.synthesize('Hello there my friend', get('giant'), { noCache: true });
        return { child: f(child), giant: f(giant) };
      }, [engine, pitchOf]);
      console.log(`${engine}: child ≈ ${r.child.toFixed(0)} Hz, giant ≈ ${r.giant.toFixed(0)} Hz`);
      expect(r.child).toBeGreaterThan(r.giant * 1.3);
    });
  }
  test('every effect produces finite, non-silent audio', async ({ page }) => {
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      const base = { ...window.voiceLab.voice, engine: 'babble', fx: {} }; const out = {};
      const fxs = { pitchShift: 5, formant: -4, speed: 1.6, chipmunk: 0.7, bright: 0.6, highpass: 400, lowpass: 3000, robot: 0.7, vibrato: 0.5, tremolo: 0.5, lofi: 0.5, chorus: 0.5, echo: 0.5, reverb: 0.6, gain: 1.5 };
      for (const [k, v] of Object.entries(fxs)) {
        const res = await window.voiceLab.synthesize('Testing the effect chain', { ...base, fx: { [k]: v } }, { noCache: true });
        let peak = 0, bad = 0; for (const x of res.samples) { if (!Number.isFinite(x)) bad++; else peak = Math.max(peak, Math.abs(x)); }
        out[k] = { peak: +peak.toFixed(3), bad, len: res.samples.length };
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) { expect(v.bad, k + ' has non-finite samples').toBe(0); expect(v.peak, k + ' is silent').toBeGreaterThan(0.05); }
    console.log(JSON.stringify(r));
  });
  test('babble modes all produce audio and simlish is stable per word', async ({ page }) => {
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      const base = { ...window.voiceLab.voice, engine: 'babble', fx: {} }; const out = {};
      for (const m of ['letters', 'syllables', 'simlish']) { const res = await window.voiceLab.synthesize('Greetings traveler, welcome to Thalen', { ...base, babbleMode: m }, { noCache: true }); out[m] = res.samples.length; }
      const a = await window.voiceLab.synthesize('Thalen', { ...base, babbleMode: 'simlish' }, { noCache: true }); const b = await window.voiceLab.synthesize('Thalen', { ...base, babbleMode: 'simlish' }, { noCache: true });
      out.stable = a.samples.length === b.samples.length; return out;
    });
    expect(r.letters).toBeGreaterThan(1000); expect(r.syllables).toBeGreaterThan(1000); expect(r.simlish).toBeGreaterThan(1000); expect(r.stable).toBe(true);
  });
});

test.describe('voice-lab kokoro (neural)', () => {
  // Needs the voice service: systemctl --user start kokoro-tts (tools/kokoro-tts.service).
  test('voice service: speaks, blends, caches, and works over the page\'s own address', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      const k = await import('./js/engines/kokoro.js'); k.configure({ device: 'server' });
      const health = await k.serverHealth();
      const text = 'Fresh line number ' + Math.floor(Math.random() * 1e9) + ', for the cache test.';
      const base = { ...window.voiceLab.voice, engine: 'kokoro', variant: 'bm_george', pitch: 0.5, speed: 0.5, depth: 0.5, fx: {} };
      const a = await window.voiceLab.synthesize(text, base, { noCache: true });
      const again = await window.voiceLab.synthesize(text, base, { noCache: true });
      const blend = await window.voiceLab.synthesize(text, { ...base, kokoroMix: 'af_heart', kokoroMixAmt: 0.5 }, { noCache: true });
      let diff = 0; const n = Math.min(a.samples.length, blend.samples.length); for (let i = 0; i < n; i++) diff += Math.abs(a.samples[i] - blend.samples[i]);
      let peak = 0; for (const x of a.samples) peak = Math.max(peak, Math.abs(x));
      return { health, ms: a.info.ms, cache1: a.info.cache, cache2: again.info.cache, rt2: again.info.roundTripMs, dur: a.duration, sr: a.sampleRate, peak, diff: diff / n, voice: blend.info.voice, phon: a.info.phonemes };
    });
    console.log(`kokoro service: ${r.ms} ms for ${r.dur.toFixed(2)} s audio, cached repeat ${r.rt2.toFixed(0)} ms round trip\n  phonemes: ${r.phon}`);
    expect(r.health?.loaded).toBe(true);
    expect(r.cache1).toBe('miss'); expect(r.cache2).toBe('hit');
    expect(r.sr).toBe(24000); expect(r.dur).toBeGreaterThan(1.5); expect(r.peak).toBeGreaterThan(0.05);
    expect(r.voice).toBe('mix:bm_george:af_heart:0.5');
    expect(r.diff).toBeGreaterThan(0.001);
  });

  // In-browser mode. Needs tools/fetch-kokoro.sh (or internet). Slow on purpose — loads ~110 MB the first time.
  test('in the browser: synthesizes, blends two voices, and reports timing', async ({ page }) => {
    test.setTimeout(240000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    const r = await page.evaluate(async () => {
      (await import('./js/engines/kokoro.js')).configure({ device: 'wasm' });
      const base = { ...window.voiceLab.voice, engine: 'kokoro', variant: 'af_heart', pitch: 0.5, speed: 0.5, depth: 0.5, fx: {} };
      const first = await window.voiceLab.synthesize('Get away from my turnips, you thieving goblin!', base, { noCache: true });
      const second = await window.voiceLab.synthesize('Two hundred, three hundred, four hundred. That is your share.', base, { noCache: true });
      const blend = await window.voiceLab.synthesize('Two hundred, three hundred, four hundred. That is your share.', { ...base, kokoroMix: 'bm_george', kokoroMixAmt: 0.5 }, { noCache: true });
      const peak = s => { let m = 0; for (let i = 0; i < s.length; i++) m = Math.max(m, Math.abs(s[i])); return m; };
      let diff = 0; const n = Math.min(second.samples.length, blend.samples.length); for (let i = 0; i < n; i++) diff += Math.abs(second.samples[i] - blend.samples[i]);
      return { firstMs: first.info.totalMs, loadMs: first.info.modelLoadMs, secondMs: second.info.totalMs, blendMs: blend.info.totalMs, dur: second.duration, sr: second.sampleRate, peak: peak(second.samples), diff: diff / n, voice: blend.info.voice, local: second.info.localRuntime, phon: second.info.phonemes };
    });
    console.log(`kokoro: first line ${r.firstMs.toFixed(0)} ms (model load ${r.loadMs.toFixed(0)} ms), next ${r.secondMs.toFixed(0)} ms for ${r.dur.toFixed(2)} s audio, blend ${r.blendMs.toFixed(0)} ms, local runtime ${r.local}\n  phonemes: ${r.phon}`);
    expect(r.sr).toBe(24000);
    expect(r.dur).toBeGreaterThan(2);
    expect(r.peak).toBeGreaterThan(0.05);
    expect(r.voice).toBe('mix:af_heart:bm_george:0.50');
    expect(r.diff).toBeGreaterThan(0.001); // the blend really sounds different
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('voice-lab kokoro failure handling', () => {
  // A stalled download or a worker that dies (out of memory) must end in an error message, never a stuck "Say it" button.
  test('a stalled model download times out with an error and the button comes back', async ({ page }) => {
    test.setTimeout(60000);
    await page.route('**/*.onnx', () => {}); // never answer: the download hangs forever
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    await page.evaluate(async () => { const k = await import('./js/engines/kokoro.js'); k.configure({ deadlineMs: 4000, dtype: 'q8', device: 'wasm' }); });
    await page.locator('.engine-list button', { hasText: 'Kokoro' }).click();
    await page.locator('button', { hasText: 'Say it' }).click();
    await expect(page.locator('#status')).toHaveText('error', { timeout: 30000 });
    await expect(page.locator('.info-line')).toContainText('Kokoro did not answer');
    await expect(page.locator('button', { hasText: 'Say it' })).toBeEnabled();
  });

  test('Stop during a Kokoro load gives the button back and the formant engine still works', async ({ page }) => {
    test.setTimeout(60000);
    await page.route('**/*.onnx', () => {});
    await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
    await page.evaluate(async () => (await import('./js/engines/kokoro.js')).configure({ device: 'wasm' }));
    await page.locator('.engine-list button', { hasText: 'Kokoro' }).click();
    await page.locator('button', { hasText: 'Say it' }).click();
    await expect(page.locator('button', { hasText: 'Say it' })).toBeDisabled();
    await page.locator('button', { hasText: 'Stop' }).click();
    await expect(page.locator('button', { hasText: 'Say it' })).toBeEnabled();
    await page.locator('.engine-list button', { hasText: 'formant' }).first().click();
    const n = await page.evaluate(async () => (await window.voiceLab.synthesize('Still working?', { ...window.voiceLab.voice, engine: 'formant' }, { noCache: true })).samples.length);
    expect(n).toBeGreaterThan(5000);
  });
});

test('voice-lab kokoro: a stopped voice service gives a readable error, not a frozen button', async ({ page }) => {
  await page.route('**/api/kokoro/**', route => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'Kokoro voice service is not running (systemctl --user start kokoro-tts)' }) }));
  await page.goto('voice-lab/'); await expect(page.locator('#status')).toHaveText('idle');
  await page.evaluate(async () => (await import('./js/engines/kokoro.js')).configure({ device: 'server' }));
  await page.locator('.engine-list button', { hasText: 'Kokoro' }).click();
  await page.locator('button', { hasText: 'Say it' }).click();
  await expect(page.locator('.info-line')).toContainText('not running', { timeout: 15000 });
  await expect(page.locator('button', { hasText: 'Say it' })).toBeEnabled();
});
