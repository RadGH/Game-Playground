// Chibi 2.6 motion catalog. Existing authored clips are registered by the original optional
// modules and generated against the 2.6 rig. These two seated poses use the rig's metric hip height.
import { registerClips, MOTION_KIT, CHIBI2_ANIMS, CHIBI2_ALL_ANIMS, CHIBI2_COMBAT_ANIMS,
  CHIBI2_RIDE_ANIMS, CHIBI2_MOUNT_ANIMS, CHIBI2_WORK_ANIMS, CHIBI2_MELEE_ANIMS,
  CHIBI2_EMOTE_ANIMS, CHIBI2_MUSIC_ANIMS } from './chibi2-motion.js';
import { CHIBI25_MOVE_ANIMS } from './chibi25-motion.js';
import { CHIBI2_DUAL_ANIMS, CHIBI2_ANGLE_ANIMS, CHIBI2_REVIVE_ANIMS } from './chibi2-motion-dual.js';
import { CHIBI2_REST_ANIMS } from './chibi2-motion-rest.js';
import { CHIBI2_PROF_ANIMS } from './chibi2-motion-prof.js';

const seatPose = (drive = false) => (p, u, cycle, ctx, out) => {
  const wave = MOTION_KIT.ss(u, 0.15, 0.85);
  p.root[0] = drive ? 0.04 : 0;
  p.head[0] = drive ? -0.04 + wave * 0.018 : 0.02;
  p.chest[0] = drive ? 0.06 : 0.02;
  // Keep the thighs level and the shins close to vertical: the hip pivot is on the 0.45 m seat
  // plane, so this puts the sole just above the floor instead of dropping the legs through it.
  p.legL[0] = p.legR[0] = -1.57;
  p.kneeL[0] = p.kneeR[0] = 1.57;
  p.footL[0] = p.footR[0] = 0;
  p.armL[0] = p.armR[0] = drive ? -0.78 : -0.42;
  p.armL[2] = drive ? 0.26 : -0.06; p.armR[2] = drive ? -0.26 : 0.06;
  p.elbowL[0] = p.elbowR[0] = drive ? -0.74 : -0.38;
  p.handL[0] = p.handR[0] = drive ? 0.08 : 0;
  // Move the hips to a 0.45 m seat plane, using the same measured rig landmark the vehicle gallery reads.
  out.rootY = 0.45 - ctx.rig.byName.hips.position.y;
  out.bob = drive ? Math.sin(cycle * Math.PI * 2) * 0.003 : 0;
  return {};
};

registerClips({
  seated: { pose: seatPose(false), seconds: 1, handsFree: true },
  drive: { pose: seatPose(true), seconds: 1.2 },
});

export const CHIBI26_ANIMS = [...new Set([...CHIBI2_ANIMS, 'seated', 'drive'])];
export const CHIBI26_ALL_ANIMS = [...new Set([
  ...CHIBI2_ALL_ANIMS, ...CHIBI2_COMBAT_ANIMS, ...CHIBI2_RIDE_ANIMS, ...CHIBI2_MOUNT_ANIMS,
  ...CHIBI2_WORK_ANIMS, ...CHIBI2_MELEE_ANIMS, ...CHIBI2_EMOTE_ANIMS, ...CHIBI2_MUSIC_ANIMS,
  ...CHIBI25_MOVE_ANIMS, ...CHIBI2_DUAL_ANIMS, ...CHIBI2_ANGLE_ANIMS, ...CHIBI2_REVIVE_ANIMS,
  ...CHIBI2_REST_ANIMS, ...CHIBI2_PROF_ANIMS, 'seated', 'drive',
])];
