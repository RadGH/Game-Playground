// How numbers grow with level. Everything else is a share of these ("a level's normal").
export const MAXLEVEL = 100;
const g = (l, a, b) => (1 + a * (l - 1)) * b ** (l - 1);
export const powerOf = l => 10 * g(l, .12, 1.03), lifeOf = l => 9 * g(l, .1, 1.022), armorOf = l => 8 * g(l, .11, 1.028), regenOf = l => .9 * g(l, .1, 1.022);
export const heroLife = l => g(l, .09, 1.02), foeLife = l => 34 * g(l, .24, 1.055), foeDmg = l => 8.5 * g(l, .24, 1.024), foeXp = l => 10 * (1 + .25 * (l - 1)), needXp = l => Math.round(foeXp(l) * (40 + 14 * l)), goldOf = l => 4 * (1 + .18 * (l - 1));
export const armorCut = (a, l) => a / (a + armorOf(l) * 9);   // share of a blow that armour takes away
