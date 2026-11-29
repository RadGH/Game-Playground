// Height in fights: ONE rule for "does a hit at this height touch that frame" (owner report #117: a frame could hover
// far into the sky, and enemies still hurt it by attacking the ground under it). A frame's body runs from its feet
// (m.y) up BODY_H tiles; anything that hurts players asks reaches() with the height it happens at and how far up or
// down it can reach. Bullets fly toward the target's body height (enemies.js shootAt), so a frame in the air is hit
// by what is aimed at it and dodges what was aimed at where it stood.
export const BODY_H = 0.8;          // tiles from the feet to the top of the frame (the Mech Kit frames stand ~0.8 tall)
export const REACH = { melee: 0.45, pounce: 0.9, boss: 1.1, flame: 0.7, shot: 0.12 };

/** How far a point at height y is from the frame's body (0 = touching it). */
export function gapTo(m, y = 0) {
  const feet = m.y || 0;
  return y < feet ? feet - y : y > feet + BODY_H ? y - feet - BODY_H : 0;
}

/** Does something at height y, reaching `reach` tiles up/down, touch this frame? */
export const reaches = (m, y, reach) => gapTo(m, y) <= reach;

/** The height a hit from this enemy comes from: its body (flyers up in the air, everyone else at its feet). */
export const fromY = e => e.flying || e.y || 0;

/** The height an enemy aims at: the middle of the target's body. */
export const aimY = m => (m.y || 0) + BODY_H * 0.5;
