// Crownmarch R9 — the late ages' rows (ages 13–20) from the reference's object data, under our names...L('mixed', 'strikeline', 'wpn_gun_pistol', { wear: ['belt_fieldgrey_medic'] }))))))))))))))). Numbers are read from the reference tables
// (tables/units.json, tables/buildings.json) by id and turned into ours the way R3/R5 did:
//   life, regen, armour = as the map · damage = base + 1 (G2) · cd s · range m = map / 15 · speed = map / 200 (share of
//   the 3.33 m/s foot pace) · gold / wood · train / build s · age from the age table · power = the map's "Power usage"
//   (the building's mana) · splash rings = the map's areaFull / areaMedium / areaSmall (÷ 15) at 1 / ½ / ¼ (the engine's
//   factors) · armour kinds: small → light, normal / none / medium → heavy, fort → building · attack kinds: magic → shot
//   (the gun line, R5), pierce → arrow (priests, medics), siege → siege, the default melee → blade, towers' default → magic.
// Fields the map leaves at an engine default are ours and listed in each row's 'ours'.
//   node prototypes/crownmarch/tools/make-r9-rows.mjs [--dry]
// Writes data/units.json (R9 rows replaced / added), data/buildings.json (R9 kinds + the upgrades lists), data/ages.json
// (opens for ages 13–20), data/research.json (each tier's unit id).
import { readFileSync, writeFileSync } from 'node:fs';

const REF = 'D:/playground/references/heroes-and-empires/tables/';
const HERE = new URL('../data/', import.meta.url);
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const refUnits = Object.values(read(REF + 'units.json')), refB = read(REF + 'buildings.json');
const R = {}; for (const u of [...refUnits, ...refB]) if (u?.id) R[u.id] = R[u.id] || u;
const dry = process.argv.includes('--dry');
const num = v => (typeof v === 'number' ? v : null);
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const m = v => r1(v / 15);
const ARM = { small: 'light', normal: 'heavy', none: 'heavy', medium: 'heavy', large: 'heavy', fort: 'building', hero: 'hero' };
const ATK = { magic: 'shot', pierce: 'arrow', siege: 'siege', normal: 'blade', chaos: 'dread', hero: 'magic' };

/** The map's age of each id (the age table's unlocks; the five trained ones it lists under no age take their trainer's). */
const AGE = {};
for (const a of Object.values(read(REF + 'ages.json'))) for (const x of a.unlocks || []) AGE[x.id] = a.index;
Object.assign(AGE, { e006: 13, n01C: 13, e009: 14, e00A: 14, e00I: 17, e00L: 17, n01W: 17 });

/** Splash rings [[metres, share], …] from the map's areas (the engine's ½ and ¼ for medium and small). */
function rings(sp) {
  if (!sp) return null;
  const out = [], f = num(sp.areaFull), md = num(sp.areaMedium), sm = num(sp.areaSmall);
  if (f) out.push([m(f), 1]);
  if (md) out.push([m(md), typeof sp.factorMedium === 'number' ? sp.factorMedium || 0.5 : 0.5]);
  if (sm) out.push([m(sm), typeof sp.factorSmall === 'number' ? sp.factorSmall || 0.25 : 0.25]);
  return out.length ? out : null;
}

// ---------------------------------------------------------------- units: [our id, map id, name, plural, line, class, at, extras]
// look: a Tabard body / set / gun (avatar-3d/tabard: R9 sets fieldgrey, strikeline, vanguard, shadeweave; guns
// wpn_gun_service / carbine / sniper / ray / mortar / pistol); draw 'vehicle' = a Vehicle Kit machine (R9 models)
const FOOT = 'foot', MACH = 'machine', AIR = 'air', DES = 'destruction';
const L = (body, set, weapon, o = {}) => ({ look: { body, set, weapon, ...o } });
const V = (vehicle, o = {}) => ({ draw: 'vehicle', vehicle, ...o });
const UNITS = [
  // the training grounds' guns (after the R5 musketeers and sharpshooter)
  ['commando', 'e00E', 'Commando', 'Commandos', 'gun', FOOT, ['training'], { about: 'A rifleman of the Steam Age: a steady rifle that goes through armour from 17 m.', ...L('mixed', 'fieldgrey', 'wpn_gun_service') }],
  ['commando2', 'e00H', 'Veteran Commando', 'Veteran Commandos', 'gun', FOOT, ['training'], { about: 'A Commando hardened by the Rail Age: more life, a harder shot.', ...L('mixed', 'fieldgrey', 'wpn_gun_service') }],
  ['trooper', 'e00R', 'Strike Trooper', 'Strike Troopers', 'gun', FOOT, ['training'], { about: 'A trooper of the Lightning Age with a quick carbine.', ...L('mixed', 'strikeline', 'wpn_gun_carbine') }],
  ['trooper2', 'e00S', 'Elite Trooper', 'Elite Troopers', 'gun', FOOT, ['training'], { about: 'The best of the strike troopers: half again the life.', ...L('mixed', 'strikeline', 'wpn_gun_carbine') }],
  ['lasersoldier', 'e00T', 'Laser Soldier', 'Laser Soldiers', 'gun', FOOT, ['training'], { about: 'The finest soldier of all: armour, quick healing and a ray rifle that fires every second.', missile: 'ray', ...L('mixed', 'vanguard', 'wpn_gun_ray') }],
  ['sniper', 'e01W', 'Sniper', 'Snipers', 'gun', FOOT, ['training'], { about: 'A long rifle that hits from 50 m; one shot in four strikes three times as hard.', ...L('mixed', 'strikeline', 'wpn_gun_sniper') }],
  // the cloister's assassins and healers
  ['assassin3', 'h016', 'Master Assassin', 'Master Assassins', 'shadow', FOOT, ['cloister'], { about: 'Unseen until it strikes; quick on its feet, it slips past most blows.', ...L('mixed', 'shadeweave', 'wpn_blade_energy') }],
  ['assassin4', 'h004', 'Grand Master Assassin', 'Grand Master Assassins', 'shadow', FOOT, ['cloister'], { about: 'Unseen until it strikes, and its blade is twice the Master\'s.', ...L('mixed', 'shadeweave', 'wpn_blade_energy') }],
  ['shadowblade', 'h025', 'Shadow Blade', 'Shadow Blades', 'shadow', FOOT, ['cloister'], { about: 'The last of the assassins: armour 250, a 6,000 blow, unseen until it strikes.', ...L('mixed', 'shadeweave', 'wpn_blade_energy') }],
  ['medic', 'h01I', 'Field Medic', 'Field Medics', 'priest', FOOT, ['cloister'], { about: 'Heals 250 a time and shoots back from 10 m.', missile: 'ball', heal: { amount: 250, mana: 50, regen: 1, cost: 3, cd: 0.25, range: 33.3 }, ...L('mixed', 'fieldgrey', 'wpn_gun_pistol', { wear: ['belt_fieldgrey_medic', 'chest_fieldgrey_medic'] }) }],
  ['medic2', 'h01Z', 'Chief Medic', 'Chief Medics', 'priest', FOOT, ['cloister'], { about: 'The best healer: 1,000 a time.', missile: 'ball', heal: { amount: 1000, mana: 50, regen: 1, cost: 3, cd: 0.25, range: 33.3 }, ...L('mixed', 'strikeline', 'wpn_gun_pistol', { wear: ['belt_fieldgrey_medic'] }) }],
  // the advanced lab: the tech lines' elite units (tiers at 2 / 5 / 10)
  ['knight', 'h02O', 'Knight', 'Knights', 'tech', FOOT, ['advlab'], { tech: ['infantry', 2], about: 'A fast armoured knight with a great blade: it slips a quarter of the blows.', ...L('mixed', 'vanguard', 'wpn_blade_energy') }],
  ['ghost', 'e02C', 'Ghost Marksman', 'Ghost Marksmen', 'tech', FOOT, ['advlab'], { tech: ['infantry', 5], about: 'Unseen until it shoots: a 4,000 shot from 67 m, one in four three times as hard.', ...L('mixed', 'shadeweave', 'wpn_gun_sniper') }],
  ['mortar', 'h02P', 'Plasma Mortar Crew', 'Plasma Mortar Crews', 'tech', FOOT, ['advlab'], { tech: ['infantry', 10], about: 'A plasma mortar that breaks bases from 50 m and hits flyers too.', missile: 'plasma', air: true, ...L('mixed', 'vanguard', 'wpn_gun_mortar') }],
  ['swifttank', 'e02F', 'Swift Tank', 'Swift Tanks', 'tech', MACH, ['advlab'], { tech: ['machines', 2], about: 'A fast, well armoured tank that hits flyers too.', ...V('tank_light', { paint: 'desert', trim: 'khaki', marks: ['plating', 'skirts'] }) }],
  ['raytank', 'e02E', 'Ray Tank', 'Ray Tanks', 'tech', MACH, ['advlab'], { tech: ['machines', 5], about: 'An early beam tank floating on its pads: a 1,000 ray every second.', missile: 'ray', ...V('ray_tank', { paint: 'gunmetal', trim: 'graphite', hover: 0.4 }) }],
  ['longgun', 'e02D', 'Long Gun', 'Long Guns', 'tech', MACH, ['advlab'], { tech: ['machines', 10], about: 'Artillery that breaks bases from 67 m: 12,000 a shell.', ...V('howitzer', { paint: 'navy_grey', trim: 'graphite', marks: ['long'] }) }],
  ['rotorscout', 'e02J', 'Rotor Scout', 'Rotor Scouts', 'tech', AIR, ['advlab'], { tech: ['flight', 2], about: 'An early rotor flyer with a nose gun.', ...V('helicopter', { paint: 'olive_drab', trim: 'khaki', fly: 12 }) }],
  ['rocketflyer', 'e02I', 'Rocket Flyer', 'Rocket Flyers', 'tech', AIR, ['advlab'], { tech: ['flight', 5], about: 'A jet that fires rockets at anything, in the air or on the ground.', missile: 'rocket', ...V('jet', { paint: 'navy_grey', trim: 'graphite', marks: ['missiles'], fly: 22 }) }],
  ['shadeflyer', 'e02H', 'Shade Flyer', 'Shade Flyers', 'tech', AIR, ['advlab'], { tech: ['flight', 10], about: 'A cloaked gunship: unseen until it fires.', missile: 'ray', ...V('starflyer', { paint: 'stealth', trim: 'graphite', fly: 18 }) }],
  // the factory (from the siege workshop): guns and tanks
  ['fieldgun', 'e006', 'Field Gun', 'Field Guns', 'cannon', MACH, ['factory'], { about: 'A towed gun: long reach and a heavy shell, slow to reload.', ...V('fieldgun', { paint: 'olive_drab', trim: 'khaki', crew: 2 }) }],
  ['fieldgun2', 'e00B', 'Heavy Field Gun', 'Heavy Field Guns', 'cannon', MACH, ['factory'], { about: 'A bigger gun: 750 a shell.', ...V('fieldgun', { paint: 'gunmetal', trim: 'graphite', marks: ['heavy'], crew: 2 }) }],
  ['holycannon', 'e00O', 'Holy Cannon', 'Holy Cannons', 'cannon', MACH, ['factory'], { about: 'The best of the guns: white and gold, 1,500 a shell.', ...V('fieldgun', { paint: 'holy', trim: 'holy', marks: ['heavy'], crew: 2, drawScale: 1.15 }) }],
  ['smalltank', 'e004', 'Small Tank', 'Small Tanks', 'tank', MACH, ['factory'], { about: 'The first tank: decent damage and it can take a punch.', ...V('tank_light', { paint: 'olive_drab', trim: 'khaki' }) }],
  ['tank', 'e007', 'Battle Tank', 'Battle Tanks', 'tank', MACH, ['factory'], { about: 'A bigger tank with a long gun.', ...V('tank_medium', { paint: 'olive_drab', trim: 'khaki' }) }],
  ['assaulttank', 'e00F', 'Assault Tank', 'Assault Tanks', 'tank', MACH, ['factory'], { about: 'The Battle Tank with armour blocks and a roof gun.', ...V('tank_medium', { paint: 'desert', trim: 'khaki', marks: ['blocks', 'roofgun'] }) }],
  ['flaktank', 'e00C', 'Flak Tank', 'Flak Tanks', 'tank', MACH, ['factory'], { about: 'Shoots only flyers, and shoots them well.', ...V('tank_flak', { paint: 'gunmetal', trim: 'graphite' }) }],
  // the airfield (from the stables): rotorcraft and planes
  ['skyscout', 'e009', 'Sky Scout', 'Sky Scouts', 'air', AIR, ['airfield'], { about: 'A fast scouting plane that sees what hides; it has no weapon.', ...V('jet', { paint: 'future', trim: 'teal', marks: ['pod'], fly: 24 }) }],
  ['heli', 'e00A', 'Helicopter', 'Helicopters', 'air', AIR, ['airfield'], { about: 'A fighting helicopter: it slips a third of the shots.', ...V('helicopter', { paint: 'olive_drab', trim: 'khaki', fly: 13 }) }],
  ['heli2', 'e00G', 'Assault Helicopter', 'Assault Helicopters', 'air', AIR, ['airfield'], { about: 'A helicopter with rocket pods: more life, a harder hit.', missile: 'rocket', ...V('helicopter', { paint: 'gunmetal', trim: 'graphite', marks: ['rockets'], fly: 13 }) }],
  ['bomberheli', 'e00D', 'Bomber Helicopter', 'Bomber Helicopters', 'air', AIR, ['airfield'], { about: 'Hovers over its mark and drops bombs: 1,000 a bomb over 7 m.', ...V('heli_heavy', { paint: 'olive_drab', trim: 'khaki', fly: 15 }) }],
  ['bomberheli2', 'e00P', 'Heavy Bomber Helicopter', 'Heavy Bomber Helicopters', 'air', AIR, ['airfield'], { about: 'Bigger bombs: 2,500 over 17 m.', ...V('heli_heavy', { paint: 'gunmetal', trim: 'graphite', fly: 16 }) }],
  ['bomber', 'e012', 'Strato Bomber', 'Strato Bombers', 'air', AIR, ['airfield'], { about: 'A great bomber: 8,000 a bomb over 17 m, less out to 50 m.', ...V('bomber', { paint: 'navy_grey', trim: 'graphite', fly: 28 }) }],
  ['greatbomber', 'e019', 'Great Bomber', 'Great Bombers', 'air', AIR, ['airfield'], { about: 'The biggest bomber: 20,000 a bomb. Costs a fortune and two minutes to build.', ...V('bomber', { paint: 'stealth', trim: 'graphite', marks: ['big'], fly: 30, drawScale: 1.15 }) }],
  ['satellite', 'e01X', 'Satellite', 'Satellites', 'air', AIR, ['airfield'], { about: 'A watcher high over the land: 10,000 life, sees what hides; it has no weapon.', ...V('satellite', { paint: 'future', trim: 'teal', fly: 40 }) }],
  ['starflyer', 'e013', 'Star Flyer', 'Star Flyers', 'air', AIR, ['airfield'], { about: 'A gunship of the Bright Age: a ray every second.', missile: 'ray', ...V('starflyer', { paint: 'future', trim: 'teal', fly: 18 }) }],
  // the robot works (from the factory)
  ['walker1', 'e00I', 'Iron Walker I', 'Iron Walkers I', 'walker', MACH, ['robotics'], { about: 'A walking war machine: it breaks anything and shoots flyers.', ...V('walker', { paint: 'gunmetal', trim: 'graphite' }) }],
  ['walker2', 'e00J', 'Iron Walker II', 'Iron Walkers II', 'walker', MACH, ['robotics'], { about: 'A bigger walker in heavier plates.', ...V('walker', { paint: 'navy_grey', trim: 'graphite', marks: ['plates'], drawScale: 1.1 }) }],
  ['walker3', 'e00K', 'Iron Walker III', 'Iron Walkers III', 'walker', MACH, ['robotics'], { about: 'The great walker: rocket pods on its shoulders, 4,500 life.', ...V('walker', { paint: 'future', trim: 'teal', marks: ['plates', 'shoulder'], drawScale: 1.2 }) }],
  ['fighter1', 'e00L', 'Sky Fighter I', 'Sky Fighters I', 'jet', AIR, ['robotics'], { about: 'A fast jet with heavy guns: it slips a third of the shots.', ...V('jet', { paint: 'gunmetal', trim: 'graphite', fly: 22 }) }],
  ['fighter2', 'e00M', 'Sky Fighter II', 'Sky Fighters II', 'jet', AIR, ['robotics'], { about: 'A better jet with missiles.', missile: 'rocket', ...V('jet', { paint: 'navy_grey', trim: 'graphite', marks: ['missiles'], fly: 22 }) }],
  ['fighter3', 'e00N', 'Sky Fighter III', 'Sky Fighters III', 'jet', AIR, ['robotics'], { about: 'The last of the jets: 1,250 a hit.', missile: 'rocket', ...V('jet', { paint: 'future', trim: 'teal', marks: ['missiles'], fly: 22 }) }],
  ['artillery', 'e014', 'Artillery', 'Artillery', 'cannon', MACH, ['robotics'], { about: 'A tracked gun that breaks bases from 50 m: 4,000 a shell.', ...V('howitzer', { paint: 'desert', trim: 'khaki' }) }],
  ['lasertank', 'e018', 'Laser Tank', 'Laser Tanks', 'tank', MACH, ['robotics'], { about: 'Beats any one foe: a 2,400 ray every second, at flyers too.', missile: 'ray', ...V('ray_tank', { paint: 'future', trim: 'teal', marks: ['heavy'], hover: 0.4 }) }],
  ['destroyer', 'e00Y', 'Robot Destroyer', 'Robot Destroyers', 'walker', MACH, ['robotics'], { about: 'A great robot made to destroy one foe at a time: 6,000 a second.', missile: 'ray', ...V('destroyer', { paint: 'gunmetal', trim: 'graphite' }) }],
  // the spark works and bomb works: walking bombs (Great Weapons tier 2 and 5)
  ['sparker', 'n01C', 'Spark Walker', 'Spark Walkers', 'bomb', DES, ['sparkworks'], { about: 'A walking bomb: it blows up on its mark (2,500 within 20 m) — friend or foe.', ...V('sparker', { paint: 'olive_drab', trim: 'khaki' }) }],
  ['bombwalker', 'n01W', 'Bomb Walker', 'Bomb Walkers', 'bomb', DES, ['bombworks'], { about: 'A bigger walking bomb: 10,000 within 50 m. Never let it near your own town.', ...V('sparker', { paint: 'gunmetal', trim: 'graphite', marks: ['big'], drawScale: 1.5 }) }],
];
// The map's ability data we carry (ANALYSIS 'Every ability'): Trueshot 10 % ×2, Head Shot 25 % ×3, Deadly Blow 5 % ×5,
// Heavy Impact 25 % ×2 + a 1 s stun, Backstab 25 % a 1 s stun, Evade 25 %, Dodge 30 %, Assassin Speed 60 %, unseen (Apiv)
const AB = {
  A0AP: { crit: { chance: 0.1, mult: 2, name: 'True Shot' } }, A084: { crit: { chance: 0.25, mult: 3, name: 'Head Shot' } },
  A0AS: { crit: { chance: 0.05, mult: 5, name: 'Deadly Blow' } }, A0AR: { bash: { chance: 0.25, stun: 1, dmg: 0, mult: 2, name: 'Heavy Impact' } },
  A09E: { bash: { chance: 0.25, stun: 1, dmg: 0, name: 'Backstab' } }, A0AQ: { evade: 0.25 }, A0AT: { evade: 0.3 }, A03T: { evade: 0.6 }, Apiv: { hidden: true },
  A01G: { detect: 66.7 }, A05I: { detect: 166.7 },
};
const FLY = new Set(['fly']);
function unitRow([id, ref, name, plural, line, cls, at, x]) {
  const u = R[ref]; if (!u) throw new Error('no reference row ' + ref);
  const a = u.attack1 || {}, ours = [];
  const dmgBase = num(a.damage?.base);
  const targets = String(a.targets || '');
  const noWeapon = !dmgBase || !/enemies/.test(targets) && !/structure/.test(targets) || id === 'skyscout' || id === 'satellite';
  let cd = num(a.cooldown); if (cd == null && !noWeapon) { cd = /assassin|shadow/.test(id) ? 3 : 1.5; ours.push('cd'); }
  let rangeU = num(a.range); if (rangeU == null && !noWeapon) { rangeU = /flak/.test(id) ? 750 : 250; ours.push('range'); }
  const melee = rangeU != null && rangeU <= 100;
  const atkKind = typeof a.attackType === 'string' && !a.attackType.startsWith('default') ? (ATK[a.attackType] || 'blade') : (melee ? 'blade' : 'siege');
  const armT = typeof u.armourType === 'string' && !u.armourType.startsWith('default') ? (ARM[u.armourType] || 'heavy') : (cls === FOOT ? 'light' : 'heavy');
  const hpRegen = num(u.hpRegen) ?? 0;
  const spd = num(u.moveSpeed) ?? 200;
  const flying = FLY.has(u.moveType);
  let life = num(u.hp); if (life == null) { life = id === 'sparker' ? 100 : 500; ours.push('life'); }
  const row = { name, plural, line, speed: r2(spd / 200), marker: 'disc', soldier: true, class: cls,
    ...(cls === MACH || cls === DES || flying ? { machine: true } : {}), ...(flying ? { flying: true } : {}),
    life, ...(hpRegen ? { regen: hpRegen } : {}), armour: num(u.armour) ?? 0, armourType: armT };
  if (noWeapon) { Object.assign(row, { dmg: 0, cd: 1, range: 0, atk: 'blade' }); }
  else {
    Object.assign(row, { dmg: dmgBase + 1, cd, range: melee ? 2.67 : m(rangeU), atk: atkKind });
    if (!melee) row.missile = x.missile || (atkKind === 'siege' ? 'shell' : 'ball');
    // flyers reached: the map's targets (air) — air only: the AA tank's 'air,enemies'
    if (/\bair\b/.test(targets)) row.air = true;
    if (/\bair\b/.test(targets) && !/ground/.test(targets)) row.airOnly = true;
    // bombers drop bombs on what is below them (the map's range 1): hover over the mark
    if (rangeU != null && rangeU <= 1 && flying) { row.range = 1.5; row.bomb = true; row.missile = 'bomb'; }
    const rr = rings(a.splash); if (rr) row.rings = rr;
  }
  for (const ab of u.abilities || []) if (AB[ab.id]) Object.assign(row, JSON.parse(JSON.stringify(AB[ab.id])));
  if (row.bash?.mult) { row.bash.dmg = 0; }
  // walking bombs: they blow up on their mark or when killed (the map's Kaboom + its death blast)
  if (id === 'sparker') { Object.assign(row, { dmg: 1, cd: 1, range: 2.67, atk: 'siege', blast: { dmg: 2500, r: 20 } }); delete row.missile; }
  if (id === 'bombwalker') { Object.assign(row, { dmg: 1, cd: 1, range: 2.67, atk: 'siege', blast: { dmg: 10000, r: 50 } }); delete row.missile; }
  const gold = num(u.gold) ?? 0, wood = num(u.lumber) ?? 0;
  Object.assign(row, { gold, wood, train: num(u.buildTime) ?? 10, at, age: AGE[ref], supply: 1, level: AGE[ref] });
  if (x.tech) row.tech = x.tech;
  if (flying) row.fly = x.fly || 18;
  if (cls === MACH || cls === DES || flying) row.r = flying ? 2 : (x.vehicle === 'destroyer' ? 2.6 : x.vehicle === 'walker' ? 1.6 : x.vehicle === 'sparker' ? 0.7 : 1.7);
  if (x.heal) row.heal = x.heal;
  const { missile, tech, fly, look, ...rest } = x;
  Object.assign(row, rest);
  if (look) row.look = look;
  else row.look = { body: 'male', set: 'fieldgrey', weapon: 'tool_hammer' };     // (a crew look for the card's picture; machines are drawn by the Vehicle Kit)
  if (ours.length) row.ours = ours.join(', ');
  row.ref = ref;
  return [id, row];
}

// ---------------------------------------------------------------- buildings: [our id, map id, name, plural, from, extras]
const TOP = (top, tier) => ({ tower: true, top, tier });
const BUILDINGS = [
  ['factory', 'h00W', 'Factory', 'Factories', 'siege', { size: [3, 3], trains: ['fieldgun', 'smalltank', 'tank', 'assaulttank', 'flaktank', 'fieldgun2', 'holycannon'], upgrades: ['robotics'], what: 'Builds field guns and tanks. Needs 2 power. Becomes a Robot Works in the Lightning Age.' }],
  ['advlab', 'h001', 'Advanced Lab', 'Advanced Labs', 'barracks2', { size: [3, 3], trains: ['knight', 'swifttank', 'rotorscout', 'ghost', 'raytank', 'rocketflyer', 'mortar', 'longgun', 'shadeflyer'], what: 'Trains the tech lines\' best: each opens with a level of its tech line (2, 5, 10). Needs 5 power.' }],
  ['sparkworks', 'h02R', 'Spark Works', 'Spark Works', 'barracks2', { size: [3, 3], tech: ['destruction', 2], trains: ['sparker'], upgrades: ['bombworks'], what: 'Builds walking bombs that blow up on their mark — and hurt everyone near, friend or foe.' }],
  ['bombworks', 'h02S', 'Bomb Works', 'Bomb Works', 'sparkworks', { size: [3, 3], tech: ['destruction', 5], trains: ['bombwalker'], what: 'Builds Bomb Walkers: 10,000 within 50 m. Keep them far from your town.' }],
  ['airfield', 'h017', 'Airfield', 'Airfields', 'stables', { size: [3, 3], trains: ['skyscout', 'heli', 'heli2', 'bomberheli', 'bomberheli2', 'bomber', 'greatbomber', 'satellite', 'starflyer'], what: 'A landing pad for rotorcraft and planes. Needs 5 power.' }],
  ['robotics', 'h01D', 'Robot Works', 'Robot Works', 'factory', { size: [3, 3], trains: ['walker1', 'fighter1', 'walker2', 'fighter2', 'walker3', 'fighter3', 'artillery', 'lasertank', 'destroyer'], what: 'Builds walking war machines, jets and the last tanks. Needs 10 power.' }],
  ['lighttower', 'h00Q', 'Light Tower', 'Light Towers', 'lantern', { size: [1, 1], comfort: { group: 'fire', grow: 0.48, reach: 33.3 }, detect: 166.7, what: 'A tall light: houses within 33 m grow three times as fast as by a fire pit, and nothing hides within 167 m. Needs 2 power.' }],
  ['startower', 'h02K', 'Star Tower', 'Star Towers', 'foundation', { size: [3, 3], wonder: 'star', upgrades: ['riftengine'], what: 'A wonder: launches the Falling Star at any spot on the map every 5 minutes — 25,000 within 33 m, 10,000 out to 67 m, to friend and foe. Needs 10 power.' }],
  ['riftengine', 'h02T', 'Rift Engine', 'Rift Engines', 'startower', { size: [3, 3], wonder: 'rift', tech: ['destruction', 10], what: 'A wonder: opens a rift at any spot every 5 minutes — 1,000 a second to everything within 27 m for 10 s, flyers too. Nothing stops it. Needs 100 power.' }],
  // towers (1 × 1): the arrow line's guns, the stone line, the hero line, the coils, anti-air
  ['gatling', 'o006', 'Gatling Tower', 'Gatling Towers', 'guardtower3', TOP('gatling', 4)],
  ['machinegun', 'o007', 'Machine Gun Tower', 'Machine Gun Towers', 'gatling', TOP('machinegun', 5)],
  ['whirlwind', 'o008', 'Whirlwind Tower', 'Whirlwind Towers', 'machinegun', TOP('whirlwind', 6)],
  ['cannontower', 'o00F', 'Cannon Tower', 'Cannon Towers', ['stoneshooter', 'guardtower3'], TOP('cannon', 4)],
  ['rocketry', 'o00C', 'Rocket Tower', 'Rocket Towers', 'cannontower', TOP('rocket', 5)],
  ['lasertower', 'o00H', 'Laser Tower', 'Laser Towers', 'rocketry', TOP('laser', 6)],
  ['implosion', 'o00K', 'Implosion Tower', 'Implosion Towers', 'snaretower', TOP('implosion', 4)],
  ['concussion', 'o00M', 'Concussion Tower', 'Concussion Towers', 'implosion', TOP('concussion', 5)],
  ['concussion2', 'o00L', 'Great Concussion Tower', 'Great Concussion Towers', 'concussion', TOP('concussion2', 6)],
  ['stormcoil', 'o00N', 'Storm Coil', 'Storm Coils', 'tower', { ...TOP('coil1', 4), tech: ['towers', 2] }],
  ['stormcoil2', 'o00O', 'Great Storm Coil', 'Great Storm Coils', 'stormcoil', { ...TOP('coil2', 5), tech: ['towers', 5] }],
  ['stormcoil3', 'o00P', 'High Storm Coil', 'High Storm Coils', 'stormcoil2', { ...TOP('coil3', 6), tech: ['towers', 10] }],
  ['skyguard', 'o00Q', 'Sky Guard Tower', 'Sky Guard Towers', 'tower', TOP('flak1', 4)],
  ['aatower', 'o00A', 'Anti-Air Tower', 'Anti-Air Towers', ['skyguard', 'guardtower3'], TOP('flak2', 5)],
  ['flaktower', 'o00I', 'Flak Tower', 'Flak Towers', 'aatower', TOP('flak3', 6)],
  // walls and gates, tiers 4–5
  ['wall4', 'h019', 'Steel Wall', 'Steel Walls', 'wall3', { size: [1, 1], wall: true, tier: 4, what: 'Concrete and steel plate: 3,000 life, armour 100.' }],
  ['wall5', 'h01F', 'Energy Wall', 'Energy Walls', 'wall4', { size: [1, 1], wall: true, tier: 5, what: 'Dark alloy lit from within: 10,000 life, armour 200.' }],
  ['gate4', 'h01B', 'Steel Gate', 'Steel Gates', 'gate3', { size: [1, 1], gate: true, tier: 4, what: 'A steel gate: 3,000 life, armour 100. Opens for your people and your allies.' }],
  ['gate5', 'h01H', 'Energy Gate', 'Energy Gates', 'gate4', { size: [1, 1], gate: true, tier: 5, what: 'An alloy gate: 10,000 life, armour 200. Opens for your people and your allies.' }],
];
// towers' words (what each does), and the powers of the map's charges (Combust → Implosion 40 % → Concussion 55 %, 10 s)
const TOWER_WHAT = {
  gatling: 'A rotary gun: 80 a shot, five shots a second, at anything in reach, flyers too.',
  machinegun: 'Twice the Gatling\'s bullets.', whirlwind: 'A storm of bullets: 400 a shot, five a second.',
  cannontower: 'Shells that burst (500 within 10 m, half to 20 m), ground only.', rocketry: 'Rockets: 1,000 within 10 m.', lasertower: 'A heavy ray: 2,500 within 10 m.',
  implosion: 'Made to stop heroes: shoots only war band captains and heroes, from 67 m, and slows them by 40 % for 10 s.',
  concussion: 'Shoots heroes only and slows them by 55 % for 10 s.', concussion2: 'The strongest hero tower: 1,250 a shot, slows by 55 %.',
  stormcoil: 'Lightning for strong foes: 500 a strike that arcs over those near, flyers too.', stormcoil2: 'Lightning: 3,000 a strike.', stormcoil3: 'Lightning: 15,000 a strike.',
  skyguard: 'Shoots only flyers: three missiles at a time, 600 each.', aatower: 'Three missiles at a time, 2,500 each — flyers only.', flaktower: 'Flak for the sky: three missiles of 10,000.',
};
const SLOW = { implosion: 0.4, concussion: 0.55, concussion2: 0.55 };
function buildingRow([id, ref, name, plural, from, x]) {
  const u = R[ref]; if (!u) throw new Error('no reference building ' + ref);
  const ours = [];
  let life = num(u.hp); if (life == null) { life = id === 'bombworks' ? 1500 : 1000; ours.push('life'); }
  const row = { name, plural, gold: num(u.gold) ?? 0, wood: num(u.lumber) ?? 0, life, armour: num(u.armour) ?? 0, build: num(u.buildTime) ?? 10,
    size: x.size || [1, 1], age: AGE[ref] || 20, from };
  const power = num(u.mana);
  if (power && power > 0 && power < 200 && !x.wall && !x.gate) row.power = power;
  if (id === 'startower') row.power = 10;           // the map's special weapons table (the silo's power usage 10, the device's 100)
  if (id === 'riftengine') { row.power = 100; row.gold = 30000; row.wood = 50000; row.life = 5000; row.armour = 250; row.build = 1; row.age = 20; }
  const a = u.attack1;
  if (x.tower) {
    const targets = String(a?.targets || '');
    const rangeU = num(a.range), dmgB = num(a.damage?.base), cd = num(a.cooldown);
    const atkT = typeof a.attackType === 'string' && !a.attackType.startsWith('default') ? (ATK[a.attackType] || 'magic') : 'magic';
    row.attack = { dmg: dmgB + 1, cd, range: m(rangeU), atk: atkT };
    if (/\bair\b/.test(targets)) row.attack.air = true;
    if (/\bair\b/.test(targets) && !/ground/.test(targets)) row.attack.airOnly = true;
    if (targets === 'hero') { row.attack.heroes = true; row.attack.slow = { by: SLOW[id], secs: 10 }; }
    const rr = rings(a.splash); if (rr) row.attack.rings = rr;
    if ((u.abilities || []).some(q => q.id === 'A0AU')) row.attack.multi = 3;
    if (/coil/.test(x.top)) row.attack.bolt = 'spark';
    row.attack.shot = { gatling: 'ball', machinegun: 'ball', whirlwind: 'ball', cannon: 'shell', rocket: 'rocket', laser: 'ray', implosion: 'bolt', concussion: 'bolt', concussion2: 'bolt', coil1: 'spark', coil2: 'spark', coil3: 'spark', flak1: 'rocket', flak2: 'rocket', flak3: 'rocket' }[x.top];
    row.what = TOWER_WHAT[id] + (row.power ? ` Needs ${row.power} power.` : '');
  }
  const { size, what, ...rest } = x;
  Object.assign(row, rest);
  if (what) row.what = what;
  if (ours.length) row.ours = ours.join(', ');
  row.ref = ref;
  return [id, row];
}

// ---------------------------------------------------------------- write
const units = read(new URL('units.json', HERE)), bld = read(new URL('buildings.json', HERE)), ages = read(new URL('ages.json', HERE)), research = read(new URL('research.json', HERE));
const newUnits = Object.fromEntries(UNITS.map(unitRow));
const newB = Object.fromEntries(BUILDINGS.map(buildingRow));
// the Falling Star (the Star Tower's missile: the reference's e01B — 750 life, armour 250, flying; js/sim/wonders.js flies it)
newUnits.falling_star = { name: 'the Falling Star', plural: 'Falling Stars', line: 'wonder', speed: 24, marker: 'disc', class: AIR, machine: true, flying: true, civil: true, guidedRow: true, life: 750, armour: 250, armourType: 'heavy', dmg: 0, cd: 1, range: 0, atk: 'blade', gold: 0, wood: 0, train: 0, at: [], age: 20, supply: 0, level: 20, fly: 40, r: 1.5, draw: 'vehicle', vehicle: 'missile', paint: 'future', trim: 'teal', about: 'A great missile on its way: 25,000 within 33 m where it bursts, 10,000 out to 67 m. Shoot it down and it bursts where it falls.', look: { body: 'male', set: 'fieldgrey', weapon: 'tool_hammer' }, ref: 'e01B' };
// insert the new unit rows after the R5 rows (before the hero rows)
const out = {};
for (const [k, v] of Object.entries(units)) { if (newUnits[k]) continue; out[k] = v; if (k === 'repairwagon') Object.assign(out, newUnits); }
// the buildings that train / upgrade into the new ones
for (const [id, b] of Object.entries(newB)) bld.kinds[id] = b;
const addTo = (k, field, ids) => { const r = bld.kinds[k]; r[field] = [...new Set([...(r[field] || []), ...ids])]; };
for (const [id, b] of Object.entries(newB)) for (const f of [].concat(b.from)) addTo(f, 'upgrades', [id]);
addTo('training', 'trains', ['commando', 'commando2', 'trooper', 'trooper2', 'sniper', 'lasersoldier']);
addTo('cloister', 'trains', ['assassin3', 'medic', 'assassin4', 'medic2', 'shadowblade']);
// the reference's Stone Shooting Tower bursts over 10 m (150) with half out to 20 m (300): R5 had 2.5 m (ours) — the map's now
bld.kinds.stoneshooter.attack = { dmg: 150, cd: 1, range: 56.7, atk: 'siege', rings: [[10, 1], [20, 0.5]], shot: 'boulder' };
bld.kinds.stoneshooter.what = 'Throws stones 57 m that burst: 150 within 10 m, half out to 20 m (ground only). Needs 1 power.';
// the power plants made real (R9): blasts on the map's numbers, Demolish (a pull-down without the blast)
bld.kinds.nuclearplant.demolish = true; bld.kinds.fusionplant.demolish = true;
bld.kinds.nuclearplant.what = 'Makes 25 power; slows houses near it, and blows up when destroyed: 10,000 within 33 m, 5,000 out to 67 m. Pull it down to take it away safely.';
bld.kinds.fusionplant.what = 'Makes 50 power; slows houses near it, and its blast is the biggest of all: 25,000 within 50 m, 10,000 out to 83 m. Pull it down to take it away safely.';
bld.kinds.fusionplant.explode = [[25000, 50], [10000, 83.3]];
bld._doc = bld._doc.replace(/ R9[^]*$/, '') + ' R9: tech = [line, level] a tech line\'s level it also needs (the reference\'s tiers), from may list several kinds, attack.rings = [[m, share]…] burst rings (the reference\'s full / medium / small areas), attack.airOnly / multi (missiles at once) / bolt, top = the tower\'s weapon top (House Kit), detect = m within which nothing hides, wonder = star | rift (the two great weapons), demolish = can be pulled down without its blast.';
// ages: what each of 13–20 opens (buildings + units), ageCap to the full ladder
const opens = {};
for (const [id, u] of Object.entries(newUnits)) if (!u.guidedRow) (opens[u.age] ||= []).push(id);
for (const [id, b] of Object.entries(newB)) (opens[b.age] ||= []).push(id);
for (const a of ages.ages) if (a.n >= 13) { const keep = a.opens.filter(x => x.startsWith('house:') || ['powerplant', 'smallplant', 'coalplant', 'stoneshooter', 'nuclearplant', 'solarplant', 'fusionplant'].includes(x)); a.opens = [...new Set([...keep, ...(opens[a.n] || [])])]; }
for (const [k, n] of [['nuclearplant', 16], ['solarplant', 18], ['fusionplant', 19]]) { const a = ages.ages[n - 1]; if (!a.opens.includes(k)) a.opens.push(k); }
ages.r9 = 20; ages.r9Note = 'R9 opens the full ladder: ages 13-20 with the reference\'s units and buildings (the Steam Age to the Bright Age), power, the tech tiers\' elite units, the two wonders.';
// research: each tier's unit / building id
const TIER_IDS = { infantry: ['knight', 'ghost', 'mortar'], machines: ['swifttank', 'raytank', 'longgun'], flight: ['rotorscout', 'rocketflyer', 'shadeflyer'], towers: ['stormcoil', 'stormcoil2', 'stormcoil3'], destruction: ['sparkworks', 'bombworks', 'riftengine'] };
for (const [line, ids] of Object.entries(TIER_IDS)) research.lines[line].tiers.forEach((t, i) => { t.id = ids[i]; });
if (dry) { console.log(JSON.stringify({ units: newUnits, buildings: newB }, null, 1)); process.exit(0); }
// (each file keeps its own layout: one row a line)
const J = JSON.stringify, NL = '\n';
const rowsOf = (o, pad) => Object.entries(o).map(([k, v]) => pad + J(k) + ': ' + J(v)).join(',' + NL);
const W = (f, text) => writeFileSync(new URL(f, HERE), text + NL);
W('units.json', '{' + NL + rowsOf(out, '  ') + NL + '}');
W('buildings.json', '{' + NL + Object.entries(bld).map(([k, v]) => k === 'kinds' ? ' "kinds": {' + NL + rowsOf(v, '  ') + NL + ' }' : ' ' + J(k) + ': ' + J(v)).join(',' + NL) + NL + '}');
W('ages.json', '{' + NL + Object.entries(ages).map(([k, v]) => k === 'ages' ? ' "ages": [' + NL + v.map(a => '    ' + J(a)).join(',' + NL) + NL + ' ]' : ' ' + J(k) + ': ' + J(v)).join(',' + NL) + NL + '}');
{
  // research.json: change only the tier lines in place (its hand layout stays)
  let text = readFileSync(new URL('research.json', HERE), 'utf8');
  for (const [line, ids] of Object.entries(TIER_IDS)) ids.forEach((id, i) => {
    const t = research.lines[line].tiers[i];
    text = text.replace(new RegExp(`(\\{ "at": ${t.at}, "age": ${t.age === null ? 'null' : t.age}, "unit": "${t.unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}")(, "id": "[a-z0-9]+")?`), `$1, "id": "${id}"`);
  });
  writeFileSync(new URL('research.json', HERE), text);
}
console.log(`R9 rows: ${Object.keys(newUnits).length} units, ${Object.keys(newB).length} buildings; ages 13-20 open ${[13, 14, 15, 16, 17, 18, 19, 20].map(n => ages.ages[n - 1].opens.length).join(' / ')}`);
