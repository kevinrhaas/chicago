// SPDX-License-Identifier: GPL-3.0-or-later
// T-4390: the tractor's hitch (m ahead of the coach's middle), and the driver's wheel in the coach's
// frame (x ahead, y to the left, z up from the road): its hub, its rim's radius, the way its column
// runs from him, where his hands are on the rim (degrees round it from its left side, up over the
// top) and his seat (his hips' place, and the cushion's top).
export const BUS_HITCH=4.18;
export const BUS_WHEEL=Object.freeze({hub:[5.485,.405,1.567],r:.186,axis:[.692,0,-.722],hands:[42,138],seat:[5.0,.405,1.09]});
/** A point of the rim, `a` radians round from its left side. */
export function busRim(a,r=BUS_WHEEL.r) {
  const [x,y,z]=BUS_WHEEL.hub,[u,,v]=BUS_WHEEL.axis;
  return [x-v*r*Math.sin(a),y+r*Math.cos(a),z+u*r*Math.sin(a)];
}
/** How far the wheel is turned (radians, to the right positive) for the tractor's `turn` at the hitch (to the left). */
export const busSteer=(turn)=>-6*turn;
