// Chimneylight — the small pixel icons on buttons and menu rows (one style: the game's own pixel art).
import { makeSprite, PAL } from '../render/sprites.js';

const ART = {
  play: ['.........', '..ww.....', '..wwww...', '..wwwwww.', '..wwwwwww', '..wwwwww.', '..wwww...', '..ww.....', '.........'],
  again: ['...wwww..', '..w....w.', '.w......w', '.w.......', '.w....www', '.w.....ww', '..w...w.w', '...www...', '.........'],
  map: ['....w....', '...www...', '..wwwww..', '.wwwwwww.', '.w.....w.', '.w.ww..w.', '.w.ww..w.', '.wwwwwww.', '.........'],
  settings: ['...w.w...', '.wwwwwww.', '.ww...ww.', 'ww.....ww', '.w.....w.', 'ww.....ww', '.ww...ww.', '.wwwwwww.', '...w.w...'],
  sound: ['....w....', '...ww..w.', 'wwwww...w', 'wwwww.w.w', 'wwwww.w.w', 'wwwww...w', '...ww..w.', '....w....', '.........'],
  quiet: ['....w....', '...ww....', 'wwwww.w.w', 'wwwww..w.', 'wwwww.w.w', 'wwwww....', '...ww....', '....w....', '.........'],
  news: ['....w....', '....w....', '...www...', 'wwwwwwwww', '.wwwwwww.', '..wwwww..', '..ww.ww..', '.ww...ww.', '.........'],
  credits: ['.........', '.ww...ww.', 'wwww.wwww', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.', '..wwwww..', '...www...', '....w....'],
  bug: ['.w.....w.', '..w...w..', '..wwwww..', 'w.wwwww.w', '.wwwwwww.', 'w.wwwww.w', '.wwwwwww.', 'w..www..w', '.........'],
  gauge: ['.........', '..wwwww..', '.w.....w.', 'w.....w.w', 'w....w..w', 'w...w...w', 'w.......w', '.wwwwwww.', '.........'],
  home: ['....w....', '...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', '.ww...ww.', '.ww...ww.', '.ww...ww.', '.........'],
  resume: ['.........', '..ww.....', '..wwww...', '..wwwwww.', '..wwwwwww', '..wwwwww.', '..wwww...', '..ww.....', '.........'],
  lock: ['...www...', '..w...w..', '..w...w..', '.wwwwwww.', '.wwwwwww.', '.www.www.', '.www.www.', '.wwwwwww.', '.........'],
  house: ['......ww.', '...w..ww.', '..wwwwww.', '.wwwwwww.', 'wwwwwwwww', '.w.....w.', '.w.ww..w.', '.w.ww..w.', '.wwwwwww.'],
  clock: ['..wwwww..', '.w.....w.', 'w...w...w', 'w...w...w', 'w...www.w', 'w.......w', 'w.......w', '.w.....w.', '..wwwww..'],
};
const urls = {};
export function iconUrl(name, colour = '#f4f7ff', scale = 2) {
  const key = `${name}|${colour}|${scale}`;
  if (urls[key]) return urls[key];
  const src = makeSprite(ART[name] || ART.play, PAL, colour), cv = document.createElement('canvas'); cv.width = src.width * scale; cv.height = src.height * scale;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(src, 0, 0, cv.width, cv.height);
  return (urls[key] = cv.toDataURL());
}
export const icon = (name, colour, size = 18) => `<img class="cl-ico" src="${iconUrl(name, colour)}" width="${size}" height="${size}" alt="">`;
