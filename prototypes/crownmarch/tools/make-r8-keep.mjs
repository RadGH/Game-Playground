// R8: writes the Black Keep's whole garrison into the data (safe to run again — it replaces its own rows):
//   data/keep.json   every unit the reference places on the Keep's side at the start — 127 of the Regent's (the Iron
//                    Regent, the Warmaster, the High Adviser, 10 Court Mages, 39 Keep Guards, 31 Crown Guards, 21 Keep
//                    Catapults, 20 Rebel Guardians, 3 Rebel Mages) and the 118 Rebels standing round his land — as our
//                    kinds with the reference's own positions (map units). js/sim/keep.js lays them onto our crag and the
//                    Burnt Fields (the mapping is ours: PLAN "R8 as built").
//   data/foes.json   the one preplaced Rebel kind with no row yet (the Rebel Veteran) and the R8 powers on the rows
//                    (spell cut, life steal, barrage, Spell Shield, Unbreakable Skin … see combat.json "powers")
// Reads the private reference tables (references/heroes-and-empires/tables/fortress.json); writes only numbers and our ids.
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('../data/', import.meta.url), NL = '\n';
const REF = new URL('../../../../references/heroes-and-empires/tables/fortress.json', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
const F = read('foes.json');
const fort = JSON.parse(readFileSync(REF, 'utf8'));

// reference object id → our kind (names: NAMES.md, private)
const KIND = {
  ogru: 'crown_guard', n00N: 'iron_regent', n00U: 'warmaster', n01F: 'high_adviser', oshm: 'court_mage', ohun: 'keep_guard',
  ocat: 'keep_catapult', o01C: 'rebel_mage', o01F: 'rebel_guardian',
  o015: 'rebel_cannon', o014: 'rebel_shaman', o012: 'rebel_hexer', o00Z: 'rebel_catapult', o011: 'rebel_bone_caller',
  o016: 'rebel_highwizard', o013: 'rebel_raider', o01B: 'rebel_rider', o018: 'rebel_crusher', o017: 'rebel_deathpriest',
  n01E: 'elder_elemental', n01R: 'deep_spirit', n021: 'swamp_spirit', n01O: 'mire_brute', n00P: 'gate_warden',
  o01A: 'rebel_greatcannon', o01G: 'rebel_veteran',
};
const spots = [];
let boss = null;
for (const [group, side] of [['armyPreplacedPlayer11', 'keep'], ['rebellionPreplacedPlayer10', 'rebels']]) {
  for (const t of fort[group].byType) {
    const kind = KIND[t.id]; if (!kind) throw new Error('no kind for ' + t.id);
    for (const p of t.positions) {
      if (kind === 'iron_regent') { boss = { x: Math.round(p.x), y: Math.round(p.y) }; continue; }
      spots.push({ k: kind, s: side, x: Math.round(p.x), y: Math.round(p.y) });
    }
  }
}
spots.sort((a, b) => (a.s === b.s ? 0 : a.s === 'keep' ? -1 : 1) || a.k.localeCompare(b.k) || a.x - b.x || a.y - b.y);
const count = s => spots.filter(p => p.s === s).length;
const keep = {
  _doc: 'R8 — the Black Keep\'s whole garrison as the reference places it at the start (written by tools/make-r8-keep.mjs; numbers only). x / y are the reference\'s own map units (y north). castle = the reference\'s walled castle rectangle [minX, minY, maxX, maxY]; boss = the Iron Regent\'s spot. side keep = the Iron Regent\'s (seat −2), rebels = the Rebels (seat −1). js/sim/keep.js lays the castle rectangle onto our curtain (a square into the circle, turned so the reference\'s bridge faces our causeway) and everything outside it onto the Burnt Fields round the gorge (PLAN "R8 as built"). Each comes back at its own spot 600 s after it dies.',
  castle: [-7870, -7450, -3290, -2380],
  boss,
  counts: { keep: count('keep') + 1, rebels: count('rebels') },
  spots,
};
writeFileSync(new URL('keep.json', D), '{' + NL + Object.entries(keep).map(([k, v]) => k === 'spots'
  ? `  "spots": [${NL}${v.map(s => '    ' + JSON.stringify(s)).join(',' + NL)}${NL}  ]`
  : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',' + NL) + NL + '}' + NL);

// ------------------------------------------------------------------------------------------------ rows and powers
const SH = 'stonehollow';
// o01G (L25, 7,500 life, regen 75, armour 500 large, 1,999 + 1 damage, melee, move 350)
F.rebel_veteran = { name: 'Rebel Veteran', plural: 'Rebel Veterans', family: 'rebels', level: 25, life: 7500, regen: 75, armour: 500, armourType: 'heavy', dmg: 2000, cd: 2, range: 2, atk: 'blade', speed: 1.75, acquire: 67, scale: 1.2, look: { faction: SH, body: 'male', set: 'plate', weapon: 'wpn_gaxe_bardiche_2h' }, side: 'rebels' };
// powers (combat.json "powers" says what each does); ours where the row says so
const P = (k, powers, extra = {}) => { if (!F[k]) throw new Error('no row ' + k); F[k].powers = powers; Object.assign(F[k], extra); };
P('iron_regent', ['spellcut', 'barrage3', 'advisers'], { evade: 0.3 });
P('warmaster', ['spellcut', 'command'], { evade: 0.3 });
P('high_adviser', ['spellcut'], { evade: 0.3 });
P('court_mage', ['barrage1w']);
P('keep_guard', ['barrage1k']);
P('crown_guard', ['berserk']);
P('rebel_mage', ['lifesteal'], { ours: 'crit chance (engine default); its Destruction Bolt deals nothing in the reference (its trigger never runs)' });
P('rebel_bone_caller', ['cripple', 'lifesteal']);
P('rebel_deathpriest', ['cripple', 'lifesteal']);
P('horned_overlord', ['howl', 'spellcut'], { ours: undefined });
for (const k of ['black_obelisk', 'rebel_camp', 'rebel_tower', 'rebel_barracks', 'rebel_tower2', 'rebel_tower3', 'cargo_wagon', 'camp_child']) P(k, ['spellshield', 'unbreakable']);
delete F.horned_overlord.ours;
writeFileSync(new URL('foes.json', D), '{' + NL + Object.entries(F).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',' + NL) + NL + '}' + NL);
console.log('keep.json:', keep.counts, 'spots', spots.length, '· foes.json rows', Object.keys(F).length - 1);
