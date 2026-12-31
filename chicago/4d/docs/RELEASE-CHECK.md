# The release check — before `dev` is promoted to production

The owner promotes `dev` by dispatching `chicago-4d-promote-to-prod.yml` (docs/PIPELINE.md).
Before he does, the release check says whether `dev` runs on the computers people actually
use. It grew out of the Bill-class checks of 2026-11-30 (two load freezes caught on the PC
only) and 2026-12-10/11 (T-4132: 1904 and 1871 died in the 32-bit edition of Chrome on Bill
Tyre's PC while every cloud gate was green).

**The owner, 2026-12-11:** *"let's make sure we put the browser testing we did as part of the
preprod release or ideally if we can be building things where we won't find out if it's a
browser problem during pre prod release we could nab it during development and then the
gate of 32 bit browsers should be easier to pass"* (T-4151).

## 1. In the cloud, on every PR: the 32-bit browser room

`tools/measure_browser_room.mjs` loads a year as Bill's browser loads it: the Client Hints the
32-bit edition gives on 64-bit Windows (`wow64: true`), a real script allowance capped near
his 1,120 MB, his PC's GPU string, 12 threads and screen. It holds five things, each red
naming itself:

| rule | what it catches |
|---|---|
| routed | the page reads 32-bit and boots `weak`, memory diet on, at most one job worker and one texture worker with a 96 MB heap ceiling |
| no module asks for room | a WebAssembly heap over 256 MB, started on the page or handed to a thread (the T-4132 crash), or a shipped module that asks for more and is never seen capped |
| room set aside | the address space every thread and heap would take in a 32-bit tab (priced from the test PC, `tools/wasm_room.mjs`) over the year's ceiling, or more threads than the ceiling |
| load peak | the renderer's committed memory at its highest, from the first byte to 15 s after entering the town, over the year's ceiling |
| it loaded | ready, entered, no crash, no page error |

Ceilings are in `tools/browser_room_ceilings.json` (reading + the smaller of 5 % and 100 MiB,
rounded up to 25 MiB: tighter than the memory gate's 10 %, because the 32-bit tab's margin on
the test PC was 60-170 MB on 2026-12-11). A
change that needs more argues its new number there, with its reading, in the same PR.

- **Every PR into `dev`**: `chicago-4d-check.yml`'s `32-bit browser room` job (part of the
  required `gate`) runs the self-test (1904 with `?wasm-cap=0`, the transcoder as before
  T-4132, must go red) and then 1904 and 1871. About ten minutes beside the eight parts.
- **Every promotion**: `chicago-4d-promote-to-prod.yml` loads all six years (1812, 1835, 1871, 1893, 1904, 1933) from `dev`,
  in parallel, BEFORE the merge, a dry run included. A red stops the promotion.
  `skip_browser_room` is the owner's override.
- Locally: `node tools/measure_browser_room.mjs --gate --year 1904` after `tools/publish.sh`.

What it cannot see: a 64-bit Linux renderer's committed bytes are not Windows' and the room
is priced, not felt. So it is held as a ceiling against itself, and the PC below stays the
last word.

## 2. On the owner's test PC: the real 32-bit Chrome

The Bill-class PC (DESKTOP-UVTF1F0: Inspiron-class, Intel UHD 630) has the 32-bit edition
of Chrome installed per user beside the 64-bit browsers (Google's installer with
`ap=stable-arch_x86`, `needsadmin=false`; chrome://version reads "(32-bit)"). A Remote
Control session on the PC runs, from a checkout of `dev`:

```
node chicago/4d/tools/pc_32bit_check.mjs --runs 1904x3,1871x2
```

It starts that Chrome on a free CDP port (default 9223), refusing an existing browser or a
non-i386 executable. A first launch has up to 120 seconds to answer before the scene timer
starts. The check verifies the browser process ID before clearing storage. If startup or
connection fails, it stops only the Chrome process it started. Run the startup tests with
`node --test tools/test_pc_32bit_check.mjs` from `chicago/4d`.
Chrome's `--enable-automation` selects the site's robot mode so that
clearing storage does not leave the check waiting for sign-in. This does not test account features.
It cold-loads each year from `dev.chicago.polecat.live/4d/dev/`, enters at spawn,
settles 30 s, and samples the renderer's VIRTUAL size (the 32-bit tab's whole address space,
which is what ran out). A run fails on a crash, an unresponsive tab, no ready in 10 minutes, a
page error, a missing renderer memory sample, a missing or lost WebGL context, the wrong scene,
failure to enter and remain in the world, or a page that did not read 32-bit; it is marked THIN above 3,450 MB virtual (tabs
died at 3.42-3.61 GB; dev passed at 3.28-3.44 on 2026-12-11, first run of this tool 3/3 PASS). Results go to
`Documents\release-check-<date>\pc-32bit-*.json`. The sampler must report on the blank
page before the first navigation. Only samples from the visit count toward the peak.
Each completed run writes its results immediately. Compare the result count with
`planned` for interrupted sessions. The last readiness probe records the arrival
headline and page visibility. Two consecutive 20 s probe timeouts still fail a run,
with `unresponsive` recorded separately from an observed renderer crash.

The preview can change between visits. Each result records the `build` stamp
from its own page, or `null` if the stamp was unavailable. The report lists
distinct observed revisions in `builds`. A warning about multiple revisions
leaves the verdicts unchanged. Compare repeat timings within each build.

Then, as on 2026-11-30, the same years in 64-bit Edge for load time and freezes.

**Pass**: every cloud year green, every PC run PASS (THIN is reported to the owner with its
number). The owner decides the promotion.
