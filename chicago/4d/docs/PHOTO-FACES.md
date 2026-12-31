# Photo faces: a person's own pictures as their face

For a reusable six-view preparation page, portable fitted file, personal-avatar import and
local unnamed-person preview, see [PHOTO-TEMPLATES.md](PHOTO-TEMPLATES.md). The exact historical
person/year workflow below remains the route for committed public resident mappings.

## Review coverage and add six views

Run `python3 tools/photo_people.py` and open `work/photo-people/index.html`. This
standalone page lists exact person/year mappings, source dates, reference ages,
stand-ins, archived mappings and stored portrait candidates across all four years.
It prepares the import command without applying anything. Generic photo faces do
not count as a person's own historical portrait. A historical-address card that
explicitly links to another card is shown as a link, not another missing person.

Use the [six-view reference template](PHOTO-FACE-REFERENCES.md). For separate files:

```sh
python3 tools/photo_face.py PERSON --views /path/to/person-photos \
    --source SOURCE_ID --model face_landmarker.task --age YEARS \
    --stand-in "STAND-IN, NOT HISTORICAL NAME" --dry-run
```

Omit `--stand-in` only for an identified portrait of that historical person. Supply
`front.jpg`, `left-45.jpg`, `left-90.jpg`, `right-45.jpg`, `right-90.jpg`, and
`rear.jpg`. The command packs them without cropping their contents, records the six
input hashes and uses the existing fitter and baker. For a prepared six-view sheet,
use `--sheet SHEET.png --layout six` (three columns by two rows, no printed headings).
Existing reviewed sheets retain their exact inset crops.

`--dry-run` validates person/year, source rights, layout and existing reference
hashes and writes nothing. It does not fit, bake or certify the likeness. Remove it
to import. `--reuse-marks` retains reviewed landmarks only on an unchanged skin
sheet; no detector is needed then. Changed references require a reviewed record
update, rather than overwriting an approved face silently. Independent adult fits
support unambiguous IDs from each compiled year registry; an ID shared by several
years requires explicit binding work. Children retain the separate texture-only
path and their original child head geometry.

Keep each original image and its provenance in the evidence repository. The source
record must distinguish genuine views from generated reconstructions and permit
texture reuse (`cleared`, `public_domain` or `no_known_restrictions`; never
`check_required`). More views improve coverage; head depth still needs profile
fitting and actual-app review. Check front, profiles, open eyes and natural blinking
on desktop and phone before rollout. Physical-GPU crowd timing is T-3857.

## Existing four-view workflow

**Single-photo import and shared adult/child library:** [PHOTO-FACE-PILOT.md](PHOTO-FACE-PILOT.md)
adds a front-photo review path, bounded shared atlases, before/after renders and the
owner-approved default dev population rollout. The
four-view likeness workflow below remains available for heads with photographs from several sides.

The owner, 2026-11-14, after the Greys: he will want it easy "to add or generate a bunch of people
photos for you to apply to the existing people faces". This page is that path. One command does the
work; this page says what to hand it, what it writes, how to look at the result, and what is left
to a person. Liberty: `L-photo-faces-3553` (docs/LIBERTIES.md). Ticket: T-3553.

William and Sarah Grey (2010 Prairie Avenue, 1904) were the first two, made by hand over three
days (`L-grey-photograph-skin-3553`); the command runs the same tools in the same order.

## What you need

1. **A drawn person.** Their id must be in `assets/humans/web/hm08_variation_persons.json`
   (`python3 tools/photo_face.py PERSON --status` says whether it is, and what they already have).
2. **A four-view sheet of the head**, as the owner supplied for the Greys: one square picture,
   at least 800 px, on a white ground, cut in four:

   | top left | top right |
   |---|---|
   | front | the face's left side (turned to the viewer's left) |
   | **bottom left** | **bottom right** |
   | the face's right side | the back of the head |

   Neck and collar may show; clothing is left out of the skin. Even light, no hat, mouth shut
   (or `--mouth open` for a smile with teeth, as William's).
3. **A source record** for the sheet, `data/sources/<id>.json`, written by a person who has read
   the pictures. The command refuses to run without it and never writes one (AGENTS.md rule 1).
   It needs cleared reuse rights, `asset_use: "texture"` and an https `url`; copy
   `owner_grey_likeness_william_2026.json` and change every line. Say whose face it is. Never put a
   real volunteer's or a living person's face on a historical person without the owner's say; face
   datasets whose people consented to research only are ruled out.
4. **The sheet itself in kevinrhaas/chicago-evidence** (`evidence/<person or batch>/...`), with its
   SHA-256 in the source record. The repository keeps only what is baked from it.
5. **Tools:** Python with `numpy scipy Pillow mediapipe` (and the system's `libegl1 libgles2`), and
   MediaPipe's `face_landmarker.task` (float16 v1, Apache-2.0) from
   `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`.

## The command

```
python3 tools/photo_face.py PERSON --sheet SHEET.png --source SOURCE_ID \
    --model face_landmarker.task --age YEARS [--stand-in "STAND-IN, NOT <NAME>"] \
    [--mouth open] [--beard] [--sex male|female]
```

`--age` is the age of the face in the pictures (the renderer ages it to the person's own age at the
scene date). `--stand-in` when the pictures are of someone else: the card says that label.
`--beard` when a beard hides the jaw's outline. A run takes about five minutes on four cores
(a trial on 2026-11-15, William Grey's sheet put on Joseph Daniels and then taken off again: 4 min
20 s, every check green).

It runs, stopping at the first failure:

| step | tool | writes |
|---|---|---|
| portrait record (only if there is none) | MediaPipe on the front quarter | `data/humans/variation/portraits/PERSON.json` |
| fit the face to it | `tools/fit_portrait_face.py --person PERSON` | `data/humans/variation/fits/PERSON.json` |
| skin record (only if there is none) | | `data/humans/variation/skins/PERSON.json` |
| bake the sheet onto the fitted face | `tools/bake_likeness_skin.py PERSON --sheet … --detect …` | `assets/humans/web/likeness/PERSON_skin.jpg`, `PERSON_front.jpg`, the skin record's `texture`; with `--mouth open`, `data/humans/variation/smiles/PERSON.json` |
| the town's persons file | `tools/human_variation_kit.py` | `assets/humans/web/hm08_variation_persons.json` |
| checks | the three tools' `--check` | nothing |

A record that exists is kept: a portrait with a reader's marks, a traced profile or values read by
eye (the Greys') is fitted as it stands, and an existing skin record is baked again from the sheet it
names (the SHA-256 must match). Run it again after any change to either record.

## Looking

Serve `chicago/4d` and open, for a man (a woman: `asset=glessner_frances_m_1904`):

```
tools/human_variation_lineup.html?asset=glessner_john_j_1904&keys=PERSON&view=faces&aim=head&labels=0
    &dress=1&hide=%5Eheadwear&sunat=-0.6,1.4,4&sun=2.2&bg=%23ffffff&dist=0.8&look=0
```

Add `&yaw=…&pitch=…&roll=…` from the skin record's `cameras.front` to stand where the front picture
was taken, and `&smile=1` for a face that smiles. Compare it with the front quarter of the sheet
side by side. Then look in the town at the person's door, on a phone width too (the phone draws the
sheet at half size).

## When the eyes look dark from the front

If the lids rest lower over the eye than the front picture's, the picture's lashes and iris are laid
on them and the eyes look dark and narrow (William Grey's did). Set `"lid_skin": true` in the skin
record and run the command again: the picture's eye openings and lashes are kept off the lids, which
take the picture's own lid skin and are never lit as hair. New mappings default to
`lid_skin: true`. The current writer keeps the neighbouring skin gradient across
moving lids rather than a flat pale patch. Sarah Grey's older exception has also
been rebaked from her original approved reference. Blink targets are fitted to
the reshaped lids after ocular-pivot fitting; the open reference head stays intact.

## What is left to a person

- **The card's portrait** (optional): a `card` block in the portrait record (copy the Greys'),
  `python3 tools/cut_portrait.py PERSON SHEET` and `node tools/portrait_still.mjs PERSON`.
- **The photo match**: what the first bake gets wrong is worked down by hand, as the Greys' were
  (their records' `read_by_eye`, `fit_views` with a traced profile, `grow` settings). AGENTS.md
  rule 11's stopping rule applies: stop at what a visitor would notice.
- **A smile of its own** (the sheet's mouth shut, a separate smiling picture): write the skin
  record's `smile_view` by hand, as Sarah's, then run the command with `--smile PICTURE`.
- **The pull request**: a `changelog.d/<ticket>.json` entry, before and after pictures in the body,
  the gate.

## Limits

- **Two calibrated bodies.** The table of which skin vertex each MediaPipe point lies on
  (`data/humans/variation/mediapipe_hm08_landmarks.json`) holds `glessner_john_j_1904` and
  `glessner_frances_m_1904`, so a face is fitted on one of them by sex. A person drawn on another
  body wears the fitted values and the sheet on their own body, a few millimetres off. Calibrating
  another body is `tools/face_landmark_correspondence.py` on five renders of it.
- **One front picture.** The face's depth (its profile) comes from the fit's prior and the body,
  not from the side pictures, which only colour it.
- **Children.** The separate shared library now registers fictional child photographs against
  the existing child/toddler heads through shared UV topology, preserving their head morphs
  and body proportions. Independently calibrated child head fitting remains future work.
- **Memory.** Each photo person costs about 225 KB to download, and about 5.7 MiB of texture memory
  on a computer (1.4 MiB on a phone, which halves the sheets). 1904 stood at 1,292 of 1,425 MiB on a
  computer and 426 of 450 MiB on a phone on 2026-11-14: room for a handful, not hundreds. Before a
  batch, faces must be held only for the people near the walker (see the timing note below).

## Timing a crowd

No graphics card was at hand on 2026-11-15, so a crowd was timed on Chromium's software renderer
(SwiftShader, four cores) as a proxy: twelve copies of one man side by side, faces view, dressed, ten
frames each, the median. Time that grows with the picture's size is shading; the rest is the
figures' geometry.

| twelve of William Grey, 1280 x 800 | frame | at 640 x 400 | shading | geometry |
|---|---|---|---|---|
| with his photo face (hair is his grown skin) | 5.2 s | 2.8 s | 3.2 s | 2.0 s |
| with a library face and drawn hair and beard | 7.2 s | 4.6 s | 3.6 s | 3.7 s |

So a photo face draws no slower than the face and hair it replaces; the drawn hair cards cost more.
Against a different man with a library face and short hair (Joseph Daniels) the twelve photo faces
took 18 % longer. A software renderer weighs work differently from a graphics card, so these say
only that the photo face's shader is not the problem. Memory is: see above. A timing on a real
card (a computer or phone in the owner's hands) is still to do before photo faces go wide.

## Close-up tiles for the library faces (T-4296)

A library face (`assets/humans/web/photo_faces/{pilot,children,historical}`) rides a 256 px tile
on a shared 1024 px page. Measured on the head, that tile lays about 760 texels along a metre of
eyelid or lip (an eye is 23 texels wide), while the portraits it is baked from hold 950 to 1,400
pixels along the same metre. So up close on a sharp screen the tile ran out before the photograph.

`python3 tools/photo_face_closeups.py` bakes each face again through the same texture path, from
the library's own pinned `recipe.json`, onto one 512 px picture (`closeups/<face id>.webp`, about
7 KB, 3 MB for all 408) and writes `closeups.json` beside it. It adds no detail the source does
not have and rebuilds nothing else. So that a face does not change tone as its close-up arrives,
each close-up keeps its page tile's own broad colour and adds only what is finer than about a
centimetre (`page_drift` in the file: about 1 level of 255 once matched, 3.5 before). Each row of `closeups.json` records the source pixels and tile texels per
metre along the weakest central feature, before and after, and which of the two limits the face
now (`limited_by`). A portrait with no more than its page tile already holds is marked
`insufficient_source` and gets no file (three of 411 on 2026-12-24). `--report` prints the
measurement without writing.

| at 1.5 m (2026-12-24, 411 faces) | drawn px per metre | faces with one source texel per pixel, before | after |
|---|---|---|---|
| phone 390x780, Low or High sharpness | 242 / 485 | 411 / 410 | 411 / 410 |
| desktop 1280x800 and 1920x1080 | 512 / 692 | 410 | 410 |
| laptop 1728x1000 at 2x, Medium sharpness | 960 | 0 | 320 |
| the same at High sharpness | 1,281 | 0 | 10 |
| 4K desktop 2560x1440 at 1.5x | 1,383 | 0 | 8 |

The last two rows are the sources' own ceiling (a median of 1,017 pixels to the metre): sharper
than that needs larger original portraits, not a larger tile.

The walk shows a close-up only while the screen can tell (`renderers/web/js/photo-face-closeups.js`):
once a head is drawn at 80 % of the page tile's 760 texels to the metre. A phone at its starting
sharpness reaches that about 0.6 m from a face, a 1080p desktop inside about 1.7 m, a
high-density laptop inside about 2.4 m, and the picture of your own person (Settings › You, the
character creator) at once. One
close-up (1.4 MB with its mip levels) is resident on a limited device and four on a capable
computer, in the same kind of cache as the face pages; a face keeps its page tile until its
close-up has arrived. After rebuilding a library, run the tool again:
`tools/test_photo_face_closeups.mjs` refuses close-ups baked from another recipe or other pages.
