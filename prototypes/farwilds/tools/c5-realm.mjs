// Far Wilds C5 dev probe: which towns the Realm Kit places for the game's brief (preset, culture, ring, slot) on a few
// world numbers, in Node (no browser).   node prototypes/farwilds/tools/c5-realm.mjs [4242 7 1]
import { generateRealm } from '../../../realmkit/js/realm.js';
import { bootFarWilds } from '../js/rules/boot.js';
import { realmBrief, ringAt, distanceOf, START } from '../js/rules/bands.js';
const { D } = await bootFarWilds({ seed: 1 });
const seeds = process.argv.slice(2).map(Number); if (!seeds.length) seeds.push(4242, 7, 1);
for (const s of seeds) {
  const t0 = Date.now(), r = generateRealm(realmBrief(D), s);
  const towns = r.net.towns.filter(t => t.preset !== 'farmstead').map(t => `${t.id} ${t.preset}${t.look ? '/' + t.look : ''}${t.slot ? ' [' + t.slot + ']' : ''} ${ringAt(D, distanceOf(t.x, t.z, START)).id}`);
  console.log(`seed ${s} (${((Date.now() - t0) / 1000).toFixed(1)} s): ${towns.length} towns\n  ${towns.join('\n  ')}`);
  console.log('  sites', JSON.stringify(r.net.stats?.sites || r.net.siteStats || {}).slice(0, 600));
}
