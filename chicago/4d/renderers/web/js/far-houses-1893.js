// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * far-houses-1893.js — downtown in 1893 does not draw Prairie Avenue from LaSalle Street (T-4935).
 *
 * The four modelled Prairie Avenue houses share the downtown scene and stand about 2.4 km from
 * LaSalle and Adams. Whenever a street view turned south-east they were drawn whole behind the
 * office blocks: 1.96 M triangles on a phone that is meant to stay under 1.305 M. From the pavement
 * at 1.5 km a house is 5 to 8 pixels tall and the town stands in front of it, so it is left out.
 * From the air, where nothing is in the way, it is drawn as before.
 */
import * as THREE from 'three';

export const HIDE_BEYOND_M = 1500;
/** Eye height above the scene's zero at which the roofs of the blocks stop hiding the far houses. */
export const OVER_ROOFS_M = 16;

export function farHouses() {
  const home = new THREE.Group(), box = new THREE.Box3();
  home.name = 'prairie-houses-home';
  return {
    home,
    /** Call again when the houses are rebuilt for another detail level. */
    measure() { box.setFromObject(home); },
    update(eye) { home.visible = box.isEmpty() || eye.y > OVER_ROOFS_M || box.distanceToPoint(eye) < HIDE_BEYOND_M; return home.visible; },
  };
}
