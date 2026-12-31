# The fair's edges: fence, gates and what stood outside (T-4408)

Walking the north side of the grounds, or along either side of the Midway, used to
mean open grass up to the park line: no fence, no gates, nothing across the street.
This note records what the 1893 model now draws at the edges, where each piece comes
from, and what is still left open on purpose. The generator is `tools/edges_1893.py`
(it writes `renderers/web/js/edges-1893-data.js`), the scene module is
`renderers/web/js/edges-1893.js`, and the gate step is `tools/test_edges_1893.mjs`.
The liberty is `L-1893-fair-edges` in [LIBERTIES.md](../../../LIBERTIES.md).

## The fence

The Report of the President says Jackson Park and the Midway were fenced in before the
opening and lists the fencing among the grounds' costs (Higinbotham, *Report of the
President*, p. 145). A photograph of 60th Street taken before the opening (University of
Chicago collection, reproduced by Patricia Morse, *Stony Island Avenue, part II*) shows
a close board fence about one and a half men high along the street, with the walk
outside it.

The model draws a 2.75 m board fence, posts every 2.4 m, set 5.85 m inside each street's
centre line (just behind the walk):

| Run | Line |
| --- | --- |
| North | straight along 56th Street at n −10401.3, from Stony Island to the lake shore drive |
| Stony Island, north and south | 5.85 m east of the avenue's line, 56th to 67th |
| Midway north | along 59th Street, Cottage Grove to Stony Island |
| Midway south | along 60th Street, Cottage Grove to Stony Island |
| Cottage Grove | the Midway's west end |
| South | along 67th Street at n −12623.75 |

It stops at water, at hall walls, at the Illinois Central fill, at the thirteen gates, at
the Terminal yard's tracks on 67th Street (a yard gate, e 4352–4456) and at the
Woodlawn Avenue viaduct ramps and two west subway approaches. The viaduct carried
a public street over the Midway. The fence now measures 7,315 m in 25 pieces.
The gate step walks every metre of every
run and fails if a metre is neither fence, gate, opening, water, building, railway or
outside the drawn terrain.

## West subway approaches (T-4463)

The [Union News map](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg)
marks two entrances just west of the Illinois Central, beside Libbey Glass and
Venice / Murano Glass. See the area from pixel (2560, 1330) to (2690, 1655)
on the 5949 × 4338 sheet. The plan locates the approaches, without showing
the exact breaks through the boards. The [Newberry slide](https://commons.wikimedia.org/wiki/File:World%27s_Columbian_Exposition_lantern_slides,_Entrance_at_60th_Street_%28NBY_8739%29.jpg)
shows the separate 60th Street entrance at Stony Island, farther east.

The board fence previously cut across the two registered walks. The generator
now intersects each [approach line](../../../../data/traces/fairgrounds/1893/midway-walks.json)
with the street fence and uses the walk's 7 m width for the opening.

| From | Model east (m) | Model north (m) |
| --- | ---: | ---: |
| 59th Street | 3935.66 | −11009.21 |
| 60th Street | 3911.25 | −11188.61 |

Capped timber posts and short braced returns mark the ends of the existing
boards. Their form, paint, location and width are reconstructions. Admission
equipment here remains uncertain. The thirteen street gates and their Directory
counts stay unchanged. The approaches remain at the scene's existing grade.

The edge test walks from each street to the common promenade point and back in
Full and Light. It also checks that the boards a metre beyond both posts still
block passage.

## The entrances

The Official Directory (pp. 170–171) prints the entrance table: every gate with its
turnstiles, ticket booths, ticket windows and exit gates. The Report (Appendix D, p. 357)
names the same gates by street corner. Rand McNally's *Handbook* says the turnstiles were
worked by the ticket itself. Newberry lantern slide NBY 8739 shows the 60th Street
entrance: square booths in front of an open pavilion of turnstile lanes under a hipped
roof.

| Gate | Turnstiles / booths / windows / exits | Where it is drawn | Gravel path in |
| --- | --- | --- | --- |
| Cornell Avenue | 4 / 2 / 4 / 4 | 56th St at e 4233, 30 m west of Cornell, clear of the Intramural trestle's bents | — |
| 57th Street | 18 / 6 / 12 / 6 | Stony Island at the 57th Street court | — |
| 59th Street | 6 / 2 / 4 / 6 | Stony Island at 59th | — |
| 60th Street | 12 / 6 / 12 / 6 | Stony Island at the Midway auxiliary entrance walk | — |
| 62nd Street | 10 / 4 / 8 / 6 | Stony Island at 62nd | 2 m |
| 64th Street | 10 / 4 / 8 / 6 | Stony Island at 64th | 12 m |
| 65th Street (Woodlawn) | 2 / 1 / 2 / 2 | Stony Island at Jackson Park Terrace | 15.5 m |
| Southwest corner | 2 / 1 / 2 / 2 | the south end of Stony Island | — |
| Madison Ave., north side | 2 / 1 / 1 / 1 | 59th St near Madison | 30 m |
| Woodlawn Ave., north side | 2 / 1 / 1 / 1 | 59th St, slid east of the viaduct ramp | 80.5 m |
| Cottage Grove Avenue | 10 / 6 / 12 / 6 | the Midway's west end | — |
| Woodlawn Ave., south side | 1 / 1 / 1 / 1 | 60th St, slid east of the viaduct ramp | 75 m |
| Madison Ave., south side | 1 / 1 / 1 / 1 | 60th St near Madison | — |

Totals: 80 turnstiles, 36 booths, 68 windows, 48 exits, as the Directory prints them.

Each gate is a row of turnstile lanes (0.8 m) and exit gates (1.1 m) under a hipped
roof with a lantern, lettered ENTRANCE and EXIT. The booths stand in pairs on the
street side, either side of a clear way in, so a visitor can walk from the street
through a turnstile without turning. The four Midway avenue gates slide along the fence
to the nearest place where a straight path reaches the Midway's paving without crossing
a concession or water, and never beside the viaduct; where that path is longer than the
fence's setback, a gravel path is drawn in (the column above). The gate step walks each
lane from 2 m outside to 3 m inside and names whatever blocks it.

**Not drawn**, and why:

| Entrance in the table | Reason |
| --- | --- |
| Palmer Avenue | No street of that name meets the fence on the 1893 street plan; its place is not known. |
| Terminal Station | Its 96 turnstiles stood inside the Terminal Station building. |
| Elevated railroad | Its turnstiles stood on the Alley L station over the Transportation Annex. |
| Intramural | Its booths stood at the Intramural stations inside the grounds. |
| Casino pier | Its 100 turnstiles stood on the steamer pier. |
| Naval pier | Its gate stood on the north pier. |

**Disagreement.** Rand McNally names the Midway gates Monroe, Greenwood and Oglesby;
the Directory and the Report name them by Madison, Woodlawn and Cottage Grove. The model
follows the Directory and the Report.

## Outside the fence

The *Tribune* in the fair year described Stony Island Avenue lined with "fakirs'"
stands, lunch counters, cheap shows and billboards facing the gates (chicagology,
*Fair 100*, Stony Island concessions), and Morse's history of the avenue describes the
same strip of shanties and sideshows. Neither gives a plan, so the stands are built by
type and recorded as a liberty:

- Frontage stands face Stony Island, 61st, 62nd, 63rd and 64th Streets east of the
  avenue, Jackson Park Terrace, Woodlawn Terrace, and the outer sides of 59th and 60th.
- Back lots are filled on a 15 m grid, thickest within 60 m of Stony Island and near the
  gates, thinning out to nothing 200 m back.
- Kinds: candy, lunch, souvenir, peanut and counter stands, sideshows, billboards, tents,
  frame shops and shanties. 463 in the current build.
- None stand on a street (5.25 m from its line), the Illinois Central, the Raymond
  branch, a track (2.5 m), water, the Wild West grounds or a drawn building,
  or in the 5 m before a house's front.

Two named places are drawn from the Directory's list of outside attractions: the
Chattanooga battle panorama near 57th Street and the observation tower at 64th Street.

**Open ground that stays open.** The gate step lists every 5 m cell within 150 m outside
the fence that nothing accounts for, and fails on any patch over 2,500 m². Some open
ground is right and stays open, each with its source:

| Zone | Why it is open |
| --- | --- |
| West of Cottage Grove | Washington Park, "the largest of the city's breathing-spaces" (Rand McNally) |
| North of the Midway, west of the IC | vacant lots on the 1895 Sanborn (see [NORTH-LOTS.md](NORTH-LOTS.md), [HYDE-LOTS.md](HYDE-LOTS.md)) |
| South of the Midway, west of the IC | vacant lots on the 1895 Sanborn (see [SOUTH-LOTS.md](SOUTH-LOTS.md)) |
| The Wild West grounds | Buffalo Bill's arena and camp (Tribune) |

The 1895 Sanborn is two years after the fair, so these lots may have held stands in 1893
that were gone by 1895; that is the caveat. After the stands, 12,625 m² is left
unexplained in 37 patches, the largest 2,075 m².

## The lawn south of the Basin

The open lawn between the road from the Stock Pavilion and South Pond's west bank looked
empty in the model. Rand McNally places the Windmill exhibit there: "On the left of the
roadway, near the French Bakery and almost opposite the White Horse Inn, is the Windmill
exhibit (Q 22), on the west bank of South [Pond]." The Directory's index adds that it lay
south of Machinery Hall and that "numbers of windmills are to be seen in operation."

The model fills that triangle with 33 mills on a 13 × 12 m grid, at least 11 m apart:
wooden and steel towers of 8 to 15 m, wheels of 2 to 4 m, some with tanks, all turned
into a south-west wind and spinning. The exhibitors' list and a photograph would replace
the counts, kinds and spacing.

## Repeat the checks

```
python3 tools/edges_1893.py --check
node tools/test_edges_1893.mjs
```
