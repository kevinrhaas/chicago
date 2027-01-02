#!/usr/bin/env bash
# Copy the publishable tree into site/. The repo's Pages workflow publishes ONLY
# site/, so anything not copied here does not ship — which is deliberate: the
# uncompressed GLB masters, the research dossiers and the raw dataset all stay
# in the repo and out of the payload.
#
# THIS SCRIPT IS THE ONE WRITER OF site/4d/. The mirror is generated and
# untracked (T-0938), and the residents layer is shipped MINIFIED here and nowhere
# else, so no other tool may write those paths. When synthesize_resident_research.py
# wrote them too — pretty-printed — whichever ran last decided whether the gate was
# green, and `bash tools/publish.sh` on an untouched dev turned tools/check.sh red on
# four files whose parsed values were identical (T-0933).
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/audio_hosting.mjs --validate

# The three v4 GLBs (master, full web, light web) are losslessly packed in committed archive parts.
# Restore only missing ignored outputs; divergent existing bytes fail with repack
# guidance. This never derives a mesh or replaces a derivative with its master.
python3 tools/recover_glessner_v4.py --materialize

# ---------------------------------------------------------------------------
# THIS SCRIPT DOES NOT DERIVE OR REPLACE assets/web/ — ROADMAP K38.
# The explicit three-file package materialization above writes only absent,
# ignored outputs whose exact source bytes and hashes are already committed.
#
# It used to be. Any master newer by mtime than its derivative was copied
# through, here, into the TRACKED source tree and then into the mirror. The
# intent was right — run `generators/build.py` alone and `assets/web/` goes
# stale, which once cost a debugging round when a rebuilt building kept
# rendering with its old confidence values — but the response was wrong twice:
#
#   * it SHIPPED THE UNCOMPRESSED MASTER, silently. Measured: two assets copied
#     through this way added 1,212,760 bytes to the payload, and the entire dev
#     gate printed CHECK PASS. A master copied over its own derivative has that
#     master's triangles, node identity, attributes, bounding box and materials,
#     and a byte count that is equal rather than larger, so every assertion in
#     tools/measure_web_derivatives.py passed it. Assertion 8 exists now and
#     catches exactly this, from ANY writer.
#   * and it made a publish step mutate the repository, which is the one thing
#     the mirror contract says publish does not do.
#
# So the detection stays and the writing goes. This refuses BEFORE it writes
# anything, names the files and names the command that fixes them.
#
# AND THE DETECTION IS NO LONGER AN mtime SCAN — ROADMAP K39. It was one, and K38
# recorded its own residual in as many words: mtime is a conservative trigger, not a
# complete one, because on a fresh clone `git checkout`'s write order makes every
# master older than its derivative (measured: 334 of 334). So the scan was silent on
# exactly the tree a steward run starts from, and the stale derivative it was written
# to catch — a master rebuilt with the same geometry and different _CONFIDENCE values —
# went past it and past assertions 1-8 alike.
#
# tools/web_derivatives.sh records the sha256 of the master it compressed as it writes
# each derivative, and assertion 9 in tools/measure_web_derivatives.py compares that
# hash to the master in the tree. So staleness is answered from CONTENT here now, and
# this simply runs the gate: it is the same question, asked by the thing that already
# knows how to ask it, and running the whole gate also means a publish cannot ship a
# tree whose derivatives fail any of the other eight.
# ---------------------------------------------------------------------------
mkdir -p assets/web
if ! python3 tools/measure_web_derivatives.py --gate --quiet; then
  echo "" >&2
  echo "REFUSING TO PUBLISH — the derivatives this would mirror do not answer for" >&2
  echo "themselves against the masters in the tree (see the failures above). The site" >&2
  echo "would carry a building the repository no longer describes, and publishing it" >&2
  echo "is how that becomes invisible." >&2
  echo "" >&2
  echo "Each failure names its own remedy; both of the common ones are regenerations:" >&2
  echo "   tools/web_derivatives.sh --only <name>       # a stale or unrecorded file" >&2
  echo "   python3 tools/measure_web_derivatives.py --write-baseline   # only if the" >&2
  echo "     # passthrough set moved — a master that compresses bigger stays a copy" >&2
  exit 1
fi

SITE="../../site/4d"
# Owner-requested Prairie research browser also travels with the dev preview.
python3 ../prairie_1904_v1/tools/publish.py "../../site/4d/prairie-1904"
# Keep the pre-fire reference UI available for review before production promotion.
bash ../pre_fire_v1/tools/publish.sh
mkdir -p "$SITE/pre-fire"
cp -R ../../site/pre-fire/viewer ../../site/pre-fire/maps ../../site/pre-fire/media "$SITE/pre-fire/"
# The site root already publishes both browsers' production copies, so any asset
# directory that is byte-identical there is read from there instead of shipped a
# second time (T-1828: 91.7 MB of a 287 MB tree, the 31 MB it was over budget).
python3 tools/serve_from_root.py "$SITE" ../../site
mkdir -p "$SITE/data/gltf" "$SITE/data/sidecars"

# renderer
if [ -d renderers/web ]; then
  rm -rf "$SITE/walk"
  cp -a renderers/web "$SITE/walk"
  # T-3532: only verified, content-addressed audio leaves this mirror. The
  # source recordings remain local; the app catalogue points to the media host.
  node tools/audio_hosting.mjs --publish "$SITE"
  # T-2793: these historical/canonical masters have no live model or demo
  # consumer. Keep every source byte for authoring and physical checks, while
  # shipping the selected web deliveries. Year packs are built later from this
  # finished mirror; check_published.mjs also refuses a live reference here.
  python3 - "$SITE" <<'TRANSPORT_SOURCE_ONLY'
import json
from pathlib import Path
import sys

policy = json.loads(Path('tools/transport-source-only.json').read_text())
if policy.get('schema') != 1 or not policy.get('reason'):
    raise SystemExit('Invalid transport source-only publication policy')
for name in policy['files']:
    relative = Path(name)
    if (relative.is_absolute() or '..' in relative.parts
            or not name.startswith('transport/') or relative.suffix != '.glb'):
        raise SystemExit('Unsafe transport source-only path: ' + name)
    if not (Path('renderers/web') / relative).is_file():
        raise SystemExit('Transport authoring source must remain present: ' + name)
    (Path(sys.argv[1]) / 'walk' / relative).unlink(missing_ok=True)
TRANSPORT_SOURCE_ONLY
  # T-3750: the Architecture site, for expert users (the owner, 2026-11-26: "expose the
  # architecture site and building kit … separate link/site"; open to anyone with the link).
  # Its page came over with the renderer; its data is derived here from the kit, structure
  # and sidecar records, and its specimens and studies copied beside it. Houses' models are
  # read from data/gltf/, so no building ships twice. /4d/architecture/ is its short address.
  python3 tools/architecture_site.py "$SITE/walk/architecture"
  mkdir -p "$SITE/architecture"
  cat > "$SITE/architecture/index.html" <<'ARCHITECTURE_DOOR'
<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Architecture · 4D Chicago</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>location.replace('../walk/architecture/' + location.hash);</script>
<meta http-equiv="refresh" content="0; url=../walk/architecture/"></head>
<body><p><a href="../walk/architecture/">Open the Architecture site</a></p></body></html>
ARCHITECTURE_DOOR
fi

# T-4124 (the owner, 2026-12-10, asked whether the site build should carry the interiors folder
# so 1871 doors open on /4d/dev/: "Add it"): the walkable interiors, on by default in 1871 since
# Kevin's "Yes turn interiors on by default" (2026-12-11; ?interiors=0 turns them off). The page
# finds them beside data/ (main.js: new URL('../interiors/', dataBase)), so the code and data the
# page fetches go to interiors/ and the materials library's textures to data/textures/, where the
# asset base finds them in this layout. Only what interior-entry.js loads ships: the modules, the
# room library, the lamps and the furniture kits (the generators' shells and exteriors stay home,
# but T-4440: 1904's house shells ship, since its Prairie Avenue houses are planned in the page,
# and T-4579: so do the 1835 and 1812 exteriors, since those towns' buildings are planned there too).
rm -rf "$SITE/interiors"
for part in lib library light furniture landmarks shells exteriors; do
  if [ -d "interiors/$part" ]; then
    mkdir -p "$SITE/interiors/$part"
    cp -a "interiors/$part/." "$SITE/interiors/$part/"
  fi
done
# The period-furniture collection's GLBs (interiors/furniture/generated, about 65 MB) are fetched from
# the media host (models.json hosting + glb.media, put there by chicago-4d-furniture-host.yml), so they
# stay out of the site and its size budget (docs/SITE-BUDGET.md); the repo keeps them for local tools.
rm -rf "$SITE/interiors/furniture/generated"
# T-4076/T-4077: the rooms behind the 1871 town's windows, baked from the library and its planner
# (tools/bake_fake_rooms.mjs: an atlas of every room kind, day and lamplit, and each form's table of
# which kind stands behind which window); renderers/web/js/fake-rooms-1871.js reads them.
node tools/bake_fake_rooms.mjs --out "$SITE/interiors/fake-rooms" --year 1871
if [ -d assets/textures/interiors_cc0 ]; then
  rm -rf "$SITE/data/textures/interiors_cc0"
  mkdir -p "$SITE/data/textures"
  cp -a assets/textures/interiors_cc0 "$SITE/data/textures/interiors_cc0"
fi

# The changelog is authored inside the app (the What's-new tab imports it, and
# a page under walk/ cannot import from this publish mirror). Manager and the
# polecat.live launcher fetch it from <site>/js/changelog.js, though, so mirror
# it to that URL — it is a fleet-parsed contract path and must not move.
#
# AND IT IS MIRRORED ONCE, NOT TWICE — T-0722. The line above used to be the
# SECOND copy: `cp -a renderers/web "$SITE/walk"` had already carried the
# authored file to walk/js/changelog.js, so the mirror shipped the same 1.31 MB
# under two URLs. That is 4.1 % of the whole 32 MB budget spent on a byte-for-byte
# duplicate, and it grows twice as fast as the record does — every entry costs the
# payload double. It is what put dev at 31.999 MB with nothing left for a PR.
#
# So the real file goes to the fleet-parsed path, and walk/js/changelog.js becomes
# a re-export of it. `whatsnew.js` imports `./changelog.js` and cares only that
# CHANGELOG and LATEST_VERSION come back; ../../js/changelog.js resolves inside the
# mirror, where the fleet path is guaranteed to exist. Nothing under renderers/web
# changes: the dev tree still holds the authored file at the path the app imports,
# which is the whole reason the changelog is authored inside the app (a page under
# walk/ cannot import from a mirror that does not exist yet in the dev tree).
if [ -f renderers/web/js/changelog.js ]; then
  mkdir -p "$SITE/js"
  cp -f renderers/web/js/changelog.js "$SITE/js/changelog.js"
  # …and the SECOND published path takes a re-export of it rather than a second
  # copy. tools/stamp-changelog.mjs owns both forms (it is the writer of this
  # file), so the shim's text lives in exactly one place; calling it here is what
  # keeps publish.sh from being a second hand-kept copy of the same fact.
  # tools/check_published.mjs carries the TRANSFORMED row that says why the walk
  # copy is allowed to differ from its source, and tools/validate.py refuses any
  # two published files over 64 KB that hold identical bytes, so the duplicate
  # cannot come back the way it arrived.
  node tools/stamp-changelog.mjs --write-mirrors
fi

# The ticket board, for Manager and any fleet reader (T-0030): tickets.json is
# generated by tools/ticket.mjs and mirrored verbatim here.
#
# BUILT FIRST, NOT ASSUMED PRESENT (T-0937). Neither `tickets/tickets.json` nor the
# mirror is committed any more — they conflicted on every branch, because a run's
# first act is `ticket.mjs claim` and that rewrites both before any work is done, and
# GitHub's merge runs no driver to reconcile them (T-0857). So a fresh clone has
# neither file, and the old `[ -f ]` guard would have published nothing at all and
# said nothing about it. `board` is a pure function of tickets/*.md and costs
# milliseconds; running it here is what keeps /4d/tickets.json a real URL.
[ -f tickets/QUEUE.md ] || bash tools/tickets.sh || true   # the tickets are their own repo (2026-09-23)
node tools/ticket.mjs board >/dev/null
cp -f tickets/tickets.json "$SITE/tickets.json"

# Web-derivative assets only — never the masters. assets/web/ is produced by
# tools/web_derivatives.sh (which tools/bake.sh calls and nothing else does);
# the staleness of that directory against assets/gltf/ is settled at the top of
# this script, and this copies what is there rather than deciding it.
#
# The mirror is a MIRROR, not an accumulator. Copying in without clearing out
# means a retired asset ships forever: the 108 __recommended_1835.glb placeholders
# were deleted from the source tree and kept being published for as long as anyone
# ran this script. Clear the directory so a deletion propagates the way an edit does.
rm -rf "$SITE/data/gltf"
mkdir -p "$SITE/data/gltf"
if compgen -G "assets/web/*.glb" > /dev/null; then
  cp -f assets/web/*.glb "$SITE/data/gltf/"
fi
# The structure VERSIONS' derivatives (T-1727), under their own subtree so a sidecar's
# `gltf/versions/<id>/<label>/…` resolves here exactly as `gltf/<name>` does. Copied
# whole; the renderer fetches one only when an address asks for that version, so they
# cost the boot nothing. Their freshness is `validate.py --stale`'s version check.
if [ -d assets/web/versions ]; then
  cp -a assets/web/versions "$SITE/data/gltf/versions"
fi
# EACH SHARED TEXTURE SHEET SHIPS ONCE (T-3232). A kit's sheets are embedded in every
# house built on the kit — one K01 sheet sat in 28 GLBs — so an image two or more of
# these GLBs carry is written once to data/gltf/sheets/ and each GLB names it as an
# external buffer. Only the published copies change; check.sh's
# `share_glb_sheets.mjs --check` reads every rewrite back to its assets/web source.
node tools/share_glb_sheets.mjs "$SITE"
# T-4640: which of these models the media host serves, written after the sheets are
# shared because the hosted object is the model as it is published. The files stay in
# this mirror; a deploy leaves them out (tools/hosted_assets.mjs, docs/SITE-BUDGET.md § 32).
node tools/hosted_assets.mjs --publish "$SITE"

# EVERY MAP BELOW SHIPS AS ITS LOSSLESS WEBP (T-1973), not its PNG master: the same
# pixels in about a third fewer bytes, held pixel-identical to the master by
# `tools/web_textures.py --check` in the gate. These are boot bytes — every visitor
# downloads them before standing in the street (docs/SITE-BUDGET.md § 4). The ground
# strip's two basecolors further down stay PNG: they load only under ?proof=ground.
#
# The two roof coverings' relief maps (T-1488). `renderers/web/js/roof-relief.js`
# resolves them against the ASSET base — ../../assets/ in the dev tree, ../data/
# in the published one — so they land here under data/textures/ and the same
# relative URL answers in both. FOUR FILES AND NOT SIXTEEN: the module binds
# `normal_gl` plus the packed `orm`, so the basecolor, height16, metallic,
# roughness, ao and normal_dx of each covering stay in the repository and out of
# the payload. material.json travels with them because the renderer reads the
# tile rate (`span_m`) off it rather than holding a constant of its own —
# leaving it behind is roofs with no relief on the deployed site while the dev
# tree shingles every one of them, which is the scenes/, fauna/ and residents/
# failure again.
for covering in roof_boards_weathered; do
  src="assets/textures/chicago_1835_pbr/roofs/$covering"
  dst="$SITE/data/textures/chicago_1835_pbr/roofs/$covering"
  mkdir -p "$dst"
  cp -f "$src/material.json" \
        "$src/${covering}_normal_gl.webp" \
        "$src/${covering}_orm.webp" \
        "$src/${covering}_normal_gl.ktx2" \
        "$src/${covering}_orm.ktx2" \
        "$dst/"
done
# THE SHINGLE IS A WALL-STYLE PAIR SINCE T-3041: each riven shingle carries its own
# tone, which roof-relief.js reads as the wall's albedo ratio (wall-relief.js
# loadSubstrate). The KTX2 path fetches the normal, the packed `orl` and its
# statement; the canvas path the normal, orm and basecolor WebPs it packs from.
src="assets/textures/chicago_1835_pbr/roofs/wood_shingles_weathered"
dst="$SITE/data/textures/chicago_1835_pbr/roofs/wood_shingles_weathered"
mkdir -p "$dst"
cp -f "$src/material.json" \
      "$src/wood_shingles_weathered_normal_gl.webp" \
      "$src/wood_shingles_weathered_orm.webp" \
      "$src/wood_shingles_weathered_basecolor.webp" \
      "$src/wood_shingles_weathered_normal_gl.ktx2" \
      "$src/wood_shingles_weathered_orl.ktx2" \
      "$src/wood_shingles_weathered_orl.json" \
      "$dst/"
# THE .ktx2 BESIDE EACH (T-2582): the same map GPU-compressed by
# tools/ktx2_sheets.py. A visitor downloads ONE of the pair — the KTX2 where the GPU
# takes a block format, the WebP otherwise (js/ktx2.js) — so both ship.

# The street edge's board face (T-1815) — `renderers/web/js/frontage.js` binds
# its grain to every plank, stoop and post the layer lays. Same asset-base
# rename and the same reason as the roof relief above. FOUR FILES: the relief
# pair, material.json for the tile and the mean roughness, and the basecolor,
# which the layer reads only for its luminance ratio (the albedo modulation) —
# the timber's own colour stays on the vertex.
#
# The walls' relief (T-1963) — `renderers/web/js/wall-relief.js` binds the same
# board face to every clapboarded wall, and the hewn log face to every laid-log
# wall, and packs each one's albedo ratio from the basecolor at load. The same
# four files of each sheet, so the board face above already serves both layers.
# And, since T-2588, the pair GPU-compressed: the normal and the `orl` that
# tools/ktx2_sheets.py packs at convert time, with the statement of the mean
# roughness it was packed with. A GPU that takes a KTX2 fetches those three and
# none of the WebPs; any other falls back to the four files and packs in the page.
for face in clapboard_board_face hewn_log_face; do
  src="assets/textures/chicago_1835_pbr/walls/$face"
  dst="$SITE/data/textures/chicago_1835_pbr/walls/$face"
  mkdir -p "$dst"
  cp -f "$src/material.json" \
        "$src/${face}_normal_gl.webp" \
        "$src/${face}_orm.webp" \
        "$src/${face}_basecolor.webp" \
        "$src/${face}_normal_gl.ktx2" \
        "$src/${face}_orl.ktx2" \
        "$src/${face}_orl.json" \
        "$dst/"
  # And every other KTX2 sheet tools/ktx2_sheets.py writes for the face: since T-2589
  # the board face's `orm` and the grain frontage.js used to pack from the basecolor,
  # beside the normal it shares with the wall.
  for k in "$src"/*.ktx2; do [ -f "$k" ] && cp -f "$k" "$dst/"; done
done

# T-3341: the early town's brick and clay relief. The shared normal/ORL pairs
# use the same packing, fallback and material statements as the wood walls.
for face in chicago_clay_brick_lime_mortar cat_and_clay_chimney; do
  src="assets/textures/chicago_1835_pbr/masonry/$face"
  dst="$SITE/data/textures/chicago_1835_pbr/masonry/$face"
  mkdir -p "$dst"
  cp -f "$src/material.json" \
        "$src/${face}_normal_gl.webp" \
        "$src/${face}_orm.webp" \
        "$src/${face}_basecolor.webp" \
        "$src/${face}_normal_gl.ktx2" \
        "$src/${face}_orl.ktx2" \
        "$src/${face}_orl.json" \
        "$dst/"
done

# The T-1797 ground strip's two library substrates — `renderers/web/js/ground-strip.js`,
# drawn only under `?proof=ground`. Same asset-base rename and the same reason as
# the roof relief above: material.json carries the metric tile the strip reads.
# TWO FILES AND NOT TEN: the strip binds the basecolor only (the library's
# ground normals are flat — the strip's relief is its own grit tile), and the
# height, ORM and loose channels stay in the repository.
for ground in wet_prairie_muck lake_michigan_dune_sand; do
  src="assets/textures/chicago_1835_pbr/ground/$ground"
  dst="$SITE/data/textures/chicago_1835_pbr/ground/$ground"
  mkdir -p "$dst"
  cp -f "$src/material.json" \
        "$src/${ground}_basecolor.png" \
        "$dst/"
  # Each one's KTX2 (T-2582, the sand's T-2590), and the sand's mean luma, derived
  # from its master by tools/ktx2_sheets.py because a compressed texture has no
  # pixels for ground-strip.js to read it from.
  [ -f "$src/${ground}_basecolor.ktx2" ] && cp -f "$src/${ground}_basecolor.ktx2" "$dst/"
  [ -f "$src/${ground}_basecolor.luma.json" ] && cp -f "$src/${ground}_basecolor.luma.json" "$dst/"
done

# The signboards' wood (T-1836). `renderers/web/js/signage.js` lays the grain of
# these two library sheets under the lettering atlas and builds its relief and
# roughness atlases from their normals, resolving them against the same asset
# base as the roof relief above. THREE FILES OF EACH SHEET: the grain tile (the
# basecolor's grain only, never its tone) and the quarter-turned normal, both
# derived from the masters by tools/web_textures.py (T-2590), plus material.json
# for the metric span. Missing on the deployed site, the boards fall back to flat
# paint with a recorded problem — a loss nobody would see as an error, which is
# why it is here.
for sheet in props/signboard_weathered timber/heavy_timber_weathered; do
  name="${sheet#*/}"
  src="assets/textures/chicago_1835_pbr/$sheet"
  dst="$SITE/data/textures/chicago_1835_pbr/$sheet"
  mkdir -p "$dst"
  cp -f "$src/material.json" \
        "$src/${name}_grain.webp" \
        "$src/${name}_normal_turned.webp" \
        "$dst/"
done

# The grown trees' leaf and bark atlases (T-2743). `renderers/web/js/tree-instances.js`
# resolves them against the asset base as the roof relief above does. Missing here, every
# tree in every year draws untextured, with a recorded problem.
mkdir -p "$SITE/data/textures/trees"
# Each with its .ktx2 beside it: a visitor downloads one of the pair (js/ktx2.js).
cp -f assets/textures/trees/bark_grain.webp "$SITE/data/textures/trees/"
for map in leaf_atlas bark_basecolor bark_normal; do
  cp -f "assets/textures/trees/$map.webp" "assets/textures/trees/$map.ktx2" "$SITE/data/textures/trees/"
done

# scenes, sidecars, datum (the renderer needs the origin for sun position).
# Keep the scenes/ subdirectory — the renderer fetches data/scenes/<year>.json,
# and flattening it here 404s the published build while the source tree works.
mkdir -p "$SITE/data/scenes"
cp -f data/scenes/*.json "$SITE/data/scenes/" 2>/dev/null || true
rm -f "$SITE"/data/[0-9]*.json
cp -f data/datum.json "$SITE/data/"
# T-3993: Go to's places drawn by layers (tunnel entrances, depots, docks…), main.js fetches
# data/goto/<scene>.json; generated by tools/build_goto_places.mjs.
mkdir -p "$SITE/data/goto"
cp -f data/goto/*.json "$SITE/data/goto/"
# T-2741: today's streets (the City of Chicago's centrelines, clipped by
# tools/build_modern_streets.py), which the compass readout and the maps show in every year.
mkdir -p "$SITE/data/modern"
cp -f data/modern/streets.json "$SITE/data/modern/"
# T-3674: the on-site tour (js/onsite.js), fetched only when Window mode starts in its year.
mkdir -p "$SITE/data/onsite"
cp -f data/onsite/*.json "$SITE/data/onsite/"
# T-4301: the timed sounds of people's recorded lines (js/human-lip-timings.js), one file a set of
# recordings, fetched when the first of them is about to be heard.
mkdir -p "$SITE/data/lips"
cp -f data/lips/*.json "$SITE/data/lips/"
# T-2200 frozen metric/photo comparison, consumed by the isolated review page.
mkdir -p "$SITE/data/comparisons/glessner"
cp -f data/comparisons/glessner/*.json "$SITE/data/comparisons/glessner/"
# The liberties list the Evidence panel reads. Derived from docs/LIBERTIES.md,
# which itself stays out of the payload.
# T-3532: preserve every evidence/liberty value while omitting JSON indentation
# in delivery (about 700 KiB). The source remains readable; parity is structural.
python3 - "$SITE/data/liberties.json" <<'COMPACT_LIBERTIES'
import json
from pathlib import Path
import sys
value = json.loads(Path('data/liberties.json').read_text())
Path(sys.argv[1]).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')
COMPACT_LIBERTIES
# The reader's overlay (T-2825): the edits that say each research note of the records a page
# reads as authored — plants, wildlife, households and a person's card, a firm's record, a
# building's card — without a ticket number, a record id or a file path. DERIVED HERE, not
# committed (data/reader/ is ignored), from the records as they stand, so it never lags a
# note; js/reader-text.js fetches a family's file the first time one of its records opens.
# A failure stops the publish: a page without its overlay shows the builders' notes.
python3 tools/compile_reader_text.py >/dev/null
mkdir -p "$SITE/data/reader"
cp -f data/reader/*.json "$SITE/data/reader/"
# The pictures of each building, for the card's Images tab (T-2389). DERIVED HERE, not
# committed: the Prairie library and data/sources/ change under other tickets, so the
# file is made from what this tree holds at the moment it ships. Fetched by the card on
# first need; a failure here would leave every card's tab saying its index is offline.
python3 tools/compile_pictures.py >/dev/null
mkdir -p "$SITE/data/pictures"
cp -f data/pictures/*.json "$SITE/data/pictures/"
cp -a data/pictures/1871-plates "$SITE/data/pictures/"
cp -a data/pictures/1812-plates data/pictures/1835-plates "$SITE/data/pictures/"
# The 1893 districts' places carry their pictures with the scene (compile_pictures.py add_city_places).
rm -rf "$SITE"/data/pictures/1893_*-plates
cp -a data/pictures/1893_*-plates "$SITE/data/pictures/"
# The building summaries the Inspect app reads (T-2635): one file per scene, compiled from
# the authored data/summaries/ records by the same gate check.sh runs, so a record the gate
# refuses stops the publish rather than reaching a visitor. DERIVED HERE, not committed
# (data/inspect/ is ignored): it resolves source citations and the people directory, which
# other tickets change. Every scene gets a file, empty or not, so the app's fetch never 404s.
python3 tools/compile_summaries.py --build >/dev/null
mkdir -p "$SITE/data/inspect"
cp -f data/inspect/*.json "$SITE/data/inspect/"
# The town census the gate screen shows — buildings standing and people housed
# (T-0036). Derived by tools/town_census.py and re-derived by tools/check.sh; the
# gate fetches it, so leaving it out of the mirror is a 404 on the deployed site
# while the dev tree counts the town perfectly — the scenes/, fauna/ and
# residents/ failure, a fourth time.
cp -f data/town_census.json "$SITE/data/"
# The town's completion audit (T-1964), which the same Evidence -> City card reads
# for its completion row — the four joins and the tiers' shares (T-1967). Derived and
# re-derived by tools/audit_town_completion_1835.py; fetched, so mirrored.
mkdir -p "$SITE/data/render"
cp -f data/render/town_completion_1835.json "$SITE/data/render/"

# The derived town-ordinance limits the building card reads (T-0334). Derived by
# tools/derive_hay_limits.py and re-derived by tools/check.sh; renderers/web/js/
# ordinances.js fetches it at data/reconstruction/1835_hay_limits.json, so leaving
# it behind here is a 404 on the deployed site and a card missing a row while the
# dev tree shows it — the scenes/, fauna/ and residents/ failure again.
mkdir -p "$SITE/data/reconstruction"
cp -f data/reconstruction/1835_hay_limits.json "$SITE/data/reconstruction/"

# And the compiled agency relation the same card reads (T-1041). Derived by
# tools/compile_agencies.py and re-derived by tools/check.sh; agencies.js fetches it
# at data/reconstruction/1835_agencies.json from BOTH the building card and the person
# card, so leaving it behind is one 404 and two cards silently missing a relation the
# register has held since T-0410.
cp -f data/reconstruction/1835_agencies.json "$SITE/data/reconstruction/"

# And the profile of the known population (T-1160). Derived by
# tools/profile_population_1835.py and re-derived by tools/check.sh; population.js
# fetches it at data/reconstruction/1835_population_profile.json to render the
# Evidence hub's "The town's people" topic, so leaving it behind is a 404 and an
# Evidence tile that counts zero on the deployed site while the dev tree shows ten.
cp -f data/reconstruction/1835_population_profile.json "$SITE/data/reconstruction/"

# And the reconstruction order book (T-1166). Derived by
# tools/build_order_book_1835.py and re-derived by tools/check.sh; orderbook.js
# fetches it at data/reconstruction/1835_reconstruction_order_book.json to render the
# Evidence hub's "Reconstructing the town" topic — the progress view the three
# reconstruction bands fill — so leaving it behind is a 404 and a tile that counts
# zero on the deployed site while the dev tree shows seven.
cp -f data/reconstruction/1835_reconstruction_order_book.json "$SITE/data/reconstruction/"

# And the address book (T-1491). Derived by tools/seat_known_1835.py and re-derived by
# tools/check.sh; people.js fetches it at data/reconstruction/1835_address_book.json so
# that a household card can say where its household stood and at which rung. Leaving it
# behind is a 404 and 1,186 cards reading "No known address" with nothing after it —
# which is the sentence this file exists to replace.
cp -f data/reconstruction/1835_address_book.json "$SITE/data/reconstruction/"

# Terrain: the epoch registry, the traced river vectors, and the field the
# renderer samples. The two bounded fair grids ship as lossless runs at their
# binary URLs, with their storage named in the matching published metadata.
mkdir -p "$SITE/data/terrain"
cp -f data/terrain/epochs.json \
      data/terrain/shoreline_states.json \
      data/terrain/shoreline_disagreement_bands.geojson \
      "$SITE/data/terrain/"
if [ -d data/terrain/epochs ]; then
  rm -rf "$SITE/data/terrain/epochs"
  cp -a data/terrain/epochs "$SITE/data/terrain/epochs"
  node tools/pack_heightfields.mjs "$SITE"
fi

if [ -d data/sidecars ]; then
  rm -rf "$SITE/data/sidecars"
  cp -a data/sidecars "$SITE/data/sidecars"
  # The household notes off the boot path (T-2151): each seated record ships its
  # households slim and their reasoning beside it in households/<id>.json, which a
  # card fetches when it opens. check.sh gates the shipped form against the source.
  node tools/defer_household_notes.mjs --site "$SITE/data/sidecars"
  # Then the boot copies (T-2315): every scene's sidecars packed against each other,
  # so a value hundreds of records repeat — a citation, a family's reasoning — loads
  # once at boot instead of once per record. The records themselves stay whole at their
  # URLs; scene-loader.js reads boot/ and rehydrates. check.sh gates each boot copy back
  # to its record.
  node tools/pack_boot_sidecars.mjs --site "$SITE/data/sidecars"
  # Share repeated keys and source IDs only inside on-demand source details.
  # The mirror check decodes every file with the reader used by the walk.
  node tools/pack_source_edges.mjs
fi

# Vegetation: the flora manifest plus every zone and palette file it names. The
# renderer fetches exactly what index.json names and never probes, so a zone file
# left behind here is an HTTP 404 on the deployed walkthrough while the dev tree
# renders perfectly — the same failure the scenes/ subdirectory once caused.
# tools/validate.py --site checks the manifest against what actually landed here.
# The population layer. `data/residents/` carries no geometry by design (L1: no
# human figures), so nothing here is drawn — but the building card now names the
# households attached to a structure, and the Evidence panel and any future "who
# lived here" view read the manifest and the household records straight off the
# site. Until this line existed the whole layer stopped at the repo: ninety-six
# researched people that a visitor had no way to reach, which reads exactly like
# work that was never done.
# PUBLISHED MINIFIED, AND ONLY HERE. The residents layer is 1,380 hand-annotated
# household records whose notes run to paragraphs, and at indent=1 it was 8.8 MB of
# the 32 MB the published tree is allowed — the tree measured 31.999 MB on 2026-09-05
# and the next resident pass of any size could not land. Whitespace is the one thing
# in it a visitor never reads: the renderer fetches these with response.json(). The
# authored files under data/residents/ are untouched and stay diff-readable.
if [ -d data/residents ]; then
  rm -rf "$SITE/data/residents"
  cp -a data/residents "$SITE/data/residents"
  python3 - "$SITE/data/residents" <<'MINIFY'
import json, sys
from pathlib import Path
for q in Path(sys.argv[1]).rglob("*.json"):
    q.write_text(json.dumps(json.loads(q.read_text(encoding="utf-8")),
                            ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
MINIFY
  # …and the letter-list cohort ships PACKED (T-0438): 773 records whose fill passes
  # wrote the same paragraphs onto nearly every one came to 9.30 MiB as one file each.
  # The roster holds each repeated string once and a shard per initial holds the
  # records; the per-record files leave the mirror, the renderer reads the cohort
  # through js/letter-list-roster.js, and check_published_residents.mjs unpacks every
  # record and holds it deep-equal to its source. The repository's records are untouched.
  python3 tools/pack_letter_list.py "$SITE/data/residents"
fi
# A later scene's own household cards (data/residents_<scene>/, T-2702) — 1904's 71
# Prairie Avenue households, 1812's one — are what a person's card in Inspect › People
# reads (T-3265): its directory row points at the household file, and the record is
# what the card renders. T-4189: omit indentation in the mirror, as for
# 1835. check_published.mjs holds the parsed records to the authored files.
for own in data/residents_*/; do
  [ -d "$own/households" ] || continue
  name=$(basename "$own")
  rm -rf "$SITE/data/$name"
  mkdir -p "$SITE/data/$name"
  cp -a "$own/households" "$SITE/data/$name/households"
  # T-3521: each person's story as written for a reader, which the card reads beside them.
  [ -f "$own/stories.json" ] && cp -a "$own/stories.json" "$SITE/data/$name/stories.json"
  # First-person versions are separate from the stories written for a reader.
  [ -f "$own/own_words.json" ] && cp -a "$own/own_words.json" "$SITE/data/$name/own_words.json"
done

# The business layer. 196 firms compiled from the register — and 166 of them
# have no roof in this town, so a card in the Businesses directory is the ONLY
# place a visitor can reach them. `businesses/index.json` is what the directory
# lists; each `biz_*.json` is fetched when its card opens. Leave this out and the
# section is empty on the deployed site while the dev tree fills it — the
# scenes/, fauna/, residents/ and frontage/ failure, a sixth time. Copied
# verbatim, not minified as the residents are: 1.2 MB is nothing against the
# budget, and a byte-identical mirror is one the publish gate can check by
# comparison rather than one that needs a transform rule and a gate of its own.
if [ -d data/businesses ]; then
  rm -rf "$SITE/data/businesses"
  cp -a data/businesses "$SITE/data/businesses"
fi

# The enclosure layer — fence lines, yards and pens, drawn by
# renderers/web/js/enclosures.js straight from these numbers. It carries no GLB
# by design (an enclosure is a perimeter, not a footprint), so this copy is the
# whole of the layer's payload: leave it out and the fences are a 404 on the
# deployed site while the dev tree draws them perfectly — the same failure the
# scenes/ subdirectory and the fauna directory each caused once already.
if [ -d data/enclosures ]; then
  rm -rf "$SITE/data/enclosures"
  cp -a data/enclosures "$SITE/data/enclosures"
fi

# T-3332 — the night lights (renderers/web/js/night-lights.js): window hours and the
# lamps outside, per scene. A scene lists `night_lights` in its layers to fetch one.
if [ -d data/night_lights ]; then
  rm -rf "$SITE/data/night_lights"
  cp -a data/night_lights "$SITE/data/night_lights"
fi
# T-4032 — the naked-eye stars (renderers/web/js/night-sky.js), from the Yale Bright Star
# Catalogue by tools/build_bright_stars.py. Only the stars: ephemeris_checks.json stays home.
if [ -f data/sky/bright_stars.json ]; then
  mkdir -p "$SITE/data/sky"
  cp -f data/sky/bright_stars.json "$SITE/data/sky/bright_stars.json"
fi
# T-4162 — the Milky Way's light (night-sky.js), from NASA Goddard SVS's Tycho sky map by
# tools/build_milky_way.py (93 KB).
if [ -f data/sky/milky_way.png ]; then
  mkdir -p "$SITE/data/sky"
  cp -f data/sky/milky_way.png "$SITE/data/sky/milky_way.png"
fi
# T-3737 — the house numbers (renderers/web/js/house-numbers.js): each house's street number on
# its front door, per scene, generated by tools/place_prairie_1904_house_numbers.py.
if [ -d data/house_numbers ]; then
  rm -rf "$SITE/data/house_numbers"
  cp -a data/house_numbers "$SITE/data/house_numbers"
fi
# T-4033 — the documents a visitor can read where they lie (renderers/web/js/readables.js), per
# scene with their shipped pictures, generated by tools/readables.py.
if [ -d data/readables ]; then
  rm -rf "$SITE/data/readables"
  cp -a data/readables "$SITE/data/readables"
fi
# T-3645: every card's words at the reader's other ages, one file per scene
# (tools/reading_levels.py), fetched the first time a card opens (js/reading-level.js).
if [ -d data/reading ]; then
  rm -rf "$SITE/data/reading"
  cp -a data/reading "$SITE/data/reading"
fi
# T-3553: the "Tell me a story" library, one file per scene, fetched on the first story asked for.
if [ -d data/tales ]; then
  rm -rf "$SITE/data/tales"
  cp -a data/tales "$SITE/data/tales"
fi
# T-3812: the street talk, one file per scene (tools/build_street_talk.mjs), fetched by
# js/street-talk.js once the scene's people are about; the clips are on the media host.
if [ -d data/narration/street ]; then
  rm -rf "$SITE/data/street"
  cp -a data/narration/street "$SITE/data/street"
fi

# The signage layer — the boards on the town's business frontages, drawn by
# renderers/web/js/signage.js straight from these numbers. Same argument as the
# enclosures above and the same failure if it is left out: no GLB carries any of
# it, so an unmirrored directory is a 404 on the deployed site while the dev tree
# hangs every board perfectly.
if [ -d data/signage ]; then
  rm -rf "$SITE/data/signage"
  cp -a data/signage "$SITE/data/signage"
fi

# The yard layer — the barrels, cases and the one wagon standing on the town's
# own ground, drawn by renderers/web/js/yard.js straight from these numbers.
# Same argument as the enclosures and the signage above and the same failure if
# it is left out: no GLB carries any of it, so an unmirrored directory is a 404
# on the deployed site while the dev tree stands every barrel perfectly.
if [ -d data/yard ]; then
  rm -rf "$SITE/data/yard"
  cp -a data/yard "$SITE/data/yard"
fi

# The parked vehicles fetch their placement manifest from the scene data base.
# Their authored GLBs already travel with renderers/web; publish the data too.
mkdir -p "$SITE/data/transport"
# Moving, standing and parked horses share this runtime appearance contract.
cp -f data/transport/horse-coats.json "$SITE/data/transport/horse-coats.json"
rm -rf "$SITE/data/transport/parked"
cp -a data/transport/parked "$SITE/data/transport/parked"
# T-3500: the standing horse's derivation and qualification reports (5.3 MB) are the
# record of how its model was made and checked; tools/test_standing_horse_*.py read them
# in the source tree and no page fetches one, so they stay out of the published tree.
rm -rf "$SITE/data/transport/parked/standing-horse-planted"

# Occupied town circuits and their live hitch bindings use the same data base.
# Keep runtime inputs explicit; the complete native measurement fixture stays in tools/.
rm -rf "$SITE/data/transport/driven"
mkdir -p "$SITE/data/transport/driven"
cp -f data/transport/driven/loops.json data/transport/driven/hitch-bindings-v2.json \
  data/transport/driven/current26-hoof-support-domain.json \
  data/transport/driven/current26-walk-v2-hoof-domain.json "$SITE/data/transport/driven/"
# T-3806: the 1871 horse railways' tracks and runs (horse-railway-1871.js).
if [ -f data/transport/horse_railways_1871.json ]; then
  cp -f data/transport/horse_railways_1871.json "$SITE/data/transport/horse_railways_1871.json"
fi
# T-3945: the 1871 trains' ways, timetable and standing cars (trains-1871.js).
if [ -f data/transport/trains_1871.json ]; then
  cp -f data/transport/trains_1871.json "$SITE/data/transport/trains_1871.json"
fi
# T-3560: the saddle horses a visitor may ride (riding.js reads their rows, tack and fit).
if [ -d data/transport/riding ]; then
  rm -rf "$SITE/data/transport/riding"
  cp -a data/transport/riding "$SITE/data/transport/riding"
fi

# The wharf layer — the river docks at the two forwarding warehouses whose own
# records state one, drawn by renderers/web/js/wharves.js straight from these
# numbers. Same argument as the enclosures, the signage and the yard above and
# the same failure if it is left out: no GLB carries any of it, so an unmirrored
# directory is a 404 on the deployed site while the dev tree draws both docks
# perfectly.
if [ -d data/wharves ]; then
  rm -rf "$SITE/data/wharves"
  cp -a data/wharves "$SITE/data/wharves"
fi

# The boat layer — the era-correct watercraft on the river (T-0063), drawn by
# renderers/web/js/boats.js straight from these numbers. Same argument as the
# wharves above and the same failure if it is left out: no GLB carries any of
# it, so an unmirrored directory is a 404 on the deployed site while the dev
# tree floats every hull perfectly.
if [ -d data/boats ]; then
  rm -rf "$SITE/data/boats"
  cp -a data/boats "$SITE/data/boats"
fi

# The well layer — the well heads placed to a coordinate (T-0887), drawn by
# renderers/web/js/wells.js straight from these numbers. Same argument as the
# boats above and the same failure if it is left out: no GLB carries any of it,
# so an unmirrored directory is a 404 on the deployed site while the dev tree
# stands the fort's well perfectly.
if [ -d data/wells ]; then
  rm -rf "$SITE/data/wells"
  cp -a data/wells "$SITE/data/wells"
fi

# The 1904 street grid (T-0474) — carriageways, block faces, alleys and parcels,
# generated by tools/trace_prairie_1904_grid.py and drawn by
# renderers/web/js/street-grid.js straight from these numbers. No GLB carries any
# of it, so an unmirrored directory is a 404 on the deployed /1904/ door.
if [ -d data/street_grid ]; then
  rm -rf "$SITE/data/street_grid"
  cp -a data/street_grid "$SITE/data/street_grid"
fi

# ...and the parkway elms planted on it (T-2473), generated by
# tools/plant_prairie_1904_street_trees.py and drawn by renderers/web/js/street-trees.js.
if [ -d data/street_trees ]; then
  rm -rf "$SITE/data/street_trees"
  cp -a data/street_trees "$SITE/data/street_trees"
fi

# ...and the street furniture on its parkways (T-3199): the gas lamps, generated by
# tools/lay_prairie_1904_street_furniture.py and drawn by renderers/web/js/street-furniture.js.
if [ -d data/street_furniture ]; then
  rm -rf "$SITE/data/street_furniture"
  cp -a data/street_furniture "$SITE/data/street_furniture"
fi

# ...and the 1871 city's house lots (T-3895): fences, yards, outbuildings, gardens and alleys,
# generated by tools/lay_1871_lots.py and drawn by renderers/web/js/lots-1871.js.
if [ -d data/lots ]; then
  rm -rf "$SITE/data/lots"
  cp -a data/lots "$SITE/data/lots"
fi

# ...and the kitchen gardens (T-3407): the 1812 commanding officer's garden's beds and crops,
# generated by tools/plant_gardens.py and drawn by renderers/web/js/gardens.js.
if [ -d data/gardens ]; then
  rm -rf "$SITE/data/gardens"
  cp -a data/gardens "$SITE/data/gardens"
fi

# ...and the house lots' front yards (T-3203): lawns, foundation shrubs, beds and pictured ivy,
# generated by tools/plant_prairie_1904_front_yards.py and drawn by renderers/web/js/front-yards.js.
if [ -d data/front_yards ]; then
  rm -rf "$SITE/data/front_yards"
  cp -a data/front_yards "$SITE/data/front_yards"
fi

# ...and their back and side yards (T-3488): terraces, walks, gangways, drying yards, kitchen
# gardens, back doors and stoops, generated by tools/lay_prairie_1904_back_yards.py and drawn by
# renderers/web/js/back-yards.js (its plants by front-yards.js). Its maps are the street library's
# (the loop over assets/textures/prairie_1904_pbr/*/*/ below mirrors the yard/ group with the rest).
if [ -d data/back_yards ]; then
  rm -rf "$SITE/data/back_yards"
  cp -a data/back_yards "$SITE/data/back_yards"
fi

# The 1904 context city (T-2477) — faded stand-ins around Prairie Avenue, generated by
# tools/build_context_1904.py and drawn by renderers/web/js/context.js from these numbers.
# Same reason as the grid above: no GLB carries it, so unmirrored it is a 404.
if [ -d data/context ]; then
  rm -rf "$SITE/data/context"
  cp -a data/context "$SITE/data/context"
fi

# The context cities' landmarks (T-3859): churches, elevators, works and their stacks, placed
# by tools/build_landmarks.py and drawn by renderers/web/js/landmarks.js through context.js.
# Only the placed files are served; research.json, the authored list they come from, is not.
if [ -d data/landmarks ]; then
  rm -rf "$SITE/data/landmarks"
  mkdir -p "$SITE/data/landmarks"
  cp -a data/landmarks/1871.json data/landmarks/1904.json "$SITE/data/landmarks/"
fi

# T-3887: the 1871 river tunnels, the Lake Tunnel and the water crib, laid by
# tools/build_tunnels_1871.py and drawn by renderers/web/js/tunnels-1871.js (research.json,
# their authored sources, stays home).
if [ -f data/tunnels/1871.json ]; then
  rm -rf "$SITE/data/tunnels"
  mkdir -p "$SITE/data/tunnels"
  cp -a data/tunnels/1871.json "$SITE/data/tunnels/"
fi

# T-4123: the treks, game-like walks with goals (renderers/web/js/treks-host.js reads
# data/treks/<year>.json).
if [ -d data/treks ]; then
  rm -rf "$SITE/data/treks"
  cp -a data/treks "$SITE/data/treks"
fi

# The Great Fire's map and clock (T-3687): where and when the 1871 city burned, read by
# renderers/web/js/city-fire.js the first time a jaunt stop (or api.fire.set) names an hour.
if [ -d data/fire ]; then
  rm -rf "$SITE/data/fire"
  cp -a data/fire "$SITE/data/fire"
fi

# ...and the surfaces it is paved with (T-1728): the authored materials file, and
# for each material the three web maps its material.json names (colour, normal,
# packed ORM) plus the material.json itself, which carries the metric tile the
# renderer reads. FOUR FILES PER MATERIAL AND NOT TWELVE: the PNG masters, the
# DirectX normal, the 16-bit height and the loose AO/roughness/metallic stay in the
# repository, as the roof relief's do. Same asset-base rename as that block:
# textures/ resolves under data/ here and under assets/ in the dev tree.
if [ -d data/street_section ]; then
  rm -rf "$SITE/data/street_section"
  cp -a data/street_section "$SITE/data/street_section"
fi
if [ -d data/street_surfaces ]; then
  rm -rf "$SITE/data/street_surfaces"
  cp -a data/street_surfaces "$SITE/data/street_surfaces"
fi
for sheet in assets/textures/prairie_1904_pbr/*/*/material.json; do
  [ -f "$sheet" ] || continue
  src="$(dirname "$sheet")"
  rel="${src#assets/}"
  id="$(basename "$src")"
  mkdir -p "$SITE/data/$rel"
  cp -f "$sheet" "$src/${id}_basecolor_web.jpg" "$src/${id}_normal_gl_web.jpg" "$src/${id}_orm_web.jpg" \
        "$src/${id}_basecolor.ktx2" "$src/${id}_normal_gl.ktx2" "$src/${id}_orm.ktx2" \
        "$SITE/data/$rel/"
done

# The 1812 camp's coverings (T-3342): the cat-tail mat, elm bark and bough sheets
# camp-surfaces.js binds by material name, the same six web files per sheet and its
# material.json, under the same data/ rename. The masters stay in the repository.
for sheet in assets/textures/camp_1812_pbr/*/material.json; do
  [ -f "$sheet" ] || continue
  src="$(dirname "$sheet")"
  rel="${src#assets/}"
  id="$(basename "$src")"
  mkdir -p "$SITE/data/$rel"
  cp -f "$sheet" "$src/${id}_basecolor_web.jpg" "$src/${id}_normal_gl_web.jpg" "$src/${id}_orm_web.jpg" \
        "$src/${id}_basecolor.ktx2" "$src/${id}_normal_gl.ktx2" "$src/${id}_orm.ktx2" \
        "$SITE/data/$rel/"
done

# The underpinnings' stone (T-3492): renderers/web/js/underpinning.js binds the 1904 random
# rubble sheet under any sill a record carries level over sloping ground (the 1812 factory
# and interpreter's house). The three web maps and material.json, under the same data/
# rename; it loads only in a scene that has an underpinning.
src="assets/textures/prairie_1904_stone/foundation_rubble"
dst="$SITE/data/textures/prairie_1904_stone/foundation_rubble"
mkdir -p "$dst"
cp -f "$src/material.json" "$src/foundation_rubble_basecolor_web.jpg" \
      "$src/foundation_rubble_normal_gl_web.jpg" "$src/foundation_rubble_orm_web.jpg" "$dst/"

# The 1871 Union Depot's stone (T-3879): renderers/web/js/landmark-dress.js builds a landmark
# dressed to its photograph of the K02 Lemont walling and dressed trim, their web base colour
# and normal maps and material.json (no ORM: the dress sets one roughness), under the same
# data/ rename; it loads only in a scene whose landmarks carry a `dress`.
for fabric in limestone_lemont dressed_trim; do
  src="assets/textures/prairie_1904_stone/$fabric"
  dst="$SITE/data/textures/prairie_1904_stone/$fabric"
  mkdir -p "$dst"
  cp -f "$src/material.json" "$src/${fabric}_basecolor_web.jpg" "$src/${fabric}_normal_gl_web.jpg" "$dst/"
done

# The 1871 photographed surfaces (T-3951): photo-surfaces-1871.js binds the grey detail strip
# on the landmark massings and their working grounds, and street-surfaces-1871.js overlays the
# wood, dirt and stone tiles on its painted street surfaces. Only detail/ is published; the
# 1024 px masters stay in assets/ (the generators bake them into kit.glb and the landmark GLBs).
mkdir -p "$SITE/data/textures/photo_1871_cc0/detail"
cp -f assets/textures/photo_1871_cc0/detail/*.jpg "$SITE/data/textures/photo_1871_cc0/detail/"

# The yard woodpiles' wood (T-3474): one atlas of six cells yard.js binds on the woodpile
# mesh, the same six web files and its material.json, under the same data/ rename.
for sheet in assets/textures/yard_wood_pbr/*/material.json; do
  [ -f "$sheet" ] || continue
  src="$(dirname "$sheet")"
  rel="${src#assets/}"
  id="$(basename "$src")"
  mkdir -p "$SITE/data/$rel"
  cp -f "$sheet" "$src/${id}_basecolor_web.jpg" "$src/${id}_normal_gl_web.jpg" "$src/${id}_orm_web.jpg" \
        "$src/${id}_basecolor.ktx2" "$src/${id}_normal_gl.ktx2" "$src/${id}_orm.ktx2" \
        "$SITE/data/$rel/"
done

# The 1904 lakefront railway (T-2478): the traced tracks and the spec they carry,
# drawn by renderers/web/js/railway.js, and its maps — the same three web files
# per surface as the street library above, plus the grass tuft's one alpha card.
if [ -d data/railway ]; then
  rm -rf "$SITE/data/railway"
  mkdir -p "$SITE/data/railway"
  cp -f data/railway/*.json "$SITE/data/railway/"
fi
for sheet in assets/textures/prairie_1904_rail/*/*/material.json; do
  [ -f "$sheet" ] || continue
  src="$(dirname "$sheet")"
  rel="${src#assets/}"
  id="$(basename "$src")"
  mkdir -p "$SITE/data/$rel"
  cp -f "$sheet" "$SITE/data/$rel/"
  for f in "$src/${id}_basecolor_web.jpg" "$src/${id}_normal_gl_web.jpg" "$src/${id}_orm_web.jpg" "$src/${id}_web.png"; do
    if [ -f "$f" ]; then cp -f "$f" "$SITE/data/$rel/"; fi
  done
done

# The frontage layer — the plank walks, the board crossing and the named board
# on its post that stand between a building and the street it fronts on, drawn by
# renderers/web/js/frontage.js straight from these numbers. Same argument as the
# enclosures, the signage, the yard and the wharves above and the same failure if
# it is left out: no GLB carries any of it, so an unmirrored directory is a 404 on
# the deployed site while the dev tree lays every board perfectly.
if [ -d data/frontage ]; then
  rm -rf "$SITE/data/frontage"
  cp -a data/frontage "$SITE/data/frontage"
fi

# T-1275: compact optional loading library, never research assets.
mkdir -p "$SITE/data/loading"
cp data/loading/statuses.json "$SITE/data/loading/statuses.json"
# T-2611: the arrival's time-stream decks, one per destination. js/time-stream.js fetches
# data/timestream/<year>.json while the scene loads; tools/check_timestream.py gates them.
mkdir -p "$SITE/data/timestream"
cp -f data/timestream/*.json "$SITE/data/timestream/"
# T-2662: the Guide's glossary and questions, data/guide/ (tools/check_guide.py gates them);
# the Guide reads faq.json the first time it opens.
mkdir -p "$SITE/data/guide"
cp -f data/guide/*.json "$SITE/data/guide/"

if [ -d data/flora ]; then
  rm -rf "$SITE/data/flora"
  cp -a data/flora "$SITE/data/flora"
fi

# Portable humans use the same data/ asset base as other renderer layers.
# Only compressed deliveries travel here; authored Blender/input files and GLB
# masters stay in the repository. No human layer or placement is enabled by this.
rm -rf "$SITE/data/humans"
mkdir -p "$SITE/data/humans/web"
cp -a data/humans/. "$SITE/data/humans/"
# T-3463 (owner, 2026-11-08: the 1812 town under the 432 MB budget): the browser fixture's
# readings and the dress recipes are build and gate inputs the renderer never fetches.
rm -rf "$SITE/data/humans/recipes"
rm -f "$SITE"/data/humans/*.measure.json
# T-3500: each person's looks file is an input of tools/human_variation_kit.py, which carries
# it into hm08_variation_persons.json (`looks`), the file the renderer reads; the 1812
# gathering's 634 are 3 MB the page never fetches.
# T-3548: the variation directory is authoring input. The renderer reads its
# compiled values from web/hm08_variation_persons.json and web/hm08_variation_kit.*.
# Portrait/model pictures remain in web/portraits; no evidence is removed there.
rm -rf "$SITE/data/humans/variation"
# T-4440: data/humans/prairie_1904.json stays: the page reads its roles and ages to give each
# 1904 household its rooms (staff to the servants' floor) when a Prairie Avenue house is entered.
# T-3463: the people's instance records ship minified, as the residents do: the 1812 town's
# 158 records are 0.86 MB of indentation a visitor never reads (humans.js fetches them with
# response.json()). tools/check_published.mjs holds each to its source, value for value.
node -e '
const fs = require("fs"), path = require("path");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
for (const f of fs.existsSync(process.argv[1]) ? walk(process.argv[1]) : [])
  fs.writeFileSync(f, JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8"))));
' "$SITE/data/humans/instances"
# T-4807: 1812's 284 people cost 284 requests during First View. Send
# the same records together, compressed across the whole town. Keep each
# original URL for older clients, individual readers and the fallback.
node -e '
const fs = require("node:fs"), path = require("node:path");
const dir = process.argv[1], indexFile = path.join(dir, "index.json");
if (!fs.existsSync(indexFile)) process.exit(0);
const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const records = index.instances.map(id => {
  if (!/^hi_[a-z0-9_]+$/.test(id)) throw Error("Invalid instance id " + id);
  const row = JSON.parse(fs.readFileSync(path.join(dir, id + ".json"), "utf8"));
  if (row.id !== id || row.scene !== index.scene) throw Error("Wrong instance " + id);
  return row;
});
const packed = require("node:zlib").gzipSync(JSON.stringify(records), { level: 9 });
const tag = require("node:crypto").createHash("sha256").update(packed).digest("hex").slice(0, 16);
index.grouped = "boot-" + tag + ".bin";
fs.writeFileSync(path.join(dir, index.grouped), packed);
fs.writeFileSync(indexFile, JSON.stringify(index));
' "$SITE/data/humans/instances/1812"
if [ -d assets/humans/web ]; then
  cp -a assets/humans/web/. "$SITE/data/humans/web/"
  # T-4377: the walk reads all three runtime catalogues and uses the historical
  # review for the reference cards. Keep only these five workshop files off-site.
  faces="$SITE/data/humans/web/photo_faces"
  rm -f "$faces"/{pilot,children,historical}/recipe.json "$faces"/{pilot,children}/review.json
  # T-4296: nor the workshop pictures no page asks for. The walk draws a photographed face from
  # its library's crowd sheet (faces_light.jpg), its page (page_NN_face_full.jpg, named by
  # runtime.json) and its close-up; the creator from thumbs.jpg; a stand-in's card from its
  # _reference.jpg. Each face's source portrait (_source.jpg), the half-size face pages
  # (page_NN_face_light.jpg) and the isolated hair pages (page_NN_hair_{full,light}.png) are the
  # bake's inputs and review outputs: nothing published names them but the historical review
  # table's own records, and they were 48.9 MiB of the site and of each year pack. They stay
  # in the repository; tools/check_published.mjs holds both lists (docs/SITE-BUDGET.md §31).
  rm -f "$faces"/*/*_source.jpg "$faces"/*/page_*_face_light.jpg "$faces"/*/page_*_hair_full.png "$faces"/*/page_*_hair_light.png
  # T-3451: a figure that nothing in the town draws (no instance, pose binding,
  # animation or renderer line names its asset) stays in the repository; a record
  # that places it publishes it. The wardrobe catalogue was built before any of its
  # figures was placed (T-3447..T-3451), and the published tree is held to its
  # budget twice over by Pages (validate.py SITE_BUDGET_MB).
  for lod0 in "$SITE"/data/humans/web/*.lod0.glb; do
    [ -e "$lod0" ] || continue
    stem=$(basename "$lod0" .lod0.glb)
    if ! grep -rqsF --include='*.json' --include='*.js' --include='*.html' \
        --exclude-dir=recipes --exclude-dir=people_match --exclude-dir=variation \
        --exclude=fixture.measure.json --exclude=contract.json \
        "$stem" data renderers/web; then
      rm -f "$SITE"/data/humans/web/"$stem".lod[0-3].glb
      echo "   humans: $stem not drawn in town, not published"
    fi
  done
  # T-3453: every figure embeds the same hair, skin and eye pictures; each ships once,
  # under data/humans/web/sheets/, and the GLBs name it as an external buffer. The
  # renderer still decodes it once (shared-images.js); check.sh reads every rewrite
  # back to its assets/humans/web source.
  # T-3463: and so does every geometry or clip stream two figures carry byte for byte
  # (--streams), 2 KiB or more: the same bodies, hands and hair under different dress.
  node tools/share_glb_sheets.mjs "$SITE" --dir data/humans/web --source assets/humans/web --streams
fi

# Generated activity props are not human skeletons or structural building assets.
rm -rf "$SITE/data/props"
if [ -d assets/props ]; then
  mkdir -p "$SITE/data/props"
  cp -a assets/props/. "$SITE/data/props/"
fi

# T-3548: keep the larger neighborhood roster within the existing delivery budget.
# Only JSON whitespace changes; check_published compares complete parsed values,
# alongside the existing household-note and boot-sidecar transformations.
# T-4189. The exhibition context and each town's household cards can use
# the same compact delivery. Only the published copies are changed.
# T-4202: reuse the same whitespace-only pass on enclosures and gardens to
# fit both fair neighbourhoods within the 790 MiB site budget.
# T-4208: compact the published reconstruction tables by the same rule.
# Cover the bark texture and calendar code by dropping indentation from
# the planting and yard inventories. Keep the geometry-specific pass below.
# T-4364: include the separate 1893 downtown context alongside the fairgrounds.
# T-4371: remove indentation from the published street narration tables.
python3 - "$SITE/data/street/"*.json "$SITE/data/humans" "$SITE/data/sidecars" "$SITE"/data/residents_*/ \
  "$SITE/data/businesses" "$SITE/data/reading" "$SITE/data/signage" "$SITE/data/street_grid" "$SITE/data/back_yards" \
  "$SITE/data/context/1871/residents.json" "$SITE/data/context/1871/occupancy.json" \
  "$SITE/interiors/landmarks" "$SITE/interiors/library" "$SITE/interiors/furniture" "$SITE/interiors/shells" \
  "$SITE/data/flora" "$SITE/data/yard/town_woodpiles.json" "$SITE/data/yard/town_trade_goods.json" \
  "$SITE/data/enclosures/"*.json "$SITE/data/gardens" "$SITE/data/reconstruction/"*.json \
  "$SITE"/data/context/1893_*.json "$SITE/data/context/1933.json" <<'COMPACT_PEOPLE'
import json, sys
from pathlib import Path
for source in map(Path, sys.argv[1:]):
    for file in ([source] if source.is_file() else source.rglob('*.json')):
        value = json.loads(file.read_text())
        file.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')
COMPACT_PEOPLE

# T-4377: keep the 1893 authoring coordinates in plain text. Only the mirror
# uses the 1933 paving encoding, read back by check_published through pavingData.
python3 - "$SITE/data/context/1893.json" <<'PACK_PAVING'
import json, sys
from pathlib import Path
sys.path.insert(0, 'tools')
from pack_paving import pack_walk

file = Path(sys.argv[1])
context = json.loads(file.read_text())
context['fair_walks'] = [pack_walk(layer) for layer in context['fair_walks']]
file.write_text(json.dumps(context, ensure_ascii=False, separators=(',', ':')) + '\n')
PACK_PAVING

# The animal layer (ROADMAP K51). Same argument as the residents above, and it
# was open longer: 139 records across ten habitat zones, every one graded to
# 1 July 1835 and cited, and until this line no browser had ever been offered
# the directory — while data/scenes/1835.json listed `fauna` among the scene's
# layers and two other documents implied a reader existed. Nothing here is
# drawn; the Evidence panel's wildlife section reads it as text.
if [ -d data/fauna ]; then
  rm -rf "$SITE/data/fauna"
  cp -a data/fauna "$SITE/data/fauna"
fi

# The build stamp the gate shows. Written here because publish IS the build: the
# one moment that knows which commit became which deployed tree. Central Time,
# because that is the clock the project's dates are quoted in everywhere else.
BUILD_VERSION=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
BUILD_ISO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
BUILD_CT=$(TZ=America/Chicago date +"%b %-d, %Y, %-I:%M %p CT")
# Injected as TEXT into the published gate, not fetched. A stamp that needs a
# request is a stamp that 404s in the dev tree and disappears exactly when the
# build is broken enough to matter; this one renders with no JS at all.
STAMP="build $BUILD_VERSION · $BUILD_CT"
# …and the release numbers the What's-new dot counts against (T-1973). The dot asks
# one question at boot — how many releases are newer than the one you last read — and
# answering it by importing js/changelog.js cost every first visit 1.03 MB on the wire,
# 7 % of the boot payload, for a number. The numbers go into the page as ranges
# ("1-1303"); whatsnew.js imports the changelog itself only when the tab is opened.
# Read from the file this same publish mirrors, so the page and the feed cannot
# disagree about which releases exist.
if [ -f "$SITE/walk/index.html" ]; then
  python3 - "$SITE/walk/index.html" "$STAMP" renderers/web/js/changelog.js <<'PYEOF'
import re, sys, pathlib
p, stamp = pathlib.Path(sys.argv[1]), sys.argv[2]
log = pathlib.Path(sys.argv[3]).read_text(encoding='utf-8')
s = p.read_bytes().decode('utf-8')
s = s.replace('<p class="gate-build" id="gate-build" hidden><!--BUILD_STAMP--></p>',
              '<p class="gate-build" id="gate-build">' + stamp + '</p>')
entries = re.findall(r'^\s*\{\s*v:\s*(\d+|null)\s*,', log, re.M)
vs = sorted({int(v) for v in entries if v != 'null'})
runs = []
for v in vs:
    if runs and v == runs[-1][1] + 1:
        runs[-1][1] = v
    else:
        runs.append([v, v])
releases = ','.join(f'{a}-{b}' if a != b else f'{a}' for a, b in runs)
meta = '<meta name="c4d-releases" content="">'
if meta not in s or not vs:
    sys.exit(f'publish: cannot write the release numbers ({len(entries)} entries read, '
             f'placeholder {"present" if meta in s else "missing"})')
s = s.replace(meta, f'<meta name="c4d-releases" content="{releases}">')
p.write_bytes(s.encode('utf-8'))
PYEOF
  # THE DEVELOPER NOTES STAY IN THE SOURCE. renderers/web/index.html carries about
  # 13 KB of HTML comments — why each line is the way it is, for the next editor —
  # which add no value to the shipped page. Comment stripping first reduced the
  # old copied doors below validate.py's 64 KB duplicate floor (PR #1030); the
  # doors now share one canonical page. Placeholders and conditional comments
  # stay, and nothing inside
  # <script>, <style>, <textarea> or <pre> is touched. It runs after the stamp and
  # before the doors, so the shared page carries no developer notes.
  # `strip_page_comments.mjs --check` (check.sh) holds the shipped form to the source.
  node tools/strip_page_comments.mjs "$SITE/walk/index.html"
fi
# THE FRONT DOORS (chicago.polecat.live). The renderer lives at walk/, but nobody is
# sent there: /4d/ is the Observatory and /4d/<year>/ is a small stamped loader of
# the one shared walk/index.html. It adds <base href> before parsing that page at
# the same short URL, so path-based year selection and relative assets are kept.
# Both the loader and shared page have ordinary head/body elements for preview
# marking; the loaded page carries its own DEV stamp, noindex and banner.
rm -f "$SITE/index.html"
node tools/write_entry_pages.mjs "$SITE"
node tools/write_places.mjs "$SITE"

# build.json — the machine-readable twin of the stamp above. It was written ONCE,
# by hand, and then never again: the gate added in R-BUG3c-b's wake found it
# claiming version 8909332 built 2026-08-13 while the mirror beside it was two
# days newer. Anything reading it — tools/test_dev_preview.mjs, docs/PIPELINE.md —
# was reading a stale claim about what shipped. It is regenerated every publish
# now, from the same two variables the visible stamp uses, so the two cannot
# disagree.
cat > "$SITE/build.json" <<JSON
{
  "version": "$BUILD_VERSION",
  "built_utc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "built_ct": "$BUILD_CT"
}
JSON

# THE TOWN'S TIMBER, PREBUILT (T-2677). Laying the frontage's boards over the
# terrain was one main-thread task at every boot — 3.3 s at the steward runner's
# 4x CPU throttle — with the same answer for every visitor. The page's own
# builder runs here instead, in Node (byte-equal to the page's build, T-2676),
# and the page uploads data/prebuilt/<year>/frontage.bin when the index carries
# THIS build's id and the records it read hash to the ones listed. Everything
# else, and any page whose check fails, builds in the browser as before.
# check_published.mjs refuses a prebuild whose inputs have since moved.
rm -rf "$SITE/data/prebuilt"
# T-2693: and the ground's tiles, cut into the page's 40 m pieces, which the page
# uploads in place of the ground GLB (terrain.js § THE GROUND, PREBUILT).
# T-2709: and the distant base, laid over frontage's crossings and cut into its
# pieces, which createTerrain batches in place of its own grid and cut.
# T-2710: and the streets' surfaces, one buffer per layout, which the page batches
# instead of laying the road (streets.js § THE STREETS, PREBUILT).
# T-2711: and the yards' five surfaces, which the page uploads in place of laying
# them (yards.js § THE YARDS, PREBUILT).
# Keep the source formatting while compacting the published geometry values.
node tools/compact_published_geometry.mjs "$SITE"
node tools/prebuild_layers.mjs --out "$SITE/data/prebuilt" --build "$BUILD_VERSION" --gzip --published-geometry --layer frontage,ground,base,streets,yards

echo "   build $BUILD_VERSION  $BUILD_CT"

# T-2561: the per-year packs a visitor can keep on the device, the home-screen
# manifests and the service worker that serves a kept year. LAST, because a pack
# lists every file it holds with its hash, build.json included.
# T-4640: --mirror keeps the models the media host also serves. The bare form is a deploy's
# last listing, which leaves them out of the tree it uploads (tools/hosted_assets.mjs).
node tools/write_year_packs.mjs --mirror "$SITE"

# The Python runtime is already required above. Read file sizes without
# depending on platform-specific du options, find batches, or bc.
python3 - "$SITE" <<'PYEOF'
from pathlib import Path
import sys

site = Path(sys.argv[1])
size = sum(file.stat().st_size for file in site.rglob('*') if file.is_file())
print(f'published {site.as_posix()}  ({size / 1048576:.2f} MB)')
PYEOF
