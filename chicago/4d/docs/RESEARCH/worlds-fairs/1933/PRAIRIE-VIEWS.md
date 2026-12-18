# Prairie Avenue exterior review for 1 July 1933

The [1933 scene](../../../../data/scenes/1933.json) selects three houses outside the fair. I compared the existing Full street views with historical elevations and checked the selected web meshes and [placement records](../../../../data/sidecars/1933). The street views look west from east 1400 m at yaw 270°, pitch 10°. These are visual checks from the street. The photographs have different cameras and none establishes the complete setting on 1 July.

## Glessner House · 1800 S. Prairie · north −3227 m

**Rebuild the street face first.** The selected [pre-v4 shell](../../../../data/sidecars/1933/glessner_house.json) has 1,075 triangles and no textures. The [Taylor print 2135, circa 1887–89](https://artic.contentdm.oclc.org/digital/collection/mqc/id/28805) supports the four square basement grids and the 3–4–3 upper window groups around the entry. Keep these counts. The shell loses the rough granite courses, inset sash, carved capitals between lights, downspouts and tile relief. The flat oak rectangle and plain arch field omit the grille, straps and carving. The shell specifies 11 arch stones. The [measured entry study](../../glessner-entry-T-2853/README.md) resolves 15, with a half-foot stilt. Use its masonry controls and the period door evidence. The 1963 measured door differs. The detailed master’s photographic verdict cannot certify this shell.

## Osborn R. Keith House · 1808 S. Prairie · north −3250 m

**Restore the missing south neighbor and street connection.** The [February 1888 plate](../../../../data/sources/assets/inland_architect_1888_02_keith/a18-rba-ia-1888-keith-1808.jpg) and [Reed’s 1941–42 view](https://artic.contentdm.oclc.org/digital/collection/mqc/id/65672) support the projecting bow, paired loggia columns and high parapet. The curved stair cheeks, low stone rails and stair already exist. The model assumes twelve rises to a 2 m landing. Its bay stone reaches local grade and the stoop extends 5 cm below it. The cropped view gives no basis for lowering the house.

The model leaves open grass south of Keith. [Wheeler at 1812](../../../../data/structures/wheeler_house_1812_prairie.json) appears on the 1911 plan and beside Keith in the [mid-1950s photograph](../../../../data/sources/assets/inland_architect_1888_02_keith/a18-gh-1812-1808-1800-mid1950s.jpg). Check its period of use and façade changes before extending its modeled phase past 1911. The early tree and later parked cars remain undated for fair day.

## Shortall–Gregory House · 1638 S. Prairie · north −3071 m

**Keep the offset gate.** The [undated halftone](../../../../data/sources/assets/shortall_1638_photo_t2423/1638_prairie_front.jpg) [reproduced by Chicagology](../../../../data/sources/assets/shortall_1638_photo_t2423/README.md) places both piers south of the porch. The pointed pair above the bay, turret and pierced porch arch are present. The bare foundation and exposed stair differ from the shrubs and creeper in the print. Verify planting and adjoining lots before restoring that screening. The hedge conceals most of the reconstructed 1.2 m path behind the fence. The print cannot establish a driveway or the survival of the [1911 alley stable](../../../../data/structures/shortall_gregory_house_1638_prairie_coach_house.json) in 1933.

## Frontage gaps

The [Prairie street segments](../../../../data/context/1933.json) use a 10.5 m carriageway plus 1.9 m of [sidewalk](../../../../renderers/web/js/context.js) per side. Subtract 7.15 m from the perpendicular distance to the street centerline. The resulting gaps measure the model only. Check the sidewalk alignment and connect each approach before moving any building. The [reuse study](../../century_progress_1933_prairie_reuse.md) documents the date evidence and terrain datum.

| Model control | East (m) | North (m) | Gap to sidewalk (m) |
|---|---:|---:|---:|
| Glessner door center | 1387.69 | −3227.32 | 7.23 |
| Keith outer walk on stair axis | 1392.64 | −3244.36 | 2.45 |
| Shortall gate center at street line | 1390.14 | −3077.06 | 3.04 |
