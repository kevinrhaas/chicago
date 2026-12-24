# Four sections through the Great Fire, 8–11 October 1871

T-4487 keeps the October 8 city as the base. All times below use the Chicago
clock of the accounts. The [fire record](../../data/fire/1871.json) links
the 42 controls to their sources. The [aftermath](../../data/fire/1871_after.json)
opens by default at 10:00 on Wednesday the 11th.

## Time and place

The first time in each row samples the street half an hour before the control,
the second ten minutes after it. The third sample is Wednesday morning.
The keyed building can begin heating before the street control. Its rise
time comes from the material model, so those extra minutes carry no
independent historical authority.

| Place | Control | Model heating begins | Before | During | Wednesday |
|---|---|---|---|---|---|
| O’Leary barn, DeKoven | Sunday 21:00 | 20:55 | 20:30, cold | 21:10, alight | Frame down, cottage spared |
| Parmelee stable, Jackson and Franklin | Sunday 23:30 | 23:27 | 23:00, cold | 23:40, alight | Roof lost, masonry remains |
| Court House | Monday 01:30 | 01:21 | 01:00, cold | 01:40, alight | Roof lost, masonry remains |
| Dr Foster’s, Fullerton | Monday 22:30 | 22:30, illustrative | 22:00, cold | 22:40, alight | Illustrative frame down |

* **DeKoven.** Andreas, volume 2, p. 719, gives 20:45 for the incipient blaze.
  The Board's witnesses had seen flames by about 21:20–25. The opening
  at 21:00 is a choice within that range. The first cold sample precedes
  the playable fire clock and uses the pre-fire condition.
* **South Branch.** The stable brackets the fire's arrival across the river
  in the South Division, at half past eleven according to Andreas p. 719.
  Sheahan and Upton also report a brand crossing at 00:20. These are
  separate observations. At the main stem, State Street bridge was already
  burning in spots by 01:30. No continuous path for an ember is established.
* **Court House.** The tower escape at 01:30 and the bell falling at 02:05
  are distinct observations (Andreas pp. 719, 724–25). The modeled roof
  timing cannot date the fall of the bell.
* **North edge.** Andreas p. 754 places the burning of Foster’s house at
  Fullerton at 22:30. The control locates the front. There is no keyed
  Foster model, so the frame response in the table is a material test.
  It establishes neither the building type nor a surviving footprint.

## People and smoke

Run `node tools/test_fire_sections_1871.mjs` from `chicago/4d`. The test
loads the real streets, indoor population, pre-fire heightfield, fire map,
crowd, refuge and smoke layers. The following are generated walks returned
within 110 m of each point, capped at 300. Each triple follows the three
samples above. These counts describe the generator before final visibility
and collision filtering. They are unsuitable for estimating actual attendance.

| Street sample | Full | Light |
|---|---|---|
| DeKoven | 0 / 256 / 147 | 0 / 127 / 77 |
| Jackson and Franklin | 300 / 300 / 168 | 199 / 166 / 95 |
| Court House | 300 / 222 / 204 | 271 / 114 / 109 |
| Fullerton | 126 / 16 / 76 | 77 / 10 / 38 |

All returned street paths had positive walking speed. No sightseer started
where the front had passed in the previous 20 minutes.
### Refuge paths and the fire at the Sands

The [refuge layer](../../renderers/web/js/fire-refuges.js) starts filling the
Sands before 04:00 Monday. Judge Lambert Tree, quoted in Andreas vol. 2,
p. 744, describes thousands on the vacant shore grounds between three
and four, later moving to the water's edge. The [record](../../data/fire/1871.json)
also cites Sheahan and Upton pp. 113–114 for the beach and Colbert and
Chamberlin pp. 265–266 for Lincoln Park. The model cannot follow a
particular person from a house to safety.

The old 10:00 sample missed an earlier conflict. At 03:30 the model's
20-minute fire band stretches over the open beach. It includes many
people on bare sand where nothing is visibly alight. To check physical
exposure, compare each person with the two actual corner positions of
a frame house's yard fires in
[city-fire.js](../../renderers/web/js/city-fire.js). Between 8 and 20 minutes
after ignition, each of these flame ribbons is at least 2.4 m wide at full
strength. **Four standing people on Full and one on Light fell within
1.2 m of a yard flame centre.** The closest was 0.31 m away. Both
tiers now return zero such contacts. These are generated positions
before view-dependent culling. The ribbon faces the camera, so contact
in plan does not measure how much of someone is obscured in one frame.

The plans below show the same yard corner on October 9 at 03:30. North
is up. Grey shapes are the generated buildings, dots are people,
and orange discs mark the 1.2 m comparison radius at fully burning frame
corners. The dashed ring follows the fire at local east 1443.57,
north 663.12, beside <code>context1871_core_0155_016_n_04</code>.
The nearest person there was 0.99 m from the centre. These are plan
views of the generator output, not browser screenshots.

| Detail | Before | After |
| --- | --- | --- |
| Full · desktop | ![Full before](fire-sections-1871/full-before.svg) | ![Full after](fire-sections-1871/full-after.svg) |
| Light · phone | ![Light before](fire-sections-1871/light-before.svg) | ![Light after](fire-sections-1871/light-after.svg) |

The outer corner of a frame house emits fire 1.3 m beyond its walls
with a maximum half-width of 1.9 m. A **3.7 m setback** allows another
0.5 m when checking a walk at intervals of at most one metre. The
refuge checks use the pre-fire terrain and the rotated footprints in
the emitted city, river fronts and added street walls before landmark
culling. They include both milling walks and direct routes to the shore.

The refuges were empty at 01:00 Monday. The 03:30, 07:00, 10:00 and
18:30 samples on both tiers had people on dry ground clear of the
building fires. At 10:00 no standing person was in the 20-minute fire
band either. Of 2,763 generated places at the Sands, 2,287 allowed a
direct move to the water. A person whose route crosses a yard stays in
their original place. The refuge layer withdraws in the aftermath.
These counts describe the model, not measured numbers of survivors.

### Smoke

All four hot samples generated smoke on both tiers. The shader wind
uniform and the column dimensions give a drift
northeast, along positive east and negative scene Z. The southwest gale
comes from the Times account in Andreas p. 727. The constant 225° and
12 m/s are a rendering approximation. Wednesday's zero front heat
still permits isolated smoking cellars and coal heaps.

## Shells and survivors

The burn state reaches full roof loss for both masonry examples by
Wednesday. In `city-fire.js`, `poseNamed` drops the roof pieces, suppresses
glazing on cold shells and passes the surviving walls to the shell cut.
High standing arches alone do not show a usable upper floor. The
[Library of Congress Court House stereograph](https://www.loc.gov/item/2004682750/)
shows a roofless wing with open tiers of arches, crests still standing
and low scattered heaps of stone and timber in front. It cannot establish
the condition of unseen fronts, exact heap heights or colours. Applying
the rubble sampler to the two footprint bounds produced 142 pieces at
Parmelee and 180 at the Court House, all outside the respective bounds.
These are generated positions. The comparison does not inspect every
rendered interior or measure the archaeological scatter.

All 16 named survivors retained their protected fate, and the centre of
each spared area remained unburnt. The O’Leary cottage and barn have
different fates. Andreas pp. 753–54 provides an engraving and description
of Lind Block standing at Randolph and Market. For [Bellinger’s cottage](houses-1871-4195/README.md),
see Andreas p. 759 and Colbert and Chamberlin p. 349. The December renders
record the model's behavior. [The post-fire study](after-fire-3863/README.md)
collects period evidence. The section comparison found no basis
for changing the shells.
