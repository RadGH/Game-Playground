// Every attempt in data/attempts.json against CONTRACT.md, headless:
//   node --test avatar-3d/kestrel/tests/contract.test.js   (also in npm run test:unit)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { lookFor } from '../js/looks.js';
import { formFor } from '../js/swap.js';

register('../../tests/three-loader.mjs', import.meta.url);   // bare 'three' → vendor/three, as the other avatar-3d tests

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { attempts } = JSON.parse(readFileSync(join(root, 'data/attempts.json'), 'utf8'));
const CHIBI2 = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead'];
const MOCKUP = ['sprint', 'crouch', 'aim', 'interact'];
const BONES = 'root hips chest head armL armR elbowL elbowR handL handR gripL gripR legL legR kneeL kneeR footL footR'.split(' ');
const MEMBERS = ['setAnim', 'setRate', 'setTwist', 'update', 'setAvatar', 'setHandsFree', 'lookAt', 'setGaze', 'blink', 'setBlink', 'metrics', 'stats', 'dispose', 'setExpression'];

test('formFor reads form, gender, then hair', () => {
  assert.equal(formFor({ body: { form: 'fem' } }), 'fem');
  assert.equal(formFor({ gender: 'female' }), 'fem');
  assert.equal(formFor({ gender: 'm' }), 'masc');
  assert.equal(formFor({ hair: { id: 'high_ponytail' } }), 'fem');
  assert.equal(formFor({ hair: { id: 'spiky' } }), 'masc');
  assert.equal(formFor({ hair: { id: 'spiky' } }, () => 'f'), 'fem');
});

for (const a of attempts.filter(a => a.kind === 'code')) {
  const file = join(root, a.module);
  test(`${a.id}: contract`, { skip: existsSync(file) ? false : `${a.module} not built yet` }, async () => {
    const mod = await import(pathToFileURL(file).href);
    assert.equal(typeof mod.createKestrelCharacter, 'function');
    assert.equal(typeof mod.prepareKestrel, 'function');
    assert.ok(mod.KESTREL_INFO?.attempt, 'KESTREL_INFO.attempt');
    for (const n of [...CHIBI2, ...MOCKUP]) assert.ok(mod.KESTREL_ANIMS.includes(n), `clip ${n}`);
    for (const body of ['male', 'female']) {
      for (const outfit of [false, true]) {
        const actor = await mod.createKestrelCharacter(lookFor(body, outfit));
        for (const m of MEMBERS) assert.equal(typeof actor[m], 'function', `${body}: actor.${m}`);
        for (const b of BONES) assert.ok(actor.parts[b], `${body}: bone ${b}`);
        assert.ok(actor.group.userData.character);
        const s = actor.stats(), h = actor.metrics().height;
        assert.ok(s.triangles <= (outfit ? 15000 : 12000), `${body}${outfit ? '+outfit' : ''}: ${s.triangles} triangles`);
        assert.ok((s.drawCalls ?? s.meshes) <= 2, `${body}: ${s.drawCalls ?? s.meshes} draw calls`);
        assert.ok(s.bones <= 70, `${body}: ${s.bones} bones`);
        assert.ok(h > (body === 'male' ? 1.65 : 1.55) && h < 1.95, `${body}: height ${h}`);
        for (const n of [...CHIBI2, ...MOCKUP]) { actor.setAnim(n); actor.update(0.05); }
        actor.setAnim('no-such-clip'); assert.equal(actor.anim, 'idle');
        actor.setExpression('happy'); actor.update(0.3);
        actor.dispose();
      }
    }
    const short = await mod.createKestrelCharacter(lookFor('male'), { height: 1.45 });
    assert.ok(Math.abs(short.metrics().height - 1.45) < 0.03, `opts.height: ${short.metrics().height}`);
    short.dispose();
    const odd = await mod.createKestrelCharacter({ hair: { id: 'mohawk' }, top: { id: 'trim_robe' }, hat: { id: 'wizard' } });
    odd.dispose();
  });
}
