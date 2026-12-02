// Every style, in the order the page lists them. A style is a plain object:
//   { id, label, about, suits, cost: 'light' | 'medium' | 'heavy', quality (the kits' detail it wants),
//     knobs: [{ id, label, options: [[value, label]…], def }], patch(knobs) → material patch | null,
//     mood?(knobs) → sky/light changes, scale?, phoneScale?, exposure? (a style may call ctx.useOrtho(lh, lw) for a flat view),
//     enter?(ctx), leave?(ctx), frame(ctx) }
import plain from './plain.js';
import cel from './cel.js';
import ink from './ink.js';
import watercolour from './watercolour.js';
import lowpoly from './lowpoly.js';
import pixel from '../shared-style/pixel.js';
import ps1 from './ps1.js';
import storybook from './storybook.js';
import moonlit from './moonlit.js';

export const STYLES = [cel, ink, watercolour, lowpoly, pixel, ps1, storybook, moonlit, plain];
export const styleById = id => STYLES.find(s => s.id === id) || STYLES[0];
export const COST_WORDS = {
  light: 'Light — runs at full size everywhere.',
  medium: 'Medium — a few extra passes; phones draw it a little smaller.',
  heavy: 'Heavy — a painterly filter over every pixel; phones draw it at about half size.',
};
