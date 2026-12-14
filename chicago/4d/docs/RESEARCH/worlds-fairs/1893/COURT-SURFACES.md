# Walking the Court of Honor in July 1893

For the view toward Administration, stand at E 4,832.4, N −12,087.5. Face 301° at 09:15. The bandstand lies just left of the dome and an urn stands in the foreground. To see the broad staircase from the front, walk around to E 4,796.63, N −12,092.25 and face 67°.

## Flags and pennants

The district roofs, Administration, the hotel, the wheel and the 95 freestanding flags and banners sample the same gust clock and wind bearing as the rest of Chicago. Change the direction in **Settings → Weather**. The free edge moves downwind while the hoist stays on the pole. Vertical banners stay attached to their crossbars. Setting the speed to zero drops the flags and stops the ripple. No new animation loop runs per flag.

The [building studies](ADMINISTRATION-BUILDING.md) and [Midway photographs](MIDWAY.md) give staff locations and silhouettes. Cloth size, color, markings and movement are reconstructions. Full detail shows 44 pale marks in the blue fields of the street and Libbey standards. Light simplifies distant fields and omits some roof decorations. Bare poles, painted motifs and sculpted drapery remain fixed.

## Bandstands and ground

Compare [plate 26 and the basin plan](GRAND-BASIN.md). The glazed lower panels, open fretwork, molded capitals, projecting cornice, dark treads and lantern with finial follow the Administration bandstand. The second stand repeats that design. Recess depths, fret pattern, stair count and lamp details are estimates.

The photographs show broad light walks with darker patches near the edges. They do not resolve a complete paving pattern. The model keeps the earlier eight-meter survey texture frame and staggered courses. Graded color, joint dirt, mottled aggregate, beveled edges and fine relief break up the repeat. Paths have a granular finish without the slab joints. The surface relief affects lighting only. No walk, shoreline or sightline moves.

## Court of Honor materials

John J. Flinn’s [Official Guide, pp. 37–38](https://archive.org/details/officialguidetow00flin/page/37/mode/2up) describes *staff* as a thin cast gypsum facing, colored with washes and hardened with cement near the foot of the wall. It could imitate cut stone and carved moldings. The model uses fine relief under an ivory wash, shallow joints toward the ground and shaded edges beneath projecting courses.

The *Official Views of the World’s Columbian Exposition* photographs guide the details.

* Administration, [plate 23](https://commons.wikimedia.org/wiki/File:Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_23.jpg), shows horizontal rustication, divided upper windows, dark basement lights in pale frames and benches with long horizontal slats. The shader follows the model’s sash grid, adds a narrow reveal to the basement glass and varies the polish of glass, wood and gilding.
* The Peristyle, [plate 13](https://commons.wikimedia.org/wiki/File:Peristyle_And_Quadriga_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_13.jpg), shows closely spaced vertical grooves on the shafts and deep shadows at their tops. The shader assumes 24 flutes around each shaft. The spacing and relief are estimates.
* The bandstand, [plate 26](https://commons.wikimedia.org/wiki/File:Band_Stand_At_Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_26.jpg), shows framed openings below the platform. The Terminal Station, [plate 36](https://commons.wikimedia.org/wiki/File:The_Terminal_Station_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_36.jpg), shows light walls against recessed dark openings. The view north from the station, [plate 38](https://commons.wikimedia.org/wiki/File:Looking_North_From_Terminal_Station_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_38.jpg), shows a small light-painted sales booth and striped awnings. The ground-level counters, grain direction, board widths, color and finish are reconstructions.

The monochrome photographs give tonal and construction cues. They do not fix exact colors or surface roughness. The glass reacts to viewing angle and lighting without reproducing nearby buildings in reflection. Small recesses and flutes shade the existing geometry and leave the skyline, collision, footpaths and pickable faces unchanged.

### Rendering checks

The 1893 context installs one shared, deterministic 256 × 256 data texture with mipmaps, about 341 KiB on the GPU. Full reads two scales of plaster. Light uses one when matte lighting is enabled. The selected furniture batches add a one-byte identifier per vertex. In the local 1893 snapshot this adds 55,005 bytes in Full and 42,858 in Light. No geometry or separate decal passes are added. Free-standing flags and foliage keep their own materials. Cloth on a building bypasses the surface shader.

Headless Chromium with software WebGL2 rendered the Administration Building, Peristyle, Terminal Station and a small test grouping of the fair’s furnishings. The comparison views use identical poses and a plain test floor. The test checked the combined wind and material hooks, Light’s matte lighting, a Full confidence overlay and release of the shared texture. It does not measure frame rate on physical phones.

## July planting at the Court of Honor

[The Court of Honor, plate 15](https://commons.wikimedia.org/wiki/File:The_Court_Of_Honor_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_15.jpg) shows dark upright plants at intervals along the pale basin railing. [Administration, plate 23](https://commons.wikimedia.org/wiki/File:Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_23.jpg) also shows a square wooden tub on the lawn. [Mines from the north, plate 34](https://commons.wikimedia.org/wiki/File:Mines_Building--From_The_North_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_34_(cropped).jpg) shows low, dense foliage along the lagoon.

[Flinn’s official guide, pp. 81–82](https://archive.org/details/officialguidetow00flin/page/81/mode/2up) records flowering geraniums in June, begonias and ornamental grasses in July and acres of flowers and clumps of shrubs on Wooded Island. Those passages describe the fair’s horticulture in general. The photographs do not establish any individual urn’s contents. The existing pale pedestals, their moldings and flutes, freestanding positions, trailing geraniums, bloom colors and planter hardware remain interpretive. The Court’s open lawns and all recorded planting centers are unchanged.

The July scene has 86 urns, 21 square tubs, 51 beds, four hedges and 154 shrubs. Near models use folded blades, scalloped leaves, stems, flower heads and separate petals. Overhanging foliage darkens lower leaves and rims through a height grid sampled when the model is built. The square tubs turn in 90° increments and the round vessels turn freely to vary repeated arrangements. The beds retain all seven recorded colors through a separate instanced petal layer. Both tiers load the distant shapes and close detail together. Moving switches each plant between the two, with no new geometry built on a Jaunt.

### Verification

The original fair district checks passed in both detail levels for both fairs using the 1893 plant and palm models. A separate comparison sampled every planting center plus seven viewpoints and a jump outside the fair. Every visible plant matched its prior center and scale. Square tub rotations preserved their outlines. Each petal batch matched the bed transforms and recorded tints. All positions, colors, normals and confidence data were finite.

| Camera east, north in meters | Full | Light |
| --- | ---: | ---: |
| Grand Basin spawn 4800, −11901.89 | 13,754 | 6,578 |
| Administration 4830, −12087.55 | 43,334 | 11,300 |
| Midway at Woodlawn 3363.46, −11109.76 | 0 | 0 |
| Garden beds 4573.88, −11561.69 | 124,806 | 38,283 |

Counts include all five kinds of ornamental plant and the separate petal layer in the active distance ranges, before frustum culling and shadow passes. The most densely planted sampled points reached 133,779 triangles in Full and 43,428 in Light. With the palm change, the initial mesh count increased by four. The two versions of each plant share one material with the original non-flag furnishings.

The 23 palms use bent fronds, paired leaflets and textured trunks. At a distance each palm switches to a simpler silhouette. The leaves and their precise orientation are reconstructions.

## Repeating the checks

Use the [handover commands](../HANDOVER.md). At the south stand check the urn and walk surface from the two positions above, then climb to the rail. For a closer look at the motion, fly to E 4,835.2, N −12,045.3 about 12 m above grade and face north. Compare a westerly wind with an easterly one and with calm. The mast and finial should stay fixed throughout.
