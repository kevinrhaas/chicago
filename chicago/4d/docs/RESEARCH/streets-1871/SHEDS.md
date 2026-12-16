# Behind the houses in 1871

T-4388 refines eight existing lot models. The building locations and types
remain those reconstructed in L-1871-lots-3895 and L-1871-homes-4007.

## What can be seen

* [J. Mountford, DeKoven Street, 1871](../../../data/sources/loc_cph_3b04891_oleary_cottage.json).
  In the [right view of the stereograph](../../../data/sources/assets/landmarks_1871_t3689/loc_3b04891_oleary_cottage_right.jpg)
  the boards run horizontally across the near cottage and continue into
  its gable. The edge of the roof projects past the boards. A short,
  square chimney stands above the ridge. The photograph was made after
  the fire. It records surviving houses, and gives no view of the lost barn.
* [Alexander Hesler, Court House cupola looking northwest, 1858](../../../data/sources/chm_hesler_1858_ichi_05725_cupola_northwest.json).
  Look at the lower left of [the museum's first view](https://greatchicagofire.org/landmarks/lasalle-street-between-washington-and-randolph/).
  Behind the storefronts are lower lean-to roofs, narrow gables, small
  windows and a mixture of chimney and stovepipe heights. The small
  gabled front at the bottom has divided glazing. This photograph predates
  the July walk by thirteen years. It is a guide to forms in the city,
  with no implication that these particular buildings stood in 1871.

## What is inferred

The renderer carries these forms across the generic rear cottages, summer
kitchens, shanties and smaller yard buildings. It fits the walls to the
roof pitch, continues the siding up to the ridge and gives the low sheds
a continuous sloping side. The enclosed sheds keep upright boarding.
The window divisions, trim, door straps and latch, hay hatch, ramp,
braced woodshed, shape of the cut billets and all finishes are illustrative.
No individual lot is identified from the pictures. The named O’Leary
cottages retain their own models.

## Checking the work

Run `node tools/test_photo_sheds_1871.mjs`. For each detail setting it
probes the near meshes, their wall and roof junctions, openings, distant
stand-ins and removal by fire. With one instance of each of the eight
models the near total changes from 1,176 to 930 triangles. Individual
models range from 52 to 180 triangles. All use the existing item material.

For the rear cottage on `context1871_core_0052_017_n_r16`, start at
east 642.99, north −2208.03 and face 102.29°. For the cow shed on
`context1871_core_0070_003_s_07`, try east 502.10, north 1773.85,
facing 192.29°.
