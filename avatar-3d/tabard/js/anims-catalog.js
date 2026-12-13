// Tabard's extra clips: what each one is, where it comes from, and which clips fit which weapon. Data only (no three.js),
// so the bake page (tools/anim-bake.html), the dressing room and the games can all read it. The clips themselves are
// made by js/anims-extra.js.
//
// KITS: Chibi 2.6 clips carry a weapon by what the hands hold, so each source clip is sampled on a Chibi rig holding the
// right kind of thing. `held` / `off` are Chibi ids (avatar-3d/js/chibi2-weapon-ids.js). tools/anim-bake.mjs writes one
// file per kit: data/anims/chibi-<kit>.json.
export const KITS = {
  bare: { held: 'none', off: 'none', clips: ['hit', 'dead', 'backpedal', 'strafeL', 'strafeR', 'standUp', 'wave', 'kick', 'throw', 'uppercut',
    'cheer', 'bowGreet', 'point', 'shrug', 'nod', 'headShake', 'laugh', 'clap', 'salute', 'kneel', 'sitGround', 'pray', 'dance',
    'lookAround', 'crossArms', 'stretch', 'drink', 'sleep', 'swimBack', 'swimSide', 'boat', 'ride', 'rideGallop', 'sitHold', 'seated',
    'forage', 'profMine', 'profChop', 'profGather', 'profSkin', 'profHammer', 'profStitch', 'profStir', 'fishCast', 'fishWait', 'fishReel', 'fishShow'] },
  sword: { held: 'sword', off: 'none', clips: ['slash', 'slashBack', 'overhead', 'thrust', 'arcCut', 'lunge', 'jab', 'parry', 'guard'] },
  shield: { held: 'sword', off: 'heater_shield', clips: ['bash', 'block'] },
  dagger: { held: 'fh_dagger', off: 'none', clips: ['stab', 'flurry'] },
  haft: { held: 'fh_axe', off: 'none', clips: ['chop', 'hack', 'smash', 'uppercut', 'chopSwing', 'pickSwing'] },
  heavy: { held: 'greatsword', off: 'none', clips: ['twinSlam', 'slam', 'sweep', 'spinSweep', 'whirl', 'overhead', 'smash'] },
  polearm: { held: 'fh_halberd', off: 'none', clips: ['thrust2h', 'sweep', 'spinSweep', 'guard'] },
  staff: { held: 'quarterstaff', off: 'none', clips: ['castStaff', 'channel', 'sweep'] },
  wand: { held: 'fh_wand', off: 'none', clips: ['castPoint', 'cast'] },
  orb: { held: 'fh_wand', off: 'orb', clips: ['cast', 'channel'] },
  book: { held: 'none', off: 'book', clips: ['castBook'] },
  crossbow: { held: 'crossbow', off: 'none', clips: ['shoot', 'reload'] },
  bow: { held: 'bow', off: 'none', clips: ['shoot'] },
  dual: { held: 'sword', off: 'sword', clips: ['dualCross', 'dualSlashR', 'dualSlashL', 'crossSlash', 'offSlash', 'offThrust'] },
  daggers: { held: 'fh_daggers', off: 'none', clips: ['dualStabR', 'dualStabL', 'dualFlurry'] },
};

// How much of Chibi's cartoon motion a tall body keeps (1 = all): hip / chest turn about the up axis, lean and bend, the
// stance (feet), the hip bob and drop. combat = test A's numbers; soft = emotes; full = lying, sitting, swimming, riding.
export const TONES = {
  combat: { hipsTurn: 0.6, chestTurn: 0.7, lean: 0.8, legs: 0.75, bob: 0.7, stanceDrop: 0.7 },
  soft: { hipsTurn: 0.8, chestTurn: 0.85, lean: 0.9, legs: 0.85, bob: 0.85, stanceDrop: 0.9 },
  full: { hipsTurn: 1, chestTurn: 1, lean: 1, legs: 1, bob: 1, stanceDrop: 1 },
  // spins keep the whole turn: a turn toned down past 180° flips the other way round (qa-anim: an 80° one-frame pop)
  spin: { hipsTurn: 1, chestTurn: 1, lean: 0.8, legs: 0.75, bob: 0.7, stanceDrop: 0.7 },
};

/**
 * Every extra clip: Tabard name -> { kit, src (Chibi clip), label (plain words, for players / the picker), group,
 * hands, tone?, reach?, gap? }. hands: one (main weapon aimed), two (main weapon aimed + off hand on its handle), dual
 * (both hands' weapons aimed), shield (main aimed, the shield arm as Chibi moves it), focus (the off hand's orb / book
 * aimed too), free (empty hands: whatever is held is hidden while the clip plays), bow, run (authored here).
 * reach: hands placed by IK where Chibi's hands are, measured from the chest or the head (hands that meet: clap, pray,
 * a cup at the mouth, a salute) — the arms are a different length on Tabard, so copying the turns alone misses.
 */
const C = (kit, src, label, group, hands, extra = {}) => ({ kit, src, label, group, hands, ...extra });
const FARM = 'Farm & home clips';
export const EXTRA = {
  // ---- moving
  run: C(null, null, 'Run (new)', 'Move', 'run'),
  walk: C(null, null, 'Walk (new)', 'Move', 'run'),
  // weapon idles (js/anims-stance.js, owner 2026-12-03): played in place of the idle while the hands hold that kind of
  // weapon (addAnims does it by itself); idleOld = the plain library idle, for comparison
  bowIdle: C(null, null, 'Stand with a bow', 'Move', 'stance'),
  crossbowIdle: C(null, null, 'Stand with a crossbow', 'Move', 'stance'),
  twohandIdle: C(null, null, 'Stand with a two-hander', 'Move', 'stance'),
  poleIdle: C(null, null, 'Stand with a staff or spear', 'Move', 'stance'),
  luteIdle: C(null, null, 'Stand with a lute', 'Move', 'stance'),
  // P3a: the bard's playing loop (tool_lute in the hand; also an emote)
  lutePlay: C(null, null, 'Play the lute', 'Emotes', 'stance', { tool: 'lute' }),
  idleOld: C(null, null, 'Old idle (library)', 'Move', 'library'),
  guard: C('sword', 'guard', 'Guard, weapon up', 'Move', 'one'),
  poleGuard: C('polearm', 'guard', 'Guard with a spear', 'Move', 'two', { gap: 0.42 }),
  backpedal: C('bare', 'backpedal', 'Back away', 'Move', 'keep', { tone: 'soft' }),
  strafeL: C('bare', 'strafeL', 'Sidestep left', 'Move', 'keep', { tone: 'soft' }),
  strafeR: C('bare', 'strafeR', 'Sidestep right', 'Move', 'keep', { tone: 'soft' }),
  // ---- hits and falls
  hit2: C('bare', 'hit', 'Get hit (stagger)', 'Hits & falls', 'keep', { tone: 'soft' }),
  fall: C('bare', 'dead', 'Fall down', 'Hits & falls', 'keep', { tone: 'full' }),
  standUp: C('bare', 'standUp', 'Get back up', 'Hits & falls', 'keep', { tone: 'full', kneel: true }),
  // ---- one-handed sword
  // slash, slashBack and the two-handers marked 'strike' are authored in js/anims-strike.js (owner round G: Chibi's were too
  // quick, ended in an A-pose, flipped or matched each other); the rest are Chibi 2.6's
  slash: C(null, null, 'Slash', 'Sword', 'one', { strike: true }),
  slashBack: C(null, null, 'Backhand slash', 'Sword', 'one', { strike: true }),
  overhead: C('sword', 'overhead', 'Overhead cut', 'Sword', 'one'),
  thrust: C('sword', 'thrust', 'Thrust', 'Sword', 'one'),
  arcCut: C('sword', 'arcCut', 'Rising arc', 'Sword', 'one'),
  lunge: C('sword', 'lunge', 'Lunge', 'Sword', 'one'),
  jab: C('sword', 'jab', 'Quick jab', 'Sword', 'one'),
  parry: C('sword', 'parry', 'Parry', 'Sword', 'one'),
  // ---- axe, mace, club
  chop: C('haft', 'chop', 'Chop', 'Axe & mace', 'one'),
  hack: C('haft', 'hack', 'Hack', 'Axe & mace', 'one'),
  smash: C('haft', 'smash', 'Smash', 'Axe & mace', 'one'),
  uppercut: C('haft', 'uppercut', 'Rising blow', 'Axe & mace', 'one'),
  // ---- dagger
  stab: C('dagger', 'stab', 'Stab', 'Dagger', 'one'),
  flurry: C('dagger', 'flurry', 'Flurry of stabs', 'Dagger', 'one'),
  // ---- spear / polearm (two hands)
  thrust2h: C('polearm', 'thrust2h', 'Spear thrust', 'Spear', 'two', { gap: 0.42 }),
  poleSweep: C('polearm', 'sweep', 'Spear sweep', 'Spear', 'two', { gap: 0.42 }),
  poleSpin: C('polearm', 'spinSweep', 'Spinning sweep', 'Spear', 'two', { gap: 0.42, tone: 'spin' }),
  // ---- staff (two hands)
  // upright: Chibi's quarterstaff is the same at both ends, so its clips plant whichever end is "down" — on Tabard that was
  // the staff's head (report 322, 2026-12-12: the crystal on the floor, the butt above the head). The staff is turned end
  // for end in the hand (the forearm turns, not the elbow); plant: the hand slides down until the butt rests on the ground.
  // The swing keeps Chibi's way round (its head leads the sweep) but ended with the head on the floor and flipped over on the
  // way back to the staff idle: settle = its last seconds ease into the staff idle (head up) inside the clip.
  castStaff: C('staff', 'castStaff', 'Staff cast', 'Staff', 'two', { gap: 0.4, upright: true, plant: true }),
  staffChannel: C('staff', 'channel', 'Staff channel', 'Staff', 'two', { gap: 0.4, upright: true, plant: true }),
  staffSwing: C('staff', 'sweep', 'Staff swing', 'Staff', 'two', { gap: 0.4, settle: 0.3 }),
  // ---- wand, orb, tome
  castPoint: C('wand', 'castPoint', 'Wand flick', 'Wand, orb & tome', 'one'),
  // main: cast with the main (right) hand — Chibi's casting hand is its left (owner round G: the off hand may hold a shield)
  wandCast: C('wand', 'cast', 'Wand cast', 'Wand, orb & tome', 'one', { main: true }),
  orbCast: C('orb', 'cast', 'Orb cast', 'Wand, orb & tome', 'focus', { main: true }),
  orbChannel: C('orb', 'channel', 'Orb channel', 'Wand, orb & tome', 'focus', { main: true }),
  castBook: C('book', 'castBook', 'Read a spell', 'Wand, orb & tome', 'focus'),
  // ---- bow and crossbow
  bow: C('bow', 'shoot', 'Bow: draw, hold, loose', 'Bow & crossbow', 'bow'),
  shoot: C('crossbow', 'shoot', 'Crossbow shot', 'Bow & crossbow', 'two', { gap: 0.2 }),
  reload: C('crossbow', 'reload', 'Crossbow reload', 'Bow & crossbow', 'two', { gap: 0.2 }),
  // ---- shield
  bash: C('shield', 'bash', 'Shield bash', 'Shield', 'shield'),
  block: C('shield', 'block', 'Shield block', 'Shield', 'shield'),
  // ---- two-handers (great sword, great axe, maul)
  twohand: C(null, null, 'Two-handed swing', 'Two-handers', 'two', { strike: true }),
  slam: C('heavy', 'slam', 'Slam', 'Two-handers', 'two', { gap: -0.1 }),
  sweep: C(null, null, 'Sweep', 'Two-handers', 'two', { strike: true }),
  spinSweep: C(null, null, 'Spinning sweep', 'Two-handers', 'two', { strike: true }),
  whirl: C(null, null, 'Whirl', 'Two-handers', 'two', { strike: true }),
  overhead2h: C(null, null, 'Overhead cleave', 'Two-handers', 'two', { strike: true }),
  smash2h: C(null, null, 'Crushing blow', 'Two-handers', 'two', { strike: true }),
  // ---- dual wield
  dual: C('dual', 'dualCross', 'Cross cut, both blades', 'Dual wield', 'dual'),
  dualR: C('dual', 'dualSlashR', 'Main-hand cut', 'Dual wield', 'dual'),
  dualL: C('dual', 'dualSlashL', 'Off-hand cut', 'Dual wield', 'dual'),
  crossSlash: C('dual', 'crossSlash', 'Scissor slash', 'Dual wield', 'dual'),
  offSlash: C('dual', 'offSlash', 'Off-hand slash', 'Dual wield', 'dual'),
  offThrust: C('dual', 'offThrust', 'Off-hand thrust', 'Dual wield', 'dual'),
  dualStabR: C('daggers', 'dualStabR', 'Two daggers: right stab', 'Dual wield', 'dual'),
  dualStabL: C('daggers', 'dualStabL', 'Two daggers: left stab', 'Dual wield', 'dual'),
  dualFlurry: C('daggers', 'dualFlurry', 'Two daggers: flurry', 'Dual wield', 'dual'),
  // ---- bare hands
  kick: C('bare', 'kick', 'Kick', 'Bare hands', 'free'),
  throw: C('bare', 'throw', 'Throw', 'Bare hands', 'free'),
  fistUppercut: C('bare', 'uppercut', 'Uppercut', 'Bare hands', 'free'),
  // ---- emotes
  wave: C('bare', 'wave', 'Wave', 'Emotes', 'free', { tone: 'soft' }),
  cheer: C('bare', 'cheer', 'Cheer', 'Emotes', 'free', { tone: 'soft' }),
  bowGreet: C('bare', 'bowGreet', 'Bow (greeting)', 'Emotes', 'free', { tone: 'soft' }),
  point: C('bare', 'point', 'Point', 'Emotes', 'free', { tone: 'soft' }),
  shrug: C('bare', 'shrug', 'Shrug', 'Emotes', 'free', { tone: 'soft' }),
  nod: C('bare', 'nod', 'Nod', 'Emotes', 'free', { tone: 'soft' }),
  headShake: C('bare', 'headShake', 'Shake head', 'Emotes', 'free', { tone: 'soft' }),
  laugh: C('bare', 'laugh', 'Laugh', 'Emotes', 'free', { tone: 'soft' }),
  clap: C('bare', 'clap', 'Clap', 'Emotes', 'free', { tone: 'soft', reach: { ref: 'chest', meet: true } }),
  salute: C('bare', 'salute', 'Salute', 'Emotes', 'free', { tone: 'soft', reach: { ref: 'head', sides: ['r'] } }),
  // kneel: the knee that goes down is put on the ground with its shin and foot behind it (report 323, 2026-12-12: Chibi's
  // short legs left the back foot 27 cm in the air on Tabard), and no foot goes into the ground while getting up
  kneel: C('bare', 'kneel', 'Kneel', 'Emotes', 'free', { tone: 'full', kneel: true }),
  sitGround: C('bare', 'sitGround', 'Sit on the ground', 'Emotes', 'free', { tone: 'full' }),
  pray: C('bare', 'pray', 'Pray', 'Emotes', 'free', { tone: 'full', reach: { ref: 'chest', meet: true } }),
  dance2: C('bare', 'dance', 'Jig', 'Emotes', 'free', { tone: 'soft' }),
  lookAround: C('bare', 'lookAround', 'Look around', 'Emotes', 'free', { tone: 'soft' }),
  crossArms: C('bare', 'crossArms', 'Cross arms', 'Emotes', 'free', { tone: 'soft', reach: { ref: 'chest', out: 0.07 } }),
  stretch: C('bare', 'stretch', 'Stretch', 'Emotes', 'free', { tone: 'soft' }),
  drink: C('bare', 'drink', 'Drink', 'Emotes', 'free', { tone: 'soft', reach: { ref: 'head', sides: ['r'] } }),
  sleep: C('bare', 'sleep', 'Sleep', 'Emotes', 'free', { tone: 'full' }),
  // ---- sit, ride, swim
  seated: C('bare', 'seated', 'Sit on a bench', 'Sit, ride & swim', 'free', { tone: 'full' }),
  sitHold: C('bare', 'sitHold', 'Sit, hugging knees', 'Sit, ride & swim', 'free', { tone: 'full' }),
  ride: C('bare', 'ride', 'Ride', 'Sit, ride & swim', 'free', { tone: 'full' }),
  rideGallop: C('bare', 'rideGallop', 'Ride at a gallop', 'Sit, ride & swim', 'free', { tone: 'full' }),
  boat: C('bare', 'boat', 'Row a boat', 'Sit, ride & swim', 'free', { tone: 'full' }),
  swimBack: C('bare', 'swimBack', 'Swim on the back', 'Sit, ride & swim', 'free', { tone: 'full' }),
  swimSide: C('bare', 'swimSide', 'Swim on the side', 'Sit, ride & swim', 'free', { tone: 'full' }),
  // ---- work
  forage: C('bare', 'forage', 'Pick from the ground', 'Work', 'free', { tone: 'full' }),
  chopSwing: C('haft', 'chopSwing', 'Chop wood', 'Work', 'one', { tone: 'soft' }),
  pickSwing: C('haft', 'pickSwing', 'Swing a pick', 'Work', 'one', { tone: 'soft' }),
  profMine: C('bare', 'profMine', 'Mining', 'Work', 'free', { tone: 'soft' }),
  profChop: C('bare', 'profChop', 'Logging', 'Work', 'free', { tone: 'soft' }),
  profGather: C('bare', 'profGather', 'Gathering', 'Work', 'free', { tone: 'full' }),
  profSkin: C('bare', 'profSkin', 'Skinning', 'Work', 'free', { tone: 'full', kneel: true }),
  profHammer: C('bare', 'profHammer', 'Smithing', 'Work', 'free', { tone: 'soft' }),
  profStitch: C('bare', 'profStitch', 'Stitching', 'Work', 'free', { tone: 'soft' }),
  profStir: C('bare', 'profStir', 'Stirring a pot', 'Work', 'free', { tone: 'soft' }),
  // ---- fishing (no rod item in Tabard yet: the hands are posed as if holding one)
  fishCast: C('bare', 'fishCast', 'Cast a line', 'Fishing', 'free', { tone: 'soft' }),
  fishWait: C('bare', 'fishWait', 'Wait for a bite', 'Fishing', 'free', { tone: 'soft' }),
  fishReel: C('bare', 'fishReel', 'Reel in', 'Fishing', 'free', { tone: 'soft' }),
  fishShow: C('bare', 'fishShow', 'Show the catch', 'Fishing', 'free', { tone: 'soft' }),
  // ---- farm & home (Larkfield wardrobe 2026-12-03): tool clips are authored strikes (js/anims-strike.js: they need the
  // tool in the hand — data/items.json tool_*), the hands-free ones are work poses over a base clip (js/anims-work.js)
  hoeChop: C(null, null, 'Hoe the ground', FARM, 'two', { strike: true, tool: 'hoe' }),
  water: C(null, null, 'Water the crops', FARM, 'one', { strike: true, tool: 'can' }),
  axeChop: C(null, null, 'Chop a tree', FARM, 'two', { strike: true, tool: 'axe' }),
  splitMaul: C(null, null, 'Split a log', FARM, 'two', { strike: true, tool: 'maul' }),
  scytheSweep: C(null, null, 'Mow with a scythe', FARM, 'two', { strike: true, tool: 'scythe' }),
  rodCast: C(null, null, 'Cast the rod', FARM, 'one', { strike: true, tool: 'rod' }),
  rodWait: C(null, null, 'Wait with the rod', FARM, 'one', { strike: true, tool: 'rod' }),
  rodReel: C(null, null, 'Reel in', FARM, 'two', { strike: true, tool: 'rod' }),
  carryBox: C(null, null, 'Carry a crate', FARM, 'free', { work: true }),
  carryBoxWalk: C(null, null, 'Walk with a crate', FARM, 'free', { work: true }),
  carrySack: C(null, null, 'Carry a sack', FARM, 'free', { work: true }),
  carrySackWalk: C(null, null, 'Walk with a sack', FARM, 'free', { work: true }),
  eat: C(null, null, 'Eat', FARM, 'free', { work: true }),
  sitEat: C(null, null, 'Eat at the table', FARM, 'free', { work: true }),
  read: C(null, null, 'Read', FARM, 'free', { work: true }),
  sitRead: C(null, null, 'Read in a chair', FARM, 'free', { work: true }),
};

/** The library clips (js/tabard.js CLIPS) the picker shows beside these, by group. */
export const LIBRARY_GROUPS = {
  Move: ['idle', 'walkOld', 'runOld', 'sprint', 'jump', 'roll', 'crouch', 'formal', 'ready'],
  'Hits & falls': ['hit', 'death'],
  Sword: ['attack'],
  'Wand, orb & tome': ['cast', 'channel'],
  'Bare hands': ['punch'],
  Emotes: ['talk', 'dance'],
  'Sit, ride & swim': ['sit'],
  Work: ['interact'],
  'Farm & home clips': ['sit'],
};
export const GROUP_ORDER = ['Move', 'Hits & falls', 'Sword', 'Axe & mace', 'Dagger', 'Spear', 'Staff', 'Wand, orb & tome', 'Bow & crossbow',
  'Shield', 'Two-handers', 'Dual wield', 'Bare hands', 'Emotes', 'Sit, ride & swim', 'Work', 'Fishing', 'Farm & home clips'];

/**
 * What a held item is, from its id and name (data/items.json, fal items too): sword | haft (axe, mace, club) | dagger |
 * spear | staff | wand | bow | crossbow | twohander | shield | orb | tome | lantern | quiver (worn on the back: the off
 * hand stays free) | null.
 */
export function weaponKind(id, name = '') {
  if (!id) return null;
  if (/^tool_/.test(id)) return 'tool';   // farm tools (Larkfield wardrobe): their clips by toolOf
  const s = `${id} ${name}`.toLowerCase();
  if (/quiver/.test(s)) return 'quiver';
  if (/shield|buckler|targe|pavise|scutcheon|aegis|bulwark/.test(s)) return 'shield';
  if (/orb|starglass/.test(s)) return 'orb';
  if (/tome|codex|folio|grimoire|book/.test(s)) return 'tome';
  if (/xbow|crossbow|arbalest|repeater/.test(s)) return 'crossbow';
  if (/\bbow|_bow|recurve|longbow|flatbow|sunbow/.test(s)) return 'bow';
  if (/(^|[^a-z])g(sword|axe|hammer)|great|claymore|maul|sledge|bardiche|longaxe|war pick/.test(s)) return 'twohander';
  if (/spear|partisan|harpoon|glaive|halberd|(^|[^a-z])pike|(^|[^a-z])lance/.test(s)) return 'spear';   // not the 'pike' in 'spiked'
  if (/staff|stave/.test(s)) return 'staff';
  if (/lantern|torch/.test(s)) return 'lantern';
  if (/wand|sceptre|scepter/.test(s) && !/mace/.test(s)) return 'wand';
  if (/dagger|knife|dirk|rondel|stiletto/.test(s)) return 'dagger';
  if (/axe|mace|club|hammer|cleaver|morningstar|flail/.test(s)) return 'haft';
  if (/sword|scimitar|falchion|sabre|saber|blade|rapier/.test(s)) return 'sword';
  return 'sword';
}

/** The attacks that fit each kind of weapon (main hand), plus what an off-hand item adds. First = the plain attack. */
export const WEAPON_ATTACKS = {
  sword: ['slash', 'attack', 'slashBack', 'overhead', 'thrust', 'arcCut', 'lunge', 'jab', 'parry'],
  haft: ['chop', 'hack', 'smash', 'uppercut'],
  dagger: ['stab', 'flurry', 'jab'],
  spear: ['thrust2h', 'poleSweep', 'poleSpin'],
  staff: ['castStaff', 'staffSwing', 'staffChannel'],
  wand: ['castPoint', 'wandCast', 'cast', 'channel'],
  bow: ['bow'],
  crossbow: ['shoot', 'reload'],
  twohander: ['twohand', 'slam', 'overhead2h', 'smash2h', 'sweep', 'spinSweep', 'whirl'],
  none: ['punch', 'fistUppercut', 'kick', 'throw'],
};
export const OFFHAND_ATTACKS = {
  shield: ['bash', 'block'],
  orb: ['orbCast', 'orbChannel'],
  tome: ['castBook'],
  sword: ['dual', 'dualR', 'dualL', 'crossSlash', 'offSlash', 'offThrust'],
  haft: ['dual', 'dualR', 'dualL', 'crossSlash', 'offSlash'],              // an axe or mace in the off hand (P1a)
  dagger: ['dualStabR', 'dualStabL', 'dualFlurry'],
};
/** Farm tools (data/items.json tool_*, tiers included): which tool, the clips that use it, the idle it stands with. */
export const toolOf = id => /^tool_([a-z]+)/.exec(id || '')?.[1] || null;
export const TOOL_CLIPS = { hoe: ['hoeChop'], can: ['water'], axe: ['axeChop', 'chopSwing'], maul: ['splitMaul'], scythe: ['scytheSweep'], rod: ['rodCast', 'rodWait', 'rodReel', 'fishShow'],
  // town & trades hand tools (O6 2026-12-04): the work clip each one suits (the hands-free work clips, the tool kept in the hand)
  hammer: ['profHammer'], pin: ['profStir'], ladle: ['profStir'], quill: ['read'], lute: ['lutePlay'], pick: ['axeChop'], net: ['forage'], crook: ['point'],
  fork: ['profGather'], shears: ['profStitch'], scroll: ['read'], stick: ['lookAround'], basket: ['forage'] };
export const TOOL_STANCES = { hoe: 'poleIdle', scythe: 'poleIdle', rod: 'poleIdle', axe: 'poleIdle', maul: 'twohandIdle', pick: 'poleIdle', net: 'poleIdle', crook: 'poleIdle', fork: 'poleIdle', stick: 'poleIdle', lute: 'luteIdle' };
/** The idle each kind of main-hand weapon stands with (js/anims-stance.js); kinds not listed use the plain idle. */
export const IDLE_STANCES = { bow: 'bowIdle', crossbow: 'crossbowIdle', twohander: 'twohandIdle', spear: 'poleIdle', staff: 'poleIdle' };
/** stanceFor('wpn_bow_yew', null, items) -> 'bowIdle' (null: the plain idle). A two-handed stance needs a free off hand. */
export function stanceFor(mainId, offId, items = {}) {
  if (!mainId) return null;
  const k = weaponKind(mainId, items[mainId]?.name), s = k === 'tool' ? TOOL_STANCES[toolOf(mainId)] : IDLE_STANCES[k];
  if (!s) return null;
  const ok = offId ? weaponKind(offId, items[offId]?.name) : null;
  if ((s === 'crossbowIdle' || s === 'twohandIdle' || s === 'luteIdle') && ok && ok !== 'quiver') return null;
  return s;
}
/** attacksFor('wpn_sword_dunewind', 'shield_heater', items) -> the clip names that fit that pair of hands. */
export function attacksFor(mainId, offId, items = {}) {
  const mk = mainId ? weaponKind(mainId, items[mainId]?.name) : 'none';
  const ok = offId ? weaponKind(offId, items[offId]?.name) : null;
  if (mk === 'tool') return [...(TOOL_CLIPS[toolOf(mainId)] || [])];
  const list = [...(WEAPON_ATTACKS[mk] || WEAPON_ATTACKS.sword)];
  if (ok && OFFHAND_ATTACKS[ok]) list.push(...OFFHAND_ATTACKS[ok]);
  return list;
}
