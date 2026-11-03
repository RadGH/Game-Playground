import { renderSVG, normalizeAvatar } from '../../avatar-2d/js/render.js';
import { normalizeForChibi26 } from './chibi26-adapter.js';

// Vector portrait from the same normalized look consumed by the 3D builder.
export function svgPortrait(look, { width = 320, height = 400 } = {}) {
  return renderSVG(normalizeAvatar(normalizeForChibi26(look)), { width, height });
}
