// Wooded Island and the approaches, Official Views plates 43 and 57.
// The uneven, overlapping crowns are visible. Species and spread at each
// stem are estimates. Reuse three existing habits in the three slots the
// fair previously spent on variants of the mature parkway elm.
import { streetHabit1871 } from './street-trees-1871.js';

// Full summer leaf reads dark against the white halls in every plate; the shade here is an estimate.
const deep = (c) => [16, 8, 0].reduce((sum, k) => sum | Math.round(((c >> k) & 255) * .74) << k, 0);
export const deeper = (spec) => spec && ({ ...spec, ...(Number.isFinite(spec.dark) ? { dark: deep(spec.dark) } : {}), ...(Number.isFinite(spec.light) ? { light: deep(spec.light) } : {}),
  ...(spec.mottle ? { mottle: { ...spec.mottle, dark: deep(spec.mottle.dark), light: deep(spec.mottle.light) } } : {}) });

export function fairCrowns1893(elm, young, cottonwood, mode) {
  // The context layer scales by h / 20. Normalize each form to that same
  // reference, preserving the recorded heights and terrain contact. Use
  // the long bark grain and summer leaf mottling from the 1871 plantings.
  // The plates show closed round heads (43, 49, 55 and 57). The phone keeps its lighter crowns.
  const closed = elm?.crownCap > 0 ? { crownCap:elm.crownCap, crownFill:84 } : {};
  const planted = (spec, dbh) => ({
    ...deeper(streetHabit1871(spec, mode)), ...closed, h:[20,20], dbh,
    minRad:{mid:.045, far:.105, distant:.16},
  });
  const rounded = planted(young, [.22,.28]);
  // A few young trees in plates 49 and 105 are thin enough to see the buildings through.
  const { crownCap, crownFill, ...open } = rounded, airy = crownCap ? { ...open, arch:'fair_young_open' } : rounded;
  // Keep the fork under the cottonwood leaves even at maximum distance.
  const upright = { ...planted(cottonwood, [.28,.41]), common:'cottonwood',
    minRad:{mid:.045, far:.085, distant:.085} };
  const vase = { ...deeper(streetHabit1871(elm,mode)), ...closed, h:[20,20], dbh:[.33,.46],
    speciesId:'context_deciduous', common:'Generic deciduous tree' };
  // Plate 55 frames the hall with one old tree: a stout leaning bole, forked low into open limbs.
  const old = crownCap ? { ...vase, dbh:[.5,.56], lean:.1 } : vase;
  return ({e,n,h,crownW,airy:thin,old:aged}) => {
    if (thin) return {spec:airy, crownW};
    if (aged) return {spec:old, crownW};
    // Mix habits even among stems in a single height band. No streaming
    // order, season or detail change can move a crown to another tree.
    const choice = Math.sin(1.43*e + 2.97*n);
    const spread = Math.cos(3.17*e - 1.73*n);
    const spec = h + 1.65*choice < 6.85 ? rounded : choice > .51 ? upright : vase;
    // Stay inside the planting's original width at every sightline.
    const scale = spec===upright ? .75 : spec===rounded ? .88 : .95;
    return {spec, crownW:crownW*(scale + .05*spread)};
  };
}
