# One memory line per device, every year (owner, 2026-12-20)

The owner asked why each year's limits keep being raised one at a time when 1904 has
already been raised several times and runs: "why should we not just raise the limits on all
years to the largest max value of the years since that has been proven". From here every
year is held to one line per kind of device, the highest any year has been shown to run at.

## Memory (`tools/memory_ceilings.json` `fleet`, `tools/measure_memory.mjs --gate`)

| Device class | Line (MiB) | Set by | Years raised |
|---|---|---|---|
| desktop (Full) | 1,800 | 1904 desktop, runs on the owner's Mac and the test PC | 1812 875, 1835 1,475, 1871 1,675 |
| mobile (Light) | 625 | 1904 phone, runs on the owner's iPhone | 1812 375, 1835 575 |
| shared (weak PC, Balanced) | 1,400 | 1871 on the UHD 630 test PC, 2026-12-20 (below) | 1812 550, 1835 750, 1871 1,275, 1904 775 |
| chromebook (Balanced) | 1,400 | the weak PC's proof, the same diet | 1812 500, 1835 750, 1871 1,275, 1904 775 |

1871's own phone row (925) stays above the phone line and is named in `own_above`: 1871
phones died on 2026-12-06 and 2026-12-10 at that size and no phone run since has shown
it holds, so it is not a proven line to give the other years.

A year is held to the higher of the fleet line and its own row. The years' own rows stay as
their history and last readings; the gate prints a notice (not a failure) when a year reads
more than 10 % over its own last reading, so a leak still shows in the log.

## The weak-PC line re-proven on the test PC (owner, 2026-12-20: "Try on the low power pc")

CI on this PR read 1871 shared at 1,383 MB against the old 1,275 (dev grew ~110 MB since
main's nightly). Dev 235fd0edc on DESKTOP-UVTF1F0 (Intel UHD 630, 7.8 GB), routed weak,
Balanced, memory diet:

| run | browser | ready | entered | errors | peak | longest freeze |
|---|---|---|---|---|---|---|
| E1 | Edge 64-bit | 346 s | yes | 0 | 2,430 MB renderer | 4.3 s loading |
| E2 | Edge 64-bit | 402 s | yes | 0 | 2,493 | 4.6 s loading |
| E3 + 3 min walk | Edge 64-bit | 496 s | yes | 0 | 2,508 | 2.1 s walking |
| E4 + 3 min walk, quiet PC | Edge 64-bit | 263 s | yes | 0 | 2,353 | 1.7 s walking |
| quiet 1 | Chrome 32-bit | 226 s | yes | 0 | 3,336 MB virtual | PASS |
| quiet 2 | Chrome 32-bit | 260 s | yes | 0 | 3,210 MB virtual | PASS |

Two earlier 32-bit runs did not ready in 10 min while another thread's memory job ran on
the PC (no crash). This gate's count read 1,322-1,388 MB on entering, so the line is 1,388
rounded up to 25 MiB = 1,400. Thin: walking, Edge reaches 6.6 GB of 7.8 GB; loads take
4-8 minutes; walks run at 7-8 fps. Results: test PC Documents\release-check-2026-12-20-1871-weak\.

## 32-bit browser room (`tools/browser_room_ceilings.json` `fleet`)

Every year is held to 1871's line, the one the test PC passed in 32-bit Chrome
(3,344 MB virtual, 3/3, 2026-12-11): committed peak 3,200 MiB, room 350 MB, 6 threads.
Raised: 1812 2,075, 1835 2,350, 1893 2,225, 1904 2,950, 1933 1,800 MiB.

## Not changed

- Light triangles (1,305,000) were already one number for every year.
- Full/Balanced triangles stay 1871's own (5,615,000 / 4,590,000) over the shared table
  (3,630,000 / 2,750,000): they are not only a test line, the far crowd (crowd.js
  headroom) fills a year up to them, so raising them puts more people on screen in
  1812, 1835 and 1904 and costs frame time on weak PCs. Left for the owner to choose.
- Walk and interior ceilings (`walks`, `interiors`) belong to one place, not to a year.
- The still-frame ceiling is one year's (1835) already.

Checks: `tools/check_chromebook.mjs` (every year under its fleet line, or named in
`own_above`) and `tools/check_browser_room.mjs` (every year held to the fleet line).
