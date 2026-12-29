# December 29 Ultra films · T-4756

The website uses the final 1:37.375 reel and six 26.5-second year films. The main reel retains the approved 1600 × 900 raster and every cut. New camera originals and year masters are 1920 × 1080 at 24 fps. The main reel retains its original year badges. The standalone fair films omit the Preview label.

## Verify the reel

From this directory, put the owner’s approved master in `locked.mp4`. In a checkout containing the original review commit, `git show cb36de9caeb367:site-films/reel.b92127a8.mp4 > locked.mp4` retrieves the same bytes. A squash checkout may lack this commit. The original Mac Ultra package contains the reference too.

Run `python3 verify.py /path/to/final.mp4` using Python 3 and FFmpeg with ffprobe. It writes a sibling proof. Compare that with `locked.json`. It checks all 2,337 frame timestamps, every audio packet and the original compressed and decoded images at the 1,561 positions outside the 15 changed segments. Ranges are zero based and exclude the last index. Run `python3 locked.py` to test splitting and rejoining the unmodified reference.

## Reproduce a pickup

On a Mac with Chrome, Playwright, Node and FFmpeg, run `bash tools/publish.sh` from a clean checkout of `chicago/4d`. Return here and use an output directory outside the checkout.

```sh
python3 capture.py /path/to/takes 1893-fireworks-shore 1893-fireworks-court
```

The controller uses the project’s site_films.mjs with the local published mirror, one fresh Chrome process per take, the deterministic film clock and the bare canvas. It checks Metal, full detail, Ultra, at least 6144 shadow resolution and the drawing buffer. It encodes the original frames once at CRF 12. Inspect the resulting sheets and playback. The hash of a camera specification alone cannot prove what appeared on screen.

The camera source was dev b4be55dfe4bd. The individual jobs identify the corrected scene files used for the night and 1812 shoots. See `captures.json` for the before and after probes, camera and source hashes. Start a fresh output folder after changing any renderer code. Some original take names reflect old location guesses. In particular the historic camera called 1835-tremont faces Newberry & Dole, as the corrected caption shows.

The 1812 bank shot uses the live adult jaunt. Its `blocking_sha256` identifies the English `data/sidecars/1812/jaunts/battle-of-fort-dearborn-adults.json` used for filming. The second attacker approaches beside the fallen man and steps clear before the soldier lands. The camera job saves a joint trace beside the take for checking close passes. Run `node tools/test_jaunt_stage.mjs` from `chicago/4d` to check reach and separation through this exchange.

## Conform the films

Supply the original Portage recording as `theme.mp3`. Use a flat folder for the earlier 1080p originals listed by name and hash in `annual.json`. These come from the T-4176 film archive, the December baseball shoot and the Glessner orbit. Keep the local recordings and review reference outside source control.

```python
from pathlib import Path
import locked, year, stills, verify

takes = Path('/path/to/takes')
out = Path('/path/to/masters')
archive = Path('/path/to/earlier-originals')
locked.build(takes, out)
verify.verify(out / 'Chicago_4D_Trailer_Ultra.mp4')
for y in (1812, 1835, 1871, 1893, 1904, 1933):
    year.render(y, takes, out, archive, archive, archive, archive, True)
stills.prepare(takes, out)
```

The year edits use eight-frame or shorter caption fades, a common three-second closing treatment and a music edit from the original opening to its recorded closing cadence. Only music is mixed. The 1812 film includes the adult staged battle. Review the landing, wagons, close action and ground contact before accepting new takes. Keep the graphic scene out of the muted loops and the poster.

The installed reel is the verified master. The individual site copies use H.264 CRF 22, a 48-frame maximum keyframe interval and the master AAC packets. Ingest the site copies and posters through `tools/site_films_ingest.mjs`. Use its `--fade 0.75 --width 1600 --crf 23` options for the silent loop candidates and `--check` after ingestion. Confirm byte-range reads from the media host before merging.
