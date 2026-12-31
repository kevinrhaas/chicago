# The trailer, locked 2026-12-17, updated 2026-12-29

The site trailer (`reel`) as the owner locked it on 2026-12-17 (83.7 s, Portage main theme), updated on
2026-12-24 (97.4 s) with the shows and the lit fairs. Everything needed to reshoot its shots exactly,
when the city improves, and to cut it again.

## Year and subject captions (T-4784)

The installed reel adds the captions in [subjects.json](subjects.json) to the Ultra master. Each row gives a zero-based starting frame, the date and the subject. An empty row leaves the fast sequence of category names and the closing title clear. The Flying Turns sign is followed by a view aboard the Cyclone. The photo and the model of George Pullman’s house have separate dates.

Run from the repository root with Playwright, Chrome and FFmpeg. Retrieve the exact input before running the caption pass. The original year artwork in the historical Ultra package is part of the comparison master. The new cards cover the original dates throughout each shot. Only the picture is re-encoded.

```sh
git show 57fafba152e04f:site-films/reel.5e839d83.mp4 > /tmp/ultra-master.mp4
node chicago/4d/tools/site_films/trailer-2026-12/caption.cjs /tmp/ultra-master.mp4 /tmp/reel.mp4
```

Check the 2,337 video timestamps and the timestamps and hashes of all 4,564 AAC packets against the input. Inspect the transitions at frames 370, 1858 and 1934 as well as every change of year. The first caption fades up with the opening shot.

## 29 December pickup

Keep the locked 97.375 seconds and the Portage soundtrack. The race now opens on the
high orbit at 5.75 seconds into the take, with the Ferris wheel beyond the horses.
Follow it with the balloon rising into the sky, then cut to the existing fireworks.
Enter the 1933 Midway dolly at 2.75 seconds and leave while the stalls still fill both
edges. The separate looping Midway clip uses the same interior stretch.

The initial 29 December review master copied all 4,564 audio packets and 2,214 of 2,337 video packets
from the 24 December release. Its only new frames were 1399–1480 and 2016–2056
(zero based). The updated cut list also supports a fresh render from the takes.

The [final Ultra conform](ultra-1229/README.md) uses that approved review master as its reference. It refreshes 15 shots inside the approved cuts. Its verification report and edit lists describe the picture before the caption pass.

## The 24 Dec update

Asked for: the 1871 ball game, Buffalo Bill's Wild West, fireworks and lit night shots, without
over-correcting the locked cut. What changed:

- The word wall's last shot (Ball grounds) is now the 1871 grandstand during a game
  (`1871-ball-stand`), and "The events." plays over the game itself (`1871-ball-game`, a hit mid-shot).
- After the Sky Ride, an 8-bar block: the Wild West arena (orbit, then low along the rail), "After
  dark." over the 4 July fireworks above the Court of Honor, the Court of Honor lit with its fountains,
  the Ferris Wheel at night, fireworks seen from the shore, and the 1933 fair at dusk.
- The music plays the theme's 46.12-59.85 s phrase once more for the new block; the fade moves 8 bars
  later. Everything else is the locked cut.
- Jobs: `jobs-1224/` (final cameras of all 19 takes filmed; README there has the rig and coordinates).
  Takes: `chicago-evidence`, branch `claude/project-thread-ntngja`, `trailer-1224/takes/` (each with its
  contact sheet; its README lists what was wrong in the build). `cut.py` reads them from `TRAILER_NEW`
  (default: `trailer-1224/takes` beside `TRAILER_EV`). Takes left out of the 24 December cut: balloon, caravels,
  Chrysler track, a 1904 house inside, Court House dome, Illinois at night, Washington set piece,
  fireworks finale, searchlights, Wild West at night.

- `shots.json`: every shot of the cut, in order: its place in the trailer (`in`, `out`, seconds), and for
  each clip the take it comes from, where in the take it starts, its length and speed, and the cards
  over it. Written by `python3 cut.py --manifest shots.json`.
- `jobs/<take>.job.json`: the exact camera job of every take (keys, time of day, weather, setup), for
  `tools/site_films.mjs` (queue a job on a `--site --gpu --headed` server; see the takes README below).
  Each runs with Ultra on (`api.setUltra(true)`, `ultraState.drawn` true, 6144 shadow map).
- `cut.py`: the edit. Bars of the 140 bpm theme; segments, word wall timing, cards, grade, music fade.
  `python3 cut.py --draft` for a quick look, `python3 cut.py` for the final (motion-interpolated slow
  shots), `--only N[,M]` to re-render segments then `--concat` to rejoin.
- `cards.cjs`: the title cards and the word-wall words (Playwright; `NODE_PATH` to a playwright install).
- `make_plate.py`: the "Look closer" photograph plate, aligned to `1904-pullman-match`.

## Where the takes live

- `chicago-evidence`, branch `claude/project-thread-utvb8e`, `trailer-1217/` (clone it blobless and
  sparse: `--filter=blob:none`, sparse-checkout `trailer-1217/`):
  - `takes/`: the takes filmed for this trailer on the Mac GPU, each with its `.job.json` (copied here)
    and contact sheet; `takes/README.md` says what each shows and what was wrong in the build.
  - `takes-ultra/`: Ultra reshoots of the 16 Dec review archive's takes (`plates/`), from the jobs here
    whose `source` names the archive. `cut.py` uses them in place of `plates/` when the folder exists.
  - `plates/`, `data/`: the 16 Dec review archive's takes and tables (`takes.csv`, `keys.csv`, `shots.csv`).
- Branch `films-4176-out`, `scratch/films-4176/films/`: four earlier Ultra films the cut still uses
  (`t27-train-side`, `t29-horse-car-bridge`, `t31-garrison-column`, `t33-river-moon-1835`); their
  shots are described in `scratch/films-4176/shoot-kit.md` there. The theme is
  `scratch/films-4176/music/THEME-FINAL-portage-main-title.mp3`.

`cut.py` reads `TRAILER_EV` (the `trailer-1217/` folder), `TRAILER_F` (the films folder) and
`TRAILER_WORK` (cards, words, plate, `theme.mp3`, output).

## Reshooting a shot

1. Find it in `shots.json` (for example segment 8 is the word wall; `q-market` starts at 0.5 s).
2. Film `jobs/<take>.job.json` on a real GPU with the same rig: 1920x1080, 24 fps, detail full, Ultra on,
   name cards and target tag hidden. Jobs rebuilt from the archive carry a `state` note (the time and
   date the archive inherited from the take before it): set that time first.
3. Encode as the takes are (CRF 12, slow, yuv420p, BT.709, frame n = source frame n), replace the file,
   and run `cut.py` again. Lengths and starts in `shots.json` stay valid while the job is unchanged.

Rulings that shaped the cut (the owner, 2026-12-17): the word wall pops one name per shot and ends on
Ball grounds as just one of the list, then "The events."; one fire sweep gave way to the Sky Ride; no
year on the first card; Look closer uses the Pullman house photograph, not a view with an unbuilt coach
house; a fair ride you can ride (Flying Turns sign, then aboard the Cyclone); "Explore it." with the
emphasis on Explore; the music fades out before its rise and the title holds to the last frame.
