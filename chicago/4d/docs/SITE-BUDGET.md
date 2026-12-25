# The published tree's byte budget — where the 32 MB is, and what it defends

**T-0722.** On 2026-09-05 `dev` reached **31.999 MB** of a 32 MB budget on its own, and
every open PR on the queue stopped being mergeable: `tools/validate.py` refuses the
dataset step over budget, and a changelog entry alone is a few KB. The PR that hit it
(T-0693, #834) filed the ticket rather than trimming its own provenance notes to buy
60 KB, which was the right call — a budget paid for out of the honesty of the record is
a budget that has stopped defending anything.

The ticket's first ask was the one nothing here had ever answered: **say where the bytes
are.** This file is that answer, and `python3 tools/site_budget.py` re-prints it from the
tree at any commit, so it does not go stale as prose.

## 1. Where the 32 MB is

Printed at the fix commit, after the de-duplication in § 3:

```
PUBLISHED TREE  site/4d
   30.690 MB in 2273 files — 95.9 % of the 32 MB budget,   1.310 MB of headroom

BY DIRECTORY (two levels)
    8.768 MB   1385  data/residents
    6.752 MB    379  data/sidecars
    6.192 MB    372  data/gltf
    2.198 MB     10  walk/vendor
    1.419 MB     45  walk/js
    1.311 MB      1  js
    1.161 MB      3  data
    0.618 MB      7  data/terrain
    0.544 MB      9  data/enclosures
    0.364 MB      6  data/frontage
    0.348 MB      3  (root)
    0.291 MB     24  data/flora
    0.218 MB      3  data/yard
    0.203 MB     11  data/fauna
    0.129 MB      2  data/signage
    0.090 MB      7  walk/css
    0.034 MB      1  walk
    0.029 MB      2  data/wharves
    0.018 MB      2  data/boats
    0.005 MB      1  data/scenes

BY FILE TYPE
   18.899 MB   1831  .json
    6.192 MB    372  .glb
    4.925 MB     54  .js
    0.495 MB      1  .bin
    0.090 MB      7  .css
    0.048 MB      3  .geojson
    0.034 MB      2  .html
    0.004 MB      1  .md
    0.002 MB      1  (none)
    0.001 MB      1  .sha256

THE 20 LARGEST FILES
    1.376 MB  walk/vendor/three-0.185.1/three.core.js
    1.311 MB  js/changelog.js
    1.155 MB  data/liberties.json
    0.952 MB  data/residents/directories.json
    0.666 MB  data/sidecars/1835/people.json
    0.665 MB  data/gltf/terrain__e1834_harbor_cut.glb
    0.620 MB  walk/vendor/three-0.185.1/three.module.js
    0.495 MB  data/terrain/epochs/e1834_harbor_cut/heightfield.bin
    0.489 MB  data/residents/index.json
    0.362 MB  data/residents/research_pilot.json
    0.347 MB  tickets.json
    0.316 MB  data/frontage/town_street_edge.json
    0.223 MB  data/enclosures/town_lot_line_rails.json
    0.214 MB  walk/js/flora.js
    0.194 MB  data/yard/town_trade_goods.json
    0.190 MB  data/sidecars/1835/index.json
    0.162 MB  walk/js/trees.js
    0.137 MB  data/enclosures/town_lot_line_boards.json
    0.127 MB  data/signage/town_business_signboards.json
    0.118 MB  walk/js/main.js

IDENTICAL CONTENT, SHIPPED MORE THAN ONCE (groups over 64 KB)
  none — every file over the floor is the only copy of itself
```

Read plainly: **the tree is the record.** 25.3 MB of the 30.7 MB is `data/` — 1,385
resident files, 379 sidecars, 372 baked GLBs — and every one of those directories has a
named reader in `tools/publish.sh` and a fetch site in `renderers/web/js/`. The 6.2 MB of
GLB is the town itself. There is no staging area here, no build intermediate, no
forgotten export.

## 2. What the mirror owes a visitor

The ticket's second ask allowed for a whole category to be free to drop: "published
research JSON the walkthrough does not read at runtime". **That category is empty, and it
was checked by name rather than assumed.** The three files that look most like research
spill are all fetched:

| file | size | read by |
|---|---|---|
| `data/residents/directories.json` | 0.95 MB | `renderers/web/js/residents.js:803, :998` |
| `data/residents/index.json` | 0.49 MB | `residents.js:423`, `census.js:7` |
| `data/residents/research_pilot.json` | 0.36 MB | `residents.js:786, :994` |

The rest of `data/` is the same story, and `tools/publish.sh` argues it directory by
directory, each comment written by the run that found the layer 404ing on the deployed
site while the dev tree rendered it perfectly. So the honest report is that **nothing in
this tree is spare except a copy**, which is § 3.

## 3. The one byte that was not the record

`tools/site_budget.py` groups the tree by content hash, because a total cannot tell the
difference between a byte that IS the record and a byte that is a COPY of one. It found
exactly one group over 64 KB:

```
1.311 MB wasted — 2 x 1.311 MB
    js/changelog.js
    walk/js/changelog.js
```

The changelog is authored at `renderers/web/js/changelog.js` — inside the app, because
the What's-new tab imports it and a page cannot import from its own publish mirror.
`publish.sh` then did two things with it: `cp -a renderers/web "$SITE/walk"` carried it to
`walk/js/changelog.js`, and an explicit copy put it at `js/changelog.js`, the fleet-parsed
path Manager and the polecat.live launcher read. Both paths are contracts. Neither was
wrong. Together they shipped the same 1.31 MB twice — **4.1 % of the whole budget**,
growing at **twice** the rate of the record itself, since every new entry cost the payload
double.

The fix keeps both URLs and ships one file: `publish.sh` writes the real changelog to the
fleet path and overwrites the mirror's `walk/js/changelog.js` with a nine-line re-export
of it. `whatsnew.js` imports `./changelog.js` and asks only for `CHANGELOG` and
`LATEST_VERSION`; inside the mirror, `../../js/changelog.js` resolves. **Nothing under
`renderers/web/` changes** — the dev tree still holds the authored file at the path the
app imports, which is the entire reason the changelog lives inside the app.

Measured: **31.999 MB → 30.69 MB**, and the growth rate of the changelog on the payload is
halved.

**The front doors are the one deliberate copy, and they stay under the floor by shipping
less, not by differing (2026-10-18).** `/4d/<year>/index.html` (1812, 1835, 1880, 1904) is
the stamped `walk/index.html` plus one `<base href>`, so the four doors are byte-identical
on purpose and `validate.py`'s duplicate check refuses them once they reach 64 KB. On `dev`
the door was 64,208 bytes, and PR #1030's markup put it over. About 13 KB of that page was
HTML comments: developer notes, shipped to every visitor once per door. `publish.sh` now
strips them from the published page only (`tools/strip_page_comments.mjs`; the source keeps
every one, and placeholders and `<script>`/`<style>`/`<textarea>`/`<pre>` bodies pass
through byte for byte, which `--check` asserts against the source). Measured on the
publish that landed it: the door went from **64,208 to 50,407 bytes**, and walk/ plus the
four doors ship about 69 KB less. The floor was not moved and the doors were not made to
differ by a byte; either would have kept the check green by defeating it.

## 4. The boot payload, measured — and what the whole-tree cap is now for

The recommendation at the foot of the old §4 was: measure what a visitor
actually downloads, budget THAT tightly, and let the whole-tree cap relax into
the repository-hygiene guard it always was. **T-0727 is that measurement, made
2026-09-16 on build `62ee9f88d`:**

```
BOOT PAYLOAD — first visit stands in the 1835 street
  7.223 MB across 915 request(s), gzip on the wire, fresh browser context,
  counted from the server side until the app's own ready flag
  (window.__chicago4d.ready) plus a 3 s settle.

  BY TYPE          2.583 MB .json · 2.515 MB .glb · 1.716 MB .js
                   0.368 MB .bin · 0.031 MB .css
  LARGEST          1.099 MB terrain__e1834_harbor_cut.glb
                   0.713 MB js/changelog.js
                   0.368 MB the 16-bit heightfield
                   0.348 MB data/liberties.json
                   0.272 MB three.core.js
```

Three consecutive runs produced byte-identical totals — the measurement is a
property of the tree, not of the run.

**The boot payload budget is 50.3 MB**, consciously re-budgeted on 2026-11-29 by T-3872 for three days of the owner's people, fire-night and classroom work past § 4t's room, after a cut that took the residents' portrait review out of the boot (§ 4u); on 2026-11-30 T-3873 cut 1812's and 1904's people out of the 1835 boot and left it at 50.009 MB (§ 4v). It had been set at 49.9 MB on 2026-11-26 by T-3775 for the owner's photographic faces, which every person in the first view now wears (T-3767, T-3768), after a cut that took their review records out of the boot, and for a day of the people's code past § 4s's room (§ 4t). It had been set at 49.6 MB on 2026-11-18 by T-3651 for three owner-requested parcels that now stand in the first view: the photographic farm-box wagon (T-3558), the riding horse and its levels (T-3559, T-3560) and a townsperson's figure with its cloth sheets (the people work of T-3553, T-3555 and T-3644), plus the people's code past § 4q's room (§ 4r). It had been set at 46.6 MB on 2026-11-16 by T-3624 for the 1835 commercial core's row of stores and the ground behind them (T-3605) and a day of the walk's code past § 4o's room (§ 4p). It had been set at 45.7 MB earlier the same day by T-3609 for the 1835 townspeople's comings and goings (T-3556) and two days of the people's code past § 4n's room (§ 4o). It had been set at 45.2 MB on 2026-11-14 by T-3599 for four days of the owner's people and town code past § 18's room (§ 4n), and before that at 44.9 MB on 2026-11-10 for the early masonry maps (§ 18), after the measured retained street (§ 4m). It was re-set to 40.2 MB on 2026-11-06 by T-3425 for five days of the
owner's town past T-3300's room (§ 4l). T-3300 had set it at 39.6 MB on 2026-11-01 for two weeks of the
owner's town landing unmeasured (§ 4k). T-2711 had set it at 36.2 MB on 2026-10-17 for the prebuilt
yards (§ 4j). T-2710 had set it at 33.7 MB the same day for the prebuilt streets (§ 4i), and
T-2693 at 29 MB for the prebuilt ground (§ 4g). T-2677 had set it at 20 MB on 2026-10-16 for the prebuilt frontage timber
(§ 4f). T-1973 had set it at 13 MB on 2026-10-02 for the reasons in
§ 4a. It was set at 12 MB, 1.66× the measured 7.223 MB:
tight enough that a careless import into `walk/js/` or an unmetered new boot
fetches cannot accumulate silently (each is visible against 60 % spent), and
loose enough that the growing town — South Through Time is ahead, and every
new 1835 structure adds boot GLBs — does not force a re-budget every quarter.
Re-measure and check with:

```
bash tools/publish.sh                      # build the mirror the visitor gets
node tools/measure_boot_payload.mjs        # the report above
node tools/measure_boot_payload.mjs --check  # exit 1 past the 50.3 MB budget
node tools/measure_boot_payload.mjs --against docs/measurements/T-3732-boot-payload-entries.json
                                           # what grew since § 4s's reading, file by file
```

The nightly `chicago-4d-bake.yml` enforces this with `--check` in the desktop
`1-2` smoke leg (T-1156), after downloading the bake's `published-mirror`
artifact. A breach fails the smoke dependency and prevents the bake PR from
opening. It runs once per bake, before that leg's renderer smoke, with a
three-minute step timeout; the eight smoke legs and their ceilings stay intact.
GitHub schedules use the default branch's workflow definition, so this change
reaches the scheduled nightly through the normal owner-controlled promotion to
`main`; a push or dispatch using the updated workflow exercises it earlier.

The method, stated because the number is only as good as it: a real headless
Chromium boots the published mirror over a local origin that gzips every
response — the live origin was verified to serve `content-encoding: gzip` for
`.js`, `.json`, `.html` **and** `.glb` alike — from a fresh context (no cache,
no cookies), counting every byte the server writes per request until the same
ready flag the smoke gates on. No hand-declared file list anywhere in it.

### 4a. Re-measured 2026-10-02: 14.27 MB, and 2.28 MB of it was not the town (T-1973)

Dev @ `c86459b5` measured **14.269 MB across 1,286 requests**, 2.27 MB over. The
growth since 2026-09-16 was not one careless import. Two things had grown by design:
the PBR relief maps (T-1488, T-1815, T-1836, T-1963) put **3.95 MB of PNG** on the
boot path, and the scene's own records grew (`.json` 2.58 → 4.27 MB, `.glb` 2.52 →
3.41 MB) as the town filled in. The third was a cost that grew with every release:
**`js/changelog.js`, 1.03 MB on the wire**, imported at boot so the What's-new dot
could count unread releases.

Two of those were bytes a visitor did not need in order to stand in the street,
and T-1973 removed them without touching what the scene shows:

| cut | before | after | how |
|---|---|---|---|
| relief maps | 3.947 MB PNG | 2.649 MB WebP | lossless WebP beside each PNG master, held **pixel-identical** by `tools/web_textures.py --check` in the gate; the four modules ask for `.webp` |
| changelog at boot | 1.028 MB | 0 | `publish.sh` writes the release numbers into the page (`<meta name="c4d-releases" content="1-1307">`); `whatsnew.js` imports the changelog only when the tab opens |

```
BOOT PAYLOAD — first visit stands in the 1835 street, with T-1973's cuts
  on c86459b5                       11.989 MB across 1284 request(s) — two runs, byte-identical
  on 652ca8ea (+ T-1960)            12.000 MB across 1285 request(s) — 107 bytes inside 12 MB
  on d8c6b562 (+ T-1971, T-1804)    12.575 MB across 1289 request(s) — 13,185,448 bytes
```

### 4b. Why the budget is 13 MB now (T-1973)

The cuts above held: the same day, on dev @ `d8c6b562`, the maps and the changelog
weighed what they did on `c86459b5`. **What moved was the town.** T-1971 seated the
1,003 households present on the scene date under standing dwellings (L354), and the
seats live in the per-structure sidecars every first visit loads: `data/sidecars/1835/`
grew **+0.546 MB on the wire** in that one merge. T-1804's two camps added 26 KB more.
That is the 1835 completion programme (T-1215) doing what the owner asked of it, and
its remaining pieces (T-1972's uncertain households, T-1966's workplaces) write into the
same records.

The 12 MB was chosen to be "loose enough that the growing town does not force a
re-budget every quarter". It lasted sixteen days, because the town grew faster than the
quarter it was sized for. The budget was not raised to fit the waste: the 2.28 MB that
was not the town came out first, in the same change. **13 MB is 1.03× the 12.575 MB
measured with the cuts**, 0.425 MB of room. That is deliberately tight. A careless import
the size of the old changelog (1 MB) still breaches it. The programme's remaining household and workplace
records will press on it. The run they press on has a measured lever ready:
`liberties.json` (0.555 MB, below), then the panel files behind it. If the town outgrows
13 MB on scene records alone, the next re-set should first ask whether the
household seats belong in the boot sidecars at all. A card reads them; the scene draws
nothing from them.


**The next cut, named and measured** so the run that meets the next refusal knows where to
look: `data/liberties.json` is **0.555 MB** on the wire and awaited at boot
(`main.js`, `mountLiberties`), although only the Evidence panel and an open provenance
card read it, and the card already redraws when the list arrives late
(`popup.setLiberties`). Loading it on first need is a change to how provenance reaches
the card, and three smoke parts read it synchronously, so it is its own piece of work,
not a rider on this one. **Taken by T-2058 (2026-10-06):** the list is fetched on first need now — Evidence
opened, its liberties topic shown, or a building card drawn (`main.js`
`ensureLiberties`, through `createPopup`'s `onShow`) — and the card redraws when it
lands. The smoke asserts at ready that the handle is still empty. Measured on the
branch, on the steward runner: **13.488 MB across 1446 requests, with no request for
`liberties.json`**. The cut was real; the budget is still breached, because the town
grew about 0.97 MB and 140 requests between T-2047's reading (`cb56e2e4`) and this one.
That remainder is its own ticket, and the budget was not raised to fit it.
**Taken by T-2151 (2026-10-06): the household notes are off the boot path.** Dev @
`08cf2391` measured **13.652 MB across 1474 requests** (the town had grown again since
T-2058's reading). `measure_boot_payload.mjs` now prints a BY FOLDER table beside the type
split, and it answered §4b's question at once: `data/sidecars/1835/` was **4.132 MB** of it,
and the households' `residents[]` were **1.07 MB** of that on the wire. The seat belongs in
the sidecar; the paragraphs do not. A household's `name` and `relation` title the building and
feed the Go-to search, and the card draws its people, roles, grades and basis the moment it
opens, so those stay. The reasoning behind each `why` toggle (each person's `note`, the
household's `why`, and its `research_note`, which no renderer reads) is 0.87 MB that only
an open card ever shows. `publish.sh` now runs `tools/defer_household_notes.mjs`, which ships
each of the 314 seated records slim and writes its households whole to
`sidecars/<scene>/households/<id>.json`. The card fetches that file when it opens
(`main.js` `ensureHouseholdNotes`, through `createPopup`'s `onShow`), hands it to the popup,
which holds it beside the record (the record stays as shipped) and redraws. The source tree is untouched, because two dozen tools read `data/sidecars/` whole.
`defer_household_notes.mjs --check` (in check.sh) holds the shipped form to the source, and
`check_published.mjs` declares exactly the seated records as transformed. Measured on the
branch, on the steward runner: **12.780 MB across 1474 requests**, 0.22 MB inside 13 MB, with
no household file requested at boot; and **12.887 MB across 1500** once T-2148's West blocks
merged beneath it the same hour, 0.11 MB inside. The town is still growing into this budget
faster than its cuts come out of it. The panel files named above are the next lever.
**Taken by T-2315 (2026-10-10): the boot sidecars travel packed.** Dev @ `031535d99`
measured **14.513 MB across 1615 requests**, 1.51 MB over. Bisected on the steward runner,
first-parent over dev: T-2146 (`64e14c76d`, thirteen School Section houses) is the merge that
crossed the line, 12.978 → 13.096 MB. The largest single step since was T-2278 (`ecf8a0195`,
doors and windows on every 1835 building, every structure rebaked): +0.759 MB of `.glb`,
13.535 → 14.294 MB. Neither was waste; the town grew. The waste was in how the records
travelled. Every one of the 686 sidecars was its own request and its own gzip stream, so a
value the town repeats was paid for once per record. And it repeats a lot: 1,505 citations
across 689 records are 58 distinct sources, and the reconstructed roofs share their
attribute reasoning family by family. Nothing could come off the boot path instead: a card
draws its citations and its `why` toggles the moment it opens, and the smoke reads them in
the same tick. So `publish.sh` now runs `tools/pack_boot_sidecars.mjs`. It ships every
string or object of 60+ characters that 3+ records carry once, in
`sidecars/<scene>/boot/shared.json`, and the records fifty to a file in `boot/part-<n>.json`
by index row, each shared value replaced by `{ "$shared": n }`. The shipped `index.json`
gains `boot: { shared, dir, per_part }`, so the loader never probes. `scene-loader.js`
rehydrates each record before anything else sees it, so the registry holds what the record's
own URL holds, key for key. That URL is untouched and still readable (§6). A version-pointed
structure (T-1727) loads its file whole. `pack_boot_sidecars.mjs --check` (in check.sh)
rehydrates every boot copy with the loader's function and compares it to the record. The
sidecar folder went **3.739 MB / 694 requests → 1.269 MB / 23**. Measured on the branch:
**12.044 MB across 944 requests**, 0.96 MB inside 13 MB. The panel files named above are
still the next lever after this one.
Behind it are the other panel files a first visit fetches before
any panel is opened: `reconstruction/1835_address_book.json` (0.161 MB),
`residents/employment_coverage.json`, `reconstruction/1835_population_profile.json`,
`residents/research_pilot.json` (about 0.04 MB each). Minifying the 547 boot sidecars was
measured and is not worth it: gzip already takes the whitespace, and it saves 0.07 MB.

**What the whole-tree cap is now for:** repository hygiene, not visitor cost.
The gate's `SITE_BUDGET_MB` moved 40 → **256 MB** on the same commit — a
quarter of GitHub Pages' documented 1 GB site limit, six and a half times the
38.87 MB the tree carries today — so the tree cannot approach the platform
wall by drift and no one has to buy headroom out of the honesty of the record
again (32 → 36 → 40 were three such purchases). The household cards can grow
tenfold without costing a first visit a byte; the thing that costs every
visitor immediately is the boot payload, and that is what the 13 MB defends.

### 4c. The KTX2 sheets and their transcoder, re-measured 2026-10-16 (T-2582)

T-2582 ships the roof relief maps, the 1904 street surfaces and the ground strip's muck as
GPU-compressed KTX2 (`js/ktx2.js`, `tools/ktx2_sheets.py`). The point is GPU memory, not
wire bytes, and the wire pays for it. Measured with `tools/measure_boot_payload.mjs --check`
on the T-2582 branch: **12.858 MB of 13.000 MB**, 0.142 MB of room. The cost over the image
path, per request, in that reading:

| what | wire | why it is there |
|---|---:|---|
| the four roof sheets as `.ktx2` over their `.webp` | +0.403 MB | UASTC data maps keep 8 bits a texel before Zstandard, where the WebPs were lossless-compressed images (1.139 MB against 0.736 MB) |
| `basis_transcoder.wasm` + `.js` | 0.251 MB | the transcoder, fetched once, the first time a `.ktx2` is asked for |
| `KTX2Loader`, `ktx-parse`, `zstddec`, `WorkerPool`, `ColorSpaces`, `js/ktx2.js` | 0.035 MB | the loader and its imports, gzip |
| **total** | **+0.689 MB** | |

What it buys, from `tools/measure_memory.mjs` with and without `--ktx2-off` on the same
build: the 1835 sheets fall from 21.3 MB to 5.3 MB of GPU memory on a desktop and to
1.3 MB on a phone; 1904's twenty-five fall from 49.3 MB to 3.1 MB on a phone.

**The room this leaves is the tightest the budget has stood.** ETC1S would halve the roof
sheets' bytes, but measured on the shingle ORM it reads 28-32 dB per channel against the
master where UASTC reads 41 dB and up (`tools/ktx2_sheets.py`), and a roof's relief is
what those maps are for. T-2583 (the wall, frontage and signboard sheets) adds more KTX2 to
the 1835 boot and will not fit beside this without a lever: the household seats in the
boot sidecars (§ 4b) are the one already named.

**The walls, re-measured 2026-10-16 (T-2588, the first piece of T-2583): 12.906 MiB of
13.000, +48 KB.** The wall relief's pair ships as KTX2 — the normal on UASTC, and the `orl`
the page used to pack from the `orm` and the basecolor, packed at convert time and put on
ETC1S at its top quality (`tools/ktx2_sheets.py` gives the measurement: 35.5-40.6 dB per
channel, where UASTC would have shipped 1.193 MB for the pair against ETC1S's 0.253 MB). A
KTX2 GPU now fetches three files a substrate in place of three WebPs:

| | before (WebP) | after (KTX2) |
|---|---:|---:|
| hewn log: normal, orm, basecolor → normal, orl | 0.968 MB | 0.644 MB |
| clapboard: the same | 0.433 MB | 0.372 MB, **and the 0.433 MB stays** |
| boot total (`measure_boot_payload.mjs`, same machine, same hour) | 13,484,866 B | 13,532,986 B |

The clapboard's three WebPs stay in the boot because `frontage.js` binds the same sheet
and still packs its grain from them. That is the lever for the next piece: frontage can
bind this KTX2 pair (its grain is a function of the `orl`'s B) and the 0.433 MB leaves the
boot (T-2589). On the phone the walls' maps fall from 5.4 MB of GPU memory to 1.4 MB
(`measure_memory.mjs`, structures' textures 6.7 → 2.7 MB with the roofs' 1.3 MB in both).

### 4d. The frontage timber's KTX2, measured 2026-10-16 (T-2589) — it fits once the walls left the WebPs

T-2589 ships the board face `frontage.js` binds (and the yard goods share) as KTX2: the
`normal_gl` the wall relief already ships (T-2588, one file that both layers bind), and two of
its own, the `orm` (ETC1S, 56 KB) and the grain the layer used to pack on the CPU (ETC1S,
89 KB). The codecs are `tools/ktx2_sheets.py` § THE FRONTAGE TIMBER.

**It did not fit while the walls stayed on their images.** `wall-relief.js` read the same
three clapboard WebPs, so they were fetched anyway and the frontage KTX2s were pure addition.
Measured then with `tools/measure_boot_payload.mjs --check` on one published tree, the
frontage `.ktx2` removed for the before: 12.861 MB before, **13.273 MB after, 0.273 over**.
The budget was not raised for it, because the bytes over were a duplicate and not the town,
and the piece waited for T-2588.

**With T-2588 merged, the frontage was the last layer reading those WebPs.** Once frontage
moves to KTX2 they leave the boot. Re-measured on the merge of this branch with `dev` at
d7dd58ce9:

| reading | boot payload |
|---|---:|
| `dev` (walls on KTX2, frontage on the clapboard WebPs; § 4c above) | 12.906 MB |
| this branch (frontage on the wall's normal plus its own `orm` and grain) | **12.639 MB, within 13.000** |

That is 0.433 MB of WebPs out and 0.144 MB of `orm` and grain in. The shared normal is
fetched once.

What it buys, from `tools/measure_memory.mjs --year 1835 --only mobile` (the before/after on
one tree, taken before the merge): total resident **628.4 → 610.3 MB**; GPU textures 100.9 →
85.9 MB; the frontage layer's textures 16.0 → 1.0 MB and the yard's 14.8 → 4.8 MB;
ArrayBuffers 241.3 → 238.3 MB, because the grain's CPU copy is no longer kept.

A further lever, not taken here: the wall's `orl` already carries what the frontage's two
own sheets do (AO and roughness in R and G, and L / mean in B, from which the grain is
1 + GRAIN_STRENGTH x (2B - 1), over GRAIN_HEADROOM). A frontage shader that read the grain
from the `orl` would fetch no clapboard file of its own and save another 0.144 MB.

### 4e. Signage's wood prepared at convert time, and the sand as KTX2, re-measured 2026-10-16 (T-2590)

`renderers/web/js/signage.js` fetched two 1024² library maps per wood sheet (the signboard
and the heavy timber: basecolor and normal, 612 KB of WebP) only to read each one down to
512², turn it a quarter and, for the basecolor, normalise its grain — on the main thread,
at every boot. `tools/web_textures.py` now writes those four results as DERIVED tiles
(`_grain.webp`, `_normal_turned.webp`, 244 KB together) and holds each pixel-identical to
the transform of its master; the four plain WebPs nothing else loaded are gone. Read in
Chromium against the old in-browser derivation: the normals within one level, the grain
within one level on average (eight at most, of 255) — the area mean of an exact halving
reads the same texels a canvas's half-size draw does.

Measured with `tools/measure_boot_payload.mjs --json`, dev and this branch each published
and read on the same runner: **13,484,865 B (12.860 MB) → 13,120,204 B (12.512 MB)**, the
same 971 requests; WebP 2.010 → 1.646 MB. That is **0.488 MB of room** where § 4c left
0.142 MB, and it is the room the wall sheets' KTX2 (T-2588) was named as lacking.
T-2588 landed first, so the two were measured together after `dev` was merged in:
`measure_boot_payload.mjs --check` reads **12.567 MB of 13.000** across 976 requests, WebP
0.646 MB and KTX2 2.107 MB. That leaves 0.433 MB of room, where T-2588 alone left 0.094 MB.
With T-2589 (§ 4d) merged in as well, re-measured on that merge with `--check`: **12.292 MB
of 13.000** across 975 requests, WebP 0.233 MB and KTX2 2.243 MB, which leaves 0.708 MB of
room where § 4d left 0.361 MB.

The sand's mean luma, which `ground-strip.js` read from the image's pixels, is derived by
`tools/ktx2_sheets.py` into `lake_michigan_dune_sand_basecolor.luma.json` (0.256117, from
every texel of the master; the old 256² canvas read was within 0.3 % of it), and the sand
ships as KTX2 beside the muck. The strip draws only under `?proof=ground`, so neither the
boot payload nor the memory meter's 1835 boot sees it.

**What this piece does NOT move: GPU memory at a normal boot.** The signage library maps
were never uploaded — they are painted into the sign atlas, a canvas built from the town's
own records, and that atlas is the layer's GPU cost before and after. No sheet's GPU
bytes fell, so `tools/memory_ceilings.json` is left where it stands; its lowering is the
wall-relief and frontage pieces' (T-2588, T-2589), which do upload their sheets.

### 4f. The frontage timber ships prebuilt, re-measured 2026-10-16 (T-2677) — and the budget is 20 MB

The owner, on T-2560: *"a big package app download that happens up front so the app is
lightning fast rendering when you are walking or flying"*; that ticket's acceptance asks for
this budget re-measured with the prebuilt files counted. Laying the frontage's boards (1.95 million vertices)
over the terrain was one main-thread task at every boot, the same for every visitor.
`tools/publish.sh` now runs the page's own `createFrontage` in Node
(`tools/prebuild_layers.mjs`, byte-equal to the page since T-2676) and writes
`data/prebuilt/1835/frontage.json` (the index: 0.28 MB) and `frontage.bin.gz`; the page
uploads those buffers instead of building them (frontage.js § THE TOWN'S TIMBER, PREBUILT).

**What the visitor downloads.** Measured with `tools/measure_boot_payload.mjs` on this
branch and on `dev` @ `2bcd059fe`, the same runner: **12.311 MB → 19.010 MB**, 981 → 984
requests; the prebuilt folder is 6.695 MB of it. The buffer is 74.5 MiB raw. It is
gzipped TWICE on disk, because deflate's 32 KB window is far shorter than the runs the timber
repeats over: one pass is 10.76 MB, the second 6.93 MB, a third no smaller. GitHub Pages
serves `.gz` as it is, so 6.65 MB is also what the live origin sends. That is half again what
a first visit carried, on purpose. On the measure tools' slow-phone network (1.6 Mbit/s) it
is about 35 s more download, started as the scene phase ends so it runs under terrain and
buildings, which take 15 s at the phone profile's CPU.

**What it buys**, `tools/measure_boot_phases.mjs --quick --phone` (4x CPU throttle, network
unthrottled, steward runner, one reading per cell; `--no-prebuilt` is the before):

| mobile · light | frontage | longest task in it | boot's longest task | ready |
|---|---|---|---|---|
| cold, built in the browser | 3,209 ms | 3,318 ms | 16,187 ms | 84.3 s |
| cold, prebuilt | 796 ms | 914 ms | 15,816 ms | 80.2 s |
| warm, built in the browser | 3,318 ms | 3,360 ms | 15,805 ms | 85.8 s |
| warm, prebuilt | 753 ms | 884 ms | 15,421 ms | 82.0 s |

The boot's longest task is not frontage's and did not move (it is in `ground`, about
16 s here). The frontage's share is now 0.9 s where it was 3.3 s. The first cut inflated
the buffer on the main thread and gave about a second of that back to `terrain`;
it inflates on a job-pool worker now (`jobs/inflate-kernel.js`).

**The tree.** 74.5 MiB raw would have taken the published tree to 373.7 MiB of its 320.
Gzipped twice it is 6.65 MiB, and the tree reads 305.9 MiB of 320.

**Why 20 MB.** 19.010 MB measured plus about the 0.7 MB of room the 13 MB budget left over
12.3 MB. The rule § 4b set still holds for everything else: a careless import or an
unmetered boot fetch still shows against under 1 MB of room. The next prebuilt layer
(T-2678, the spatial-batch chunks) has to measure its own bytes against this number and
argue its own re-set.

### 4g. The ground ships prebuilt, re-measured 2026-10-17 (T-2693) — and the budget is 29 MB

T-2678's second piece. The 1835 ground was loaded, conformed to the heightfield, cut into
223 tiles and partitioned into 9,405 pieces at every boot. That came to 3.0 s of the
terrain phase at the phone profile (T-2692's reading). `tools/publish.sh` now runs those
same functions in Node (`tools/prebuild_layers.mjs --layer ground`) and writes
`data/prebuilt/1835/ground.json` (the index, 0.80 MB) and `ground.bin.gz` (27.6 MB raw,
10.63 MB gzipped twice). The page batches the pieces and does **not** fetch the ground GLB
(terrain.js § THE GROUND, PREBUILT). Read on the published page, 669 of 669 ground
attributes over 223 tiles are byte-equal to the Node build
(`prebuild_layers.mjs --layer ground --parity --root ../../site/4d`), with zero page errors.

**What it buys**, `tools/measure_boot_phases.mjs --published --quick --phone` (4x CPU
throttle, network unthrottled, steward runner, one reading per cell).
`--no-prebuilt-ground` is the before: the frontage still comes prebuilt and the page cuts
its own ground, which is what dev did.

| mobile · light | terrain | longest task in it | boot's longest task |
|---|---|---|---|
| cold, ground cut in the browser | 8,760 ms | 4,100 ms | 16,504 ms |
| cold, ground prebuilt | 6,172 ms | 4,021 ms | 17,229 ms |
| warm, ground cut in the browser | 8,812 ms | 3,946 ms | 15,775 ms |
| warm, ground prebuilt | 6,050 ms | 4,038 ms | 16,690 ms |

The terrain phase is **2.6 s shorter cold and 2.8 s shorter warm**. Its longest task did not
move: that task is not the ground's cut, which mostly ran on the job pool already (T-2599).
The boot's longest task is not terrain's at all. Its spread between rows (15.8 to 17.2 s)
is the runner's noise on a single reading.

**What the visitor downloads.** `tools/measure_boot_payload.mjs`, the same published tree,
with and without `--no-prebuilt-ground`: **19.109 MB → 28.195 MB**, 992 → 993 requests.
The `.gz` files go 6.694 → 16.831 MB and the `.json` files gain the 0.21 MB index on the
wire. The `.glb` files go 4.885 → 3.628 MB: the published ground GLB is meshopt-packed and
costs only **1.26 MB** on the wire. (T-2692's reading guessed the prebuild could replace a
30.5 MB GLB. That figure was the source GLB in `assets/`, and the page never fetches it.)
So this is a trade of about **9.1 MB more on a first visit for 2.6 s less CPU** at the phone
profile. On the measure tools' slow-phone network (1.6 Mbit/s) that is about 48 s more
download. The download starts before the scene phase, so it runs under scene and buildings.
A warm visit, or a kept year (T-2561's pack holds `data/prebuilt/1835/`), pays nothing.

**Where the trade is refused.** A visitor who has asked to save data, or whose browser rates
the connection 3G or slower (`navigator.connection`), is never offered the prebuild. The
page fetches the 1.3 MB GLB and cuts the ground itself.

**The tree.** `tools/site_budget.py`: 289.730 MB of 320, 30.270 MB of headroom, with the
ground's 11.42 MB in it.

**Why 29 MB.** The owner, on T-2560, asked for *"a big package app download that happens
up front so the app is lightning fast rendering when you are walking or flying"*. The
ground was the next 3 s of that boot (T-2692). The number is the 28.195 MB measured plus
about the 0.8 MB of room the 20 MB budget left. § 4b's rule still holds for everything
else: a careless import or an unmetered boot fetch shows against under 1 MB of room.
**The next lever is bytes, not CPU.** The prebuild ships every vertex as float32 because
batching copies them as they are. A format that ships only the partition and lets the page
gather from the 1.26 MB GLB it already conforms would give most of the 9.1 MB back. That is
written up on T-2694, the town's other spatial-batch callers, which has to measure its own
bytes against this number and argue its own re-set.

### 4h. The distant base ships prebuilt, measured 2026-10-17 (T-2709) — inside the 29 MB

T-2705's first piece. The distant base is the field gridded every 6 m, laid again over
frontage's 105 crossing footprints and cut into 7,503 pieces of 40 m at every boot.
`tools/publish.sh` now runs those same functions in Node (`tools/prebuild_layers.mjs
--layer base`) and writes `data/prebuilt/1835/base.json` (the index, 53 KB) and
`base.bin.gz` (3.9 MB raw, 0.73 MB gzipped twice). createTerrain batches the file's
pieces in place of its own grid (terrain.js § THE DISTANT BASE, PREBUILT). Frontage is
built after the terrain, so the index carries the key of the footprints it was laid over,
and protectGroundUnder lays and cuts its own base if frontage publishes others. Read on
the published page at `light` and at `full`, 6 of 6 base attributes over 7,503 pieces are
byte-equal to the Node build, the page reports the base as prebuilt, and there are zero
page errors (`docs/measurements/T-2709-base-prebuilt.json`).

**The bytes, against § 4g's 29 MB.** `tools/measure_boot_payload.mjs`, the same published
tree with and without `--no-prebuilt-base`: **28.226 → 28.923 MB**, 999 → 1,001
requests, 77 KB of room left. The first reading was **29.037 MB**, 37 KB over the budget.
That index listed every piece's spans, 0.54 MB raw and about 0.12 MB on the wire. The base
tile now carries each piece's vertex and index counts, and the page derives the spans with
the packer's own alignment rule (`prebuiltPieceSpans`). The packer refuses to write a tile
those counts do not reproduce. That brought the index to 53 KB, and the budget is not re-set.
**The next two pieces need room this one did not have.** The streets (T-2710) are 7.1 MB
gzipped across both layouts, and the yards (T-2711) are 3.2 MB. The ground's own 0.80 MB
index would shrink the same way.

**What it buys**, `tools/measure_boot_phases.mjs --published --quick --phone` (4x CPU
throttle, network unthrottled, steward runner, one reading per cell). `--no-prebuilt-base`
is the before: the page lays and cuts its own base, as dev does.

| mobile · light | terrain | frontage | distant base, after frontage | the three |
|---|---|---|---|---|
| cold, base laid in the browser | 3,212 ms | 585 ms | 448 ms | 4,245 ms |
| cold, base prebuilt | 3,362 ms | 395 ms | 1 ms | 3,758 ms |
| warm, base laid in the browser | 3,311 ms | 504 ms | 475 ms | 4,290 ms |
| warm, base prebuilt | 3,441 ms | 401 ms | 0 ms | 3,842 ms |

The base's step after frontage is gone. Frontage is about 0.15 s shorter because it no
longer has to lay the protected grid. Terrain is about 0.14 s longer because it batches
the 7,503 pieces from the file. Net, the three are **0.49 s shorter cold and 0.45 s shorter
warm**. T-2703 quoted the base at 0.8 s on the source tree; on the published tree, where the
frontage and ground already come prebuilt, the cut measured 0.45 s, and that is what this
piece removed. The boot's ready time moved inside the runner's noise (47.2 → 47.8 s cold,
46.3 → 46.5 s warm), so no claim is made about it.

### 4i. The streets ship prebuilt, one layout at a time, re-measured 2026-10-17 (T-2710) — and the budget is 33.7 MB

T-2705's second piece (the base, § 4h, was its first). The road was laid over the heightfield and its three surfaces cut into
40 m pieces at every boot, the same for every visitor. `tools/publish.sh` now lays them in
Node with streets.js's own `streetLayoutOf` (`tools/prebuild_layers.mjs --layer streets`,
byte-equal to the page since T-2703) and writes `data/prebuilt/1835/streets.json` (the index,
0.17 MB, with each layout's counters and a hash of the records) and **one buffer per layout**:
`streets.light.bin.gz` (unridged, 10.2 MB raw, 2.86 MB gzipped twice) and
`streets.full.bin.gz` (ridged, 20.1 MB raw, 3.90 MB). A visitor fetches only the buffer
their detail draws; a change of detail across `light` lays the road in the browser as
before (streets.js § THE STREETS, PREBUILT). Read on the published page at `light` and at
`full`, 42 of 42 street attributes are byte-equal to the Node build, each batched from the
published buffer, with zero page errors (`prebuild_layers.mjs --layer streets --parity
--root ../../site/4d`).

**What it buys**, `tools/measure_boot_phases.mjs --published --quick --phone` (4x CPU
throttle, network unthrottled, steward runner, one reading per cell).
`--no-prebuilt-streets` is the before: the frontage and the ground still come prebuilt. Read
before T-2709's base landed; the road does not depend on the base, so the payload and the
gate below were re-read after merging it, and these were not.

| mobile · light | streets | ground phase | boot's longest task |
|---|---|---|---|
| cold, road laid in the browser | 1,575 ms | 33.66 s | 15,976 ms |
| cold, road prebuilt | 360 ms | 31.36 s | 16,144 ms |
| warm, road laid in the browser | 1,539 ms | 31.99 s | 15,711 ms |
| warm, road prebuilt | 304 ms | 30.73 s | 15,420 ms |

The streets layer is **1.2 s shorter cold and warm**. It runs inside the `ground` phase,
which moved by about as much; the boot's longest task is not the road's.

**What the visitor downloads.** `tools/measure_boot_payload.mjs`, the same published tree,
with and without `--no-prebuilt-streets`, with § 4h's base in it: **28.949 MB → 32.907 MB**,
1,008 → 1,010 requests (before the base: 28.227 → 32.185 MB, the same 3.96 MB).
That reading is the tool's 1280×800 desktop, which boots at `full` and so fetches the ridged
buffer (3.90 MB) and the index; a phone at `light` fetches the 2.86 MB unridged one instead.
A data-saving or 3G connection is never offered the prebuild and lays its own road, as for
the ground.

**The tree.** `tools/site_budget.py` (check.sh): 297.62 MB of 320, 22.38 MB of headroom, with
both street buffers in it (6.94 MB).

**Why 33.7 MB.** The owner's T-2560 ruling, as in § 4f and § 4g: a bigger download up front
for a town that renders fast once you are in it. The number is the 32.907 MB measured plus
the 0.8 MB of room § 4g set (the base had used all but 0.05 MB of it), so a careless import
or an unmetered boot fetch still shows against under 1 MB. **Shipping one layout, not both, is what kept this to
3.96 MB:** the two buffers are 6.94 MB together. The yards (T-2711) and the distant base
(T-2709) still have to measure their own bytes against this number. The lever § 4g names —
ship the partition, not the float32 vertices — applies here too.

### 4j. The yards ship prebuilt, re-measured 2026-10-17 (T-2711) — and the budget is 36.2 MB

T-2705's third piece. The yards' five surfaces (worn and trodden earth, the dooryard green,
the garden beds and the road earth at the doors: 1,155 fenced interiors, 86,738 cells) were
laid on the heightfield, given normals and cut into 932 pieces at every boot.
`tools/publish.sh` now runs yards.js's own `createFencedGround` in Node over enclosures.js's
own records (`tools/prebuild_layers.mjs --layer yards`, byte-equal to the page since T-2704)
and writes `data/prebuilt/1835/yards.json` (the index, 0.09 MB) and `yards.bin.gz` (28.1 MB
raw, 3.22 MB gzipped twice). The page batches the pieces when every enclosure record and the
heightfield it read hash to what the index lists, and lays its own otherwise (yards.js § THE
YARDS, PREBUILT). The fenced interiors themselves, which the sward and the gates ask, are
still the page's own. Read on the published page, 25 of 25 attributes over the 5 surfaces are
byte-equal to the Node build (`prebuild_layers.mjs --layer yards --parity --root ../../site/4d`),
with zero page errors.

The phase readings below are of one published tree: dev after T-2709, with this piece on it.

**What it buys**, `tools/measure_boot_phases.mjs --published --quick --phone` (4x CPU
throttle, network unthrottled, steward runner, one reading per cell). The row's `yards` is
the layer's own wall time (`performance.measure('yards')` in main.js, new here).
`--no-prebuilt-yards` is the before: everything else still comes prebuilt and the page lays
its own yards, which is what dev did.

| mobile · light | yards | longest task overlapping it | ground phase | ready |
|---|---|---|---|---|
| cold, yards laid in the browser | 4,140 ms | 6,057 ms | 33.5 s | 81.8 s |
| cold, yards prebuilt | 1,709 ms | 4,326 ms | 30.9 s | 79.6 s |
| warm, yards laid in the browser | 4,046 ms | 5,835 ms | 31.7 s | 80.3 s |
| warm, yards prebuilt | 1,737 ms | 4,000 ms | 28.7 s | 77.6 s |

The layer is **2.4 s shorter cold and 2.3 s shorter warm**, and the ground phase it sits in
moves by about as much. What is left of the layer is the interiors (each one's openest point
is a grid search) and the batching itself. The longest task overlapping it starts before
the layer, so it is not the yards' alone; it fell by about 1.8 s. The boot's own longest task
(15.2-15.8 s) is elsewhere and did not move.

**What the visitor downloads.** `tools/measure_boot_payload.mjs`, with and without
`--no-prebuilt-yards`, first read on dev after T-2709: **28.950 MB → 32.055 MB**, 1,008 →
1,010 requests. The `.gz` files go 17.524 → 20.597 MB (the buffer, 3.07 MB on the wire) and
the `.json` files gain the index's 0.03 MB on the wire. Re-read after merging T-2710's
streets (§ 4i) and the Navigator pieces that landed beside them, one published tree:
**32.935 MB → 36.040 MB**, 1,023 → 1,025 requests, the same 3.1 MB. So this is a trade of
about **3.1 MB more on a first visit for 2.4 s less CPU** at the phone profile, 1.3 MB per
second saved, against the ground's 3.5 (§ 4g) and the frontage's 2.8 (§ 4f): the cheapest
second the prebuild has bought. On the measure tools' slow-phone network (1.6 Mbit/s) it is
about 16 s more download. It starts before the scene phase and runs under scene, terrain and
buildings. A warm visit, or a kept year (T-2561's pack holds `data/prebuilt/1835/`), pays
nothing, and a visitor saving data or on a 3G or slower connection is never offered it.

**The tree.** `tools/site_budget.py`, on the merged tree: 300.869 MB of 320, 19.131 MB of
headroom, with the yards' 3.31 MB and both street buffers in it.

**Why 36.2 MB.** The owner's T-2560 ask is the same as § 4g's and § 4i's, and § 4i's 33.7 MB
left 0.77 MB of room, which the yards' 3.1 MB cannot fit inside. The number is the 36.040 MB
measured plus about 0.16 MB. Two readings of one tree here differed by 0.03 MB, so a little
more than that is kept, enough that the next run on this tree does not go red on noise.
§ 4b's rule still holds: a careless import or an unmetered boot fetch shows against well
under 1 MB of room. With the frontage, ground, base, streets and yards all prebuilt, T-2705's
pieces are in; the next byte this budget gives up should come from § 4g's lever (ship the
partition, not the float32 vertices) before another re-set.

### 4k. Two weeks unmeasured, then the parked wagons out of the boot — re-measured 2026-11-01 (T-3300), and the budget is 39.6 MB

The `--check` above runs in the nightly bake's desktop `1-2` smoke leg, and from 2026-10-17
every content-build bake was cancelled before it reached that leg (T-3296). So for two weeks
nothing read this number while the town grew, and the first reading since was **41.363 MB**,
1,131 requests, 5.2 MB over the 36.2 MB budget. It is a property of the tree: dev's committed
tree, published without a bake, gives the same bytes.

**What grew.** `measure_boot_payload.mjs` now keeps a reading whole (`--entries`) and compares
one with another by URL (`--against`). The T-2711 merge (`e4a98c335`), published and read the
same way, gave **36.052 MB**, 1,033 requests, against § 4j's 36.040. Against it, dev had gained
5.311 MB:

| | on the wire | where it came from |
|---|---|---|
| three parked-wagon models | +1.995 MB | T-2979, T-1789: the 1835 wagon stands (1.031 MB fine-wood farm wagon, two 0.482 MB covered wagons) |
| tree bark and leaf KTX2 | +1.860 MB | T-2743 species trees, T-3247's leaf photograph (0.952 MB leaf atlas, 0.557 + 0.351 MB bark) |
| prebuilt ground | +0.767 MB | the ground re-graded: T-3029's Green Tree Tavern, #1512's four drawings |
| walk code and styles | +0.414 MB | 78 new modules and style sheets, among them tree-model.js, street-furniture.js, the flora GPU tiers |
| everything else | +0.275 MB | GLBs, sidecars, data files, the other prebuilt layers |

**The cut: a parked vehicle is fetched when you come near it.** `parked-transport.js` loaded
every model at boot on a `full` or `balanced` tier, and drew each only within 100 m (65 m on
balanced). A first visitor stands 204-307 m from all five 1835 stands, so all 2.0 MB was
downloaded and parsed, and then hidden. With `loadWithin: 60` (main.js) a model is fetched once
the eye is within its reach plus 60 m: about 13 s ahead of the stand at the default
4.47 m/s walk. Until then the
yard's own legacy wagon holds the stand, as it already does on Light or after a failed load.
Unset, the module still loads every row at creation, so the Brougham LOD gate's assertions
stand; `tools/transport/brougham/test_lod.mjs` adds six for the deferred path. The same
published tree with the change: **41.363 → 39.368 MB**, 1,131 → 1,128 requests. The only
files that changed were the three wagon models, which no longer load, and 1 KB of code.

**Why 39.6 MB.** What is left over the old budget is the owner's own work. He asked for the
species trees (T-2743, T-3247), the parked vehicles (T-2979) and the re-graded ground, and none
of their PRs could read this number. Making the trees' textures smaller, or putting the ground
back, is a question about how the town looks. That is his decision, not a budget's, so this
re-argues the number. The number is the 39.368 MB measured plus about 0.23 MB, the same kind of
room § 4j kept. § 4b's rule still holds: a careless import or an unmetered boot fetch shows
against well under 1 MB. **The next breach is cheaper to read.** Compare it with this reading
(`--against docs/measurements/T-3300-boot-payload-entries.json`) before you build an old tree.
The levers for the next byte are unchanged: § 4g's partition in place of float32 vertices, and
then the tree atlas's resolution, if the owner asks for it.

### 4l. Five days past T-3300's room, re-measured 2026-11-06 (T-3425), and the budget is 40.2 MB

The content build's desktop `1-2` leg went red on 2026-11-04 at **39.696 MB** (run 41814891441, dev
`16dab2f5a`), and PR #1710's build read 39.697 MB the next day on a one-house diff, so the breach was
dev's own (T-3375, split into T-3425 for this number, T-3426 for the light tier at West prairie and
T-3427 for the stage-5 page error). Re-read on dev `2ab4f2c3d`, published without a bake by
`check.sh` and measured by `--against` § 4k's entries, it is **39.978 MB across 1,165 requests**:
+0.610 MB and 37 requests on T-3300's 39.368 MB in five days.

| | on the wire | where it came from |
|---|---|---|
| two shared kit sheets | +0.198 MB | T-3387 (#1736): Fort Dearborn and the Lake House in hand-made period brick. Six 1816 fort buildings and the Lake House shell carry them, so `share_glb_sheets.mjs` ships each once: `data/gltf/sheets/6d1c7abde336b776.ktx2` 0.152 MB, `b12a3da2bbcc3dc2.ktx2` 0.046 MB |
| prebuilt layers | +0.189 MB | frontage +0.133 MB, yards +0.054 MB: the town's walks, fences and yards as they grew |
| walk code | +0.175 MB | 37 new modules, most of them the people's (human-variation, human-life, human-actions, human-skin, driver-life) and the driven transport's (town-transport, transport-loop), with gardens and fort-gates |
| everything else | +0.048 MB | sidecars, signboards, GLBs, data files |

**Nothing in it is a careless import or an unmetered fetch** — § 4b's test. The largest single
arrival is 0.152 MB, every arrival is a file the 1835 street draws from where the visitor stands, and
the measurement's top fifteen are unchanged in order. Cutting any of it is a choice about how the
town looks (the fort's brick, the people's faces and build) and that is the owner's, not a budget's,
so this re-argues the number the way § 4k did: **39.978 MB measured plus 0.222 MB of room, 40.2 MB.**

**Said plainly, what 40.2 surrenders.** § 4k kept 0.23 MB of room and it lasted five days. At this
week's pace the next breach is about as far off, so this budget is now a rate meter more than a
ceiling: it says when the boot grew, and the levers that would actually turn it back remain § 4g's
partition in place of float32 vertices and the tree atlas's resolution (§ 4k). The next breach should
be read against this reading first:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3425-boot-payload-entries.json`.

### 4m. November10 actual street and the final picture group — measured re-budget

This is a conscious re-budget under AGENTS.md's standing owner ruling, not a claim that the old smoke passed. Official fresh pre-group measurement on publishedc555/source846/native9dd reads **45,932,852 wire bytes (43.804981 MiB)**,1196requests and zero request failures, with the normal3second settle. The previous40.2MiB cap is genuinely breached. The new **44.1MiB** cap leaves309,349 whole wire bytes before this group, and will be checked again after the build.

The retained native full smoke run42745792113 measured **2,657,398 triangles/6,441 calls** at desktop West prairie, over the previous2,625,000 ceiling. A fresh official six-stand Balanced sweep measured2,595,407/6,441; it does not erase the higher literal smoke reading. We price conservatively from2,657,398. The new **2,675,000** cap leaves17,602 triangles, with the existing7,800 draw-call cap unchanged.

The final three originals select29 outputs (27defaultphases and twoTremont variants) with five intended targets. Actual old-native counts exactly match the CPU accumulator counts. The proposed new counts change GreenTree by+56, officers by+144, barn by+74, palisade by-74 and commandant by+1,404 triangles. Without crediting the reduction, positive resident-mesh growth is at most1,678 triangles; a second building shadow pass would make3,356. This is geometry pricing, not a whole-frame or wire FITS claim: view/culling/animation and compressed output bytes remain post-native checks.

**Light's floor, ordinary Full, Balanced/Light Ghost, all draw-call ceilings and tier reaches remain unchanged.** Full Ghost has the separately measured correction below. No content is deleted, hidden or downgraded to meet these allowances. Raw failed full-smoke logs, both differing fresh measurements, input pins and exact CPU counts are preserved in the checkpoint. The final build must be measured; no future parcel is prepaid by these choices.

#### Full Ghost correction from the actual retained-B desktop run

The official desktop13 job at source `b9c767997c452740c6b690cf2d280d7f75c8c9d5`, with retained native `6908d896ffba7af2e99d9e5daffd1b49f3f1c9c1`, actually failed Full X-RAY at23:38: **3,737,315 triangles**, against the previous **3,675,000** allowance, an excess of62,315. Both public and frame-stat budgets agreed;8,152 calls remain below the unchanged8,900 Full Ghost draw ceiling. The old triangle allowance came from paired-parent X-RAY3,656,436 plus18,059 defended triangles, rounded up to5,000. The earlier boot/Balanced re-budget did not price this Full Ghost reading. The raw failure is retained at `/tmp/nov10-final-stockade-smoke/desktop13-original-job.log`; the job later timed out, which does not erase this actual failure.

This is an actual post-bake discovery: the before-deal pricing required by T-1674 missed Full X-RAY. The conservative geometry price below does not retroactively turn that missed view into a pre-build measurement. The concurrent waiting-carriage team does not add an1835charge: `main.js` enables stationary teams only when YEAR is1904, and the parked loader reads only `record.scenes[String(sceneId)]`. The1835manifest has five wagons and no stationary team. Confidence renders the loaded scene's opaque/ghost passes; it does not load another date's scene. Thus the new1904horses contribute zero triangles to this1835reading; no unmeasured1904Ghost fit is claimed.

Under the standing measured re-budget authority, **Full with active Ghost now allows3,750,000 triangles**. This leaves12,685 above the actual reading. That reading already includes the B geometry. As a conservative reserve, charge its positive resident-mesh growth1,678 again for three passes (5,034), giving3,742,349, then round up to25,000. This prices the observed excess without deleting or hiding faithful geometry. It is not a measured frame-time improvement, a universal camera maximum, a promised future parcel allowance or a fresh smoke PASS. The official desktop13 recovery must measure the same strict rendered≤declared and public/stat agreement checks after publication.

The shared resolver, independent policy tests and smoke pin all use the same new Full Ghost ceiling. Ordinary Full remains3,470,000, Balanced2,675,000, Light1,190,000, the inspection allowance remains4,700,000, and all existing draw-call limits, tier reaches and Light's floor remain unchanged. Leaving Ghost or hiding its last visible grade restores the original tier policy. Negative controls reject the old ceiling, an unauthorized extra triangle/call, divergent public/stat ceilings, and applying this allowance to ordinary or lower-tier views.

### 4n. Four days past § 18's room, re-measured 2026-11-14 (T-3599), and the budget is 45.2 MB

The content build's desktop `1-2` leg went red on PR #2045 (run 43612125928): **BOOT PAYLOAD OVER
BUDGET, 44.907 MB > 44.900 MB**, on a diff that only touches the 1893 monument. Re-read on dev
`d775bba81`, published by `publish.sh` and measured by `--check`, it is **44.936 MB across 1,227
requests**. The same tree with #2045's diff applied reads the same to the byte (`--against`:
+0.000 MB), so the breach is dev's own, and every PR's content build carries it. Measured against
§ 18's committed per-URL reading (T-3341's `BOOT-ENTRIES.json`, 46,888,266 wire bytes, 44.716 MB,
1,207 requests), it is **+0.220 MB and 20 requests in four days**:

| | on the wire | where it came from |
|---|---|---|
| walk code | +0.152 MB | 20 new modules, most of them the people's (human-mouth, human-waist, human-fine, human-silver) and the visitor's (sign-in and its config and CSS, narration, the window and XR controls, visitor-store, arrival-device), with transport-crossings, block-walk, house-floors and house-barriers; and growth in human-days, human-skin, human-variation, human-hair and main.js |
| the people's records | +0.063 MB | `data/humans/web/hm08_variation_persons.json`, 0.125 → 0.188 MB: T-3553's run of pictures on the Greys and the people round them (skins, fits, hair, teeth and smiles) |
| everything else | +0.004 MB | the variation kit +0.004 MB and the other people's files +0.002 MB, against the sidecars −0.004 MB |

**Nothing in it is a careless import or an unmetered fetch** — § 4b's test. The largest single
arrival is `human-mouth.js` at 0.010 MB, every arrival is code or a record the 1835 street runs
where the visitor stands, and nothing new is a texture, a mesh or a prebuilt layer. Cutting any of
it is a choice about how the town's people look and move and how the visitor signs in, and that
is the owner's, not a budget's. So this re-argues the number the way § 4l did, under AGENTS.md's
standing ruling on budgets: **44.936 MB measured plus 0.264 MB of room, 45.2 MB.** This is a
conscious re-budget, not an assertion weakened to clear a red: the check, its unit (MiB, read off
the line above) and the measurement are unchanged.

**Said plainly, what 45.2 surrenders.** At this week's pace (0.055 MB a day) the room lasts about
five days, so this is still a rate meter, not a ceiling. Every movement since § 4l has been code
and people's records, not the town's geometry, so the next lever is in `walk/js/` rather than
the prebuilt layers: modules the 1835 street imports eagerly that a first visit does not run
(sign-in, the XR controls, narration) could load on first use. That is a cut, so it is a separate
ticket, and the reading to beat is this one:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3599-boot-payload-entries.json`.

### 4o. Two days past § 4n's room, re-measured 2026-11-16 (T-3609), and the budget is 45.7 MB

The content build's desktop `1-2` leg went red on PR #2062 (run 43782254713) and PR #2080 (run
43781261707), two 1904-only diffs, at the same reading to the byte: **BOOT PAYLOAD OVER BUDGET,
45.429 MB > 45.200 MB, 1237 requests**. dev's own content build at 23:26Z on 2026-11-15 (run
43774799715) had read 45.092 MB, within budget, so the breach is dev's own and every PR's content
build carries it, as with T-3599. Re-read on dev `e6334be4c`, published by `publish.sh` and measured
by `--check --against` § 4n's committed entries, it is **45.437 MB across 1,238 requests**:
**+0.501 MB and 11 requests in two days**:

| | on the wire | where it came from |
|---|---|---|
| the 1835 townspeople's days | +0.334 MB | T-3556 (#2088), 1835's townspeople come and go from their homes and places of business: `data/humans/inside_1835.json` arrives at 0.173 MB (the people carded inside a house or shop, read by `main.js` beside the days), `data/humans/web/hm08_variation_persons_1835.json` arrives at 0.129 MB (the 1835 persons' variation records), and `data/humans/doors_1835.json` grows 0.032 MB (the doors and ways they use) |
| the people's records | +0.058 MB | `data/humans/web/hm08_variation_persons.json`: T-3553's skins and dress (a coachman's one skin on his carriage and at his door) |
| walk code | +0.108 MB | 9 new modules — the Glessner carriage ride and any horse team to drive (`coach-house.js`, 0.015 MB, and `team-drive`, T-3557), the story jaunts' staging and the 18+ tellings' fighting and wounds (`jaunt-stage`, `human-fight`, `human-blood`, T-3553 #2083/#2092), the women's finery (`human-finery`) and the Today window (`today-view`, its config and `today-geo`, T-3601) — and growth in the driven transport (`transport-loop`, `transport-interactions`, `town-transport-scene`), `fabric`, `main.js` and the people's modules |
| everything else | +0.001 MB | `loops.json`, the variation kit's index and the walk's CSS and page, against 12 files a few bytes smaller |

**Nothing in it is a careless import or an unmetered fetch** — § 4b's test. The largest single
arrival is `inside_1835.json` at 0.173 MB, and every arrival is a record or code the 1835 street
runs where the visitor stands: the townspeople's days are read at boot because the people are on
the street, going in and out of their doors, from the first frame. Nothing new is a texture, a mesh
or a prebuilt layer. Making the 1835 doors, inside and persons records load on first use, the
ticket's other route, would change how and when the townspeople appear — a figure that is not yet
read cannot be standing in its doorway when the visitor arrives — and that is the owner's choice,
not a budget's (§ 4n's caution). So this re-argues the number the way § 4n did, under AGENTS.md's
standing ruling on budgets: **45.437 MB measured plus 0.263 MB of room, 45.7 MB.** This is a
conscious re-budget, not an assertion weakened to clear a red: the check, its unit (MiB, read off
the line above) and the measurement are unchanged.

**Said plainly, what 45.7 surrenders.** Two-thirds of this growth is one parcel (T-3556) arriving
whole; without it the pace is § 4n's, about 0.08 MB a day, and the room lasts about three days.
§ 4n's lever is still the right one and still unpulled: modules the 1835 street imports eagerly
that a first visit does not run (sign-in, the XR controls, narration, and now `human-fight` and
`human-blood`, which only an 18+ telling reaches) could load on first use. That is a
cut, so it is a separate ticket, and the reading to beat is this one:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3609-boot-payload-entries.json`.

### 4p. A day past § 4o's room, re-measured 2026-11-16 (T-3624), and the budget is 46.6 MB

The content build's desktop `1-2` leg went red on PR #2125 (run 43974971949), a 1904-only diff the
1835 first visit never loads, at **BOOT PAYLOAD OVER BUDGET, 46.268 MB > 45.700 MB**. So the breach
is dev's own and every PR's content build inherits it, as it did under T-3599 and T-3609. Re-read on
dev `ab89e903c`, published by `publish.sh` and measured by `--against` § 4o's committed entries, it
is **46.341 MB across 1,331 requests**, and a second boot read the same figure. That is **+0.905 MB
and 93 requests in one day**. The new reading is committed as
`docs/measurements/T-3624-boot-payload-entries.json`.

| | on the wire | where it came from |
|---|---|---|
| the 1835 commercial core | +0.786 MB | T-3605, owner-requested: the row of 59 stores up Wells, LaSalle, Clark and Dearborn (#2110, 59 new boot GLBs, 0.359 MB), the Lake and Dearborn faces rebuilt to Gifford's Tremont drawing (#2093, 19 new GLBs, 0.122 MB), the ground behind each store laid out as stable, workshop or storehouse (#2124, `prebuilt/1835/yards.bin.gz` +0.257 MB), the boot sidecars carrying the new structures (two new parts, +0.029 MB net after the existing parts shrank 0.136 MB), and the town's fence, path and street-edge records that follow them (+0.019 MB) |
| walk code | +0.099 MB | 12 new modules (0.076 MB): the boats you can take the helm of (`vessel-model`, `vessels`, `boat-pilot`, T-3612 #2107), the burning of Fort Dearborn (`fort-fire`, T-3553 #2109/#2122), the name cards over every person (`name-cards`, T-3614 #2117), *Tell me a story* and *Ask a question* (`tales`, `tale-teller`, `tale-card`, `asks`, `ask-card`, T-3553), `today-register` and `stage-props`. Plus growth in 22 existing modules (+0.023 MB, led by `main.js`, `jaunt-stage`, `crossings` and `human-days`) |
| everything else | +0.020 MB | `data/boats/vessels_1835.json` (T-3612, 0.011 MB), `doors_1835.json` (+0.006 MB), and a few bytes across the prebuilt indices and the walk's CSS |

**Nothing in it is a careless import or an unmetered fetch** (§ 4b's test). Most of it, 0.786 of
0.905 MB, is one parcel the owner asked for: the store row and its back lots, which stand in the
street where the first visit opens. They arrive at boot because the visitor is standing among them,
and a store that loads late is a gap in the row. Under AGENTS.md's standing ruling on budgets (when
a parcel the owner asked for needs more room, the number moves and the parcel stays whole), this
re-argues the number the way § 4o did: **46.341 MB measured plus 0.259 MB of room, 46.6 MB.** This
is a conscious re-budget, not an assertion weakened to clear a red. The check, its unit (MiB, read
off the line above) and the measurement method are unchanged.

**Said plainly, what 46.6 surrenders.** Without T-3605's parcel the day's growth is the walk's
code, about 0.12 MB a day, so the room lasts about two days of that, or less if another parcel
arrives whole. § 4n and § 4o both named the lever, and it is still unpulled: modules the 1835 street
imports eagerly that a first visit does not run (sign-in, the XR controls, narration, the 18+
telling's `human-fight` and `human-blood`, and now the boat helm and the story teller) could load on
first use. It was named twice and never filed, so T-3624 files it as its own ticket, a cut measured
against this reading:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3624-boot-payload-entries.json`.

### 4q. The lever § 4n named, pulled: what the first visit imports and never runs loads on first use (T-3627, 2026-11-17)

§ 4n, § 4o and § 4p each named the same lever and left it unpulled: modules the 1835 street
imports eagerly that a first visit never runs. T-3627 pulls it. Measured on dev `46b34642`, both
trees published by `publish.sh` and read by `measure_boot_payload.mjs` one after the other on the
same machine, dev's own head reads **46.347 MB across 1,331 requests** and this change reads
**46.276 MB across 1,321 requests**: **−0.071 MB (74,419 wire bytes) and 10 requests fewer**,
every byte of it walk code. The reading is committed as
`docs/measurements/T-3627-boot-payload-entries.json`.

| left the boot | on the wire | loads now |
|---|---|---|
| the stage of an outing: `jaunt-stage`, `fort-fire`, `human-fight`, `human-blood`, `stage-props` | 0.046 MB | with the outing's own modules (`ensureJaunts`), the first time a jaunt is opened; the people's hands read the fight motions through `humans.js useFightMotions`, which that load calls |
| the story teller: `tale-teller`, `tales`, `asks`, `tale-card`, `ask-card` | 0.013 MB | when a visitor first chooses Tell me a story or Ask a question, which are still offered beside Greet from the start (`tale-actions.js`) |
| the narration player, `narration.js` | 0.007 MB | with the outing, as before; Settings offers the narrators from `narrators.js`, a copy `test_narration.mjs` holds equal, because `narration.js` must import nothing (the voicing workflow checks it out alone) |
| the headset session, `controls/xr.js` | 0.005 MB | only where the browser offers immersive VR, before the VR key is shown, so Enter VR still starts from the click; boot keeps the headset test and scale (`controls/xr-detect.js`) |
| the boat helm, `boat-pilot.js` | 0.004 MB | when a visitor first takes a boat (Take her, Stepping in); until then a boat sees nobody at the helm |
| *came back* | +0.003 MB | the three small boot halves above (0.002 MB) and the wiring in `main.js`, `humans.js`, `human-actions.js` and `settings-app.js` (0.001 MB) |

**Sign-in is not in the cut, on purpose.** § 4n listed it, but the gate is on at
chicago.polecat.live (`js/sign-in-config.js`), so a real first visitor runs `sign-in.js`; only a
local serve and automation (the measurement among them) skip it. Deferring it would lower this
meter and not what a visitor downloads, which is the thing § 4 exists to count.

**The budget stays 46.6 MB.** The cut is room, not a reason to tighten the number under every
open PR: against dev's reading the room goes from 0.253 MB to 0.324 MB, about two and a half days
of the walk's code at § 4p's pace. What remains eager is code the first frame runs. The next
reading to beat:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3627-boot-payload-entries.json`.

### 4r. Three parcels arrive in the first view, re-measured 2026-11-18 (T-3651), and the budget is 49.6 MB

Every content build's desktop `1-2` leg went red at **Enforce the first-visit boot payload budget**:
#2174 (run 44269017428) and #2149 (run 44266061718) both read **49.253 MB > 46.6 MB** on diffs the
1835 first visit never loads (a 1904 Prairie house each). So the breach is dev's own, and every PR
inherits it, as under T-3599, T-3609 and T-3624. Re-read on dev `9a36087ff`, published by
`publish.sh` and measured by `--against` § 4q's committed entries, it is **49.332 MB across 1,363
requests**, and a second boot read the same figure to the byte. That is **+3.056 MB and 42 requests
since T-3627's reading the day before**. Nothing left the boot. The new reading is committed as
`docs/measurements/T-3651-boot-payload-entries.json`.

| | on the wire | where it came from |
|---|---|---|
| a townsperson in the first view | +1.275 MB | 16 files. Philip Peck's `lod1` figure (0.210 MB) and the cloth and face sheets it shares with Bardwell, Mahoney and Mary Flynn: one 1020×1024 RGBA PNG (`sheets/a1b15bfceb53f2c5.png`, 0.801 MB), two JPEGs (0.153 MB) and eleven small `.bin` sheets (0.111 MB). T-3627's reading drew no named figure's GLB at all. The figure's files have not changed since 11-16, so what changed is that a person now stands where the first visit opens. The people work that landed in the window is the owner's T-3553 (clothes cut like their period pictures, #2165, #2171), T-3555 (distant people handed over as whole figures, #2161, #2179) and T-3644 (your own person). This reading does not bisect which of them put Peck in the first view |
| the 1835 town's wagon | +0.963 MB | `walk/transport/farm-box-master/farm-box-far.glb`, the far level of the photographic farm box the 1835 town's standing and moving wagons now are (T-3558, owner: "of course there would be more wagons all over the place in a frontier town"; 76dd37994, 2f7fca6fa). Only the far level loads at boot. Its near (5.1 MB on disk) and mid (2.2 MB) are not in the boot reading |
| the riding horse | +0.626 MB | `walk/transport/driven/horse-current26-mid.glb` (0.566 MB, the horse's mid level, T-3559/T-3560 #2134, Kevin 2026-11-17: "gallop, run") and the riding code that seats a rider: `riding`, `saddlery`, `rider-drape`, `rider-pose`, `human-seat`, `horse-rig`, `transport-ground` and `data/transport/riding/saddle_horses.json` (0.060 MB) |
| the people's code | +0.123 MB | 14 new modules and records: the clothing cutters (`human-collar`, `human-tailor-1835`, `human-frockcoat`, `human-gown`, `human-coat`, `human-sleeve`, `human-regulars`, `human-skeletons`, T-3553), the distant crowd (`crowd`, T-3555), your own person (`visitor-person`, `person-settings`, `person-portrait`, `data/humans/visitor_person.json`, T-3644) and `traffic-cards` |
| everything else | +0.069 MB | growth in 58 existing files (+0.039 MB, led by `main.js`, `transport/driven/loops.json` and `town-transport`), the walk's Barlow 600 face (`fonts/barlow-600.woff2`, 0.022 MB) and `reading-level` (0.008 MB, T-3645) |

**Nothing in it is a careless import or an unmetered fetch** (§ 4b's test), and the § 4q cut still
holds: none of the ten modules it deferred came back. Of the 3.056 MB, 2.864 MB is three parcels
the owner asked for, standing where the first visit opens: a person, a wagon and a horse in the
street. They arrive at boot because the visitor is standing among them, and a wagon or a horse that
pops in late is a gap in the scene. Under AGENTS.md's standing ruling on budgets (when a parcel the
owner asked for needs more room, the number moves and the parcel stays whole), this re-argues the
number the way § 4p did: **49.332 MB measured plus 0.268 MB of room, 49.6 MB.** This is a
conscious re-budget, not an assertion weakened to clear a red. The check, its unit (MiB, read off
the line above) and the measurement method are unchanged.

**Said plainly, what 49.6 surrenders.** Without the three parcels the window's growth is the
people's and the walk's code, about 0.19 MB, so the room lasts about a day and a half of that, or
less if another parcel arrives whole. The re-budget is now the third in three days (§ 4o, § 4p,
this one), so the next breach should go to a cut first. The heaviest candidates on this reading
were measured but not cut:

- **the wagon's far level**: 1.190 MB on disk for 10,178 triangles, of which only 0.261 MB is its
  six 256² WebP maps, even though the file is already meshopt-compressed. A far level a visitor sees
  from more than a street away should be a fraction of that.
- **the people's shared cloth sheet**: a 1020×1024 RGBA PNG, 0.801 MB on the wire, where the town's
  other figure sheets are JPEG and the library's own sheets are KTX2 (`tools/ktx2_sheets.py`).

Each is a change to an asset its own ticket qualified, so each is a cut for its owner's ticket,
measured against this reading:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3651-boot-payload-entries.json`.

### 4s. The breach went to a cut: a layer the scene does not list is never downloaded (T-3732, 2026-11-23)

§ 4r asked that the next breach go to a cut first, and it came five days later. Every PR's
desktop `1-2` leg went red at **Enforce the first-visit boot payload budget** on dev `ef2ef1ecc`
(after #2311), and PR #2300's head read the same figure request for request. Re-read on dev
`abcc5bc5d`, published by `publish.sh` and measured `--against` § 4r's committed entries, it is
**49.657 MB across 1,395 requests: +0.325 MB since § 4r**. A second named figure arrived in the
first view (Patrick Mahoney's `lod1`, 0.154 MB, with seven small cloth sheets: he drives nine of
the ten 1835 wagons in `data/transport/driven/loops.json`), plus about 30 small walk modules
(`person-card`, `teacher-route`, `photo-hunt`, `met-found`, `field-notebook` and others,
0.1 MB together) and growth in 98 files. This reading does not bisect which change put Mahoney
in the first view.

**The cut.** Chromium's JS coverage of the same boot (ready plus the 3 s settle) found nine walk
modules the 1835 first visit downloads and asks for nothing but an empty layer. Each factory,
handed no data base because 1835's scene does not list its layer, returns an empty layer having
called one or two of its dozens of functions:

| left the boot | on the wire | functions run at boot |
|---|---|---|
| `street-grid.js` (1904 carriageways, walks, alleys, parcels) | 0.028 MB | 2 of 110 |
| `railway.js` (the Illinois Central) | 0.026 MB | 2 of 86 |
| `back-yards.js` | 0.024 MB | 2 of 78 |
| `crossings.js` (the boats a visitor takes across; 1835 lists no `crossings`) | 0.023 MB | 3 of 69 |
| `coach-house.js` (Glessner's, T-3557) | 0.015 MB | 1 of 84 |
| `context.js` (the 1904 context city) | 0.013 MB | 1 of 41 |
| `front-yards.js` | 0.012 MB | 2 of 35 |
| `street-furniture.js` (the gas lamps) | 0.012 MB | 2 of 63 |
| `street-trees.js` (the parkway elms) | 0.007 MB | 2 of 24 |
| *came back* | +0.003 MB | `inert-layers.js` (0.002 MB) and the loader in `main.js` |

`main.js` now imports each of the eight layer modules only where the scene lists the layer, and
the coach house only where Glessner's record stands. Both gates are the factory's own first
test, so nothing a scene draws changes. Where the layer is not listed, the same empty layer
stands in from `renderers/web/js/inert-layers.js`, which each factory also builds its own empty
layer from, so the two cannot drift. A year that does list a layer starts its module's download
the moment the scene's layers are known, beside the boot's other fetches, so importing on demand
adds that year no round trip. `tools/test_inert_layers.mjs` (a `check.sh` step) holds each empty
layer equal to its factory's, field for field, and holds `main.js` to importing none of the nine
statically.

**This is a real saving, not a meter trick** (§ 4q's test, where sign-in was left in the cut on
purpose): a visitor to 1835 never downloads these modules at all, not later and not on first use,
because 1835 never draws them.

Measured on the same machine one after the other, dev `abcc5bc5d` reads 49.657 MB across 1,395
requests and this change reads **49.499 MB across 1,387 requests**: **−0.157 MB and 8 requests
fewer**. The reading is committed as `docs/measurements/T-3732-boot-payload-entries.json`.

**The budget stays 49.6 MB.** The cut clears the breach with **0.101 MB of room**, about a day
and a half of the walk's code at this window's pace, or less if another parcel arrives whole. The
levers § 4r named are still the next ones, both unpulled because each is its own asset's
qualified form: the wagon's far level (0.963 MB on the wire; its exporter keeps Float32 shader
attributes on purpose, `tools/transport/farm_box/export_lods.mjs`) and the people's shared alpha
sheet (`sheets/a1b15bfceb53f2c5.png`, 0.801 MB, the `lod1` hair and skin kept PNG for its alpha
by `tools/human_web_texture_inputs.py`). Next in walk code, measured but not cut: the `human-*`
dressers (`human-hair`, `human-skirt`, `human-gait`, `human-life`, about 70 KB, no function run
by ready) are called synchronously as each figure is built, so they would need a load ahead of
the first figure rather than an import on demand. The next reading to beat:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3732-boot-payload-entries.json`.

### 4t. The faces' review left the boot, and the faces stayed: re-measured 2026-11-26 (T-3775), and the budget is 49.9 MB

Every PR's desktop `1-2` leg went red at **Enforce the first-visit boot payload budget** on dev
`71566d43b`, #2369's merged head among them (job 140177125274). Re-read on dev `71566d43b`,
published by `publish.sh` and measured `--against` § 4s's committed entries, it is **49.767 MB
across 1,400 requests: +0.268 MB since § 4s**. What arrived:

| arrived at boot | on the wire | where it came from |
|---|---|---|
| the two photo-face libraries' `review.json` | 0.158 MB | `human-variation.js loadVariationKit` fetches both whenever the variation kit loads, since the owner's dev rollout of the faces in all four years (T-3767, T-3768: "Ok yes let's roll the faces out so I can see them on dev; children faces of the same type so people look consistent.") |
| the people's code | 0.064 MB | `human-trim`, `human-drape`, `human-fair`, `human-layover`, `human-pits` and `photo-face-pages` |
| the walk's code | 0.019 MB | `bug-report` and `strings/bugs` (T-3743), `controls/gamepad` (T-3749), `flight-clearance`, `graphics-settings` |
| growth | +0.031 MB | 49 existing files, led by `main.js` (+0.007 MB) |

**The cut.** Each `review.json` is the review record `tools/photo_face_library.py` writes:
source URLs, the fit's camera and residual, the scalp shells, input hashes, limits, and every
float at 17 digits. The walk reads none of that. It reads which face a person gets
(`photoFaceFor`), the face's shape values, its place on the atlas and its eyes
(`human-skin.js dressPhotoEyes`). `tools/photo_face_runtime.mjs` now writes exactly that part
beside each library as `runtime.json` (the tone that weights the draw verbatim, every other
float to six significant figures, and the sha256 of the review it was read from), and
`loadVariationKit` fetches `runtime.json`. A `check.sh` step (`photo_face_runtime.mjs --check`)
refuses a runtime file that is not what its review gives, and draws 20,000 people from each
pair to hold that every one gets the same face from either. `review.json` stays the record;
`photo_face_library.py --check` and `tools/photo_face_review.html` still read it.

| | before | after |
|---|---|---|
| `photo_faces/pilot` (256 faces) | `review.json`, 0.148 MB | `runtime.json`, 0.062 MB |
| `photo_faces/children` (16 faces) | `review.json`, 0.010 MB | `runtime.json`, 0.003 MB |

Measured on the same machine one after the other, dev `71566d43b` reads 49.767 MB and this
change reads **49.673 MB across 1,400 requests: −0.094 MB**, every byte of it the faces' review.
The reading is committed as `docs/measurements/T-3775-boot-payload-entries.json`.

**Why the number moves as well.** The cut is the review data and nothing else, and it leaves the
first visit 0.073 MB past 49.6 MB. What remains is the faces themselves (0.065 MB) and a day of
the people's and walk's code (§ 4s's room was 0.101 MB). Taking the faces out of the first view
was the other route, and it is not open: the owner asked to see them on dev in every year, a
person who changes face after the street appears is a gap in the scene, and `photoFaceFor` must
see the whole library to give a person the same face on every visit. Under AGENTS.md's standing
ruling on budgets (when a parcel the owner asked for needs more room, the number moves and the
parcel stays whole), this re-argues the number the way § 4r did: **49.673 MB measured plus
0.227 MB of room, 49.9 MB.** This is a conscious re-budget, not an assertion weakened to clear a
red. The check, its unit (MiB, read off the line above) and the measurement method are unchanged.

**Said plainly, what 49.9 surrenders.** At this window's pace (0.268 MB in three days) the room
lasts about two days. The levers § 4r and § 4s named are still the next ones and still unpulled:
the wagon's far level (0.963 MB) and the people's shared alpha sheet (0.801 MB). Measured but
not cut here: `controls/gamepad.js` (0.007 MB) runs only once a controller is connected and could
load on `gamepadconnected`; `bug-report.js` is made early on purpose, to catch a crash in boot.
The next reading to beat:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3775-boot-payload-entries.json`.

### 4u. The portraits' review left the boot too, and three days of owner work stayed: re-measured 2026-11-29 (T-3872), and the budget is 50.3 MB

Every PR's desktop `1-2` leg went red at **Enforce the first-visit boot payload budget** on dev
`7dae3b235` (job 141377384466) and on the open loop PRs behind it (#2482, job 141394171042):
`BOOT PAYLOAD OVER BUDGET: 50.121 MB > 49.900 MB`. Re-read on dev `8b2ca2a1b`, published by
`publish.sh` and measured `--against` § 4t's committed entries, it is **50.122 MB across 1,426
requests: +0.449 MB since § 4t**. What arrived and grew:

| on the wire | what | where it came from |
|---|---|---|
| 0.033 MB | `photo_faces/historical/review.json` | the residents' own portraits (T-3762, owner), fetched as the whole review by `loadVariationKit` — the class of file § 4t cut |
| 0.246 MB | the people's sheets and two 1835 figures' detailed level (`peck_philip_1835.lod3.glb`, `mahoney_patrick_1835.lod3.glb`, `sheets/1a97032aa482aeea.png` and seven small sheets) | the people's work (T-3553 people at work, the photo-face follow-ups T-3839, T-3860; all owner-requested) |
| 0.065 MB | 15 new boot modules | `human-tasks`, `task-props`, `human-motions`, `human-wear`, `human-hair-dynamics` (T-3553); `cloud-save`, `classes`, `classes-view`, `student-data`, `strings/classes` (T-3777, T-3778); `fire-crowd` (T-3816); `leaf-light`, `tree-phenology`, `rough-surface-lighting`, `strings/whatsnew` |
| 0.106 MB | 65 existing files grew | led by the pilot and children faces' `runtime.json` (+0.042 MB, the faces regenerated), `main.js`, `human-skin`, `humans`, `crowd` |

**The cut.** The portraits' library is the third photo-face library, and it came to the boot as
its review record: every face's `before_*` readings, texture and fit controls, limits, cameras and
sources. `tools/photo_face_runtime.mjs` now writes its `runtime.json` too, keeping the face fields
the other two keep plus `synthetic` and the part of each face's `historical` block the walk reads
(person and scene, identity basis, a stand-in's label, shape mode, monochrome, spectacles,
hair_style), every float verbatim because a portrait is one person's fit read value for value.
`loadVariationKit` fetches it; a person's card still opens the review for the Looks section's
basis and reference. The `check.sh` step (`photo_face_runtime.mjs --check`) now also refuses a
stale portrait file and checks that all 27 bindings find the same face with the same fields, and
`test_historical_photo_faces.mjs` still passes against the walk's loader.

| | before | after |
|---|---|---|
| `photo_faces/historical` (27 portraits) | `review.json`, 0.033 MB | `runtime.json`, 0.012 MB |

Measured on the same machine one after the other, dev reads 50.122 MB and this change reads
**50.101 MB across 1,426 requests: −0.021 MB**, every byte of it the portraits' review. The
reading is committed as `docs/measurements/T-3872-boot-payload-entries.json`.

**Why the number moves as well.** The cut leaves the first visit 0.201 MB past 49.9 MB, and what
fills that is the owner's own parcels: people doing their work in the first view, the photo faces
he asked to see in every year, cloud save and classes, and the 1871 fire night's crowd, whose
code the walk imports at boot. Under AGENTS.md's standing ruling on budgets (when a parcel the
owner asked for needs more room, the number moves and the parcel stays whole) this re-argues the
number the way § 4t did: **50.101 MB measured plus 0.199 MB of room, 50.3 MB.** This is a
conscious re-budget, not an assertion weakened to clear a red. The check, its unit (MiB, read off
the line above) and the measurement method are unchanged.

**Said plainly, what 50.3 surrenders.** At this window's pace (0.449 MB in three days) the room
lasts about a day and a half. The next levers, measured and not pulled here: the wagon's far level
(0.963 MB, `farm-box-far.glb`) and the people's shared alpha sheet (0.801 MB; Pillow's optimiser
reads it already tight, 0.822 MB re-encoded against 0.802 MB held, so it wants a format, not a
re-save); and the code that does nothing in an 1835 first visit — `fire-crowd` (1871 only, though
`fire-scenes` and `fire-clock` import its street helpers), the classroom modules before a sign-in,
`controls/gamepad` before a controller — which § 4q's pattern (load on first use) would take out
for about 0.04 MB. The next reading to beat:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3872-boot-payload-entries.json`.

### 4v. 1812's and 1904's people left the 1835 boot: a cut, not a re-budget (T-3873, 2026-11-30)

T-3873 was filed on the same breach as § 4u (50.121 MB over 49.9 MB on dev `465e548de4`), and
§ 4u's re-budget had already cleared it. But re-read on dev `8a9588f10`, published by
`publish.sh` and measured `--against` § 4u's committed entries, the first visit is **50.262 MB
across 1,441 requests, 0.038 MB under 50.3 MB**: § 4u's day and a half of room was a day, and the
next PR to add a module would have turned every desktop `1-2` leg red again. What arrived is the
walk's code (15 modules, 0.059 MB, led by `human-menswear`, `sky-clouds` and `fire-map`) and growth
in 72 files (0.102 MB, led by `data/modern/streets.json`, +0.035 MB with T-3896's 1871 streets).

**The cut.** The 1835 boot fetched two persons tables: its own (`hm08_variation_persons_1835.json`,
the town's 2,821 townspeople, T-3556) and the main one (`hm08_variation_persons.json`, 0.254 MB on
the wire). The main table is everyone else drawn in any year: 804 rows filed under 1812, 427 under
1904, 13 under 1871 and 13 under 1835 (Thomas Cook, Philip Peck, Patrick Mahoney and the ten other
named drivers and residents). An 1835 visitor draws 13 of its 1,257 rows. Every row says which
year it is drawn in, and no person id is drawn in two years, so the cut needs no judgement about
who belongs where. `tools/human_variation_kit.py` now writes each own-table year's main-table
rows into that year's own table too, row for row, and refuses to build if a person is ever drawn
in one own-table year while filed under another. `humans.js variation()` fetches only the year's
own table, and the main table in its place only if the own table cannot be read. 1812 and 1904
fetch the main table as before, and the main table is unchanged: it is still the record a
person's card reads (`main.js personFace`, on first use) and every tool reads.
`tools/test_scene_persons_table.mjs` (a `check.sh` step) holds every copied row equal to its
main-table row and holds the store to one fetch in an own-table year. The same cut takes the main
table out of 1871's boot as well, unmeasured here.

**This is a real saving, not a meter trick** (§ 4q's test): a first visit to 1835 now never
downloads 1812's and 1904's people, at boot or later, unless the visitor opens a person's card.

| | before | after |
|---|---|---|
| `hm08_variation_persons.json` | 0.254 MB | not fetched |
| `hm08_variation_persons_1835.json` | 0.130 MB (2,821 rows) | 0.131 MB (2,834 rows) |

Measured on the same machine one after the other, dev `8a9588f10` reads 50.262 MB across 1,441
requests and this change reads **50.009 MB across 1,440 requests: −0.253 MB and one request
fewer**. The reading is committed as `docs/measurements/T-3873-boot-payload-entries.json`.

**The budget stays 50.3 MB.** The room goes from 0.038 MB to 0.291 MB, about two days at § 4u's
pace. The levers § 4u named are still the next ones and still unpulled: the wagon's far level
(0.963 MB; its checker, `tools/check_farm_box_master.py`, holds every level's decoded attributes
exact to the precompressed Float32, so quantizing it means relaxing that qualification, which is
a decision about the asset rather than a cut), the people's shared alpha sheet (0.801 MB), and
walk code an 1835 first visit downloads and never calls. Chromium's coverage of this boot (ready
plus the 3 s settle) finds more than 80 walk modules with no function run, but most are the
people's dressers, which build the first figures right after ready (§ 4s), and those are not a
cut. The ones that look like one are UI opened on first use (`person-card` 0.013 MB,
`inspect-sources`, `census`, `photos-tab`, `pictures`, `liberties`, `photo-hunt`) and 1871's
`fire-map`. The next reading to beat:
`node tools/measure_boot_payload.mjs --against docs/measurements/T-3873-boot-payload-entries.json`.

## 5. What the gate does now

- **Refuses** over 416 MiB (T-3170; measured re-budgets in §8, §9, §11 and §13) — the repository-hygiene guard, not the visitor-cost
  budget; the visitor-cost budget is the 50.3 MB boot payload budget in § 4,
  enforced by `tools/measure_boot_payload.mjs --check`. The gate names
  `tools/site_budget.py` in the message so the next run does not have to invent
  the report again.
- **Warns at 90 %**, with the headroom in MB. Until T-0722 nothing said a word until the
  tree was already a wall, and the run that discovered it was a run whose finished work
  could not merge. The warning is advisory by design: it is meant to reach the queue while
  there is still room to answer it. At 416 MiB it is quiet until 374.4 MiB; on 2026-10-26 the tree reads 91.6 % (§13), so the warning is already speaking.
- **Refuses any two files in the mirror with identical content over 64 KB.** A duplicate is
  not a judgement call the way a large file is — one of the two is the file and the other
  is waste, and the answer is always a re-export, a redirect or a deletion. This class of
  waste cost 4.1 % of the budget silently for as long as both paths existed; it cannot come
  back the same way.

## 6. The next lever, measured but not pulled

Minifying the mirror's JSON — the published copies only, which are generated rather than
authored — was measured at **1.99 MB** across 1,831 files. It is not done here: it would
make the published record unreadable at its own URL, and this project publishes records
people are meant to be able to open. It is a decision about what the mirror is for, which
is the owner's, so it is a ticket and not a quiet optimisation.

## 7. The same bytes across the tree's edge — T-1828

On 2026-10-01 T-1821's Prairie Avenue image collection took the tree to **287.0 MB** of
256, and dev's gate went red with every PR behind it. `site_budget.py --dupes` saw
nothing, because it walks `site/4d/` only — and the duplicate was across that edge:
publish.sh copies the two reference browsers (`prairie-1904/`, `pre-fire/`) into the
mirror for the dev preview, while the site root already publishes their production
copies from the tracked `site/prairie-1904/` and `site/pre-fire/`. **91.7 MB** of the
mirror was byte-identical to a file at the same path under the root.

`tools/serve_from_root.py` (run by publish.sh, self-tested in check.sh) removes an asset
directory from the mirror only when **every** file in it is identical at the root, and
writes `viewer/root-served.js` so the viewer reads that directory from `/<app>/`. A
directory holding anything the root lacks stays whole — T-1821's
`research/images/files/` stays today, and moves by itself once the production copy is
refreshed to hold it. Result: **196.3 MB**, 76.7 % of budget, 59.7 MB of headroom.

The cost, stated: the root is deployed from `main`, so `/4d/dev/` previews a moved
directory at main's bytes until the next promotion. Viewer code and data never move.

## 8. Detailed Glessner surfaces — measured storage allowance, T-2226

The first full preflight refused the new surface pass at **262.262 MiB** against
256 MiB. The original 1024-pixel joint maps add **7,413,840 bytes** across the
Full and Light assets; their geometry counts remain unchanged. The complete gate
reported this as its sole failure in 890 steps. This failure is retained in the
T-2226 evidence and is not described as an initial green run.

`site_budget.py` finds no identical-file waste over 64 KiB. A read-only price of
minifying every published JSON file saves **5.435 MiB**, insufficient to cover the
6.262 MiB overrun; the readable-record decision in §6 remains untouched. The
reviewed material maps and all public research records are preserved.

The whole-tree **repository-hygiene** allowance is now **288 MiB**, with
**25.738 MiB** of measured headroom. The 90% warning still fires on this tree, and
the duplicate-content guard is unchanged. This is a declared storage re-budget,
not a change to the visitor boot allowance, Full/Balanced/Light scene limits or
the 200,000-triangle Light house ceiling. T-2227 still owns the recorded scene
performance failures and the added asset-transfer cost.

This checkout carries 129.136 MiB outside `site/4d/`; two full 288 MiB app
allowances plus that measured content total **705.136 MiB**, below the 1 GiB
platform limit recorded in §4. That is a capacity calculation using the current
checkout, not a claim that both deployment branches were rebuilt here. Future
changes still need their own gate and measured visitor costs. Exact byte counts,
alternatives and limitations are in
`docs/RESEARCH/glessner-finish-T-2226/site-budget-reprice.json`.

## 9. The Prairie houses in KTX2 — measured storage allowance, T-2595

T-2595 re-encodes the images in the 20 textured Prairie house web GLBs from JPEG to
KTX2 (`tools/ktx2_glb.py`, run by `tools/web_derivatives.sh`): UASTC level 2 with RDO
and zstd 18 for normal maps, ETC1S for colour, the recipe `tools/ktx2_sheets.py` uses for
the library sheets. The point is the phone's GPU memory, and the wire pays for it.

| | before (JPEG) | after (KTX2) |
|---|---:|---:|
| the 20 derivatives on the wire | 28,806,824 B | 53,759,924 B (+23.797 MiB) |
| their textures on a phone's GPU, by format (RGBA8 + mips → ETC2/ASTC + mips) | 1,074.6 MiB | 159.3 MiB (6.7×) |
| the published tree | ≈ 274.2 MiB | 297.968 MiB |
| `/1904/` on the phone at spawn, GPU textures, `tools/measure_memory.mjs` with and without `--ktx2-off` on one build | 510.2 MB | 384.0 MB |
| the same, whole resident estimate | 1,329.4 MB | 1,105.6 MB |

The by-format figure counts every texture of every house; the meter counts only what the
GPU was asked to upload, which at spawn on Prairie and 18th is the houses in view. Of the
126.2 MB the meter sees fall, 46.2 MB is the library sheets `--ktx2-off` also turns back
into images (T-2582's, already shipped), so about 80 MB is these houses. The 1904 phone
ceiling in `tools/memory_ceilings.json` comes down 1,450 → 1,225 MiB by its own rule,
and the desktop one 2,175 → 1,750 MiB (desktop reads 1,587.5 MB, zero page errors).

Every derivative is still smaller than its master (assertion 6 of
`tools/measure_web_derivatives.py`). Rendered at each house's reference camera from
the old and the new derivative, the ten houses that have one read 41.7-51.9 dB PSNR, the
difference visible only at 8× gain on the brick colour.

**Why not ETC1S for the normal maps too.** On one 1024² sandstone normal map (463 KB as
JPEG): UASTC with RDO is 1.14 MB at 39.2 dB, UASTC at RDO λ 4 is 919 KB at 37.1 dB, and
ETC1S at qlevel 255 is 218 KB at 31.4 dB. ETC1S would pay for itself on the wire and cost
the relief the maps exist for; the roof sheets were refused ETC1S on the same reading
(§4c). gltf-transform's own `uastc` command never applies RDO to a normal map, which is
why the encode is a tool of ours: through the CLI the same 20 houses came to 67.9 MB.

The whole-tree **repository-hygiene** allowance is now **320 MiB**, with **22.032 MiB**
of headroom. Two 320 MiB app allowances plus the 129.136 MiB of other site content total
**769.136 MiB**, below the 1 GiB platform limit. The 13 MB boot payload is untouched: no
textured house is in the 1835 boot. T-2596 (the Glessner v4 set in KTX2) has handed
some of it back, measured: the full derivative 59,126,156 → 43,829,952 B and the light
32,534,812 → 15,521,960 B (its 37 textures capped at 1024), 32,309,056 B (30.81 MiB) off
the published tree, which then read 268.87 MiB of 320 (51.13 MiB headroom). The
three-file recovery package went 152,421,884 → 120,457,725 B (25 parts → 20). Rendered
from the five reference cameras, old files against new, the re-encode reads 36.7–45.4 dB
PSNR, texture grain only (docs/RESEARCH/ktx2-v4/glessner-v4-ktx2.json).

## 10. Texture residency — T-2598

The bytes above are what a visitor downloads; this is what a phone keeps on its GPU
once they are open. Each house picture a GLB brings in is resident only within its
tier's reach of the eye and under its tier's budget, nearest first
(`renderers/web/js/texture-residency.js`, `RESIDENCY`); farther off it draws a
64-texel stand-in of itself in the same slot, so no shader recompiles.

| tier | enter | leave | budget | uploads a frame |
|---|---|---|---|---|
| full, balanced | 160 m | 200 m | 512 MiB | 16 MiB |
| light (a phone) | 70 m | 90 m | 256 MiB | 4 MiB |

The budgets come from the Prairie Avenue walk
(`node tools/measure_memory.mjs --walk prairie`, eight stations, N -3270 to N -2990):

- **phone, at the figures above** (`docs/measurements/T-2598-walk-mobile.json`):
  residency held 90.5–256.0 MiB, never over; the GL meter's textures peaked at
  **316.1 MB**, against **456.0 MB** at spawn before residency (T-2546) and 414.0 MB
  with the budget lifted at a 90/120 m reach (`T-2598-walk-mobile-reach.json`).
  At the 1800 block the reach asks about 352 MB, so the budget turns the farthest
  pictures in reach away there.
- **desktop, budget lifted** (`T-2598-walk-desktop-reach.json`): every one of the 61
  house pictures (477.2 MB) is within 200 m of the walk's middle, so 512 MiB keeps all
  of today's houses resident there and holds the line as more are refined. 384 MiB was
  tried first and turned near houses away; it was raised rather than shipped.

Captures (`--captures`, `T-2598-captures-mobile.json`): at four Glessner stands on
the phone, the frame with every picture forced resident differs from the working
frames by less than the scene's own motion between them (2.8 / 21.1 / 11.8 / 17.5 %
of pixels against 3.7 / 30.4 / 17.5 / 22.3 %).

**The other four stands, read 2026-10-17 (T-2718,** `T-2718-captures-mobile-a.json`,
`-b.json`, phone): the same holds at all four. Residency against motion:

| stand | resident | C against A or D | A against D (motion) |
|---|---|---|---|
| glessner-aloft-ne (60 m, -30°) | 40/63 | 10.96 % | 16.09 % |
| street-prairie-1600-south | 24/63 | 34.13 % | 43.28 % |
| street-prairie-1800-north | 56/63 | 30.94 % | 41.63 % |
| street-18th-east | 53/63 | 22.75 % | 34.46 % |

The aerial stand had never been read aloft: `--captures` teleported the walker to
60 m with the HUD's intent still on foot, and the next frame put the eye back on the
road, pitched 30° down at the asphalt. Its first reading was 0 px against 0 px,
which is a frame with no house in it and not evidence. The tool now flies through the
HUD first, as `goTo` does, and fails an aloft stand whose eye is not aloft when it is
read. The moving p95 frame time could not be read here: the steward runner's
SwiftShader draws one frame in seconds, so it was taken on a GPU (T-2719, below).

**The moving p95 on Prairie Avenue, read on the owner's phone 2026-10-20 (T-2719,**
`t-2719-owner-phone-1904.txt`, iPhone, Chrome for iOS, Light, Sharpness Low, 15 s a mode,
1904's walk south along Prairie Avenue's east walk). Milliseconds between draws:

| move | mode | draws | median | sd | p95 | >33 ms | >50 ms |
|---|---|---|---|---|---|---|---|
| walk | Fixed | 346 | 43 | 3.6 | **50** | 345 | 14 |
| walk | Adaptive | 378 | 40 | 4.8 | **48** | 339 | 10 |
| turn | Fixed | 430 | 32 | 10.0 | 53 | 199 | 57 |
| turn | Adaptive | 499 | 26 | 10.3 | 51 | 166 | 26 |
| flight | Fixed | 194 | 80 | 6.6 | 85 | 193 | 193 |
| flight | Adaptive | 202 | 73 | 8.1 | 90 | 201 | 201 |

T-2598's scripted walk held its texture budget on this runner; on the phone the same street
does not hold 30 fps: the walk's p95 is 48-50 ms and nearly every draw is over 33 ms. The 1835 walk on the same phone read p95 41-43 ms
(T-2733). The 1904 flight, at median 73-80 ms, is the largest cost here (T-2927).

**The 1904 memory ceilings, re-read at spawn with residency (T-2718).** The spawn
reading now lets residency finish its paced uploads before it reads (it was already
settled at both viewports: 0 pending after 3 frames + 1 s). `tools/memory_ceilings.json`
lowered to the readings by its own rule (reading + 10 %, up to 25 MiB):

| 1904 | before (T-2595) | GPU textures | now | GPU textures | ceiling |
|---|---|---|---|---|---|
| phone (light) | 1105.6 MB | 384.0 | **850.1 MB** | 117.4 | 1225 → **950 MiB** |
| desktop (full) | 1587.5 MB | 524.4 | **1393.3 MB** | 283.7 | 1750 → **1550 MiB** |

At spawn the phone holds 56 of 63 house pictures resident (62.7 of 256 MiB) and
desktop 59 of 61 (96.7 of 512 MiB). Arraybuffers rose (phone 358.5 → 372.4, desktop
710.9 → 757.2 MB); no heap snapshot was taken, so whose they are is not read here.
These stand on the GL meter that T-2558's H0 run found may read WebGL textures about
40 MiB low on one page (T-2720).

## 11. Where the 41 MiB since T-2596 went — measured storage allowance, T-2958/T-2959

On 2026-10-20 `dev` published **319.988 MiB** of the 320 MiB allowance, 0.012 MiB
left, and every PR that adds a byte to `site/4d/` failed the dataset step: #1152
(T-2951, 1812 Prairie's gable, +19 KB) and #1144 (T-2931, 1801 Prairie's pilasters)
were green on everything else. So, as T-0722 asked first: where are the bytes?

T-2596's landing commit (`363579fc5`) and `dev` at `5f787d3a7` were each published
with `tools/publish.sh` on the same runner and compared file by file. T-2596's own
reading, 268.87 MiB, was taken on its branch; its landing commit publishes at
**279.024 MiB** (292,577,925 B, 4,886 files). `dev` publishes **319.988 MiB**
(335,532,030 B, 5,118 files): **+40.964 MiB**.

| where | grew | what it is |
|---|---:|---|
| `data/prebuilt/1835/` | 21.715 MiB | ground 10.134, streets full 3.901 + light 2.860, yards 3.073, base 0.693, indexes — T-2693, T-2709, T-2710 and T-2711 moving the 1835 boot's mesh work from a phone to publish time (§4g-4j) |
| `data/gltf/` | 5.136 MiB | 1801 Prairie (3.473) and 1736 Prairie (1.501) new; the rest refinements |
| `walk/transport/` | 4.468 MiB | the period carriages, wagons, horse and harness, new |
| `data/textures/trees/` | 3.105 MiB | the grown trees' bark and leaf atlases, KTX2 and WebP — a visitor fetches one of each pair (`tree-instances.js` tries the KTX2 first) |
| `data/reader/` | 2.563 MiB | the reader overlay's indexes, new |
| everything else | 3.977 MiB | sidecars 1.153, `walk/js` 1.041, humans 0.487, liberties 0.448, the rest under 0.2 each |

**Glessner did not regress.** Its web GLB reads 41.9 in the report because the report
counts MiB: 43,829,952 B at T-2596, 43,894,180 B now (+64 KB, the entry and court
passes since); the light one 15,521,960 → 15,565,620 B.

**Nothing to hand back at this size.** `site_budget.py --dupes` finds no identical file
over 64 KiB. The prebuilt bins are already gzipped twice (`prebuild_layers.mjs`,
`GZIP_PASSES`). The tree atlases' two formats are the §4c pair, not a copy. Minifying
JSON stays refused (§6). What grew is the town and the time a phone no longer spends
building it.

**The allowance is now 384 MiB**, 64.012 MiB of headroom on this tree. Production and
the `/4d/dev/` preview each publish a tree into one Pages site (`deploy.yml`), so two
384 MiB allowances plus the **129.136 MiB** of other site content in this checkout total
**897.136 MiB**, under the 1 GiB platform limit by 126.864 MiB. That is a capacity
calculation, not a claim that both branches were deployed from here. Storage hygiene
only: the boot payload budget, frame and Light limits, the 90 % warning and the
duplicate guard are unchanged.

**What will exhaust it next, named.** The tree grew about 10 MiB a day for four days.
A prebuilt layer set for a second year is the largest single item (1835's folder is
28.7 MiB); each new textured Prairie house adds 1.5-3.5 MiB of web GLB; transport and
the reader grow with the town. When this one is spent, the arithmetic above leaves room
for raises up to about 447 MiB before the two allowances reach the Pages limit;
past that the lever is splitting the dev preview out of the production site, not a
bigger number. Byte counts: `docs/RESEARCH/site-budget-T-2958/growth.json`.

## 12. 1726 and 1730 Prairie on K01 — measured, inside §11's allowance, T-2934

T-2934 moves 1726 and 1730 Prairie from the district draft to the K01 frontage kit. Their
two web derivatives are 1,923,648 and 1,997,992 bytes against the drafts' 31,116 and
42,220: about 3.85 MiB onto the published tree. When this PR was cut that took the tree
over the then 320 MiB budget, and it raised the budget to 328 MiB; T-2958/T-2959 (§11)
landed first and set 384 MiB on the whole-tree arithmetic, so this PR asks for no raise
of its own and spends its 3.85 MiB of §11's headroom — the "each new textured Prairie
house adds 1.5-3.5 MiB" item §11 names.

Where the bytes are: of 1726's 1,923,648 bytes, 1,540,977 (80 %) are the eleven KTX2
texture sheets the K01 kit embeds in every house it builds — the K03 common brick
(208,511 with its normal map), the limestone of its sills, lintels and foundation
(639,980), the K04 tin, copper and painted-tin roofing (366,904 in six sheets), the
common buff brick (149,650) and the painted timber (176,122). The 21 K01 houses already
standing carry the same sheets each, so the tree ships them over and over. Sharing them
across houses (one copy of each sheet, the GLBs referring to it) is the durable fix and
would hand back far more than any one house costs. It is not yet a ticket: the queue stood at
its ceiling when this landed (`ticket.mjs new` refused), so the next run that frees a line
should file it from here.

## 13. Where the 61 MiB since T-2958 went — measured storage allowance, T-3170

On 2026-10-26 `dev` (`a9c5bd4a9`) published **380.885 MiB** (399,386,526 B, 5,521 files)
of the 384 MiB allowance. #1331 (T-3162, 1823 Prairie onto K01) adds a 3.43 MB textured
web GLB in place of a 47 KB draft, read **384.058 MiB** and failed the dataset step,
green on everything else. Every next textured Prairie house would fail the same way.

T-2958's `dev` (`5f787d3a7`) and today's were each published with `tools/publish.sh` in
one checkout and compared file by file. The older tree reads 320.221 MiB here (CI read
319.988; this checkout's ticket mirror is the difference). **+60.664 MiB in six days:**

| where | grew | what it is |
|---|---:|---|
| `walk/transport/` | 24.566 MiB | the standing horse (two 3.78 MB GLBs), the Brougham (near, mid and both masters), parked, fine-wood and covered wagons (two 2.97 MB liveries), the parked carriage |
| `data/gltf/` | 23.774 MiB | 21.231 new: 1729 Pullman 4.50, 1815 Sears-Meeker 3.65, 1828 3.62, 1816 Henderson 2.06, 1730 1.91, 1726 1.83 and drafts; 2.824 grown (Glessner +1.55, 1801 +0.68) |
| `data/humans/` | 6.688 MiB | the portable humans' poses, recipes and web assets |
| `data/sidecars/` | 3.463 MiB | the records of all of the above |
| everything else | 2.173 MiB | liberties 0.540, Prairie research 0.505, `walk/js` 0.297, the rest under 0.21 each |

`site_budget.py --dupes` still finds no identical file over 64 KiB. What grew is the town:
textured houses (§11's "1.5-3.5 MiB each", now 3.6-4.5 for the big ones) and transport.

**Two levers, measured but not pulled here.**

- **The same texture sheets, embedded again and again.** The 1,062 published GLBs carry
  98.410 MiB of embedded images, and only 32.102 MiB of them are distinct: **66.309 MiB
  are copies**, mostly the kit sheets §12 named (one 625 KiB K01 sheet sits in 28 GLBs,
  a 423 KiB one in 14, a 948 KiB one in 6). One copy per sheet, which the GLBs refer to
  by URI, is the durable fix, and it is worth more than every raise since §9 together.
  It changes the kit emitters, the bake and the publish checks (K36-K39), so it is its
  own piece of work.
- **Transport masters nothing at runtime reads: 7.18 MB.**
  `walk/transport/standing-horse/horse-sevket-v16-planted-standing-v1.glb` (3.78 MB;
  `standing-horses.json` names the eye-UV-v1 file), and `parked-brougham/brougham-source.glb`
  (2.49) and `brougham-mid-source.glb` (0.91), which only
  `tools/transport/brougham/check_*.py` reads, from the source tree. Leaving them out
  of the mirror is a `publish.sh` change, but the Brougham is in flight on #1335 and the
  published `LICENSES.md` names the horse master, so this PR does not do it.
  **Pulled 2026-10-27 (T-3084, with T-3088 landed):** `tools/transport-source-only.json`
  lists the masters no live model or renderer script reads, `publish.sh` leaves them out
  of the mirror, and `check_published.mjs` refuses one that is still published, is a live
  model, or is named by a renderer script. The list is the two v16 standing-horse parents
  (anatomy-v2 is the live horse) and the Brougham's two sources; the bytes stay in the
  repository for the authoring checks. The mechanism is T-2793's (#1340), taken ahead of
  that PR so the Brougham fits the 416 MiB allowance.

**The allowance is now 416 MiB**, 35.115 MiB of headroom on this tree, about 31.7 once
#1331 lands. Two 416 MiB allowances (production and the `/4d/dev/` preview) plus the
**129.136 MiB** of other site content, re-measured in this checkout, total **961.136 MiB**,
under the 1 GiB Pages limit by 62.864 MiB. The largest allowance that arithmetic leaves
is about 447 MiB. At six days' rate (about 10 MiB a day), this allowance lasts about
three days, and the next raise would take nearly all of what is left. **The next answer is
the shared sheets, not a bigger number.** Storage hygiene only, as in §11: the boot
payload budget, frame and Light limits, the 90 % warning and the duplicate guard are
unchanged. Byte counts: `docs/RESEARCH/site-budget-T-3170/growth.json`.

## 14. 416 MiB full on dev, and the ceiling read off the deployed artifact — measured storage allowance, T-3220

On 2026-10-28 `dev` (`00d814a9`) published **415.800 MiB** (5,566 files) of the 416 MiB
allowance: **0.200 MiB of headroom**, less than any textured house. Two PRs were complete
and red on the dataset step's site line alone: #1384 (T-3211, 1700 and 1706 Prairie onto
K01, +3.99 MB of web GLBs in place of their drafts) and #1408 (T-3229, walks, fences and
gates for the ten unpictured 1600-block houses, +2.10 MiB). `site_budget.py --dupes`
still finds no identical file over 64 KiB, and §13's transport-masters lever is already
pulled (T-3084). What filled the 35 MiB §13 bought in two days is the same thing §13
named: textured Prairie houses and their records.

**The ceiling, measured rather than restated.** Every raise since §8 carried the same
129.136 MiB of "other site content" forward. This one reads the deployed `github-pages`
artifact itself (`main`, 2026-10-28T07:00Z, the tar inside the artifact listed file by
file):

| where | MiB | files |
|---|---:|---:|
| `/4d/dev/` (the `dev` preview) | 415.824 | 5,765 |
| `/4d/` (production, `main`) | 326.840 | 5,304 |
| `/pre-fire/` | 47.880 | 42 |
| `/prairie-1904/` | 46.974 | 115 |
| `/rebuilding-1870s/` | 37.333 | 22 |
| the rest (`notes/`, `css/`, root pages) | 0.047 | 9 |
| **total** | **874.898** | |

Other content is **132.233 MiB**, not 129.136: the committed `site/` still reads 129.136,
but `deploy.yml` republishes `/prairie-1904/` from `chicago/prairie_1904_v1/` and that copy
is 46.974 MiB against the committed 43.876. The deployed `/4d/dev/` tree agrees with this
checkout's `publish.sh` to 0.024 MiB, so `validate.py`'s number is the right one to cap.

**The allowance is now 432 MiB.** Two 432 MiB trees plus 132.233 MiB total **996.233 MiB**,
under 1 GiB by 27.767. It leaves `dev` 16.2 MiB: #1384 and #1408 together take 6.1, and
the rest is about three more textured houses. The largest allowance 1 GiB would allow is
445.88 MiB, so at the last two days' rate (about 17 MiB a day) a further raise buys
less than a day. **This is the last raise the arithmetic can honestly make.**

**What "1 GB" means is not settled, and it matters now.** GitHub's Pages limits page says
"Published GitHub Pages sites may be no larger than 1 GB" and gives no unit. Read as
10^9 bytes (953.674 MiB), the raise is not what crosses the line: two trees at today's
`dev` (415.8 x 2 + 132.233 = 963.8 MiB) already do, and the first promotion that brings
production level with `dev` would deploy an artifact over it. Today's artifact is 874.898
MiB, so nothing has tested the line yet.

**The answer is bytes back, and it is filed: T-3232.** The 1,062 published GLBs embed
66.309 MiB of KTX2 sheets that are copies (§13). Shipping each sheet once, referred to by
URI, returns more than every raise since §9 together and brings both trees under either
reading of the limit. Storage hygiene only, as in §11 and §13: the boot payload budget,
frame and Light limits, the 90 % warning and the duplicate guard are unchanged. Byte
counts: `docs/RESEARCH/site-budget-T-3220/ceiling.json`.

## 15. Each shared sheet ships once — bytes back, not a raise, T-3232

§13 and §14 named the lever and this pulls it. On 2026-10-28 `dev` (`814ab5549`) the
1,036 GLBs under `data/gltf/` embedded **116.483 MiB** of images, of which **23.636 MiB**
were distinct: **92.847 MiB were copies** (more than §13's 66.3, because six textured
houses landed in between). Every one of them was a KTX2 kit sheet.

`tools/share_glb_sheets.mjs`, which `publish.sh` runs right after it copies `assets/web/`
into the mirror, writes each image that two or more published GLBs carry once, to
`data/gltf/sheets/<sha256 prefix>.ktx2`, and makes each of those GLBs name it through a
plain glTF external buffer (`docs/GLB-CONTRACT.md` § Compression). An image that only one
GLB carries stays embedded. Measured on that tree:

| | before | after |
|---|---:|---:|
| the 40 GLBs that share a sheet, with their 52 sheets | 169.943 MiB | 77.110 MiB |
| published tree (`validate.py`'s site line) | ≈ 416 MB | **323.30 MB** of 432 |
| the 1904 year pack | 336.8 MB | 239.4 MB |

The 1835 and 1812 packs hold no sheets, because a sheet goes only into the packs of the
years whose GLBs name it (`write_year_packs.mjs`).

**Only the published copies change.** The masters and derivatives under `assets/` are
byte for byte what the emitters and the bake wrote, so `validate.py --stale`, the re-emit
byte-identity checks and the bake see nothing new. The rewrite is declared in
`check_published.mjs` and gated by `share_glb_sheets.mjs --check` (there and in
`check.sh`): every rewritten GLB, read back with its sheets, has its source's JSON,
bufferViews and meshopt streams; every sheet is named by its own hash and held by at
least two GLBs.

**What the renderer sees is unchanged.** The image still arrives as a bufferView, so
`shared-images.js` still digests and decodes each picture once and texture residency
still re-decodes from it. The one renderer change is that `scene-loader.js` and
`terrain.js` parse a GLB with its directory as the resource path, which GLTFLoader needs
to resolve the buffer's URI. A headless 1904 boot of the published tree, before and
after, drew the same 836 meshes with the same 360 KTX2-textured. After, it fetched each
of the 52 sheets with HTTP 200, with no failed request and no page error.

Two 432 MiB allowances plus §14's 132.233 MiB stay under 1 GiB, and `dev` now has about
109 MB of headroom inside its allowance. The allowance is not lowered here, because
production still ships the copies until the next promotion.

## 16. Recorded audio moves to a shared bucket — T-3532

The expanded audio library has 40 delivery files totaling 41,173,377 bytes
(39.266 MiB). After full hash, CORS, MIME and byte-range verification, the local
development publisher replaces those files with immutable R2 URLs in its small
catalogue. Originals and authoring deliveries remain outside the published tree.
Both app revisions can refer to the same bytes without duplicating them in Pages.

The pre-integration audio pilot measured 432.044 MiB, slightly over its then-current
432 MiB ceiling. Removing only indentation from the published `data/liberties.json`
measured 431.363 MiB after compiling the audio liberties. `check_published.mjs`
requires full parsed-value equality with the readable source; no evidence records
or fields are dropped. The audio pilot did not raise the storage allowance. These
are historical local app-tree measurements, not measurements of the merged dev
build, the complete live deployment or a production promotion. The current storage
allowance is 433 MiB under the separately measured picture-delivery change in
section 17 below; the integrated audio/building tree must be measured again. The
r2.dev host remains a development endpoint; production domain/cache work is
described in AUDIO-HOSTING.md.


## 17. The four-building picture delivery: measured storage allowance, 2026-11-10

This is a conscious storage re-budget from **432 to433 MiB**, not a skipped size check. The actual clean published tree at `c5551fdd66fc79d673155a20138f7d331df51b8b` measures **432.01 MiB** in source CI42749721172, part5. It fails only the432 MiB storage line; the other seven parts pass. The five intended native WEB outputs add10,656 raw bytes net (Cobweb -1,916; GreenTree +3,516; LakeHouse +6,300; jail +2,576; Sauganash +180), and the source/sidecar additions carry their credited pictures and compiled liberties. GreenTree remains partial until its missing upper window is corrected.

The1 MiB increase gives just under1 MiB of clean-tree headroom. Using the existing deployed-artifact allowance accounting from §14, two433 MiB trees plus 132.233 MiB other content total998.233 MiB, below the established1024 MiB ceiling. This calculation is an allowance, not a new measurement or claim of production promotion. The validator still measures the full clean published artifact and fails above433 MiB. Boot payload, Full/Balanced/Light frame limits, Light's floor, the90% warning and duplicate checks do not move. Actual focused published desktop and phone qualification uses the same seven target assets, sidecars and renderer files; this validator/documentation change changes no model or renderer.

The local long-lived workspace contains additional generated materializations and is not used as the clean-artifact size reading. The quoted432.01 MiB comes from the named immutable GitHub CI job; the raw job log and native asset-cost receipts remain in the checkpoint.


### 2026-11-10 concurrent dev integration: Full Ghost allowance

T-3535 independently qualified the same measured 3,737,315-triangle Full X-RAY reading with a retained 18,059-triangle margin and a 3,760,000 allowance. Integrating that already-merged dev work retains its 3,760,000 definition and strict public/stat consistency checks, superseding this parcel's narrower 3,750,000 allowance. The original 3,750,000 qualification still passes the stricter bound and remains recorded above. The current 2,675,000 Balanced allowance from this parcel coexists with T-3535's conservative shadow-caster filter; its filter is preserved. The ordinary Full, Light, inspection, reach and draw-call policies are preserved. This is an explicit reconciliation of two measured budget decisions, not a new geometry or performance claim.


## 18. Early brick and clay relief: priced maps, 2026-11-10 (T-3341)

This is a conscious measured capacity change under the standing owner ruling in
AGENTS.md. The previous published boot measurement is 45,948,374 bytes. The new
1024-pixel shared normal and packed ORL pairs add 925,318 compressed bytes before
material statements and code: brick 315,054 + 126,350, clay 411,110 + 72,804.
The 44.1 MiB allowance had only 293,827 whole bytes left, so that allowance cannot
carry these maps. The boot allowance becomes **44.9 MiB**, giving 1,132,688 whole
bytes over the measured baseline, of which 207,370 remain after the four map
files. That remainder prices metadata and script changes. The actual final runtime
`cab4514539` measures 46,888,266 gzip-wire bytes (44.716135 MiB) across 1,207 requests,
inside 44.9 MiB with 192,796 whole bytes spare and zero failed responses. No deferred
or refused requests hide these maps. The nine new masonry requests total 927,833
wire bytes. The total 939,892-byte difference from the earlier post-B baseline also
includes concurrent upstream horse/shared-publication code; it is not all assigned
to T-3341. Exact per-URL readings are in the public packet linked from
docs/RESEARCH/early-masonry-3341.md.

The existing device policy retains 1024-pixel compressed sheets on desktop and
512-pixel sheets on a phone. The actual isolated shader proof reports 5,592,512
GPU bytes for the four Full maps and 1,398,208 for the four Light maps. The full
WebP fallback is also exercised, but its 22,369,620-byte Full GPU cost is not a
phone-memory acceptance claim. The actual unchanged-ceiling default-phone gates
pass on `cab4514539`: 1812 is 320,512,587 bytes (305.664622 MiB) of 350 MiB; 1835 is
533,963,944 bytes (509.227699 MiB) of 550 MiB. Both use Light and normal upload
release and report no page errors.

The six lossless WebPs add 1,625,354 bytes and the four KTX2 files add 925,318:
2,550,672 new map bytes, plus two small packed statements. The clean published
storage allowance therefore moves from **433 to 436 MiB**. Using the existing
allowance accounting, two 436 MiB trees plus 132.233 MiB of other content total
1,004.233 MiB, below the established 1,024 MiB ceiling. This is allowance accounting,
not a new deployed-site measurement; the clean source-CI publication remains the
storage authority. The 90 percent warning and duplicate-file guards remain active.

No native vertex, triangle or GLB is changed. Light geometry remains the floor;
ordinary Full, Balanced, Ghost, inspection and draw-call limits retain the
completed picture-group/current-dev values. Existing mapped fort recipes and
1904 material bindings are preserved. See docs/RESEARCH/early-masonry-3341.md for
the surface-disposition ruling and exact generation commands.


## Approved younger Prairie residents — T-3550 (2026-11-11)

The five owner-approved child and teen roles add about 5.26 MiB to the published tree after shared texture extraction. The preparation checkpoint measures 440.883 MiB against the adult rollout at 435.62 MiB. The storage allowance moves from 436 to 443 MiB for these exports and their younger-resident records. Using the existing allowance accounting, two 443 MiB trees plus the last measured 132.233 MiB of other content total 1018.233 MiB, below 1024 MiB. This is a storage allowance, not a new runtime load: figures remain lazy and the ordinary rotation remains bounded. Boot, Light, frame, memory, warning and duplicate checks retain their limits. The integrated publication with dev 62da0f4, all 35 younger figures and five care records measures 441.14 MiB; site validation passes with 1.86 MiB remaining under the allowance.

## Glessner's common brick — T-3564 (2026-11-13)

The owner identified the stable's south wall and the court wall's tall alley run as buff Chicago common brick in his 2026-11-12 photographs, so Glessner gained one albedo-only 2048 study beside the court's pink one (`textures/glessner-v4/common_brick_basecolor.jpg`): 623,490 B of KTX2 in the web master and 166,557 B in Light. A local part-2 gate measured the published tree at 443.1 MiB, over the 443 MiB allowance, so the allowance moves to 444 MiB. Two 444 MiB trees plus the last measured 132.233 MiB of other content total 1020.233 MiB, below 1024 MiB. Boot, Light, frame, memory, warning and duplicate checks keep their limits.

## Dev's growth under a waiting PR, 444 -> 445 MiB (2026-11-13, pending the owner's go)

#1964 waited through nine merges into dev. Merged onto dev 9af90330e, its published tree measured 444.2 MiB (local `publish.sh` + `validate.py --all`; CI gate part 7/8 read the same on 7a03e0db2), so the allowance moves to 445 MiB. Two 445 MiB trees plus the last measured 132.233 MiB of other content total 1022.233 MiB, 1.767 MiB under 1024 MiB. This is the last whole-MiB raise that fits under the accounting ceiling: the next growth needs a cut first, and the largest measured lever is still each KTX2 kit sheet shipped once instead of embedded in every house's GLB (T-3232). Boot, Light, frame, memory, warning and duplicate checks keep their limits.

## 19. One tree per site: the dev preview moves out, 445 -> 740 MiB (T-3581, 2026-11-13)

Every allowance since §8 was set by `2 x cap + other content <= 1 GiB`, because one GitHub
Pages site carried two copies of this tree: production at `/4d/` and the `dev` preview at
`/4d/dev/`. At 445 MiB that arithmetic was spent, and the dev preview had also frozen
twice in two days. Each dev deploy re-downloaded the live production artifact so it
could leave production untouched, and when that artifact expired every dev deploy
failed at `Ambiguous baseline artifacts`.

The owner chose to give the preview its own Pages site (thread "Lift the site size limit
on hosting"; Cloudflare Pages is the later step, compared in the project's hosting
plan):

| site | repository | serves | deployed by |
|---|---|---|---|
| `chicago.polecat.live` | kevinrhaas/chicago | `/4d/` production, the landing page, `/pre-fire/`, `/prairie-1904/`, `/rebuilding-1870s/` | `deploy.yml`, on an owner promotion only (#1994) |
| `dev.chicago.polecat.live` | kevinrhaas/chicago-dev | `/4d/dev/`, the `dev` branch's tree | that repository's `deploy-dev-preview.yml`, after each dev push and every 15 minutes |

**The ceiling, measured 2026-11-13.** Production's site carries this tree once plus
190.935 MiB of other content:

| other content | MiB |
|---|---:|
| landing films `site/media/` (#1829, 2026-11-07; the earlier 132.233 never counted them) | 58.589 |
| `/pre-fire/` | 47.880 |
| `/prairie-1904/` as `deploy.yml` republishes it | 46.974 |
| `/rebuilding-1870s/` | 37.333 |
| landing page, css, js, notes, research | 0.159 |

The deploy refuses an artifact over 1,000,000,000 bytes (953.674 MiB), so this tree can
be at most 762.7 MiB. **The allowance is 740 MiB**, which leaves 22.7 MiB for the landing
page to grow. The dev site carries only this tree, so it is never the binding one. On
2026-11-13 (`dev` e81a3106d) the tree measured 444.6 MiB in 7,083 files. At the last
two weeks' net rate of about 7.5 MiB a day, the room lasts about six weeks.

Storage only: the boot payload budget, the frame, Light and memory limits, the 90 %
warning and the duplicate guard are unchanged. A tree over 740 MiB needs a cut or the
host move, not another raise.

## 20. The public site's films leave Pages, 58.8 -> 6.3 MiB (T-3611, 2026-11-16)

§19 left the landing page 22.7 MiB of room on production's site, and the landing films
(`site/media/*.mp4`, #1829) were most of the landing's 58.8 MiB. The owner asked for a
multi-page public site with many more films (thread "Rebuild the public site", 2026-11-16).
Those films would not fit, so they no longer ship on Pages at all:

- The MP4s live in `site-films/` at the repository root, which `deploy.yml` never
  publishes. `.github/workflows/chicago-site-films.yml` uploads them to the media bucket
  the narration already uses (§16), under `site/films/`, on every push that changes them.
- Each file is named `<id>.<sha8>.mp4`, so a re-cut is a new URL and the bucket can cache
  forever. `site/js/films.js` (written by `tools/site_films_ingest.mjs`) names the exact
  files; the pages fall back to their poster stills when a film cannot load.
- The old landing films and stills nothing linked to any more were deleted.

Measured on this branch: the landing (everything under `site/` except `4d/` and the three
atlas viewers) is **6.3 MiB**, down from 58.755 MiB on `dev`. Of that, the film posters
(`site/media/films/`) are 2.6 MiB and the self-hosted fonts 0.18 MiB. The 740 MiB allowance
for this tree is unchanged; production's other content falls from 190.9 to about 138.5 MiB, so
the room left under the 1,000,000,000-byte deploy limit grows by the same 52 MiB.

The Observatory's year clips (`renderers/web/portal/clips/`, inside this tree) are now cut
from those same films by `tools/portal_clips.mjs` (`"film"` shots): fourteen clips, 1.34 MB,
inside `test_portal_clips.mjs`'s 5 MB cap.

## 21. Twenty-four 1871 buildings from the plates, 740 -> 746 MiB (T-3955, 2026-12-04)

The owner's "Missing 1871 buildings" ticket adds twenty-four structures on the landmark_1871
archetype (Wood's Museum's block, twelve churches, Park Row, the Marine Bank, the Fort Wayne
freight depots and others, each matched to its Chicago Illustrated plate or stereograph). Their
web GLBs publish at about 3.4 MiB, because `share_glb_sheets.mjs` ships the K02/K03/K04 maps
they embed once; their painted sheets and sidecars add a little more. With `dev`'s growth under
it, the branch's tree read 742.5 MiB in a local part-1 gate against the 740 allowance.

The allowance moves to **746 MiB**. §20 took production's other content from 190.9 to about
138.5 MiB, so 746 + 138.5 = 884.5 MiB, 69 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only: the boot payload, frame, Light and memory limits, the 90 % warning
and the duplicate guard are unchanged.

## 22. Dev at the line on its own, 746 -> 748 MiB (T-4051, 2026-12-07)

After three merges on 2026-12-07 (T-4049's sourced 1904 time-stream events, whiskers and
haircuts in the character creator, T-4052's walking-key fix), `dev`'s published tree read about
746.03 MiB by itself, so every open PR failed the storage line whatever it added. T-4051's PR
(the default Adult telling) adds about 11 KB and was the first to meet it, at 746.04 MiB.

The allowance moves to **748 MiB**: 748 + 138.5 = 886.5 MiB, 67 MiB under the deploy's
1,000,000,000-byte limit (953.674 MiB). Storage only; every other gate is unchanged.

## 23. Today's streets under the whole 1871 city, 748 -> 750 MiB (T-4117, 2026-12-10)

The owner's 9 December testing found "no street here today" at State and Thirtieth and by the
old University: today's street centre lines (`data/modern/streets.json`, T-2741) stopped at
Twenty-sixth Street and Ashland. T-4117 widens them to the whole 1871 city's extent, which adds
about 0.63 MiB; with the redrawn 1871 streets, lots and households the PR adds about 0.85 MiB, and
the merged tree read 748.12 MiB against 748 (dev about 747.3 by itself).

The allowance moves to **750 MiB**: 750 + 138.5 = 888.5 MiB, 65 MiB under the deploy's
1,000,000,000-byte limit (953.674 MiB). Storage only; every other gate is unchanged.

## 24. The 1871 interiors on the site, 750 -> 757 MiB (T-4124, 2026-12-10)

T-4124 has `publish.sh` copy the interiors (`interiors/lib`, `library`, `light`, `furniture`,
about 0.92 MiB) and the CC0 room textures (`data/textures/interiors_cc0`, about 3.72 MiB) into
the published tree, so the 1871 doors open on the site. Before T-4117's raise, its PR read
751.7 MiB against 748.

The owner said yes to the raise on 2026-12-10 ("Raise it"). The allowance moves to
**757 MiB**: 757 + 138.5 = 895.5 MiB, 58 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only; every other gate is unchanged.

## 25. The 1871 landmarks' phone twins, 757 -> 782 MiB (T-4009, 2026-12-10)

T-4009 gives each of the 256 1871 landmarks a lighter twin of the same record and phase,
`<name>.light.glb`, which a phone loads at Light (about 30% fewer triangles; the full models
are unchanged and still load at Balanced and Full). Their web derivatives add about 24 MiB to
the published tree: `share_glb_sheets.mjs` ships each texture sheet once, so a twin adds only
its geometry and its own bytes. The PR's published tree read 781.18 MiB against 757.

The owner said yes to the raise on 2026-12-10 ("Raise it"). The allowance moves to
**782 MiB**: 782 + 138.5 = 920.5 MiB, 33 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only; every other gate is unchanged.

## 26. The evening's 1871 PRs, 782 -> 790 MiB (2026-12-12)

Eleven PRs batched as #2871 (treks, ride boarding, 1871 greenery, Booksellers' Row, life
stories, newsboys and more) read 782.2 MiB together against 782; #2840 (interiors on by
default), #2869 (depot trains) and #2870 (burnt streets) each stood at the line on their own
(#2870 read 781.88).

The owner chose "Raise to 790 MB" on a decision card on 2026-12-12. The allowance moves to
**790 MiB**: 790 + 138.5 = 928.5 MiB, 25 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only; every other gate is unchanged.

## 27. Smaller fair downloads at the same 790 MiB limit (T-4377)

On the December 16 build of dev, the 1893 fair context took 2,421,825 bytes
after whitespace removal. Using the 1933 paving format brings it to 1,077,364.
The source stays in centimetre text. The mirror check decodes each surface
through the browser reader and compares the entire context with the source.

The year packs also included 5,669,567 bytes of workshop records under
`photo_faces`. All three recipes and the pilot and children review tables
remain in the repository. Visitors use the three runtime tables and the
historical review table for the reference cards. The mirror check requires
those four files and verifies their contents.

## 28. The 1871 missing places, 790 -> 795 MiB (T-4192..T-4196, 2026-12-18)

The 1871 missing places PR (#3036: the Lind Block, Hooley's, the engraved banks and blocks,
the seminaries, the Home for the Friendless, West Market Hall, the Couch tomb, the Catholic
Cemetery, the Clarke and Bellinger houses and the town's animals) adds about 7 MiB with its
phone twins; its published tree read 791.13 MiB against 790 once merged with dev.

The owner's decision card on 2026-12-18 (recommended "Raise to 795 MB"). The allowance moves
to **795 MiB**: 795 + 138.5 = 933.5 MiB, 20 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only; every other gate is unchanged.

## 29. Batch #3073, 795 -> 798 MiB (2026-12-19)

Dev stood at 794.2 MiB once the 1933 fifth round (#3079) landed. Batch #3073 (#3034 fair
treks, #3068 1893 cable-car sidewalks, #3072 Woodlawn street trees, #3075 1871 gas shades,
#3076 the walk-in Prairie Avenue houses, #3077 the ball game's fourth round, #3078 the 1893
hall visitors) read 795.2 MiB against 795, and #3064 (the 1893 peoples' villages, Battleship
Illinois and caravels) and #3059 (the 1871 leftovers) add about 0.8 MiB more.

The owner's decision card (recommended "Raise to 798 MB"). The allowance moves to
**798 MiB**: 798 + 138.5 = 936.5 MiB, 17 MiB under the deploy's 1,000,000,000-byte limit
(953.674 MiB). Storage only; every other gate is unchanged.

## 30. The evening's people and furniture PRs, 798 -> 800 MiB (T-4296, 2026-12-24)

Dev stood at about 794.8 MiB. The photographed faces' close-up tiles (#3251, T-4296: 408 WebP
tiles, 3.0 MiB) read 797.82 MiB against 798 with dev under them, 0.18 MiB of headroom. Still
in flight: furniture batch #3257 (2.24 MiB of models, which go to the media host, and 0.13 MiB
on the site), the 90-piece furniture batch after it (taken as the same shape, about 0.2 MiB on
the site) and the 1871 table lamps (#3259, 0.01 MiB). Together they would read about 798.2.

The owner's decision card (recommended "Raise to 800 MB"; the other choices were 803, keeping
798 and re-saving the close-ups softer for about 1.1 MiB, and keeping 798 and holding #3251).
The allowance moves to **800 MiB**: 800 + 138.5 = 938.5 MiB, 15 MiB under the deploy's
1,000,000,000-byte limit (953.674 MiB). Storage only; every other gate is unchanged.

## 31. The photographed faces' workshop pictures stay home, 48.9 MiB (T-4296, 2026-12-25)

A read of where the tree's bytes are (`tools/site_budget.py`) found 57 MiB under
`data/humans/web/photo_faces`, and most of it was pictures no published page asks for:

| pictures | files | MiB | who reads them |
|---|---:|---:|---|
| isolated hair pages, `page_NN_hair_{full,light}.png` | 52 | 34.09 | the bake and its review only |
| each face's source portrait, `<id>_source.jpg` | 411 | 13.59 | the bake only |
| half-size face pages, `page_NN_face_light.jpg` | 26 | 1.17 | nothing (the far crowd draws `faces_light.jpg`) |

The walk draws a photographed face from its library's crowd sheet (`faces_light.jpg`), its
page (`page_NN_face_full.jpg`, the one file `runtime.json` names for a page) and, up close,
its close-up tile; the character creator reads `thumbs.jpg`; a stand-in's card shows its
`_reference.jpg`. No script, style sheet, page or data file in the published tree names any
of the three kinds above except the historical review table's own records of them, and the
year packs, which list every published file. So each year a visitor kept for offline use
carried 51.2 MB (48.85 MiB) the page could never open.

`publish.sh` now leaves the 489 files out, as §27 left out the recipes and review tables.
They stay in the repository, where `photo_face_library.py --check` still holds each to its
hash. `check_published.mjs` checks membership both ways: a picture the runtime table names,
the crowd sheet, the thumbnails and a reference must be published, and a workshop picture
must not be. Measured on `dev` 2123743d2: 795.73 -> 746.88 MiB, and each year pack 51.2 MB
smaller (1904: 544.6 -> 493.3 MB); with §30's close-up tiles the tree reads about 750. The
allowance stays at §30's 800 MiB. Storage only; every
other gate is unchanged, and no pixel a visitor sees moves.

## 32. The Glessner house's full model leaves the site, 795.3 -> 761.3 MiB (T-4640, 2026-12-25)

The owner, 2026-12-25, on a tree at 795 of 798 MiB: *"Yes you can do this"*, to moving large
files to the media storage, and then *"can we use the existing media repo"*. So the existing
media host is used as it is: the R2 bucket the audio (§ 16), the films (§ 20), the narration and
the furniture already load from, at its present address. Nothing was bought and no DNS changed.

**What moved.** One file: `data/gltf/glessner_house__as_built_1887.glb`, 35,670,040 bytes
(34.018 MiB), the largest file on the site. Only Full detail draws it. Its lighter model
(5.0 MiB), which every other tier and every phone draws, stays on the site, and so do the
shared sheets both models name.

| | MiB |
|---|---|
| dev's tree, 2026-12-25 (9a476d653) | 795.29 |
| the same tree as a deploy uploads it | 761.27 |
| budget (unchanged by this section) | 798 |

**How it is served.** `tools/hosted-assets.json` lists the model; `tools/hosted_assets.mjs
--stamp` records its published bytes (the web derivative as `share_glb_sheets.mjs` rewrote it)
by SHA-256; `.github/workflows/chicago-4d-hosted-assets.yml` uploads that object as
`media/<sha256>.glb` and reads it back from the public address, by plain requests and from a
real browser on the production and dev origins. `publish.sh` writes `data/hosted-assets.json`,
and the page (`renderers/web/js/published-assets.js`) asks the media host for a listed model,
holds the answer to the listed hash and size, and parses it against its site address, so its
sheets are still read from the site.

**The mirror is whole; a deploy leaves the file out.** `publish.sh` still writes the model into
`site/4d`, so the gate, every harness and a page on localhost load it as before (the host
allows only the two site origins, and the page does not ask it from any other). Both deploys
(`deploy.yml` here, kevinrhaas/chicago-dev) run the bare `write_year_packs.mjs SITE` as their
last listing of the tree they upload; that is where a hosted model leaves the tree, and only a
file that is byte for byte the hosted object is removed. `publish.sh` passes `--mirror`.
`validate.py` and `site_budget.py` count what a deploy uploads, so they leave the same file out
(`tools/hosted_models.py`).

**If the host refuses.** The page asks the model's own site address next. A kept year answers
there, because the offline download stores the hosted bytes under that address
(`year-pack.js`, the pack's `hosted`), and so does any tree that still holds the file. If
neither answers, the house is drawn with its lighter model and the page's problem list says
so. A model whose mirror bytes are not the stamped ones (a re-bake, a change in what it shares)
is left out of the catalogue and stays on the site in every tier until it is stamped and
uploaded; `hosted_assets.mjs --check` fails the gate with the command.

**The address is one setting.** `tools/audio-hosting.json` `public_base`. Cloudflare calls the
bucket's `r2.dev` address a rate-limited development endpoint, and it has been production's
media address since § 16. A custom domain needs the domain to be a zone in the same Cloudflare
account (a CNAME from another DNS provider needs their Business plan); `polecat.live`'s DNS is
at GoDaddy and stays there by the owner's word, so the address is unchanged. Moving later means
changing that one line and running the hosting workflows: the objects are named by content.

**Photo-face pages** (the other candidate) were measured again and left: once PR #3251 stops
publishing the workshop pictures, about 8 MiB of them is still published.
