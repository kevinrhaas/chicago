# T-4193 — the 1871 institutions, seminaries, convents and churches

The owner's 1871 missing-places audit (2026-12-14) and its leftovers: the Home for the
Friendless, the seminaries and academies, the convents, the churches still missing and the
churches drawn as massing only. Liberty `L-1871-institutions-4193`.

    python3 docs/RESEARCH/institutions-1871-4193/build.py --probe   # where each lands, nothing written
    python3 docs/RESEARCH/institutions-1871-4193/build.py           # write the records

`institutions.py` holds the places and what the sources say; `build.py` writes the
landmark_1871 structures (T-3955's forms, `civic-schools-1871-3955/`) and merges the convents
and small churches into `data/landmarks/research.json`; `grace.py` is Grace Church, built to
Andreas's engraving.

## Built

| item | id | where (source) | form |
|---|---|---|---|
| I1 | `home_for_the_friendless_1871` | No. 911 Wabash Avenue (Edwards); set 40 m south of the plan's Twenty-third Street crossing, where the number falls | asylum, 3 storeys, reconstructed |
| I4 | `chicago_theological_seminary_1871` | Warren Avenue at Ashland Avenue (Edwards; Andreas vol. 2, p. 432) | Keyes Hall and the north wing, reconstructed |
| I4 | `baptist_theological_seminary_1871` | Rhodes Avenue by the University (Edwards; Andreas vol. 2, p. 438); west of the lattice street that stands for Rhodes | 4-storey school, reconstructed |
| I4 | `dearborn_seminary_1871` | Wabash Avenue and Twenty-second Street, the Follansbee house (Edwards' inset: moved there in September 1871) | a large house, reconstructed |
| I5 | `st_agatha_academy_1871` | Michigan Avenue between Twenty-fifth and Twenty-sixth (Edwards) | 3 storeys under a mansard, reconstructed |
| I5 | `chicago_academy_1871` | No. 11 Eighteenth Street (Edwards), by the numbering model | 2 storeys, reconstructed |
| I6 | `house_of_the_good_shepherd_1871` (research landmark) | east side of Sedgwick Street near Division (Edwards) | convent massing |
| I6 | `redemptorist_fathers_convent_1871` (research landmark) | No. 190 Church Street, beside St. Michael's (Edwards) | convent massing |
| I7 | `st_bridgets_bridgeport_1871` (research landmark) | Archer Avenue at Church Place (Edwards) | medium brick church |
| I7 | `all_saints_episcopal_1871` (research landmark) | Carpenter and Fourth Streets (Edwards; Andreas vol. 2, p. 413) | small frame church |
| I7 | `shields_mission_1871` (research landmark) | Twenty-sixth and Wentworth (Edwards) | small frame mission |
| I7 | `simpson_chapel_1871` (research landmark) | Bonfield Street near the Chicago & Alton crossing (Edwards) | small frame chapel |
| I8 | `grace_episcopal_church_1871` | east side of Wabash Avenue a short distance south of Fourteenth Street (Andreas vol. 2, p. 410; Edwards) | built to Andreas's engraving (p. 411); camera `data/reference_views/grace_episcopal_church_1871/`, match `matches` |

Grace Church's research massing (`grace_episcopal_1871`) is withdrawn from 1871 and stands for
1904 only.

## Noted only, and why

- **I3 the Reform School and the Catholic Asylum for Boys**: Edwards says only "Situated in
  Bridgeport"; Andreas vol. 2 places neither, vol. 3 names the Reform School only as a fund and a
  commission. No site.
- **I7 St. Stanislaus Kostka**: no address in Edwards; neither Andreas vol. 2 nor vol. 3 places
  the 1871 church. **Bethlehem** (Sangamon, north-west corner of Phillips): Phillips Street is not
  on the 1870 plan. **Swan Mission**: at the Rock Island car works, outside the scene.
  **Belden Avenue Mission**: a street, no place on it.
- **I8 SS. Peter and Paul, Sinai, the Messiah, the Immaculate Conception**: Andreas's list of
  illustrations has no engraving of any of them, and no other picture was found; they stay as
  T-4007's massing.
- **I5 Prairie Avenue Seminary and the Christian Brothers' academy**: their numbers are torn in
  the OCR. **The Academy of the Holy Name** is the Sisters of Charity's house, already standing.
- **I2 and I2b rooms** (the Old Ladies' Home in the Kimball block; the Brainard, Charity and
  Hahnemann dispensaries) and the seminaries and colleges kept in rooms (Bryant & Stratton's,
  Dyhrenfurth's, the Conservatory of Music, the College of Pharmacy, Bennett College, the Law
  Department): the 1871 town letters firms on fronts from `directory_fronts.json` but has no
  layer that puts a named room on a building's front with its card; not done here.

## Where the sources disagree

- **Dearborn Seminary**: Edwards' list of seminaries prints it at "?65 Wabash av." (first figure
  lost) while his inset says it left 81-83 Wabash in September 1871 for the Follansbee house at
  Wabash and Twenty-second. The inset is the later word; the numbering model puts No. 865 at
  Twenty-second Street, which agrees. Built at the corner.
- **The House of the Good Shepherd**: Edwards puts it on Sedgwick near Division; Andreas vol. 3
  tells of its later house at Market and Hill Streets. The 1871 directory is taken for 1871.
- **Grace Church's side of Wabash Avenue**: neither Andreas nor Edwards names it; the east side
  follows T-4007's research placement (reconstructed).
