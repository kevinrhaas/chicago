// T-4720. At grazing angles, unequal polygon offsets can reverse the
// height order of two surfaces only centimetres apart. Give intersecting
// pieces the same bias so their actual elevations decide the join.
import { WALK_DEPTH_OFFSET } from './fair-walks.js';

export function bias(factor, units = -1) {
  return { polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: units };
}

export const walkBias = bias(WALK_DEPTH_OFFSET.factor, WALK_DEPTH_OFFSET.units);
export const sidewalkBias = bias(-.45);
export const streetBias = bias(-1);
