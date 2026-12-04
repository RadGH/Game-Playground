// Icon Kit — ability library motifs: big, simple shapes on the 100-unit box, centred on (50, 50).
// Each takes an options object (materials) and returns parts (draw.js). Compose them with at() in library.js.
import { P, S, C, E, at, circ, ell, rrect, ring, star, cog, crescent, arc, head } from './draw.js';

// ---------------------------------------------------------------- weapons and tools
export const sword = ({ blade = 'steel', guard = 'gold', grip = 'leather' } = {}) => [
  P('M42 64L42 24L50 8L58 24L58 64Z', blade),
  P(rrect(28, 61, 44, 8, 3), guard),
  P(rrect(45.5, 69, 9, 14, 2), grip),
  C(50, 87, 5.5, guard),
];
export const greatsword = ({ blade = 'steel', guard = 'gold', grip = 'leather' } = {}) => [
  P('M41 62L41 20L50 4L59 20L59 62Z', blade),
  P('M24 59H76L79 64L76 69H24L21 64Z', guard),
  P(rrect(45, 68, 10, 18, 2), grip),
  C(50, 90, 6, guard),
];
export const dagger = ({ blade = 'steel', guard = 'gold', grip = 'leather' } = {}) => [
  P('M42.5 58L42.5 30L50 11L57.5 30L57.5 58Z', blade),
  P(rrect(35, 56, 30, 7, 3), guard),
  P(rrect(45.5, 63, 9, 13, 2), grip),
  C(50, 80, 5, guard),
];
export const rapier = ({ blade = 'silver', guard = 'gold' } = {}) => [
  P('M45.5 64L45.5 14L50 3L54.5 14L54.5 64Z', blade),
  P('M34 64Q50 50 66 64Q64 75 50 75Q36 75 34 64Z', guard),
  P(rrect(46, 74, 8, 12, 2), 'leather'),
  C(50, 89, 4.5, guard),
];
export const katana = ({ blade = 'silver' } = {}) => [
  P('M43 66Q39 34 61 3Q57 36 57 66Z', blade),
  E(50.5, 68, 12, 4.5, 'gold'),
  P(rrect(46, 71, 9, 20, 2), 'dark'),
];
export const axe = ({ head: h = 'steel', haft = 'wood' } = {}) => [
  P(rrect(46.5, 14, 7, 78, 3), haft),
  P('M53 18Q78 10 87 30Q91 46 84 62Q72 48 53 50Z', h),
  P('M47 24L35 31L47 40Z', h),
];
export const hammer = ({ head: h = 'steel', band = 'gold', haft = 'wood' } = {}) => [
  P(rrect(46, 34, 8, 58, 3), haft),
  P('M22 14H78Q83 27 78 40H22Q17 27 22 14Z', h),
  P(rrect(43, 13, 14, 28, 2), band),
];
export const mace = ({ head: h = 'iron', haft = 'wood' } = {}) => [
  P(rrect(46.5, 40, 7, 52, 3), haft),
  P(star(50, 30, 8, 25, 15, -90), h),
  C(50, 30, 13, h),
];
export const staff = ({ rod = 'wood', orb = 'arcane' } = {}) => [
  P(rrect(46.5, 30, 7, 64, 3), rod),
  P('M38 30Q38 14 50 10Q62 14 62 30Q56 24 50 24Q44 24 38 30Z', 'gold'),
  C(50, 22, 10, orb),
];
export const spear = ({ tip = 'steel' } = {}) => [
  P(rrect(47, 34, 6, 60, 3), 'wood'),
  P('M50 4Q62 22 55 38H45Q38 22 50 4Z', tip),
  P(rrect(43, 36, 14, 6, 2), 'gold'),
];
export const bow = ({ wood = 'wood' } = {}) => [
  S('M38 10L38 90', 'white', 2.5),
  S('M36 8Q86 50 36 92', wood, 8),
];
/** an arrow pointing UP, 8..92 tall */
export const arrow = ({ tip = 'steel', shaft = 'wood', fletch = 'red' } = {}) => [
  P(rrect(45.5, 26, 9, 58, 3), shaft),
  P('M50 3L67 34L50 28L33 34Z', tip),
  P('M47 70L37 80L37 93L47 84Z', fletch),
  P('M53 70L63 80L63 93L53 84Z', fletch),
];
/** a short fat crossbow bolt pointing UP */
export const quarrel = ({ tip = 'iron', shaft = 'wood' } = {}) => [
  P(rrect(45.5, 30, 9, 46, 3), shaft),
  P('M50 10L66 36H34Z', tip),
  P('M45.5 66L38 78V88L45.5 80Z', 'leather'),
  P('M54.5 66L62 78V88L54.5 80Z', 'leather'),
];
export const crossbow = () => [
  P('M12 40Q50 22 88 40L84 48Q50 32 16 48Z', 'wood'),
  P(rrect(44, 30, 12, 62, 3), 'wood'),
  S('M16 46L50 60L84 46', 'white', 2.5),
  P(rrect(40, 26, 20, 8, 2), 'iron'),
];
export const shield = ({ face = 'steel', boss = 'gold' } = {}) => [
  P('M50 10L82 19Q84 56 50 90Q16 56 18 19Z', face),
  C(50, 44, 9, boss === 'none' ? face : boss),
];
export const roundShield = ({ face = 'wood', rim = 'iron', boss = 'steel' } = {}) => [
  C(50, 50, 36, rim), C(50, 50, 29, face), C(50, 50, 10, boss),
];
export const bomb = ({ shell = 'iron', spark = 'fire' } = {}) => [
  C(46, 58, 28, shell),
  P(rrect(54, 24, 16, 12, 3), 'iron', { }),
  S('M62 24Q66 12 76 12', 'wood', 4),
  P(star(78, 12, 8, 11, 4.5), spark),
];
export const flask = ({ liquid = 'fire' } = {}) => [
  P('M40 10H60V30Q80 42 80 64Q80 90 50 90Q20 90 20 64Q20 42 40 30Z', 'glass'),
  P('M24 60H76Q78 86 50 86Q22 86 24 60Z', liquid),
  P(rrect(38, 6, 24, 10, 3), 'wood'),
];
export const net = () => [
  S('M22 26L78 82M36 16L88 68M14 40L62 88M78 22L22 78M88 36L36 88M62 14L14 62', 'stone', 4.5),
  S(arc(50, 50, 36, 0, 359.9), 'wood', 6),
];
export const chainLinks = ({ m = 'iron', n = 3 } = {}) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = 26 + i * (48 / Math.max(1, n - 1)), y = 74 - i * (48 / Math.max(1, n - 1));
    out.push(at([S(ell(50, 50, 13, 8), m, 6)], { x, y, r: i % 2 ? 45 : -45 }));
  }
  return out;
};
export const hook = ({ m = 'steel' } = {}) => [
  S('M54 12V56Q54 82 36 80Q22 78 24 62', m, 9),
  P('M18 66L24 50L32 64Z', m),
  C(54, 12, 6, 'iron'),
];
export const trap = () => [
  P('M12 54Q12 20 50 20Q88 20 88 54L80 46L72 56L64 46L56 56L48 46L40 56L32 46L24 56Z', 'iron'),
  P('M12 58L24 66L32 58L40 68L48 58L56 68L64 58L72 68L80 58L88 66Q86 84 50 84Q14 84 12 58Z', 'iron'),
  C(50, 61, 6, 'gold'),
];
export const turret = () => [
  S('M30 92L44 64M70 92L56 64M50 92V64', 'wood', 6),
  P(rrect(28, 34, 44, 32, 6), 'iron'),
  P(rrect(62, 42, 30, 12, 3), 'steel'),
  C(50, 50, 7, 'gold'),
  P(rrect(34, 26, 32, 10, 3), 'time'),
];
export const wrench = () => [
  P('M30 82L64 42Q60 28 70 18Q78 12 88 14L78 24L82 32L90 30Q92 40 84 48Q74 56 62 50L28 90Z', 'steel'),
];
export const gear = ({ m = 'time', hole = 'dark' } = {}) => [P(cog(50, 50, 9, 36, 28), m), C(50, 50, 12, hole)];
export const scythe = () => [
  P(rrect(45, 12, 10, 82, 3), 'wood'),
  P('M50 12Q16 6 4 46Q26 24 50 32Z', 'steel'),
];
export const drum = () => [
  P('M20 34V70Q50 86 80 70V34Z', 'red'),
  S('M20 40L38 76M38 40L62 78M62 40L80 72M38 40L20 70M62 40L38 78M80 40L62 78', 'gold', 3),
  E(50, 34, 30, 10, 'leather'),
  S('M60 22L84 6M40 22L16 6', 'wood', 5),
];
export const lute = () => [
  P(rrect(46, 8, 9, 46, 3), 'wood'),
  P('M50 40Q78 40 78 66Q78 92 50 92Q22 92 22 66Q22 40 50 40Z', 'wood'),
  C(50, 64, 8, 'dark'),
  S('M47 12V82M53 12V82', 'white', 1.5, { noline: true }),
];
export const horn = ({ m = 'bone', band = 'gold' } = {}) => [
  P('M10 40Q12 32 20 33Q48 42 68 22L84 14Q94 44 84 72L70 62Q46 50 20 47Q10 47 10 40Z', m),
  P('M42 40L48 38L52 52L46 52Z', band),
  P('M62 28L68 24L74 60L68 58Z', band),
];
export const bell = () => [
  P('M50 12Q30 12 28 40Q26 62 16 72H84Q74 62 72 40Q70 12 50 12Z', 'gold'),
  C(50, 80, 8, 'gold'),
  C(50, 10, 5, 'gold'),
];
export const scales = () => [
  P(rrect(46.5, 18, 7, 66, 3), 'gold'),
  P(rrect(30, 84, 40, 8, 3), 'gold'),
  P(rrect(14, 22, 72, 6, 3), 'gold'),
  S('M20 28L12 56M20 28L28 56M80 28L72 56M80 28L88 56', 'gold', 2.5),
  P('M8 56H32Q30 68 20 68Q10 68 8 56Z', 'gold'),
  P('M68 56H92Q90 68 80 68Q70 68 68 56Z', 'gold'),
  C(50, 14, 6, 'holy'),
];
export const padlock = ({ m = 'time' } = {}) => [
  S('M34 46V34Q34 16 50 16Q66 16 66 34V46', 'steel', 8),
  P(rrect(22, 44, 56, 44, 8), m),
];
export const hourglass = ({ sand = 'gold', frame = 'wood' } = {}) => [
  P('M30 20H70Q70 40 54 50Q70 60 70 80H30Q30 60 46 50Q30 40 30 20Z', 'glass'),
  P('M38 72Q50 58 62 72V78H38Z', sand),
  P('M38 30H62Q58 40 50 44Q42 40 38 30Z', sand),
  P(rrect(22, 12, 56, 9, 3), frame),
  P(rrect(22, 79, 56, 9, 3), frame),
];
export const clock = ({ rim = 'time' } = {}) => [
  C(50, 50, 36, rim), C(50, 50, 28, 'white'),
  S('M50 50V30', 'dark', 5, { noline: true }), S('M50 50L64 58', 'dark', 5, { noline: true }),
  C(50, 50, 4, 'dark'),
];
export const crystalBall = () => [
  P('M28 92Q30 78 40 76H60Q70 78 72 92Z', 'gold'),
  C(50, 46, 30, 'arcane'),
  E(40, 36, 8, 5, 'white', -30),
];
export const scroll = () => [
  P(rrect(26, 20, 48, 60, 3), 'bone'),
  P(rrect(20, 14, 60, 12, 6), 'bone'),
  P(rrect(20, 74, 60, 12, 6), 'bone'),
];
export const tombstone = ({ m = 'stone' } = {}) => [
  P('M26 88V40Q26 14 50 14Q74 14 74 40V88Z', m),
  S('M50 30V62M40 42H60', 'dark', 5, { noline: true }),
];
export const totem = () => [
  P(rrect(32, 40, 36, 52, 4), 'wood'),
  P('M10 36Q30 22 50 30Q70 22 90 36L76 46Q60 38 50 42Q40 38 24 46Z', 'leaf'),
  P(rrect(30, 12, 40, 30, 6), 'red'),
  C(42, 26, 4, 'white'), C(58, 26, 4, 'white'),
  P(rrect(42, 56, 16, 6, 2), 'dark'),
];
export const portal = ({ arch = 'stone', inside = 'void' } = {}) => [
  P('M18 92V46Q18 12 50 12Q82 12 82 46V92Z', arch),
  P('M30 92V48Q30 24 50 24Q70 24 70 48V92Z', inside),
];
export const helmetHorned = () => [
  P('M28 30Q10 26 8 8Q22 18 34 22Z', 'bone'),
  P('M72 30Q90 26 92 8Q78 18 66 22Z', 'bone'),
  P('M22 62Q20 22 50 20Q80 22 78 62V80H62V58H38V80H22Z', 'steel'),
  P(rrect(46, 22, 8, 40, 2), 'gold'),
];
export const crown = ({ m = 'gold' } = {}) => [
  P('M14 74L10 30L30 48L50 20L70 48L90 30L86 74Z', m),
  P(rrect(14, 70, 72, 12, 3), m),
  C(50, 40, 5, 'red'),
];

// ---------------------------------------------------------------- bodies, hands, creatures
export const fist = ({ m = 'skin', cuff = 'leather' } = {}) => [
  P(rrect(30, 74, 40, 18, 3), cuff),
  P('M24 40Q24 26 38 26H66Q78 26 78 40V60Q78 78 60 80H42Q24 78 24 62Z', m),
  S('M40 28V44M52 28V44M64 28V44', 'dark', 2, { noline: true }),
  P('M24 52Q40 44 56 52Q58 62 48 64H30Z', m),
];
export const palm = ({ m = 'skin' } = {}) => [
  P(rrect(29, 16, 11, 40, 5.5), m), P(rrect(41, 10, 11, 44, 5.5), m), P(rrect(53, 12, 11, 42, 5.5), m),
  P(rrect(65, 20, 10, 36, 5), m),
  at([P(rrect(44, 30, 11, 34, 5.5), m)], { x: 25, y: 62, r: -50 }),
  P('M28 46H76V66Q76 90 52 90Q28 90 28 66Z', m),
];
export const boot = ({ m = 'leather', sole = 'dark' } = {}) => [
  P('M34 10H60V56L82 64Q90 70 88 80H34Z', m),
  P(rrect(32, 78, 58, 10, 3), sole),
  P(rrect(32, 10, 30, 10, 3), 'gold'),
];
export const footprint = ({ m = 'dark' } = {}) => [
  E(50, 60, 14, 20, m), C(38, 32, 5, m), C(48, 28, 5, m), C(58, 30, 5, m), C(66, 36, 4.5, m),
];
export const pawprint = ({ m = 'bear' } = {}) => [
  P('M50 50Q72 52 74 72Q74 88 50 86Q26 88 26 72Q28 52 50 50Z', m),
  E(26, 44, 8, 10, m, -20), E(40, 30, 8, 11, m, -8), E(60, 30, 8, 11, m, 8), E(74, 44, 8, 10, m, 20),
];
export const hoofprint = ({ m = 'dark' } = {}) => [P('M30 80Q20 50 34 24Q44 14 48 22V80Z', m), P('M70 80Q80 50 66 24Q56 14 52 22V80Z', m)];
export const skull = ({ m = 'bone', eye = 'hole' } = {}) => [
  P('M50 14C28 14 20 30 22 46C23 56 30 60 32 63V72H68V63C70 60 77 56 78 46C80 30 72 14 50 14Z', m),
  P('M34 70H66V80Q50 88 34 80Z', m),
  E(39, 46, 8, 9, eye), E(61, 46, 8, 9, eye),
  P('M50 56L45 64H55Z', eye),
  S('M42 72V82M50 72V84M58 72V82', 'dark', 2, { noline: true }),
];
export const bone = ({ m = 'bone' } = {}) => [
  P(rrect(26, 44, 48, 12, 4), m),
  C(24, 42, 8, m), C(24, 58, 8, m), C(76, 42, 8, m), C(76, 58, 8, m),
];
export const ribcage = ({ m = 'bone' } = {}) => [
  P(rrect(46, 14, 8, 72, 3), m),
  S('M50 26Q24 24 22 44M50 26Q76 24 78 44M50 42Q22 42 24 62M50 42Q78 42 76 62M50 58Q28 60 30 76M50 58Q72 60 70 76', m, 6),
];
export const skeletalHand = ({ m = 'bone' } = {}) => [
  P('M30 92V62Q30 50 50 50Q70 50 70 62V92Z', m),
  S('M36 54V22M47 52V12M58 52V16M67 58L80 34', m, 7),
  C(36, 20, 4.5, m), C(47, 10, 4.5, m), C(58, 14, 4.5, m), C(81, 32, 4.5, m),
];
export const wolfHead = ({ m = 'wolf', eye = 'yellow' } = {}) => [
  P('M50 88L34 68L22 60L20 26L36 40L50 34L64 40L80 26L78 60L66 68Z', m),
  P('M20 26L16 6L40 36Z', m), P('M80 26L84 6L60 36Z', m),
  P('M40 60L50 88L60 60Q50 54 40 60Z', 'bone'),
  E(38, 50, 5, 3, eye, 20), E(62, 50, 5, 3, eye, -20),
  E(50, 80, 5, 4, 'dark'),
];
export const wolfHowl = ({ m = 'wolf' } = {}) => [
  P('M14 92L22 66Q22 52 34 46L46 22L52 8L60 20L72 8L76 26Q78 34 72 40L64 46Q60 56 66 70L70 92Z', m),
  P('M72 8L84 14L76 26Z', m),
  C(62, 28, 3, 'dark'),
];
export const bearHead = ({ m = 'bear', snout = 'leather' } = {}) => [
  C(26, 28, 11, m), C(74, 28, 11, m),
  C(50, 54, 30, m),
  E(50, 68, 14, 11, snout),
  E(50, 62, 6, 4, 'dark'),
  C(38, 48, 4, 'dark'), C(62, 48, 4, 'dark'),
];
export const catHead = ({ m = 'cat' } = {}) => [
  P('M22 48L22 14L46 34Z', m), P('M78 48L78 14L54 34Z', m),
  E(50, 58, 30, 26, m),
  E(38, 52, 6, 7, 'green'), E(62, 52, 6, 7, 'green'),
  E(38, 52, 2, 6, 'dark'), E(62, 52, 2, 6, 'dark'),
  P('M44 64H56L50 70Z', 'pink'),
];
export const bullHead = ({ m = 'leather' } = {}) => [
  P('M26 34Q4 34 6 12Q16 24 32 24Z', 'bone'), P('M74 34Q96 34 94 12Q84 24 68 24Z', 'bone'),
  P('M24 30Q50 16 76 30L70 66Q66 88 50 88Q34 88 30 66Z', m),
  E(50, 76, 14, 9, 'skin'),
  C(44, 76, 2.5, 'dark'), C(56, 76, 2.5, 'dark'),
  E(38, 46, 4, 3, 'redflat'), E(62, 46, 4, 3, 'redflat'),
];
export const dragonHead = ({ m = 'dragon' } = {}) => [
  P('M12 30L32 20L54 22L60 10L66 26L84 36L90 52L70 52L58 60L40 62L22 56L14 44Z', m),
  P('M58 60L74 72L56 76L40 62Z', m),
  E(58, 34, 5, 3, 'yellow', 10),
  S('M84 50L72 50', 'dark', 2, { noline: true }),
];
export const imp = ({ m = 'red' } = {}) => [
  P('M28 34Q20 16 26 6Q32 20 40 26Z', 'dark'), P('M72 34Q80 16 74 6Q68 20 60 26Z', 'dark'),
  P('M14 46L30 40L34 50Z', m), P('M86 46L70 40L66 50Z', m),
  C(50, 52, 28, m),
  E(40, 46, 6, 4, 'yellow', 15), E(60, 46, 6, 4, 'yellow', -15),
  P('M34 62Q50 76 66 62Q50 68 34 62Z', 'dark'),
  P('M40 64L44 70L46 65ZM60 64L56 70L54 65Z', 'white'),
];
export const hood = ({ m = 'shadow', eye = 'violet' } = {}) => [
  P('M50 10Q76 12 78 44L86 92H14L22 44Q24 12 50 10Z', m),
  P('M50 26Q64 28 64 48Q64 62 50 64Q36 62 36 48Q36 28 50 26Z', 'void'),
  E(44, 46, 3.5, 2.5, eye), E(56, 46, 3.5, 2.5, eye),
];
export const ghostFace = ({ m = 'smoke' } = {}) => [
  P('M50 8Q80 8 80 42V88L70 80L60 90L50 80L40 90L30 80L20 88V42Q20 8 50 8Z', m),
  E(39, 40, 7, 10, 'dark'), E(61, 40, 7, 10, 'dark'),
  E(50, 64, 8, 11, 'dark'),
];
export const eye = ({ iris = 'gold', white = 'white' } = {}) => [
  P('M10 50Q50 14 90 50Q50 86 10 50Z', white),
  C(50, 50, 16, iris), C(50, 50, 7, 'dark'), C(45, 45, 3.5, 'white'),
];
export const bird = ({ m = 'cloud' } = {}) => [
  P('M50 52Q30 22 6 24Q22 40 30 52Q40 60 50 58Z', m),
  P('M50 52Q70 22 94 24Q78 40 70 52Q60 60 50 58Z', m),
  P('M40 54Q50 42 60 54Q62 72 50 84Q38 72 40 54Z', m),
  C(50, 44, 7, m),
];
export const wing = ({ m = 'holy' } = {}) => [
  P('M20 80Q14 40 40 18Q70 4 90 12Q80 20 82 26Q70 26 70 32Q78 36 76 42Q64 42 62 48Q68 54 64 58Q50 56 46 64Q48 72 40 80Z', m),
];
export const heart = ({ m = 'blood' } = {}) => [
  P('M50 86C20 64 12 44 20 30C28 16 46 18 50 34C54 18 72 16 80 30C88 44 80 64 50 86Z', m),
];
export const drop = ({ m = 'blood' } = {}) => [P('M50 8C60 30 78 46 78 62C78 80 66 90 50 90C34 90 22 80 22 62C22 46 40 30 50 8Z', m)];
export const mask = ({ m = 'bone' } = {}) => [
  P('M50 12Q84 12 84 44Q84 80 50 90Q16 80 16 44Q16 12 50 12Z', m),
  P('M24 40Q36 32 46 42Q36 52 24 40Z', 'dark'), P('M76 40Q64 32 54 42Q64 52 76 40Z', 'dark'),
  P('M38 70Q50 62 62 70Q50 74 38 70Z', 'dark'),
];
export const jaws = ({ m = 'leather' } = {}) => [
  P('M8 40Q50 0 92 40L80 46Q50 26 20 46Z', m),
  P('M8 60Q50 100 92 60L80 54Q50 74 20 54Z', m),
  P('M24 44L30 58L36 42ZM44 36L50 54L56 36ZM64 42L70 58L76 44Z', 'bone'),
  P('M24 56L30 44L36 58ZM44 64L50 48L56 64ZM64 58L70 44L76 56Z', 'bone'),
];

// ---------------------------------------------------------------- elements and nature
export const flame = ({ m = 'fire', core = 'core' } = {}) => [
  P('M50 6C58 24 78 34 76 60C74 80 62 92 50 92C36 92 24 80 24 62C24 48 32 40 36 32C38 44 42 50 47 51C45 36 43 22 50 6Z', m),
  P('M50 46C57 56 63 62 61 73C59 83 55 86 50 86C44 86 39 82 39 73C39 65 46 58 50 46Z', core),
];
export const fireball = ({ m = 'fire', core = 'core' } = {}) => [
  P('M44 34C30 46 20 64 10 90C32 76 50 66 72 58Z', m),
  P('M36 52C28 60 22 70 18 80C30 72 40 66 52 62Z', core),
  C(62, 40, 22, m), C(60, 40, 11, core),
];
export const snowflake = ({ m = 'ice' } = {}) => {
  const out = [];
  for (let i = 0; i < 6; i++) {
    out.push(at([S('M50 50V14M50 26L40 18M50 26L60 18M50 38L42 32M50 38L58 32', m, 5.5)], { r: i * 60 }));
  }
  out.push(P(star(50, 50, 6, 11, 7, -90), m));
  return out;
};
export const shard = ({ m = 'ice' } = {}) => [P('M50 5L67 30L61 93H39L33 30Z', m), S('M50 10V88', 'white', 2, { noline: true })];
export const bolt = ({ m = 'bolt' } = {}) => [P('M58 4L26 54H46L36 96L76 40H55L68 4Z', m)];
export const cloud = ({ m = 'cloud' } = {}) => [P('M22 70Q8 70 8 58Q8 44 24 44Q26 28 44 26Q60 24 66 38Q84 34 88 52Q92 70 76 70Z', m)];
export const tornado = ({ m = 'cloud' } = {}) => [
  P('M12 16Q50 4 88 16Q86 28 74 30Q72 40 62 44Q64 54 56 60Q58 72 50 92Q42 76 44 62Q34 56 38 46Q26 42 26 30Q14 28 12 16Z', m),
  S('M24 26Q50 34 76 24M34 42Q50 48 64 40M42 56Q50 60 56 56', 'white', 2.5, { noline: true }),
];
export const wave = ({ m = 'frostblue', foam = 'white' } = {}) => [
  P('M6 84C10 52 36 22 64 22C84 22 94 40 86 56C80 44 68 42 60 50C54 58 62 68 74 66C62 82 38 86 6 84Z', m),
  S('M64 30Q80 30 84 44', foam, 3, { noline: true }),
];
export const leaf = ({ m = 'leaf' } = {}) => [P('M18 84Q16 30 84 16Q80 78 18 84Z', m), S('M22 80Q48 54 76 24', 'dark', 2, { noline: true })];
export const thornBurst = ({ m = 'leaf', spike = 'bone' } = {}) => [
  P(star(50, 50, 9, 44, 20, -90), spike),
  C(50, 50, 22, m),
  S('M36 44Q50 34 64 46M38 58Q50 66 62 56', 'dark', 2.5, { noline: true }),
];
export const flower = ({ petal = 'pink', mid = 'gold' } = {}) => {
  const out = [];
  for (let i = 0; i < 5; i++) out.push(at([E(50, 26, 13, 20, petal)], { r: i * 72 }));
  out.push(C(50, 50, 13, mid));
  return out;
};
export const roots = ({ m = 'wood' } = {}) => [
  P(crescent(20, 90, 34, 16, 14, 7), m),
  P(crescent(46, 92, 54, 8, -10, 8), m),
  P(crescent(80, 90, 68, 18, -14, 7), m),
  E(50, 88, 40, 7, 'leather'),
];
export const rock = ({ m = 'stone' } = {}) => [
  P('M16 70L24 38L46 22L72 28L86 56L76 80L34 84Z', m),
  S('M46 22L50 46L86 56M50 46L34 84', 'dark', 2, { noline: true }),
];
export const mountain = ({ m = 'stone', top = 'lava' } = {}) => [
  P('M6 90L38 36H62L94 90Z', m),
  P('M38 36Q50 44 62 36L56 50L52 64L47 52L42 48Z', top),
];
export const sun = ({ m = 'holy', rays = 'gold' } = {}) => [P(star(50, 50, 12, 44, 28), rays), C(50, 50, 24, m)];
export const star5 = ({ m = 'gold' } = {}) => [P(star(50, 52, 5, 40, 17), m)];
export const sparkle = ({ m = 'white', r = 40 } = {}) => [P(star(50, 50, 4, r, r * 0.25, -90), m)];
export const moon = ({ m = 'star' } = {}) => [P('M62 10A40 40 0 1 0 62 90A32 32 0 1 1 62 10Z', m)];
export const comet = ({ m = 'star', tail = 'star' } = {}) => [
  P('M50 40L8 80L22 58L4 62L44 30Z', tail, { op: 1 }),
  C(62, 34, 18, m), P(star(62, 34, 4, 12, 3, -45), 'white', { noline: true }),
];
export const orb = ({ m = 'arcane' } = {}) => [C(50, 50, 26, m), E(42, 41, 8, 5, 'white', -30)];
export const runeRing = ({ m = 'arcane', glyph = 'violet' } = {}) => [
  P(ring(50, 50, 40, 31), m, { rule: 'evenodd' }),
  P(star(50, 50, 3, 24, 12, -90), glyph),
  S(arc(50, 50, 35.5, -100, -80) + arc(50, 50, 35.5, 20, 40) + arc(50, 50, 35.5, 140, 160), 'white', 3, { noline: true }),
];
export const eclipse = ({ m = 'void', corona = 'violet' } = {}) => [P(star(50, 50, 16, 44, 32), corona), C(50, 50, 30, m)];
export const spiralGlyph = ({ m = 'violet' } = {}) => [S('M50 50Q58 46 56 38Q50 28 40 34Q28 44 36 58Q46 72 62 66Q78 56 74 38Q66 18 44 18', m, 6)];
export const cross = ({ m = 'holy' } = {}) => [P('M40 12H60V40H88V60H60V88H40V60H12V40H40Z', m)];
export const plusSmall = ({ m = 'nature', x = 76, y = 24, s = 0.38 } = {}) => at(cross({ m }), { x, y, s });
export const note = ({ m = 'sound' } = {}) => [
  E(34, 72, 11, 8, m, -20), E(70, 64, 11, 8, m, -20),
  P(rrect(40, 22, 6, 50, 2), m), P(rrect(76, 14, 6, 50, 2), m),
  P('M40 20L82 12V24L40 32Z', m),
];
export const crack = ({ m = 'lava' } = {}) => [P('M8 54L28 50L36 60L50 48L62 58L76 46L92 52L76 52L62 64L50 54L36 66L28 56Z', m)];
export const ground = ({ m = 'stone', y = 80, rx = 40, ry = 11 } = {}) => [E(50, y, rx, ry, m)];
export const pillar = ({ m = 'holy' } = {}) => [P('M36 92V8H64V92Z', m), S('M44 14V86', 'white', 4, { noline: true })];

// ---------------------------------------------------------------- effects (put these behind or around a motif)
export const burst = ({ m = 'fire', n = 12, ro = 46, ri = 30, x = 50, y = 50 } = {}) => [P(star(x, y, n, ro, ri), m)];
export const ringFx = ({ m = 'ice', r1 = 44, r2 = 35 } = {}) => [P(ring(50, 50, r1, r2), m, { rule: 'evenodd' })];
export const speed = ({ m = 'white', x = 0 } = {}) => [S(`M${6 + x} 34H${28 + x}M${2 + x} 50H${30 + x}M${6 + x} 66H${28 + x}`, m, 5)];
export const swoosh = ({ m = 'white', bow = 30, w = 9 } = {}) => [P(crescent(14, 82, 86, 18, bow, w), m)];
export const spin = ({ m = 'white', r = 40 } = {}) => [
  S(arc(50, 50, r, 200, 320), m, 6), P(head(50 + r * Math.cos(330 * Math.PI / 180), 50 + r * Math.sin(330 * Math.PI / 180), 60, 9), m),
  S(arc(50, 50, r, 20, 140), m, 6), P(head(50 + r * Math.cos(150 * Math.PI / 180), 50 + r * Math.sin(150 * Math.PI / 180), 240, 9), m),
];
export const arcUp = ({ m = 'white' } = {}) => [S('M14 86Q24 14 74 24', m, 6), P(head(76, 25, 10, 10), m)];
export const chevrons = ({ m = 'white' } = {}) => [S('M30 40L50 22L70 40M30 60L50 42L70 60', m, 7)];
export const downArrow = ({ m = 'white' } = {}) => [S('M50 8V40', m, 7), P(head(50, 46, 90, 11), m)];
export const soundArcs = ({ m = 'sound', x = 0 } = {}) => [S(arc(30 + x, 50, 22, -45, 45) + arc(30 + x, 50, 36, -45, 45) + arc(30 + x, 50, 50, -40, 40), m, 5.5)];
export const impact = ({ m = 'white', x = 50, y = 50, r = 16 } = {}) => [P(star(x, y, 8, r, r * 0.45), m)];
export const dust = ({ m = 'smoke' } = {}) => [C(20, 80, 10, m), C(34, 86, 8, m), C(10, 66, 7, m)];
export const cloudPuffs = ({ m = 'smoke' } = {}) => [P('M14 74Q4 66 12 54Q10 38 28 36Q34 20 52 24Q68 16 78 32Q94 36 90 54Q98 70 82 76Q72 88 50 82Q28 90 14 74Z', m)];
export const drops = ({ m = 'poison', pts = [[30, 70], [70, 72], [50, 86]], s = 0.22 } = {}) => pts.map(([x, y]) => at(drop({ m }), { x, y, s }));
export const sparks = ({ m = 'white', pts = [[20, 22], [82, 30], [78, 80]], s = 0.28 } = {}) => pts.map(([x, y]) => at(sparkle({ m }), { x, y, s }));
