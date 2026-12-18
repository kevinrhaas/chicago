# Six walks through the July fairs

T-4350 revisits three districts in each year. Use the [site register](FAIR-REFERENCE-REGISTER.md) to find historical views and the [comparison tool](PHOTO-CHECKS.md) to keep notes. Some archive records cover both seasons of the later fair. A feature shown in those views still needs independent evidence for July 1, 1933.

## 1893

| Walk | What to look for | Still uncertain |
| --- | --- | --- |
| [Court of Honor](1893/COURT-ELEVATIONS.md) | Compare the gridded light under the Administration arch, the small pediments at Agriculture, the hoods on Electricity and the inner vault at Manufactures. | Jackson’s view gives relative widths at Agriculture. Recess depth and door hardware remain estimates. |
| [Wooded Island](1893/ISLAND-VIEWS.md) | Follow the screens at the Ho-o-den, then look back at the spires of the Marine Café. Compare the Fisheries fanlights with the north entrance photograph. | The photographs do not establish when the temporary shade and lighting fittings were in place. |
| [Midway Plaisance](1893/PLAISANCE-VIEWS.md) | Look through the Ferris station lattice. Compare the Lapland gate with the arches and framed display of the International Dress and Costume exhibit. Check the long and short sides of the eastern booths. | The central counter and the hidden sides of the booths are inferred. |

## 1933

| Walk | What to look for | Still uncertain |
| --- | --- | --- |
| [Hall of Science](1933/HALL-OF-SCIENCE.md) | Walk from the northern fins to the court. The back of the Arcturus display faces the lagoon. The signals face the hall. | UIC 44 and 45 establish the two sides. The board’s July 1 program is unknown. |
| [Midway](1933/AMUSEMENT-VIEWS.md) | Follow the small lights from Flying Turns to Lindy Loop and the Duke Mills entrance. | The street view and the elevated photograph disagree on the sign height. The model follows the street view. |
| [Sky Ride and downtown](1933/SKYLINE-VIEWS.md) | Compare the numbered lifts on the two banks. Look up through the stays at the glazed observation levels. From the island look north toward the Mather and Carbide and Carbon towers. | The station photograph has no confirmed date or bank. The model omits lighting known only from the second season. |

## Repeat the checks

Run from the Chicago 4D source directory with Playwright and Chromium available. Serve the published site at port 8000. The script holds the scene still, checks field visibility with the building picker, then hides the relevant meshes for a second rendering. At least three of nine sample points must select the building and change color. Every check also tests dry footing and a stationary walker.

```sh
SMOKE_VIEWPORT=mobile FAIR_SHOTS=/tmp/fairs node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --districts
SMOKE_VIEWPORT=desktop FAIR_SHOTS=/tmp/fairs node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --districts
SMOKE_VIEWPORT=desktop FAIR_SHOTS=/tmp/fairs node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --districts --night hall_of_science_1933 flying_turns_entrance midway_funhouse lindy_loop_1933 sky_ride_1933
```

The [camera list](../../../tools/test_fair_entrance_views.cjs) uses local metres east and north, compass bearing and upward pitch in degrees. The first 19 views use the walker’s ordinary field of view. Two further views on the same ground use a 3° vertical field to check the Loop profiles from a distance. The night run uses 21:30 local solar time. These tests check visibility. Review the saved images against their sources before judging proportions or color.
