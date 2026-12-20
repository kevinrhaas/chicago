// SPDX-License-Identifier: GPL-3.0-or-later
// T-4462. The guide (p. 123) describes wrestling in tanks. The sequence,
// timing, handler and clothing are interpretations, not an announced timetable.
// The arena's own clock freezes with the animal under reduced motion.
export const PERIOD = 24;
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
const ramp = (t,a,b) => smooth((t-a)/(b-a));

// The fifth animal comes alongside, resists the hold in two short beats,
// lifts its head clear, settles, and swims back out. Local +x points toward
// the open end of the U. Values describe the hip, not the head.
export function heldPose(time) {
  const t = time % PERIOD;
  const near = ramp(t,0,6) - ramp(t,17,24);
  const grip = ramp(t,5,6.6) - ramp(t,16,17.4);
  const raise = ramp(t,7,9.8) - ramp(t,13,15.6);
  const struggle = (ramp(t,6.6,7.4)-ramp(t,8.4,9.5)) + (ramp(t,11,11.7)-ramp(t,12,13.4));
  const kick = struggle * Math.sin(t*5.4);
  return { x:15.94+.39*near+.034*kick, y:.274+.056*near+.042*raise+.013*kick,
    z:15.8+.035*kick, yaw:0, lift:.06+.14*near+.41*raise+.068*kick,
    gape:.24*(ramp(t,2,3.4)-ramp(t,3.4,4.9)),
    amp:.16-.10*grip+.38*struggle, grip, raise, struggle };
}
