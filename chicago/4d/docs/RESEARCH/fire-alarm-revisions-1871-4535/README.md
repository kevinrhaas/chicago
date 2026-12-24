# T-4535 · The August 1871 fire-alarm notice and the boxes in use on 8 October

**Result:** no revised list of fire-alarm boxes dated between August and 8 October 1871 has turned up. The Fire Department's own record for that year names nine boxes that sounded alarms between 1 August and 8 October. All nine appear in Edwards's list under the same numbers, and the one box with a site stated for October, 342, is at the corner Edwards gives. Nothing found justifies moving or renumbering any of the 121 plotted stations, so none was changed. One gap remains on our side: Edwards prints station 183, which the project's transcription leaves out. Edwards therefore lists 172 stations, not 171.

## The notice

[Edwards's 1871 directory](https://archive.org/details/edwardsannualdir141871chic), "Fire Alarm and Police Telegraph", printed p. 35 (scan leaf n26; djvu.txt lines 2701–2704). The list ends with:

> 183\. Newberry School. Burling and Willow streets.
> Location of some of the boxes will be altered and 30 additional ones added in August.

<img src="https://github.com/kevinrhaas/chicago-evidence/blob/b0e6273961ed1a6410dde3281e90ed948445cf73/evidence/T-4535/e1.png?raw=true" width="600">

The notice describes a plan. It gives no new numbers or sites.

## What happened before the fire

[Report of the Board of Police in the Fire Department … for the year ended March 31st, 1872](https://archive.org/details/report-of-the-board-of-police-in-the-fire-department-to-the-common-council-of-th):

- The Superintendent of the Fire Alarm and Police Telegraph, E. B. Chandler, wrote on 1 April 1872 (printed pp. 116–117): "The substitution last year, just previous to the 'great fire,' of automatic for crank boxes left little to be desired." He gives no number of boxes added before the fire.
- The same report says the fire "swept out of existence sixty of these boxes" and that twenty-five had been replaced by April 1872. Andreas, *History of Chicago*, vol. 2, pp. 92–94, repeats the sixty and says only that in 1871 the crank boxes "were replaced by improved apparatus".

The work recorded before the fire is a change of box mechanism, crank to automatic. Neither source records thirty new stations in service by 8 October.

## Boxes that sounded alarms, 1 August to 8 October 1871

The report's monthly fire tables (printed pp. 101–108) give addresses for fires but name a box only for false alarms and fires outside the city. The rows below are every box named between 1 August and the Great Fire. "Placed" means the box is drawn in `data/street_furniture/1871.json` on dev `40cb762c6d`.

| Date (1871) | Board report | Box | Edwards station | Placed |
|---|---|---|---|---|
| 2 Aug | p. 101 | 2 | State and S. Water streets | yes |
| 15 Aug | p. 102 | 252 | Kinzie and West Water streets | no |
| 20 Aug | p. 102 | 238 | West Indiana street and Milwaukee avenue | yes |
| 22 Aug | p. 102 | 252 | Kinzie and West Water streets | no |
| 24 Aug | p. 103 | 314 | Jackson and Honore streets | no |
| 17 Sep | p. 104 | 216 | Noble and Bradley streets | no |
| 30 Sep | p. 106 | 298 | Little Giant Engine House, Maxwell street | no |
| 2 Oct | p. 106 | 126 | N. LaSalle and Kinzie streets | yes |
| 2 Oct | p. 106 | 298 | Little Giant Engine House, Maxwell street | no |
| 5 Oct | p. 107 | 39 | Clark street and Archer avenue | yes |
| 8 Oct, 7 o'clock | p. 108 | 28 | Twelfth and Clark streets | yes |

The [official report on the fire](https://greatchicagofire.org/oleary-legend-library/official-report/) adds one site for the night of 8 October. The watchman struck Box 342, "at the corner of Canalport Avenue and Halsted Street". Edwards gives "342. Halsted street and Canalport avenue". The box is placed.

August rows:

<img src="https://github.com/kevinrhaas/chicago-evidence/blob/b0e6273961ed1a6410dde3281e90ed948445cf73/evidence/T-4535/au.png?raw=true" width="500">

September and October rows (the 8 October row is above "The 'Great Fire' not included"):

<img src="https://github.com/kevinrhaas/chicago-evidence/blob/b0e6273961ed1a6410dde3281e90ed948445cf73/evidence/T-4535/so.png?raw=true" width="600">

## Number and site, kept apart

- **Changes of number:** none found. Every box named from August to 8 October has an Edwards number. The first number outside Edwards's list in the report is 346, a false alarm on 2 February 1872 (p. 112). It may be one of the thirty August boxes or a replacement after the fire. The report does not say.
- **Changes of site:** none found. The only October site stated, 342, matches Edwards. On 13 October the report records "Alarm from box 264; fire outside city limits", which agrees with Edwards's "264. West Division Railway barn, city limits". The other boxes named are listed without a site, so they confirm the number but not the corner.
- **Station 272** (Madison street and Southwestern plank road, placed by T-4509) does not appear in the report's 1871 alarm rows. Nothing found confirms or contradicts its site in October.

## Station 183, missing from the transcription

Edwards prints "183. Newberry School. Burling and Willow streets" (djvu.txt line 2701). `data/research/street_furniture_1871.json` stops at 182 (line 2699), so 183 is neither transcribed nor drawn. It was in service in 1871. The report records "Alarm from box 183; fire outside City Limits" on 17 May 1871 (p. 98). That agrees with a box at Burling and Willow, near the north city limit.

<img src="https://github.com/kevinrhaas/chicago-evidence/blob/b0e6273961ed1a6410dde3281e90ed948445cf73/evidence/T-4535/b183.png?raw=true" width="600">

Adding it would need a transcription entry, a corner check at Burling and Willow on the 1870 plan, and paired views. This ticket was a check only, so it was not added.

## The four unplaced boxes with October use

Boxes 216, 252, 298 and 314 are among the 50 that T-4509 left unplaced, and the report shows them in use before the fire. That confirms each existed under that number. It adds no corner to their sites, so it does not support placing them.

## Search log: what remains unknown

| Source | Result |
|---|---|
| Edwards 1871 (archive.org `edwardsannualdir141871chic`) | The list and the August notice. No later list in this edition. |
| Edwards 1872 directory | Not found online (archive.org holds 1867, 1869–70 and 1871 only). It would show the post-fire list, not 8 October. |
| Edwards, *Chicago Census Report*, 1871 (`chicagocensusrep01edwa`) | No fire-alarm list. |
| Board of Police report, year ended 31 March 1872 | Fire log with box numbers, Chandler's report, mechanism change. No dated list of stations. |
| Andreas, vol. 2, pp. 92–94 | History of the system; 1871 apparatus replacement; sixty boxes lost. No list. |
| Chicagology "1865–1871 Chicago Fire Alarm Boxes" | Lists of 1864, 1865, 1868 and January 1869 (170 boxes). Nothing from August to October 1871. |
| Chicago Tribune, August to October 1871 | Not readable here: the archive site refuses automated reading. A notice of the August changes, if the city printed one, would most likely be there. |
| CHM / Great Chicago Fire and the Web of Memory | Gives 172 boxes at the time of the fire, with no source. That matches Edwards's 172 entries, counting 183. |

What would settle it: a Tribune or Evening Post notice from August to October 1871 listing new or moved boxes, or the Common Council proceedings for 1871 if they record the contract. Until one is found, Edwards's list stands for 8 October.
