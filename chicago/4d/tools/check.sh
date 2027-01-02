#!/usr/bin/env bash
# The per-commit gate. No Blender, runs in every agent sandbox. Whole, it is about
# nineteen minutes of pool on four cores (2026-11-01); a steward run's single
# foreground command gets 600 s (T-1578), so a run takes it in four parts,
# `--part 1/4` … `--part 4/4`, five to eight minutes each (T-3299, below).
#
# A gate that takes four minutes gets skipped, so this one deliberately does not
# build geometry. Content builds live in tools/bake.sh and run on demand.
#
# THAT SENTENCE IS THE BUDGET, AND THE GATE HAS OUTGROWN IT ONCE ALREADY. It said
# "Seconds" here until 2026-09-25, by which time 624 steps took about 620 s serially
# — two and a half times the duration this file's own design note treats as the point
# at which a gate stops being run, and past the 600 s ceiling, so a steward run got
# NO verdict from it rather than a slow one. What bought the budget back was
# tools/check_harness.sh's step pool, which CI had been using since T-1289 and no
# other caller had: on by default now, 453 s on four cores, same verdict and the same
# transcript in the same order. There is no third helping of that. The pool's ceiling
# is its heavy tail — the slowest twenty steps are half the clock — so the next step
# that costs a minute has to be made cheaper, or moved to tools/bake.sh, or the budget
# has to be re-argued out loud here.
#
# IT OUTGREW IT A SECOND TIME, AND WAS MADE CHEAPER (T-2117). By 2026-10-05, 782 steps
# took more than 600 s on a four-core steward runner — three runs ended on rc 124 at
# 763 of 774 — and 2,288 CPU-seconds went into the pool. The heavy tail was not hard
# work; it was the same work done many times over: one tool parsing five crosswalks
# 35,000 times, a self-test rebuilding an unchanged frontage census fourteen times,
# another re-segmenting the whole newspaper corpus 157 times, two searches measuring
# every wall and street in town from points they could not reach, and the validator's
# suite re-running the full validation the step before it had just run. Each was cut
# to the work it actually needed, and each tool's verdict, output and self-test
# transcript is unchanged byte for byte. Measured on four cores: 484 s, 1,906
# CPU-seconds. Each step's time sits in CHECK_TIMINGS. Read it before adding to the tail.
#
# THE THIRD TIME, IT WAS NOT A TAIL, SO THE GATE CAME IN PARTS (T-3299). On 2026-11-01
# a four-core steward runner reached the publish at about 515 s and was cut off at
# 585 s (rc 124), and CI's own `Run the gate` took 25.5 minutes on dev. Measured with
# CHECK_TIMINGS across three capped calls: 1,111 steps, 4,593 CPU-seconds, so about
# 1,150 s of pool, against T-2117's 1,906 four weeks earlier. That growth is not one
# step to make cheaper. The slowest twenty steps are a third of it (each K-kit's
# `--check` rebuilds every house it covers through k05_roofs' CSG, about 110 s apiece,
# and some thirty test_k01_* files are 15-50 s each), and the remaining two-thirds are
# spread across hundreds of tools. So the budget is re-argued here, as this header
# asks: THE 600 s CEILING NOW BINDS A PART, NOT THE WHOLE GATE.
#
#   tools/check.sh --part k/N   runs every N-th step from the k-th, in declared order,
#                               plus the `every_part` prerequisites (merge drivers,
#                               tickets, publish). The N parts are a partition: all N
#                               green is the gate green, and nothing less is.
#
# Four parts, measured on the same four-core runner the day they landed, each one
# green: 305 s, 316 s, 473 s and 402 s, each including the ~57 s publish it pays for
# itself (1,006 / 1,052 / 1,615 / 1,270 CPU-seconds; part 3 drew the 104 s block-infill
# check and the 116 s entrance-kit self-test). The gate more than doubled in a month,
# so that headroom will not last. When a part passes about 540 s, raise N; do not
# lower the bar. CI still runs the gate whole, and the
# harness's own check (tools/test_check_harness.sh) proves the parts are a partition.
# Making the K-kit checks share their builds is the cut that would bring the WHOLE
# gate back down, and it is a ticket of its own.
#
# T-3654, 2026-11-18: this sandbox's part 1/16 timed out at 590 s twice,
# with two jobs beside browser acceptance and then four jobs without a browser.
# The hanging-garment step took 262/211 s and publishing took 204/139 s. The
# existing raise-N rule therefore needs a parser allowance through 32. A costly
# k/16 slot can be replaced by k/32 and (k+16)/32: those two ordinal sets are its
# exact partition, with every prerequisite repeated. The harness fixture checks
# that equivalence for every k, including a prerequisite in the middle. No
# assertion or timeout changes; CI keeps all eight parts and its required gate.
#
# T-3707, 2026-11-20: the content build's own gate (chicago-4d-bake.yml `gate`)
# kept 600 s per part and lost part 6/8 to it on two PRs while dev passed it in
# 323 s, so that job raised N to sixteen by the rule above: k/8 is exactly k/16
# and (k+8)/16, which the harness proves. The PR gate (chicago-4d-check.yml) keeps
# its eight parts and T-3656's 900 s (1200 s since 2026-12-19, PR 3074: the 1871 town
# re-derive alone is 8-10 minutes on a CI runner, beside a 4-5 minute publish).
#
# 2026-12-25: every step timed on dev (1,979 steps, 12,250 s of work, publish 105 s a
# part). What sets a part's length is its longest one or two steps, not its share of the
# steps, so more parts would have bought little and cost a runner each. Instead the two
# longest wasteful ones were cut (the K12 coach-house check 290 s to 15, the 1933 walkers
# 239 s to 33 on Light), and every step of 100 s or more is marked `starts_first`, and
# the 1871 town re-derive, now the longest, runs across the publish (`spans_barriers`). A
# part's summary now lists its steps of a minute or more, and a part stopped by its time
# limit says what had failed and what was running: read those before raising the limit.
# The pool also lost a place whenever two steps ended together, down to one at a time on
# a run of short steps (check_harness.sh, check_flush); it now counts what is running.
#
#   tools/check.sh                the gate, whole (CI runs it this way)
#   tools/check.sh --part k/N     every N-th step from the k-th; all N parts are the gate
#   tools/check.sh --strict       warnings are errors (used before a release)
#
#   CHECK_JOBS=1              serial, for reproducing a step's red on a quiet tree
#   CHECK_TIMINGS=<path>      append "<seconds>\t<kind>\t<command>\t<label>" per step
set -uo pipefail
_check_tools="$(cd "$(dirname "$0")" && pwd)"
cd "$_check_tools/.."

STRICT=""
CHECK_PART="${CHECK_PART:-}"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --strict) STRICT="--strict" ;;
    --part) CHECK_PART="${2:-}"; shift ;;
    --part=*) CHECK_PART="${1#--part=}" ;;
    *) printf 'check: unknown argument "%s" (usage: tools/check.sh [--strict] [--part k/N])\n' "$1" >&2; exit 2 ;;
  esac
  shift
done

# The step harness — `step`, `selftest` and the end-of-run roll-up — lives in its own
# file so that tools/test_check_harness.sh can source and exercise it (T-0763).
source "$_check_tools/check_harness.sh"

step "Every building's reference views and match records read; where each stands against its pictures (T-2368)" \
  node tools/image_gate.mjs --check

step "The image gate refuses to close a building that does not match its pictures (T-2368)" \
  node tools/image_gate.mjs --test
step "Native palisade heads retain total height, outward normals, open gates and every legacy flat fence (T-2380)" \
  node tools/test_enclosure_points.mjs
step "Per-side fort gates preserve legacy constructors, south settings and independent west cut/frame controls (T-3041)" \
  python3 tools/test_palisade_side_gates.py
step "Picture comparisons bind selected native fences, renderer code and anchor placement (T-2380)" \
  node tools/test_photo_match_enclosures.mjs
step "Picture comparisons bind the planting drawn, its grown-plant renderers and anchor placement (T-1881)" \
  node tools/test_photo_match_flora.mjs

selftest "Smoke input hashes retain page changes and hash published release metadata with the notes (T-2380)" \
  node tools/test_dev_smoke_state.mjs --self-test

selftest "Light GLB textures retain the device mip policy on initial decode and residency reload (T-2380)" \
  node tools/test_ktx2_texture_policy.mjs --self-test

selftest "Rail zones retain exact geometry, reach, upload callbacks and disposal across rebuilds (T-2380)" \
  node tools/test_rail_geometry_lifecycle.mjs --self-test

selftest "Scenes with no parked vehicles boot: update, retier and dispose without a TDZ error (T-3311); a drop to Light hands Three no empty add (T-3427)" \
  node tools/test_parked_transport_empty_scene.mjs --self-test

step "Spatial ground batches preserve geometry and reject only held or out-of-view pieces" \
  node tools/check_spatial_batch.mjs

# T-3411. The merged town keys a map by its picture and sampler, so seven GLBs' clones
# of one brick panel (T-3387) draw as one batch, not seven.
step "Mapped materials batch by the picture they sample, not their texture's uuid (T-3411)" \
  node tools/check_batch_map_key.mjs

# T-2604. A spread flora pass walks its lattice on a worker (jobs/lattice-kernel.js)
# and a one-frame pass walks it in flora.js's own `scatter`; the two are separate
# texts, so this slices flora.js and holds them to the same slots, bit for bit.
step "The flora lattice walk on a worker hands the deal the slots the in-frame walk does (T-2604)" \
  node tools/check_lattice_kernel.mjs

selftest "the flora walk's parity gate refuses a kernel one ulp, one slot or one row off" \
  node tools/check_lattice_kernel.mjs --self-test

# Costly continuous subreach travel must commit rather than repeatedly restart a jump.
step "Nearby plants keep up during continuous horseback travel" \
  node tools/test_flora_travel_commit.mjs

# T-2697. The same walk as GLSL (flora-gpu-lattice.js), the first piece of T-2557's
# GPU near grass. This step needs no browser: it holds the shader's constants to
# flora.js's. The slot-for-slot readback is `--gpu`, in Chromium, and is filed at
# docs/measurements/t-2697-flora-gpu-lattice.json.
step "The flora walk in GLSL carries flora.js's own walk constants (T-2697)" \
  node tools/check_flora_gpu_lattice.mjs

selftest "the shader walk's constant check refuses a seed, salt or block shift one bit off" \
  node tools/check_flora_gpu_lattice.mjs --self-test

# T-2967. The near pass's far band is dealt on the GPU against a SLOT FIELD per far
# lattice (flora-gpu-far.js): one texel per slot, asked by the pool at the slot's own
# point (jobs/zone-kernel.js `slotPoint`). No browser: every slot of every tier's far
# bands and the far shrubs' walk is its texel's point to the bit, on a texel of its
# own, inside the kept tile. The classes and cards against the CPU are read in
# Chromium by tools/measure_far_field.mjs (docs/measurements/t-2967-far-field.json).
step "The far band's slot field asks every far slot at the slot itself (T-2967)" \
  node tools/check_far_slot_field.mjs

selftest "the slot field check refuses a stream salt one bit off, a swapped sub-grid and a narrow tile" \
  node tools/check_far_slot_field.mjs --self-test

# T-2707. The near field tile (near-field.js) is kept around the walker a strip at a
# time — a toroidal tile, its strips asked of the job pool — and must stay the tile
# `buildField` asks whole. No browser: a synthetic field, a walk over every kind of
# re-centre. The town's own tile, asked of the pool, is read in Chromium by
# `tools/measure_near_field.mjs --walk` (docs/measurements/t-2707-near-field-keeper.json).
step "The kept near field tile is the built one after every re-centre, a strip at a time (T-2707)" \
  node tools/check_near_field_keeper.mjs

selftest "the kept-tile gate refuses a texel centre off, a wrap off and a strip not asked" \
  node tools/check_near_field_keeper.mjs --self-test

step "The structures batch stores normals, uvs and tones compact and aligned, each within its format's bound (T-2568)" \
  node tools/check_compact_attributes.mjs

# T-3173. A phone keeps each BatchedMesh geometry's box and sphere as float32 figures,
# not a Box3 and a Sphere apiece (batch-bounds.js): about 20 MB of /1904/'s heap.
step "A batch's compact bounds hold three's own, rounded outward, and answer every reader with the positions gone (T-3173)" \
  node tools/check_batch_bounds.mjs

selftest "the compact-bounds gate refuses bounds rounded to nearest" \
  node tools/check_batch_bounds.mjs --self-test

step "Plankwalk subpixel gaps preserve geometry and material contracts (T-2037)" \
  node tools/check_plank_gap_filter.mjs

step "Frontage, yard and enclosure confidence keep 0, 0.5 and 1 exact in the colour lane or as one grade, and nothing else is squeezed in (T-2689)" \
  node tools/check_confidence_lane.mjs

step "Emitted plank crossings remain above the distant terrain (T-2037)" \
  node tools/check_plank_ground.mjs

step "Culled plankwalks retain exact, tier-eligible deck tops (T-2037)" \
  node tools/check_far_plank_tops.mjs

step "A mesh too wide for one box stays one draw: each vertex boxed by its padding lane, read back within the millimetre, faces in order, raycast and bounds in metres (T-2700)" \
  node tools/check_position_boxes.mjs

selftest "Frontage built in Node is byte-identical build to build, and a prebuild from changed inputs is refused (T-2676)" \
  node tools/prebuild_layers.mjs --self-test

selftest "The ground's tiles cut in Node are byte-identical build to build, batch exactly as the page's own spatialBatch does, and a prebuild from changed inputs is refused (T-2692)" \
  node tools/prebuild_layers.mjs --self-test --layer ground

selftest "The distant base and the streets' surfaces cut in Node are byte-identical build to build, batch exactly as the page's own spatialBatch does, the street trig is portable-math.js's, the base carries the key of the footprints it was laid over in the format the page reads (T-2709), and a prebuild from changed inputs is refused (T-2703)" \
  node tools/prebuild_layers.mjs --self-test --layer base,streets

selftest "The yards' five surfaces laid and cut in Node are byte-identical build to build, batch exactly as createFencedGround's own do, and a prebuild from changed inputs is refused (T-2704)" \
  node tools/prebuild_layers.mjs --self-test --layer yards

step "The page asks only for the prebuilt layers publish listed: a year with no prebuild makes no 404 request (dev mobile smoke fix)" \
  node tools/test_prebuilt_index.mjs

step "The working bank never hides the timber standing on it (T-2098)" \
  node tools/check_bank_decal_depth.mjs

step "The sun's shadow biases hold the same fraction of a shadow texel on every detail tier, so a phone's coarser map does not self-shadow sunlit walls (T-3054)" \
  node tools/check_shadow_bias.mjs

selftest "The shadow-bias check refuses the fixed-length biases that blotched the 1835 shed on a phone (T-3054)" \
  node tools/check_shadow_bias.mjs --self-test

step "A coursed wall's mortar floor is drawn behind the stone faces lying on it, so the two never fight for a pixel (T-3226)" \
  node tools/check_joint_floor.mjs

selftest "The joint-floor check refuses a missing seat, a forward offset and a batch key blind to the offset (T-3226)" \
  node tools/check_joint_floor.mjs --self-test

step "A K03 brick wall's per-brick shuffle reads the library's own bonds, and every shipped brick panel is shuffled (T-3295)" \
  node tools/check_brick_bond.mjs

selftest "The brick-bond check refuses a bond with a course moved and a load loop that never binds the shuffle (T-3295)" \
  node tools/check_brick_bond.mjs --self-test

step "Early masonry uses the recorded stack disposition, preserves native triangles and leaves mapped and 1904 materials alone (T-3341)" \
  node tools/test_masonry_surfaces.mjs

step "Board and shingle roofs each run their own shader, so boards are not drawn black (T-4686)" \
  node tools/test_roof_covering_shader.mjs

step "A cheaper glass replaces only transmissive panes, and only when asked (T-2109)" \
  node tools/check_glass_modes.mjs

step "Glessner's granite is retinted to grey-greige, and nothing else is (T-2446, T-2469)" \
  node tools/check_glessner_stone.mjs

step "A phone starts at Image sharpness Low, a desktop at Medium, a stored choice wins (T-2110)" \
  node tools/check_sharpness_default.mjs

step "The device profile chooses per device, and a stored choice still wins (T-2559)" \
  node tools/check_device_profile.mjs

step "A classroom Chromebook boots as a computer on the memory diet, people and teams kept, and is offered Prepare for class (T-3675)" \
  node tools/check_chromebook.mjs

step "The 32-bit browser room: no WebAssembly heap asks for room uncapped, priced as the test PC measured, run on every PR and before every promotion (T-4151)" \
  node tools/check_browser_room.mjs

step "A VR headset walks the town through WebXR: hidden without one, booted as a phone, every headset frame drawn (T-3575)" \
  node tools/check_xr_mode.mjs

step "A Bluetooth game controller walks, looks, flies and drives the menus, and its keys are the keyboard's own (T-3749)" \
  node tools/check_gamepad.mjs

step "A moving train, horse car or omnibus offers Board within reach of its side; aboard, the eye rides it and Get off sets the visitor down beside it (T-3978)" \
  node tools/test_transit_ride.mjs

step "Window mode sets a phone or iPad down where it stands and turns with it: the datum projection, the compass, the GPS hysteresis (T-3577)" \
  node tools/check_window_mode.mjs

step "The on-site tour walks Prairie Avenue to the Glessner House in Window mode: stops where their parcels put them, in order, arrival by the fix's accuracy, a fix off its ground held (T-3674)" \
  node tools/check_onsite_tour.mjs
selftest "…and an invented source, a paraphrased citation, a source no record lends or a stop resting on framing is refused (T-3674)" \
  node tools/check_onsite_tour.mjs --self-test

step "A patched plain lit material cannot be handed another layer's shader program (T-0053)" \
  node tools/test_program_cache_key.mjs
step "A material drawn by a second kind of object (skinned, instanced, shadowed) waits for that program to link, not only its first (low-power PC walk freezes)" \
  node tools/test_program_warm_kinds.mjs

step "The grade colours are one set — gold, silver, bronze — legible on every machine's panel and apart under colour-vision deficiency (T-2671)" \
  node tools/check_grade_colors.mjs
selftest "…and a bronze that is a darker gold, a drifted token or an unreadable ink is refused (T-2671)" \
  node tools/check_grade_colors.mjs --self-test

step "Each grade's look — tint, dither or ghost at an opacity — and the ghost pass drawn last with depthWrite off (T-2646)" \
  node tools/test_confidence_looks.mjs
step "The Confidence view's presets — NORMAL, BY GRADE, ATTESTED ONLY (exactly the two grades hidden by hand), X-RAY — and C toggling BY GRADE (T-2647)" \
  node tools/test_confidence_presets.mjs
step "The Confidence view's overlays — street names, building labels, people pins and the Jaunt route, each on its own switch, only what each destination has, and no frame loop while off (T-2650)" \
  node tools/test_confidence_overlays.mjs
step "The Confidence view's per-grade rows — four swatches with a colour-blind-safe set, Tint/Ghost/Dither, opacity 0-100 and a count per grade, none rebuilding the scene (T-2648)" \
  node tools/test_confidence_rows.mjs
step "The Confidence view persists in one record and carries to the next page and year; its HUD legend shows while the view is not Normal (T-2649)" \
  node tools/test_confidence_persist.mjs

step "Boot phase readiness, failure and history contract (T-1246)" \
  node tools/test_boot_phases.mjs
step "Crash-aware boot: a dead session steps down once, a lost context reloads at most once (T-2547)" \
  node tools/test_crash_guard.mjs
step "Renderer startup waits briefly for shader precision on the scene canvas (T-4821)" \
  node tools/test_renderer_start.mjs
step "The sign-in gate asks only where it is switched on, never locks a visitor out, and writes only what its Firestore rules allow (T-3576)" \
  node tools/test_sign_in.mjs
step "Archive and reports: the nightly backup is locked, lists itself and restores only what is missing; the weekly report counts what the console counts; an import asks first and never takes a right away" \
  node tools/test_console_archive.mjs
step "The management console merges people, counts, exports and checks health as it shows them, runs on the untouched Polecat Shell, and asks before every change" \
  node tools/test_console.mjs
step "Console Control: a block is refused at the gate and the starter (failing open), only the owner deletes a person's data or blocks an admin, and every change is logged (console phase 2)" \
  node tools/test_console_control.mjs
step "Console archive: a marker sends exactly its rule's fields under an id that holds no address, hides its row and its count, Undo puts it back, and a refused write changes nothing (owner, 2026-12-11)" \
  node tools/test_console_archived.mjs
step "Cloud save merges two browsers without dropping an entry, stays offline-safe, writes only what its rule allows, and a lesson stays inside the free tier (T-3777)" \
  node tools/test_cloud_save.mjs
step "Classes: join codes read clearly, every write is its rule's fields, a class runs make to close without leaking a classmate's work, and no grade appears (T-3778)" \
  node tools/test_classes.mjs
step "The black box keeps the page's last steps in local storage, and the next page shows a cut-off page's on the crash card (T-2826)" \
  node tools/test_blackbox.mjs
step "Crash reports and Report a bug write only what the bugs rule allows, only from the live hosts, a crash once, and cap their emails (T-3743)" \
  node tools/test_bug_report.mjs
step "Email goes out from the project's own address: every email's words and links, the contact page and the app on one switch, invitations only with a grant and only by an admin (T-3850)" \
  node tools/test_mail.mjs
step "A pick draws only the building batches its ray meets, and a phone's look-around answers from the parts' boxes without drawing (T-2827)" \
  node tools/test_pick_boxes.mjs
step "The drawn cells of one structure mesh join into one draw, drawing the same triangles with the same instance data (T-2927)" \
  node tools/test_batch_coalesce.mjs
step "A structure batch's cull reads its bounds once and asks a ground cell at a time, making three's own multi-draw entry for entry in both passes (T-3731)" \
  node tools/test_batch_cull_index.mjs
step "A phone lets go of a painted texture's canvas once three has uploaded it, keeps it for a clone, and counts it for a lost context (T-4036)" \
  node tools/test_canvas_release.mjs
step "A weak computer's boot upload, worked in slices, finds three's own bounds and uploads every object the one pass does, each once, putting everything back between pieces (T-3728)" \
  node tools/test_upload_sliced.mjs
step "A phone lays a structure bucket over 65,535 vertices as 16-bit-indexed batches, every piece with its twins and every structure whole where it fits (T-3408)" \
  node tools/test_short_index.mjs
step "A grown wood draws every copy of one template as one instanced entry, drawing the same stems with the same instance data, culled as before (T-3363)" \
  node tools/test_batch_instance.mjs
selftest "Directional shadow culling retains toward-view and filter-near casters, preserves colour lists, and fails open on unknown light, camera or map state" \
  node tools/test_batch_shadow_cull.mjs
step "A far structure piece casts from its clustered shadow twin only where the twin's edge moves under a pixel, never pools two confidences, and is put back after the sun's pass (T-3286)" \
  node tools/test_far_shadow.mjs
step "At light, a far structure piece draws in the colour pass from a clustered twin that never pools two normals, only where its edge moves under a pixel, and is put back after the pass (T-3312)" \
  node tools/test_far_colour.mjs
step "At light, a structure piece whose whole bounding sphere lands within a pixel of its centre is not drawn in the colour pass, never in the sun's, and is put back after the pass (T-3426)" \
  node tools/test_sub_pixel.mjs
step "Draw budgets read the driver's draws: a BatchedMesh multi-draw counts one draw per kept entry, reset with renderer.info (T-2970)" \
  node tools/test_driver_draws.mjs
step "Full active Ghost views use their measured envelope; ordinary and lower-tier ceilings restore unchanged (T-2981)" \
  node tools/test_render_budget.mjs
step "Read frame pacing is offered only on the dev preview or with ?pacing=read, and reads sd and p95 as measure_walk_frames --live does (T-2732)" \
  node tools/test_pacing_read.mjs

step "boot-weights.js re-derives from the reference reading and its calibration receipt (T-2060)" \
  node tools/calibrate_boot_weights.mjs --check

step "Arrival year pacing stays monotone, bounded and readiness-honest (T-1247)" \
  node tools/test_arrival.mjs
step "The Navigator docks, opens and snaps between its heights, Home reads the street, the target and the Jaunt, and its rail registers ten apps at most that come and go with their context (T-2617, T-2618)" \
  node tools/test_navigator.mjs
step "Settings lays out Display, Machine, Performance with Auto, Sound, Units and About & What's new, every id kept, every choice stored (T-2656)" \
  node tools/test_settings_app.mjs
step "Settings search finds a setting on any tab by its words in either language, holds Expert's rows back with a line naming them, and jumps to a match (T-4048)" \
  node tools/test_settings_search.mjs
step "The Navigator's MUTE ALL, MUTE MUSIC and MUTE NARRATION keys flip their levels, and lit is the quiet kind on every machine (T-3571)" \
  node tools/test_sound_keys.mjs
step "The map's ring: the heading pill on the face's rim, every key in a slot hugging the face in the visitor's order, a second orbit when the first is full, Sound on it, a context key hidden or dimmed, words in both languages (T-3939)" \
  node tools/test_instrument_ring.mjs
step "Recorded audio: era isolation, terrain water types, silent defaults, bounded memory, stale requests, mute and hidden-tab cleanup (T-3532)" \
  node tools/test_sound.mjs
step "Fictional speech follows its own year, location, Effects level and decode budget (T-4806)" \
  node tools/test_overheard.mjs
step "Hosted audio retains originals and binds published URLs to verified bytes without duplicate media (T-3532)" \
  node tools/test_audio_hosting.mjs
step "Jaunt narration: one script for app and voicer keyed by its words, only changed words or voices voiced, the player follows, queues, ducks and mutes (T-3578)" \
  node tools/test_narration.mjs
step "Tell me your story: the life segments each 1871 person's own story uses, written down for the voicer, are current (T-3553)" \
  node tools/build_life_said.mjs --check
step "Street talk: every scene's lines build to the file the voicer and app read, each line under 140 characters, one recording per words and voice (T-3812)" \
  node tools/build_street_talk.mjs --check
step "Dated habitat audio qualifies real fauna, leaves silence and bounds voices, buffers and stale work (T-3534)" \
  node tools/test_habitat_audio.mjs
step "Recorded transport follows moving dated actors with bounded spatial voices and mute cleanup (T-3544)" \
  node tools/test_transport_audio.mjs
step "1871 heard: the fire by distance on its clock, the crowd, the Court House bell, the teams, the river, the ruins and each roam's bed (T-3865)" \
  node --test tools/test_city_audio_1871.mjs
step "An 1871 room's own sound by its kind: a clock in a house's rooms and an office, the stove in a kitchen and in a parlor from October to April, the horses in a stable, the muffled street alone elsewhere and none once it burns; three CC0 recordings with their evidence, short loops, hosted; played in the room and not through its walls, let go on leaving, on their own budget (T-4172)" \
  node tools/test_room_tone.mjs
step "The town heard through walls: indoors, a stockade, a tunnel or a cab muffles the street, an open door toward it lets it in, walking out eases it back, a building between dulls a source, a few line tests a tick (T-4037)" \
  node --test tools/test_sound_walls.mjs
step "Your own steps fall by ground covered and sound like what is underfoot; a team is heard through as it goes by (T-4956)" \
  node tools/test_footsteps.mjs
step "1812 nature follows actual seasonal habitats with sparse wildlife and cold-season silence (T-3551)" \
  node tools/test_habitat_audio_1812.mjs
step "1904 nature sounds perch in the parkway elms by season: robins, afternoon cicadas, dusk crickets, silent winter (T-3585)" \
  node tools/test_habitat_audio_1904.mjs
step "One gust rhythm: trees, vines and grass sway with the wind you hear, never past their old sway, seamless clock (T-3586)" \
  node tools/test_wind_gust.mjs
step "Weather: Auto from the record or the climate normals, a jaunt's own weather, rain and snow one draw each (T-4035)" \
  node tools/test_weather.mjs
step "Weather: the climate table re-derives from the cached NCEI normals (T-4035)" \
  python3 tools/derive_weather_climate.py --check
step "1812 hoof events follow actual gait crossings without paused-frame catch-up (T-3551)" \
  node tools/test_hoof_contact_events.mjs
step "Recorded dirt and snow hoof proxies preserve mechanics and bounded decode/voice budgets (T-3551)" \
  node tools/test_hoof_audio.mjs
step "The actual 1812 portable rig meets its generated visible work tool and contact markers (T-3551)" \
  node tools/test_work_activity.mjs
step "1812 visible work follows real normalized primary day jobs and historical presence (T-3551)" \
  node tools/test_work_day_source.mjs
step "1812 work impacts require real dated visible contacts and release stale audio safely (T-3551)" \
  node tools/test_work_audio.mjs
step "Default audio packages include approved habitat clips and retain review-only opt-in (T-3534)" \
  python3 tools/test_habitat_audio_package.py
step "Published audio smoke verifies delivery bytes in full and sparse artifact checkouts (T-3532)" \
  node tools/test_audio_smoke_replay.mjs
step "Every Navigator app is legible at 4.5:1 or better in all four machines and both tones (T-2656, QA-21)" \
  node tools/check_navigator_contrast.mjs
selftest "…and a token drifted toward its panel, or the device's overrides removed, is refused (T-2656)" \
  node tools/check_navigator_contrast.mjs --self-test
step "The Navigator's telemetry strip ticks every 800 ms only while the device is open and seen, never with the tab hidden or under reduced motion, on the portal's own numbers (T-2623)" \
  node tools/test_nav_telemetry.mjs
# T-2663: Tour mode, the Field Check.
step "The Field Check's seven steps each move on only on their own action, resume after a reload, skip and replay, in bubbles of 14 words or fewer (T-2663)" \
  node tools/test_tour.mjs
# T-2664: the tour offered once per device, and the one-time hints after it.
step "Home offers the Field Check once per device, declining or finishing never re-prompts, and the first Jaunt, Jump and Reconstructed building each hint once (T-2664)" \
  node tools/test_tour_offer.mjs
# T-2665: the Navigator License keepsake.
step "Finishing the Field Check awards the Navigator License once per device, never on Skip, with storage refused safely, and the Jaunts daybook shows it after a reload (T-2665)" \
  node tools/test_license.mjs
# T-2629: Settings › About.
step "Settings › About shows the build stamp, and the DEV mark on a dev build only (T-2629)" \
  node tools/test_about.mjs
# T-2660: the field log, on the device only.
step "Settings › About's field log counts landings, first inspects, tabs, Show me, Jaunts, Tour steps and presets in localStorage only, clears, and never sends (T-2660)" \
  node tools/test_field_log.mjs
# T-2657: Researcher mode, the Settings › About switch.
step "Researcher mode is off by default and remembered per device, and shows research prose in place while on (T-2657)" \
  node tools/test_researcher_mode.mjs
# T-3445 (was T-2658's short "Why?"): the owner dropped the "Why this setting" lines and essays.
step "Settings and Move carry no 'Why?' lines or essays, every note there is one short line, and the researched defaults are named on their readouts (T-3445)" \
  node tools/test_short_why.mjs
step "Navigator Jump: three era cards with HERE, the in-world ring and transfer stamp, Escape aborts, RECALL the one signal-red key (T-2655)" \
  node tools/test_nav_jump.mjs
# T-2643: Inspect's Story tab.
step "Inspect's Story runs from design to today with BUILT, YOU ARE HERE and TODAY, another era's content filtered out and later facts marked after your visit (T-2643)" \
  node tools/test_nav_story.mjs
step "The way home: All destinations and Recall ask first, Cancel/Esc stay put, Return runs the reverse ring and stamps the trip, reduced motion skips the ring (T-2735)" \
  node tools/test_recall.mjs
step "Navigator Jaunts app: Jaunts · Go to · Free roam, the Welcome card's list and search lent and handed back, Home's choices open their segment (T-2630)" \
  node tools/test_nav_jaunts.mjs
# T-2632: Go to cleanup.
step "Go to offers All, Places, People, Shops & work and Viewpoints with no empty chip, names on two lines, and each row's distance and bearing (T-2632)" \
  node tools/test_goto_cleanup.mjs
# T-3436: 1904's viewpoints by short name and glyph, and Go to's Photos.
step "Go to lists 1904's viewpoints by short name with their own glyphs, features six, and offers Photos at their cameras, walked or flown to like any place (T-3436)" \
  node tools/test_goto_photos_t3436.mjs
# T-2633: Go to follows the Confidence view.
step "Go to has no reconstructed-roofs checkbox; what the Confidence view hides is listed dimmed with its reason and restored when shown (T-2633)" \
  node tools/test_goto_confidence.mjs
# T-2634: Free roam's one-time tip.
step "Free roam docks the Navigator and says how to inspect a building once per device, with storage refused safely (T-2634)" \
  node tools/test_roam_tip.mjs
# T-2631: Jaunt cards and Continue.
step "Each Jaunt card shows a credited plate of its own stops or none, its keepsake once earned, and an outing in progress pinned on top with Continue (T-2631)" \
  node tools/test_nav_jaunt_cards.mjs
step "Navigator deep links (?nav=app[:id]&tab=) and Back closing the open app before the page (T-2621)" \
  node tools/test_nav_link.mjs
step "Moment links contain only bounded public scene state and photos release their temporary raster (T-3656)" \
  node tools/test_moment.mjs
step "Field notebook preserves evidence and notes, bounds storage, and reports failed writes (T-3656)" \
  node tools/test_field_notebook.mjs
step "A teacher's route travels whole in one bounded link or file, degrades with a message, and shows the teacher's words as text (T-3672)" \
  node tools/test_teacher_route.mjs
step "Share with a class: Google Classroom, Teams, or a link for Canvas or Schoology, only an http(s) link and its title" \
  node tools/test_share_class.mjs
step "Ask your own question answers only with the person's record, word for word, or says the record does not say (T-3929)" \
  node tools/test_own_question.mjs
step "A class in town together: the teacher leads from the ground, classmates are shown by first name only inside the room the teacher opened, and nothing is sent while off (T-3780)" \
  node tools/test_class_together.mjs
step "Jaunt reflections use only cited visited claims across all reading bands (T-3656)" \
  node tools/test_jaunt_understanding.mjs
step "Make your case: every case table row uses its telling's cited claims, refuses gaps, saves only on request (T-3663, T-3678)" \
  node tools/test_jaunt_investigation.mjs
step "Group lesson guides use the selected outing's citations and preserve print cleanup (T-3656)" \
  node tools/test_lesson_guides.mjs
step "Photo hunts preserve canonical evidence, shared dates, distance scores and bounded local progress (T-3657)" \
  node tools/test_photo_hunt.mjs
step "Watch a block grow shows each year only the buildings recorded standing by then, never guesses an undated one, and Leave restores the town exactly (T-3676)" \
  node tools/check_block_grow.mjs
step "Browser magnification preserves viewport size and independent movement and look controls (T-3658)" \
  node tools/test_viewport_accessibility.mjs
step "A lifted thumb always stops the phone's stick, even when the browser loses its pointer end, and a new thumb clears a latched stick (T-3899)" \
  node tools/test_touch_release.mjs
step "A person card the visitor walks into never covers a screen they opened, and on a phone a pull down or its close key puts it away (T-3553, Kevin 2026-11-30)" \
  node tools/test_walkup_card.mjs
step "Focused menus own arrows and Space while world controls and card closing remain available, and a walking key lets a held card go (T-3658, T-4052)" \
  node tools/test_keyboard_ownership.mjs
step "A frame that throws is dropped, never the frame loop: the town never stands still behind live menus (T-4052)" \
  node tools/test_frame_faults.mjs
step "People met and places found count only talks and footsteps in town, per year, bounded and local (T-3673)" \
  node tools/test_met_found.mjs
step "The Log book reviews each year from records kept on this device only, and takes a trek's Recognition once (T-4118)" \
  node tools/test_logbook.mjs
step "Every Pack item rests on a held record, is taken only beside its seller or posted sheet, and each Use does what it says (T-4118)" \
  node tools/test_pack.mjs
step "The arrival clock forecasts downloads and never sits still on a slow link (T-2164)" \
  node tools/test_boot_forecast.mjs
step "The welcome draws the town only when the town changed (T-2113)" \
  node tools/test_gate_frame.mjs
step "The frame governor holds a moving frame steady and leaves a still one alone (T-2555)" \
  node tools/test_frame_governor.mjs
step "The sharpen pass runs only on a frame drawn below the sharpness chosen, and Settings can turn it off (T-4038)" \
  node tools/test_sharpen.mjs
step "Ultra is offered on computers only, never picked by itself, and drawn only at Full (T-4174)" \
  node tools/test_ultra.mjs
# T-2651: Move — one picker and one slider.
step "Move offers one picker, Walk, Run, Wagon, Horse or Fly, and one slider whose range and named speeds follow the mode (T-2651)" \
  node tools/test_nav_move.mjs
# T-2661: Guide's controls sheet.
step "Guide's controls sheet shows touch on a phone and the keyboard on a laptop, from the controls in use, and lists every key the page binds (T-2661)" \
  node tools/test_nav_guide.mjs
# T-2644: Inspect's Sources tab.
step "Inspect's Sources tab groups every fact by grade with real counts, names each source by its own citation with no id or tier label, folds the full citation, and lists Liberties by name (T-2644)" \
  node tools/test_nav_sources.mjs
# T-2645: Inspect's Photos tab.
step "Inspect's Photos tab shows each picture's year, caption and credit by date, the 12 best first and All N, and From this spot only where a solved camera stood (T-2645)" \
  node tools/test_nav_photos.mjs
# T-2662: the Guide's glossary and questions, and first appearances explained on tap.
step "Guide lists the seven locked terms with their lines and answers its two questions in 60 words or fewer, and a locked term's first appearance shows its line on tap (T-2662)" \
  node tools/test_guide_glossary.mjs
# T-2641: Inspect's Design tab.
step "Inspect's Design tab shows the building's style card from its sourced module, numbered On this house hotspots each with its grade in place of the attribute table, and Compare styles; a building with neither falls back to its own graded sidecar (T-2641)" \
  node tools/test_nav_design.mjs
# T-2666: Guide › For teachers, the teacher handout.
step "Guide › For teachers prints the Field Check's seven steps from the tour itself and three Jaunts per destination by one stated rule, as one top-level copy the print stylesheet keeps (T-2666)" \
  node tools/test_teacher_handout.mjs
# T-2667: Guide › About this destination, the old research hub as four cards.
step "Guide › About this destination folds every research topic into one of four cards, How we grade, Sources, Liberties and What lived and grew here, in every destination, with the order book behind Researcher mode and every id kept (T-2667)" \
  node tools/test_guide_about.mjs
# T-2652: getting there — one choice for Go to, the Map and Jaunts.
step "Getting there is one choice, Teleport, Ride there, Fly over or Guide me, and a Jaunt rides between its stops at it where it may (T-2652)" \
  node tools/test_getting_there.mjs
# T-4031: Guide me — walking directions the visitor follows on foot.
step "Guide me draws the planner's walking way, points the chip along it, plans again when the visitor strays, clears on arrival, by its key or Esc, and only on the maps (T-4031)" \
  node tools/test_guide_me.mjs
# T-4123: Treks — game-like walks with goals, on the visitor's own feet.
step "Treks check the visitor at each goal (reach, look, board), say the way in street names, keep time and stars, and every trek's facts are cited (T-4123)" \
  node tools/test_treks.mjs
# T-2653: Move's comfort settings.
step "Move's Comfort holds the head bob, the eye height at its researched default with its Why, and snap-turn on touch (T-2653)" \
  node tools/test_move_comfort.mjs
step "Selected-year arrival and catalog isolation (T-1767)" \
  node tools/test_selected_year.mjs
step "The building card prints no '[object Object]' and no other year's law (T-2609)" \
  node tools/test_claim_value.mjs
step "A smoke oracle a sparse bake leg lacks is read from the commit under test (T-2331)" \
  node tools/test_repo_file.mjs
step "Recovered display diagnostics preserve actual previous-reset records and strict smoke assertions (T-2793)" \
  node tools/test_recovered_display_diagnostic.mjs
step "Drawn placement rejects shifted, mirrored and rotated camps (T-1805)" \
  node tools/test_drawn_placement_census.mjs
step "Jaunt session history, cancellation and replacement (T-1279)" \
  node tools/test_jaunts_reducer.mjs
step "Jaunt optional context and route notes (T-1257)" \
  node tools/test_leg_notes.mjs
step "Jaunt flies to its start, welcome, final stop and readable road notes (T-3432)" \
  node tools/test_jaunt_start_finish.mjs
step "Jaunt flights and Fly rides rise over the buildings, chimneys and trees in their way, and round a lone tower (T-3734, T-4165)" \
  node tools/test_flight_clearance.mjs
step "The town is told in words for a screen reader, once on coming to rest somewhere new (T-4165)" \
  node tools/test_town_reader.mjs
selftest "Published files keep their cache tags from deploy to deploy when their bytes do not change (T-4165)" \
  node tools/stamp_stable_mtimes.mjs --self-test
step "Jaunt resources, Revise, endings and saved-session replay (T-1256)" \
  node tools/test_jaunt_mechanics.mjs
step "Jaunts hold the everyday people out but for those each stop calls for, and give them back (T-3495)" \
  node tools/test_jaunt_crowd.mjs
step "A stop's hosts come to their marks, greet the visitor and go back about their day (T-3525)" \
  node tools/test_jaunt_hosts.mjs
step "A jaunt stop's history is played by its people: the column passes, the warriors wait, nobody fallen is a child (T-3553)" \
  node tools/test_jaunt_stage.mjs
step "Jaunt route and pace estimates (T-1280)" \
  node tools/test_travel_estimate.mjs
step "Street travel keeps each pace on its surface and clears buildings (T-2496)" \
  node tools/test_street_travel.mjs
step "Every 1904 jaunt stop stands clear of parkway trunks and lamp posts, with a view of its house (T-3263)" \
  node tools/check_jaunt_views.mjs
selftest "The jaunt-view gate sees a stop behind a trunk when the stand-off rule is not told of the trees (T-3263)" \
  node tools/check_jaunt_views.mjs --self-test
step "a visitor walks through a building's modelled passage where it clears the eye (T-2943)" \
  node tools/test_walker_passage.mjs
step "Overlapping seasonal tree rebuilds retain independent templates and live instances (T-3747)" \
  node tools/test_tree_rebuilds.mjs
step "1871 context shadows use the same confidence controls as their surfaces (T-3654)" \
  node tools/test_city_context_depth.mjs
step "every 1871 kit node kit.json names is found as three loads kit.glb, dotted variants too" \
  node tools/test_city_context_kit_names.mjs
step "every 1871 confidence channel of 1s shares one page buffer on a phone" \
  node tools/test_shared_ones.mjs
selftest "1871 grounds stay over the terrain and under the streets; walks are one surface a spot (T-3951)" \
  node tools/test_ground_layers_1871.mjs --self-test
step "Seasonal dates and evergreen atlas tiles retain the four scene years' contracts (T-3748)" \
  node tools/test_vegetation_seasons.mjs
step "All six planting calendars, weather effects and close tree leaf families" \
  node tools/test_botanical_detail.mjs
step "Broadleaf forks, blades and seasonal attachment (T-4286)" \
  node tools/test_tree_forms_t4286.mjs
step "From the air: sooted tin roofs, closed crowns, the haze as the sky shows it, no wave lattice (T-4613)" \
  node tools/test_air_view_4613.mjs
step "Petal anatomy, overlapping flowers and fair planting budgets (T-4286)" \
  node tools/test_flower_forms_t4286.mjs
step "Prairie flower heads keep their rays and raised centres (T-4793)" \
  node tools/test_prairie_ray_heads.mjs
step "Street elms keep their root and crown joins (T-4794)" \
  node tools/test_elm_fluting.mjs
step "Fair planter bands follow the container profiles (T-4795)" \
  node tools/test_fair_planter_profiles.mjs
step "Dated litter, damp shade and folded ground debris (T-4286)" \
  node tools/test_understory_t4286.mjs
step "Nearby plant visitors, seed drift and release on season change (T-4286)" \
  node tools/test_plant_visitors_t4286.mjs
step "Dated tree leaf-out and shedding keep surviving buds and supporting limbs stable (T-3834)" \
  node tools/test_tree_phenology.mjs
step "Non-fading tree tiers keep quiet boundaries and all shadow passes share leaf motion (T-3835)" \
  node tools/test_tree_motion.mjs
step "1871 lot plants sway on the shared gust from a fixed foot; soil, fences and sheds stay rigid (T-3930)" \
  node tools/test_lots_1871_wind.mjs
step "1871 town animals: the O'Leary herd in its yard, cows at sheds, pigs in pens, rigged bodies within budget (T-3553 P11)" \
  node tools/test_town_animals_1871.mjs
step "The 1871 town's modelled cow is what tools/bake_cow_model.py bakes from its recorded CC BY source (T-4628)" \
  python3 tools/bake_cow_model.py --check
step "Paired cornice brackets and raised display sills on 1871 shops (T-4380)" \
  node tools/test_photo_shops_1871.mjs
step "1871 garden silhouettes, flowers and winter branches (T-4380)" \
  node tools/test_photo_plantings_1871.mjs
step "1871 house fronts follow the walker beyond the fixed tour stops (T-4380)" \
  node tools/test_neighbourhood_fronts_1871.mjs
step "1871 house entrances and window treatments from period views (T-4380)" \
  node tools/test_photo_homes_1871.mjs
step "1871 consecutive houses keep their openings and yard gates clear of picket posts (T-4480)" \
  node tools/test_residential_runs_1871.mjs
step "1871 open wharves and timber cribs follow both banks (T-4388)" \
  node tools/test_photo_quays_1871.mjs
step "1871 moorings, freight and crane positions face the same river as the docks (T-4388)" \
  python3 tools/test_photo_wharves_1871.py
step "1871 industrial bays, loft sills and raised end walls on the actual kit (T-4388)" \
  python3 tools/test_photo_works_1871.py
step "1871 pond shallows, sky and bridge boards stay within the traced grounds (T-4388)" \
  node tools/test_photo_grounds_1871.mjs
step "1871 frame stores use divided displays and boarded bases (T-4388)" \
  node tools/test_photo_frame_shops_1871.mjs
step "1871 iron and picket fences admit the original garden walks (T-4388)" \
  node tools/test_photo_fences_1871.mjs
step "1871 rear sheds and cottages meet their pitched roofs (T-4388)" \
  node tools/test_photo_sheds_1871.mjs
step "1871 bridge tenders have doors and sash at their actual huts (T-4388)" \
  node tools/test_photo_bridge_houses_1871.mjs
step "1871 tug clears the Rush swing, mapped gangways meet the quays and stacked freight has support (T-4479)" \
  node tools/test_rush_passage_1871.mjs
step "1871 Great Central station portals, yard sightlines and main track clearance (T-4478)" \
  python3 docs/RESEARCH/great-central-1871/measure.py
step "1871 assessment limits, seven alarm corners and listed hydrants (T-4484, T-4509)" \
  python3 docs/RESEARCH/paving-hardware-1871-4484/check.py
step "1871 kerb heights, post support and wagon wheel contact (T-4484, T-4509)" \
  node docs/RESEARCH/paving-hardware-1871-4484/contact.mjs

step "1871 context trees retain dimensions, cards and the live forest through seasonal/detail rebuilds (T-3760)" \
  node tools/test_1871_tree_handoff.mjs
step "1871 outer street trees: the packed rows decode, the canopy hands its nearest trees to the wood's pool, draws each as a picture of the wood's own tree, and goes bare where the fire has been (T-3885)" \
  node tools/test_street_canopy_t3885.mjs
step "1871 walk trees stand in a plank box near the eye, clear of building walls (T-4117)" \
  node tools/test_street_tree_boxes_t4117.mjs
step "A Season chosen in town re-grows the woods, parkway trees and front yards on the in-town 40 ms budget (T-3867)" \
  node tools/test_season_regrow_budget.mjs
step "a visitor walks into Fort Dearborn through a gate Interact opens, 1835 and 1812 (T-3319)" \
  node tools/test_fort_gates.mjs
step "the use-outline draws the one thing Interact would work, in one draw a mesh, and nothing untargeted (T-4034)" \
  node tools/test_use_outline.mjs
step "a goal nobody can walk to is refused at once, and only such a goal (T-3695)" \
  node tools/test_route_unreachable.mjs
step "an 1871 jaunt plans in a window round the visitor, round the city's buildings and along its plank walks (T-3691)" \
  node tools/test_route_window.mjs
step "a long walk is planned off the frame in slices, the same way as at once, and in hops past one window (T-4164)" \
  node tools/test_route_jobs.mjs
step "the Tell me a story library re-derives from its stories and the drawn town (T-3553)" \
  python3 tools/build_tales.py --check
step "everyone in town tells a story, their own first, and none twice until all are told (T-3553)" \
  node tools/test_tales.mjs
# Verify the script, cast, directory and every recording without a modeller or
# FFmpeg on the runner. The author's full --check also measures the waveforms.
step "Every street performance matches its script and recorded audio digest" \
  python3 tools/render_encounter_voices.py --check --catalogue-only --output renderers/web/encounter-voices
step "Each resident and speaking role can answer without a speech service in every district" \
  node tools/encounter_coverage.mjs --check --complete
step "Voice rehearsal matches the dated cast and streams only reviewed claims (T-4836)" \
  python3 tools/test_encounter_server.py
step "Streamed replies stop cleanly and cannot change errands or inventory (T-4836)" \
  node tools/test_voice_lab.mjs
step "Street encounters keep the scene, person, directions, rewards and voice together" \
  bash -c 'node tools/test_encounter_dialogue.mjs --cards && node tools/test_encounter_journal.mjs && node tools/test_encounter_voices.mjs'
step "Free conversation respects the speaker, year and game state" \
  node tools/test_encounter_improv.mjs
step "Browser model downloads require consent and inference stays local" \
  node tools/test_encounter_model.mjs
step "An installed browser language model streams only for the current speaker" \
  node tools/test_encounter_native.mjs
step "Locally voiced replies keep sentence order, mouth timing and cancel on exit" \
  node tools/test_encounter_stream.mjs
step "Natural voices stay on device and require consent before downloading" \
  bash -c 'node tools/test_encounter_neural.mjs && node tools/test_encounter_voice_settings.mjs'
step "Microphone access lasts one turn and only local speech recognition can start" \
  node tools/test_encounter_mic.mjs
step "Browser dictation uses verified local files and cancels the worker on exit" \
  node tools/test_encounter_asr.mjs
step "Visitor requests respect real objects, witnesses, trek destinations and available jobs" \
  node tools/test_encounter_requests.mjs
step "Conversational movement on adult and child figures preserves grips and releases the pose" \
  node tools/test_human_performance.mjs
# T-3645: the reader's ages (Settings, the Jaunts menu, the account) and every card's age tabs;
# each card's words at another age measured inside that age's band, and the scene tables fresh.
step "a reader picks one or more ages; the Jaunts menu and every card follow, kept on the account (T-3645)" \
  node tools/test_reading_level.mjs
step "every card's words at another age read inside that age's band, and data/reading is fresh (T-3645)" \
  python3 tools/reading_levels.py --check --quiet
step "both reconstructed second-fort posterns block a real walker shut and pass it after their actual leaves open (T-2388)" \
  node tools/test_second_fort_posterns.mjs
step "the named commandant gallery preserves its fifteen openings and clears their trim with supported reconstructed timber (T-2388)" \
  python3 tools/test_second_fort_commandants_gallery.py
step "Glessner's front door swings open, and a visitor and a drawn person walk up its steps to it (T-3442)" \
  node tools/test_house_doors.mjs
step "Glessner's coach-house doors swing, the man door lets people in, and a carriage drives in over its drive (T-3557)" \
  node tools/test_coach_house.mjs
step "a layer the scene does not list is never downloaded: main.js imports its module on demand and its empty layer is the factory's own (T-3732)" \
  node tools/test_inert_layers.mjs
step "John J. Glessner on his front walk is greeted, and goes home up his steps, through his door and in (T-3443)" \
  node tools/test_house_errands.mjs
step "Walking people keep their Interact menu, explicit picks persist, and dismissal releases them (T-3543)" \
  node tools/test_person_interactions.mjs
step "Glessner's court and side doors, and every built 1904 front door, open and shut as people pass, up and down their stairs (T-3524, T-3554)" \
  node tools/test_house_passages.mjs
step "Nobody walks through a 1904 house's stoop, area wall, railing or bay: every resident's outdoor place and walk keep a skirt's width off what the house builds outside its walls (T-3554)" \
  node tools/test_house_barriers.mjs
step "The visitor climbs every stair: each 1904 front stoop with a hung door to the door, every back stoop to its landing, a tread at a time, and rails and cheeks turn one back (owner, 2026-11-14)" \
  node tools/test_house_floors.mjs
step "Loaded parade ground delegates to its native owner; failed assets and sundial geometry remain required (T-3041)" \
  node tools/test_parade_presence.mjs
step "Jaunt daybook: idempotent keepsakes, data ranks, honest recovery (T-1258)" \
  node tools/test_daybook.mjs
step "loading library: 160 sourced, phase-local cards (T-1275)" \
  python3 tools/check_loading_content.py
step "loading evidence refuses promoted or unrelated facts (T-1275)" \
  python3 tools/test_loading_content.py
step "loading cards: seeded bags, dwell, stop and humor cap (T-1275)" \
  node tools/test_loading_content.mjs
step "Unreal build machines: spending limits hold, every 1835 model is packed (T-3911)" \
  python3 tools/test_unreal_cloud.py
step "Restoration baseline waits for observed scene readiness; after capture stays immediate" \
  node tools/test_capture_restore_state.mjs
# Real source geometry/UV/rig checks; stdlib, no Blender or browser here.
step "CC0 adult preparation preserves source UVs, metric frame and bounded rig weights (T-1789)" \
  python3 tools/test_human_base_prepare.py

step "Bardwell waistcoat shoulder panels connect without changing default source (T-1789)" \
  python3 tools/test_human_workwear_shoulders.py

step "Modular adult dress consumes cleared source and preserves existing resident bounds (T-1789)" \
  python3 tools/test_human_dress_components.py

step "Resident hair preserves verified source pixels, fitted UVs and existing skin bindings (T-1789)" \
  python3 tools/test_human_hair_short04.py
step "A cleared woman's hairstyle (Mattie's bun) is pinned, CC0, fitted to her head and skinned; its red tie recoloured (T-3434)" \
  python3 tools/test_human_hair_proxy.py
step "A 1904 gentleman's day dress is sourced, layered and skinned on the shared rig (T-3441)" \
  python3 tools/test_human_gentleman_1904.py
step "A 1904 lady's day dress is sourced, layered and skinned on the shared rig (T-3447)" \
  python3 tools/test_human_lady_1904.py
step "A 1904 house maid's dress is sourced, layered and skinned on the shared rig (T-3448)" \
  python3 tools/test_human_maid_1904.py
step "An 1835 merchant's day dress is sourced, layered and skinned on the shared rig (T-3449)" \
  python3 tools/test_human_merchant_1835.py
step "An 1835 labourer's working dress is sourced, layered and skinned on the shared rig (T-3450)" \
  python3 tools/test_human_labourer_1835.py
step "An 1812 First Infantry private's dress is sourced, dated, layered and skinned on the shared rig (T-3451)" \
  python3 tools/test_human_soldier_1812.py
step "The 1812 women's dress (lady, working woman, woman of the country, Potawatomi woman) is sourced, layered, skinned and the Potawatomi figure held for review on the shared rig (T-3464)" \
  python3 tools/test_human_women_1812.py
step "The 1812 children's dress (town boy, girl and toddler; Potawatomi boy and girl) is sourced, layered and skinned on child bodies of the shared rig (T-3465)" \
  python3 tools/test_human_child_1812.py
step "An 1812 engagé's working dress is sourced, layered and skinned on the shared rig" \
  python3 tools/test_human_engage_1812.py
step "An 1812 Potawatomi man's everyday dress is sourced, layered, skinned and held for review on the shared rig" \
  python3 tools/test_human_potawatomi_man_1812.py
step "An 1812 First Infantry officer's dress (captain, lieutenant, surgeon's mate) is sourced, layered and skinned on the shared rig" \
  python3 tools/test_human_officer_1812.py
step "An 1812 trader's dress is sourced, layered and skinned on the shared rig" \
  python3 tools/test_human_trader_1812.py
step "An 1812 settler's working dress is sourced, layered and skinned on the shared rig" \
  python3 tools/test_human_settler_1812.py
step "A 1904 coachman's standing livery (Charles Nelson) is sourced, layered and skinned on the shared rig (T-3483)" \
  python3 tools/test_human_coachman_1904.py
step "A 1904 stable helper's working dress (August Billings) is sourced, layered and skinned on the shared rig (T-3484)" \
  python3 tools/test_human_stable_helper_1904.py
step "A 1904 cook's working dress (Kate Ryan) is sourced, layered and skinned on the shared rig, at the service stair (T-3479)" \
  python3 tools/test_human_cook_1904.py
step "A 1904 parlor maid's street dress and basket (Christine Nelson) are sourced and skinned, her loop on the block's walks (T-3481)" \
  python3 tools/test_human_errand_1904.py

step "Resident body normals share exact source seams without welding geometry or UVs (T-1789)" \
  python3 tools/test_human_source_normals.py

step "Packed normal frame recovery preserves raw target limits and refuses invalid frames" \
  python3 tools/test_human_normal_probe_math.py

step "Packed normal Mesh adapter restores original data on every rejected experiment" \
  python3 tools/test_human_normal_probe_adapter.py

step "Normal authoring experiments require explicit isolated receipt arguments" \
  python3 tools/test_human_normal_probe_optin.py

step "Headstrap unsigned triangle distance preserves analytic contact and piercing cases" \
  node tools/test_head_fit_distances.mjs

step "Human morph inspection spans meshes and restores each mesh's exact defaults" \
  node tools/test_human_morph_measure.mjs

# C02 actual source/export mapping and15 discrete rigid angles; approximately 10 s on one CPU, no browser.
step "C02 door preserves actual exported surfaces at discrete study endpoints (T-2794)" \
  python3 tools/test_carriage_c02_door.py

# Cheap actual-CLI rejection controls, owned temporary outputs; root measures isolation after install.
step "C02 actual door hierarchy refuses closed-preserving detachment (T-2794)" \
  python3 tools/test_carriage_c02_door_hierarchy.py

step "Harness body fit reproduces original crossings and enforces 5 mm bind-pose clearance" \
  python3 tools/transport/test_harness_body_fit.py

step "Catalogue Brougham preserves physical masters, exact optical delivery, lamps, contacts and scoped Full/HEAD policy (T-3084)" \
  python3 tools/check_brougham_near.py

step "A person's own card from a building's People tab: their story, why attested or inferred, the census line, Back to the household (T-3265)" \
  node tools/test_person_card.mjs

step "Every 1812 and 1904 person has a story told for a visitor, with no research notes in it (T-3521)" \
  node tools/test_person_stories.mjs

step "People screen as a directory: households and people, search, a household's own card, Go to house (T-3430)" \
  node tools/test_people_directory.mjs

step "Brougham card and actual near/mid selection preserve catalogue scope, current/historical card contracts, active picking and disposal (T-2794)" \
  node tools/test_brougham_card.mjs

step "Canonical planted-standing horse preserves metre scale, allowed clip, clocks, modern credit and bounded drawn-yard support (T-2800/T-2803)" \
  node tools/test_planted_standing_horse_contract.mjs

step "Horse eye-UV derivative preserves original geometry, rig, clip, materials and image bytes (T-3086)" \
  python3 tools/test_standing_horse_eye_uv_boundary.py

# Local derivation/boundary checks take under one second; no browser/bake.
step "Selected horse anatomy reproduces the authored source and protects rig, eye maps and skin ancestry (T-3088)" \
  python3 tools/test_standing_horse_anatomy_v2.py

# Exact-source derivation/static socket controls; no browser and no physical129 rerun.
step "Selected upper-lid source preserves925/eyeUV/hoof ownership and qualifies the fixed socket interface (T-3088)" \
  python3 tools/test_standing_horse_upper_lid.py
# Explicit ten-row BODY transition with recorded exact-source129 qualification.
step "Selected upper-orbital source preserves frozen5a and qualifies its declared BODY transition (T-3088)" \
  python3 tools/test_standing_horse_upper_orbital.py

# New NORMAL-only child remains pending until its own canonical native129 proof.
step "Pending horse eye-normal child protects all parent source data and admits no old certificate (T-3088)" \
  python3 tools/test_standing_horse_eye_smooth_normals.py

# New selected quiet15 has its own finite proof; original qualifier source remains immutable.
step "Quiet horse head/neck selection binds actual new finite129 proof and preserves prior selected metadata (T-2803)" \
  python3 tools/test_standing_horse_quiet_head_neck.py

step "Parked vehicles keep their exact wagon stands and cannot cross era boundaries (T-2979)" \
  python3 tools/transport/check_parked_placements.py
# Fresh original W01 geometry plus authored project charts and CC0 maps; about 13 s, no browser.
step "Parked W01 fine timber regenerates exact original geometry and reviewed surface binding (T-2793)" \
  python3 tools/check_parked_wagon_fine_wood.py
step "Licensed farm-box master preserves credited sources, actual articulated geometry and compressed LOD contracts (T-2793)" \
  python3 tools/check_farm_box_master.py
step "Selected empty covered wagons reproduce original reviewed sources" \
  python3 tools/transport/generate_covered_wagons.py --verify
step "Covered identity rejects kind, yoke, era and stand substitutions" \
  python3 tools/transport/wagon_covered/test_identity.py

step "Resident hair export rejects missing alpha, embedded images and skin bindings (T-1789)" \
  python3 tools/test_human_hair.py

step "Resident hair validates decoded runtime geometry, texture and skin attributes (T-1789)" \
  node tools/test_human_hair_runtime.mjs

step "Authored humans preserve exact skin bindings when consolidating equivalent palettes" \
  python3 tools/test_human_skin_canonicalize.py

step "Rigid authored human frames reject real scaling and preserve binary data" \
  python3 tools/test_human_frame_residue.py

step "Human inspection preserves decoded morph defaults and compares actual CPU-skinned surfaces" \
  node tools/test_human_inspection.mjs

step "Resident mechanical gait holds prepared-source contact without stretching joints" \
  python3 tools/test_human_grounded_gait.py

step "Resident inspection camera fits geometry below the header without moving the subject" \
  node tools/test_human_camera_fit.mjs

step "Loaded human sole contacts preserve named limb identity and require gait metadata" \
  node tools/test_human_sole_contact.mjs

step "Authored human serialized animation bounds reject malformed metadata and nonzero origins" \
  python3 tools/test_human_animation_times.py

step "Hierarchy control refuses nonidentity frames and object animation before mutation" \
  python3 tools/test_human_hierarchy_control.py

step "Portable human contract holds; every human GLB and instance is held to it (T-1786)" \
  python3 tools/human_contract.py --check
step "Every selected natural-standing derivative reproduces from its exact canonical parent (T-1790)" \
  python3 tools/human_natural_idle.py --check
step "Active seated drivers reproduce their bounded looking clip from exact parent exports (T-2804)" \
  python3 tools/human_seated_look.py --check
step "The woman's seated draft reproduces from Otis Bardwell's reviewed pose on her own rest chain (T-3423)" \
  python3 tools/human_seated_transfer.py --donor bardwell_otis_1835 --target flynn_mary_1835_dress_study --person rc_flynn_mary --body assets/authored/humans/makehuman_hm08/prepared_adult_female_25.json --check
step "Natural standing derivative preserves canonical parents, old clips and planted lower-body channels (T-1790)" \
  python3 tools/test_human_natural_idle.py
step "Selected terminal garments reproduce their exact installed payloads (T-2804)" \
  python3 tools/human_garment_retention.py --check
step "Terminal garments reproduce the real parent chain and refuse malformed or repeated derivation (T-2804)" \
  python3 tools/test_human_garment_retention.py
step "Human animation consumes native elapsed time through slow frames, holds and route corners (T-1790)" \
  node tools/test_human_frame_time.mjs
step "BODY ray broad phase preserves native ray hits at faces, edges and grid boundaries (T-1790)" \
  node tools/test_human_body_ray_grid.mjs
step "Current in-place horse travel keeps route, wheel, stop and culled-motion contracts (T-2804)" \
  node tools/test_transport_loop.mjs
step "Driven assembly retains named drivers, vehicle ownership and exact current horse travel (T-2804)" \
  node tools/test_driven_assembly.mjs
step "The 1812 fort wagons' rows are what their layer writes: roads, stops and hours (T-3497)" \
  node tools/lay_driven_wagons_1812.mjs --check
step "The 1835 town's ten wagons' rows are what their layer writes: one district each, their teamsters, stops and hours (T-3558)" \
  node tools/lay_driven_wagons_1835.mjs --check
step "1871's Sunday wagons go round their blocks as lay_driven_1871.mjs writes them, on streets their turns fit (T-3690)" \
  node tools/lay_driven_1871.mjs --check
step "1871's horse railways are what lay_horse_railways_1871.py writes from their sources onto the 1871 street plan (T-3806)" \
  python3 tools/lay_horse_railways_1871.py --check
step "1871's horse railways: the cars' runs, timetable, hours, track cells and car hold (T-3806)" \
  node tools/test_horse_railway_1871.mjs
step "1871's railways re-lay from their spec; every track ends at a depot, yard, turntable, bumper or the city's edge, and no building stands on one (T-3944)" \
  python3 tools/lay_railways_1871.py --check
step "1871's State Street viaduct: its street goes on under the high deck, its posts solid, its ramp still climbs (T-3944)" \
  node tools/test_viaduct_walk_1871.mjs
step "1871's trains are what lay_trains_1871.py writes from their spec onto the 1871 track (T-3945)" \
  python3 tools/lay_trains_1871.py --check
step "1871's trains: ways past the edge, the timetable read, the stock, none appearing in view, solid to the walker (T-3945)" \
  node tools/test_trains_1871.mjs
step "1871 locomotive smoke follows the town wind and stays in place on pause at Full and Light (T-4486)" \
  node docs/RESEARCH/T-4486/plume.mjs --check
step "Any 1871 train can be boarded, ridden and driven: a yard coach boarded and left, a made-up train leaves with the visitor inside its coach, the cab's throttle taken, kept to an 1871 engine's pace and brought up short of the line's end, handed back, a moving train waved down, the visitor put down off the track (T-3945)" \
  node tools/test_train_ride_1871.mjs
step "An 1871 horse car or omnibus in the visitor's hands: five times its crew's pace, never into the car ahead, round at the line's end, handed back onto its time-table; its floor inside walked end to end" \
  node tools/test_horse_car_hand_1871.mjs
step "The town's riders and stabled saddle horses are what their layer writes: rounds on the worked streets, hours, seasons and stables (T-3560)" \
  node tools/lay_town_riders.mjs --check
step "The two more 1904 carriages' rows are what their layer writes: lanes off the street grid, counter-clockwise, their coachmen, stops and finishes (T-3555)" \
  node tools/lay_driven_carriages_1904.mjs --check
step "Where the 1904 carriages' roads cross one gives way and waits for the other: no overlap, no lock, everyone keeps going round (T-3555)" \
  node tools/test_transport_crossings.mjs
step "Every driven team can be taken by the reins: eased speed and steering within its lock, pulls up at a wall, a kerb or another team, handed back onto its round, saved on its road (T-3557)" \
  node tools/test_team_drive.mjs
step "Each 1904 carriage its own paint, wear and marks on one program, no texture, glass and the inside clean (T-3558)" \
  node tools/test_coachwork.mjs
step "The 1812 crossing boats are what their layer writes: on dry banks, afloat at the stern, a path deep enough to float them over (T-3510)" \
  python3 tools/lay_crossing_boats_1812.py --check
step "Every 1812 boat builds, rests bow up the bank, and carries a visitor across and back with no jump, and the wharf's deck sits on its crib (T-3510)" \
  node tools/test_crossings.mjs
step "The fort wharf boards close underneath and South Water timber meets the water (T-4915)" node tools/test_river_timber.mjs
step "The 1812 and 1835 cordwood stands on skids, the 1871 pump and the 1904 clothes post are fitted, and the 1893 gate tents and 1933 fair stalls rest on their supports (T-4926, T-4927, T-4928)" \
  node tools/test_fitted_supports.mjs
step "The vessels' rows are what their layer writes: the 1835 schooners of the Marine Journal and the 1812 boats, berthed in their own water clear of piers and the draw, the harbour loop sailable (T-3612)" \
  python3 tools/lay_vessels.py --check
step "Every vessel kind builds and rigs, the boom clears the helmsman, the helm's rule stops a schooner at a pier, the draw and the bank, crews' vessels sail by day, rest at night and lie up in winter, and the visitor takes the helm and goes ashore (T-3612)" \
  node tools/test_vessels.mjs
step "The 1871 grain elevators are what their table builds: places, forms, grades and notes (T-3946)" \
  python3 tools/elevators_1871.py --check
step "The 1871 photographic surface library is the maps its material.json names, hashed (T-3951)" \
  python3 tools/photo_1871_textures.py --check
# T-4063: the interior material library. Each live material's base colour is measured in
# linear light and held to its calibrated albedo range; the KTX2 arrays and trim sheet are
# what its manifest records. The test breaks copies in a temporary directory, never the tree.
step "Interior materials meet their calibrated albedo ranges and the KTX2 sheets are what the manifest records (T-4063)" \
  python3 tools/interior_materials.py --check
step "The interior albedo gate refuses an out-of-range base colour, unphysical texels and a weakened library (T-4063)" \
  python3 tools/test_interior_materials.py
starts_first step "The 1871 port's vessels are what their layer writes: at the quays, in the outer basin and the offing, clear of bridges, piers and each other, the nine losses Andreas names on burnt quays (T-3877)" \
  python3 tools/lay_fleet_1871.py --check
step "Every 1871 vessel template builds near and far within budget; the fleet moves by day, rests at night, lies up in winter, burns its named losses and tows off the rest on the fire clock (T-3877)" \
  node tools/test_fleet_1871.mjs
step "The 1812 and 1835 canoes leave wakes and rings at blade contact, clear of dry ground (T-4838)" \
  node tools/test_canoe_wake.mjs
step "The 1871 tug reflects on its own wake, leaving other vessel kinds unchanged (T-4839)" \
  node tools/test_tug_reflection.mjs
step "A moving vessel keeps the same paint and wear, with per-vessel colours in the fleet (T-4852)" \
  node tools/test_vessel_paint.mjs
step "The red band follows the rake of the 1871 tug funnel all the way round (T-4853)" \
  node tools/test_tug_stack.mjs
step "Oar ripples stay in the 1893 lagoon as a moving gondola passes (T-4840)" \
  node tools/test_gondola_water_1893.mjs
step "In 1904, passing carriage wheels throw spray in puddles and teams leave wet hoofprints (T-4841)" \
  node tools/test_wet_carriage_1904.mjs
step "The 1933 lagoon launches throw spray while moving under the reflected lights (T-4842)" \
  node tools/test_launch_water_1933.mjs
step "The 1871 river front is what its tool writes from the laid-out city: South Water Street's commission houses, the bank warehouses on dry ground clear of streets, quays, bridges and track, their hoist doors, derricks and freight, and the work places along the quays (T-3947)" \
  python3 tools/build_river_front_1871.py --check
step "A seated driver breathes, looks round and holds his reins, bounded and deterministic, on the real 1904 driver (T-1790)" \
  node tools/test_driver_life.mjs
step "People on foot breathe, shift weight with feet planted, look at a close visitor and blink irregularly, bounded and deterministic (T-3402)" \
  node tools/test_human_life.mjs
step "Natural breathing and shoulder motion respect posture, handholds and the idle clip (T-4560)" \
  node tools/test_human_breath.mjs
step "People on foot rest their hands in, change stance, touch the hat brim to a close visitor and swing their arms against their feet, deterministic (T-3419)" \
  node tools/test_human_actions.mjs
step "The adults jaunts' fighting: a tomahawk, a knife, a pistol and a musket held in the hand, the blow, the thrust, the aim and one shot, and the hands to the body when struck, on the real figures; a figure handed no fight motions is unchanged (T-3553)" \
  node tools/test_human_fight.mjs
step "People at work do it: every kind of work (weeding, hoeing, splitting, pounding corn, sewing, carrying...) has a finite looping pose and its tools, nearly every outdoor work span of every year names one, a lone stander at a lodge door is given the hour's work and a sentry or a council is not (T-3553)" \
  node tools/test_human_tasks.mjs
starts_first step "Work interrupted mid-action ten times (a talk, a call away, indoors, out to the crowd, another level, other work) on the real figures: no instant reset, no slide or foot left up at the work, no shuffle at every stroke, the tool in the hand, no basket or armful doubled or lost, and nothing of the work left drawn once it is over (T-4317)" \
  node tools/test_human_task_interrupts.mjs
step "The 1812 garrison is at its duties: knots that talk, break up and come back together, sentries walking their posts, a rank before its sergeant, nobody standing loose on the parade, deterministic (T-3490)" \
  node tools/test_human_duties.mjs
step "The 1812 garrison's instance records are what place.py writes (T-3462, T-3490)" \
  python3 docs/RESEARCH/people-1812-3462/place.py --check
step "Each 1812 building's doors are where its model draws the leaf, and where one who answers stands (T-3463)" \
  python3 tools/derive_doors_1812.py --check
step "1812 people keep their day: off their dates nowhere (Lalime gone by 14 August, there in February), indoors or out by the hour, talking, at work, walking; a door offers Ask for whoever is inside, soldiers in quarters too, and the one asked for comes out to the visitor and goes back in (T-3463..T-3467)" \
  node tools/test_human_days.mjs
step "The town at a distance: every person has one tier at every distance, middle bodies and far cards handed over without a gap or a double, a templated day read one span at a time is its whole day's, only people out and not built are read, a shared body folds inner layers under outer ones and walks, and every team has a card to bake (T-3555)" \
  node tools/test_crowd.mjs
step "The 1893 fair's crowd follows the day's paid admissions and the hour (the season sums to the printed total, each month to its gate receipts, closed days shut), walks and stands only on the fair's paving clear of its furnishings and anything drawn over it, keeps within every detail's limit and its people in place as the visitor walks, with the Columbian Guard out and visitors in 1893 dress (T-4415)" \
  node tools/test_fair_throng_1893.mjs
step "The 1893 rolling chairs go round the Court of Honor on its paving and bridges (the round is what the layer lays), call at six stations without closing on each other, carry riders with an attendant at every push bar, and the visitor can ride one from any station or push it and hand it back (T-4415)" \
  node tools/test_rolling_chairs_1893.mjs
step "The 1893 rolling chairs' round is what tools/lay_rolling_chairs_1893.mjs lays on the published context's paving and canal bridges, clear of every furnishing (T-4415)" \
  node tools/lay_rolling_chairs_1893.mjs --check
step "1933 fair visitors turn, pause and talk while leaving room for each other (T-4365)" \
  node tools/test_fair_people_1933.mjs
step "1933 promenade routes and queues clear transit and service posts on Light (T-4365)" \
  node tools/test_fair_strollers_1933.mjs
step "1933 promenade routes and queues clear transit and service posts on Full (T-4365)" \
  node tools/test_fair_strollers_1933.mjs --full
step "Walking shoes on the shared crowd bodies hold the ground through a full cycle at three sizes and speeds (T-4289)" \
  node tools/test_crowd_stride.mjs
step "Walking out and back on Full keeps the last displayed stride within five percent of the next pose (T-4318)" \
  node tools/test_crowd_crossings.mjs
step "Shared walks and runs take turns with other builds, cancel cleanly and reproduce the same meshes (T-4325)" \
  node tools/test_crowd_build_pacing.mjs
step "Far cards walk on the middle body's own frame through a whole cycle with no half-cycle repeat, turn through a reversal one way, are drawn on where they got to on a skipped frame, keep a carried bundle across the hand-over, and the phone details keep their atlas bytes (T-4319)" \
  node tools/test_crowd_cards.mjs
step "Seated far people sit on their seats: on Full the shared bodies' seated frame and the cards' seated picture are the whole figure's own bench pose, placed at its seat at the hand-over, the body behind the knees above the seat; the phone details keep their bytes and set a standing body into the seat to the hip (T-4319)" \
  node tools/test_crowd_seated.mjs
step "People, horses and driven vehicles catch the lamps', the lit windows' and the burning city's light at night from one small map round the eye: the houses lit are the ones the window shader lights, a light falls off to nothing at its reach, the shader is added once to lit materials behind a strength that is 0 by day, and by day nothing is baked (T-4030)" \
  node tools/test_figure_light.mjs
step "The fire night's crowd: at every Great Fire stop the streets in reach carry the night's people, fleeing the way the fire comes later (laden, running near it), sightseers the other way on the other walk and short of the heat, nobody in the burnt district or the roadway's middle, fewer at the lighter details and never none (T-3816)" \
  node tools/test_fire_crowd.mjs
step "1871's Sunday street crowd: at four on the Sunday every block face of State, Clark, Randolph, Lake and Dearborn by the owner's cameras carries several people on every detail, each on the walk on their right on a one-way stretch in and out at the building line (nobody pops), and no stretch lies in a railway's clearance (T-4141)" \
  node tools/test_town_crowd_1871.mjs
step "1871 map paths and roadway heights agree across the compact street indexes (T-4525)" \
  node tools/test_1871_context_memory.mjs
step "1871 cold geometry restores exact bits and stays packed through a resident estimate (T-4525)" \
  node tools/test_cold_geometry_1871.mjs
step "1871's ball grounds on game days: the White Stockings' sixteen home dates before the fire, sourced; the grounds fill through the afternoon, the stands first and the outfield ropes only for the biggest crowds, 29 September fullest, everyone in by a gate, facing the field, standing on the stands' rows; nobody on another day, outside the hours or while the fire has the city (T-4172)" \
  node tools/test_ball_crowd_1871.mjs
step "1871's ball game on game days: both nines in their club's 1871 wear (spring and summer for the White Stockings), unnamed, out from the gate to their benches, underhand pitches from the box, swings, throws and catches whose ball reaches a player, an umpire, spectators cheering the hits, innings looping to the same places, on game days in the players' hours only (T-4175)" \
  node tools/test_ball_game_1871.mjs
step "The Great Fire in free roam: a clock from before the barn catches to the fire's end, real time up to a quarter hour a second, the jaunt's twelve moments at their hours and places, the fire's edge a street the front reaches minutes on and facing it, where the visitor stands in words (T-3816)" \
  node tools/test_fire_clock.mjs
step "The fire night's scenes about the visitor in free roam: on the street they stand in, groups out of the accounts (a trunk dragged, a sick woman in her mattress, bundles, a feather bed, people running from it, sightseers, watchers) by the fire's minutes to it, on the walk on their right away from the fire, past the visitor, shown and hidden well away, on a loop, fewer on a phone, made again off the block or as the fire comes (T-3816)" \
  node tools/test_fire_scenes.mjs
step "The Great Fire roam's people go from the fire: a stop's people where the fire is on them watch a moment and go along the street away from it, in at a front; the Sands, the beach and Lincoln Park fill with refugees from three on Monday, off the water, never put in or taken away beside the visitor; a broken shell's stone lies at its walls (T-4149)" \
  node tools/test_fire_refuges.mjs
step "The burnt district after the Great Fire in free roam: a day clock from Tuesday to Friday, the places in English and Spanish, a mile of coal heaps alight in the burnt South Division, Kerfoot's shanty in Washington Street, the ruins cold and weathered, the burnt streets walked both ways by sightseers and the salvaging, men meeting, gazers, the shanty's gathering, fewer on a phone (T-3863)" \
  node tools/test_after_fire.mjs
step "The Saturday night fire's ground (T-4625): its zone and hour the fire file's own, every source and account cited, drawn only from the fire's hour on the town's October days, the plan of heaps, chimneys, coal, lumber and broken walls seeded and off every street, the works on the burnt ground marked, the Sunday's sightseers along the lots by their hours" \
  node tools/test_saturday_fire.mjs
step "Free roam's starting place: 1871 opens at a showpiece view chosen on Home under Free roam (Starting at), every start an anchor on the ground with a short name, a phone's lighter default, the pick kept per year, and only Free roam's own way in taking it (T-4046)" \
  node tools/test_roam_starts.mjs
step "The time navigator: the year chip reads year, date and time and opens it; one clock held by a jaunt, a fire roam or the visitor, run at the fire clock's speeds and relit as it runs, a jaunt's stops its timeline, Other years through Jump, words in English and Spanish (T-3893)" \
  node tools/test_time_nav.mjs
step "The Great Fire's buildings come down in pieces: a frame house's roof falls in before its walls go, section by section a face at a time inside the fire file's fall window, two in five chimneys drop after; a stone or brick block's roof falls in, its walls thrown down only where the fire file throws them and its whole shells kept; the shader cuts the sections the pieces show; every kit's walls, roof and chimney read; a wall goes over in a second or two and is heard once, brick breaks to rubble, a roof drops with a whoosh, the pool holds by detail (T-3891)" \
  node tools/test_fire_collapse.mjs
step "The burnt district's streets burn with the fire: plank walks char and go to ash, kerbs, flags and roads are smoked and strewn, wires are cut and most poles burnt down where the front has passed and not before; the burn texture matches the fire map's clock; the far twins of the named buildings keep the soot flag (Kevin 2026-12-11)" \
  node tools/test_fire_ground.mjs
step "The Great Fire's night: clouds lose the Moon's light under a city alight, a pall of smoke down the gale, the fire's light on every wall and the cool key given up beside it, banks of smoke with round billows, embers, rubble, wall stubs and dead lamps on the burnt ground, yellow gaslight in 1871 (T-4631)" \
  node tools/test_fire_look_t4631.mjs
step "Someone at home is found and followed: they come out of their own door on a walk round the block by its sidewalks (a walk about the place in 1812), on while followed, back in after; away people stay away (T-3573)" \
  node tools/test_step_out.mjs
step "Walking up a flight the eye glides up the line of the nosings, not a riser at a time, and settles on the landing; a lone curb keeps its quick ease (Kevin 2026-12-17, the Palmer guest stair filmed)" \
  node tools/test_walker_flight_glide.mjs
step "Prairie Avenue roster casting, aliases, portraits and seasonal days remain consistent (T-3548)" \
  python3 tools/test_prairie_people.py
step "Prairie Avenue generated residents and appearance profiles reproduce (T-3547, T-3548)" \
  python3 tools/prairie_people.py --check
step "Prairie Avenue child source recipes match their pinned bodies (T-3548)" \
  python3 tools/prairie_children_source.py --check
step "Nobody stands in anybody else's place: a talk in a ring, people standing together talk, one alone is at a job, and every year's figures kept a body's width apart through the day, and nobody stands in a mat or bark lodge wall (T-3504, T-3520)" \
  node tools/test_human_spacing.mjs
step "Nobody walks through a horse: walkers wait for a team going by at walk, trot and gallop, people standing in its road step out of it (the other way where a wall is), walkers go round one standing, and no push puts anyone into a team (T-4109)" \
  node tools/test_team_bodies.mjs
step "People see each other, the visitor and the horse teams coming and turn or slow before they meet: 100 seeded crossings at the garrison door (1812, 1835), a busy 1871 street and Prairie Avenue (1904) against the real spacing pass, with no overlaps, stand-offs or sideways skating (T-4320)" \
  node tools/test_people_anticipation.mjs
step "Neighbours on a walk do not look alike, and nobody is hidden for it (T-4740)" \
  node tools/test_street_alike.mjs
step "Parties keep clear of themselves, children take turns at marbles, the 1933 queue walks up (T-4740, T-4742)" \
  node tools/test_people_together.mjs
step "People step up a kerb and off it over a pace, never turn more than a step's worth in one frame however long the frame, stand on the ground after a walk out of a door, and slide along a wall when pressed against it (T-3553)" \
  node tools/test_human_kerbs.mjs
step "The visitor on foot never walks into a person: held off every drawn figure, sliding round them, never tunnelling at a sprint on a slow device, a wall winning over a person, and passers-by stepping round the visitor (T-3553)" \
  node tools/test_walker_bodies.mjs
step "People keep busy all day: a talk gathers and parts again, each of its people at a job of their own or at play between, breaks indoors at their door and asked for there, every job's places clear of the buildings, the same round on every load; 1835 and 1904 too; most children indoors or by their own door, never a crowd of them without grown-ups (T-3505, T-3516, T-3520)" \
  node tools/test_human_rounds.mjs
step "1835's and 1904's drawn people's days are what days.py writes (T-3516)" \
  python3 docs/RESEARCH/people-days-1835-1904/days.py --check
step "The 1835 and 1904 buildings a day goes into are entered where the models and Glessner's record say (T-3516)" \
  python3 tools/derive_doors_scene.py --check
step "The 1835 town's people, their homes, places of business, doors, days, dress and looks are what town_people_1835.py writes from their records (T-3556)" \
  python3 tools/town_people_1835.py --check
step "1835's townspeople go in and out of their homes and places of business by the hour: a day whole in summer and winter, asked for at the door of where they are, out of that door, several about the visitor and never more than the scene's number (T-3556)" \
  node tools/test_town_people_1835.mjs
step "The 1871 city's people, their households, cards, days, dress and looks are what town_people_1871.py writes, bounded by the 1870 census (T-3690)" \
  python3 tools/town_people_1871.py --check
step "1871's people stand on the context city's walks at their own doors, most out on the Sunday afternoon, and each wagon is led by its carded driver (T-3690)" \
  node tools/test_town_people_1871.mjs
step "1871's river hands stand aboard the moored hulls, at their gangways and on the swing bridges, at the port's hours and seasons; the decks and gangways are ground (T-3553)" \
  node tools/test_river_work_1871.mjs
step "The 1812 town's people (Kinzie, Lalime, the officers, women, children, Potawatomi and Miami) are what place_town.py writes from their day readings, every indoor span at a building with a door (T-3463..T-3467)" \
  python3 docs/RESEARCH/people-1812-town/place_town.py --check
step "The cards of the 1812 town's people the 14 August sweep left out (Lalime, Irwin, the Mirandeaus, the camp families, the Miami escort) are what cards.py writes (T-3463..T-3467)" \
  python3 docs/RESEARCH/people-1812-town/cards.py --check
step "The 1812 town's looks files are what looks.py writes from the readings' own words (T-3463..T-3467)" \
  python3 docs/RESEARCH/people-1812-town/looks.py --check
# T-3530: the family the owner chose (2026-11-09) to live at the lodges by the river all 1812:
# their day reading is what gen_day.py writes, so the cards, places and looks above read it.
step "The family at the 1812 lodges by the river have the day reading gen_day.py writes: warm months, winter, trading mornings, 15 August (T-3530)" \
  python3 docs/RESEARCH/people-1812-3530/gen_day.py --check
step "Shabbona, Billy Caldwell and Alexander Robinson have the cards native_cards_1812.py writes, each placed where his sources tie him in August 1812 (T-3508)" \
  python3 tools/native_cards_1812.py --check
step "Every 1812 Potawatomi and Miami person is dressed as their own, as dress.py writes it (T-3506)" \
  python3 docs/RESEARCH/native-dress-1812-3506/dress.py --check
step "Every 1812 town child is dressed as their own, the girls' hair longer than the boys', as children.py writes it (T-3520)" \
  python3 docs/RESEARCH/children-1812-3520/children.py --check
step "Every 1812 settler, trader, engagé and townswoman is dressed as their own, as dress.py writes it (T-3522)" \
  python3 docs/RESEARCH/town-dress-1812-3522/dress.py --check
step "No two 1812 townspeople dressed alike; each hat made for its wearer's head, above the brow, rigid on the head bone, its crown and brim the wearer's own; on their card (T-3522)" \
  node tools/test_human_town_dress.mjs
step "Every Prairie Avenue lady her own dress, trims and hat for summer, spring/fall and winter, none alike, from the finery sources; the cook's print and check, and 1812's calico, checks and stripes, drawn at their recorded mean colour, in the one cloth program (T-3553)" \
  node tools/test_human_finery.mjs
step "Every man his own coat cut, cloth, shirt, tie, waistcoat, trousers and hat, dealt by his id from the menswear sources; recorded and chosen dress kept; sack coats cut at the hip and the lapel silk split from the tie (T-3553)" \
  node tools/test_human_menswear.mjs
step "1933's visitors dressed for 1933: skirts cut to mid-calf and girls' frocks to the knee in the cloth, frock coats cut to lounge-suit length, every man a suit and a felt, boater or Panama, every woman her own colour or print and a small hat, 1904 as drawn (L-1933-fair-people-dress)" \
  node tools/test_wear_1933.mjs
step "People on foot walk heel to toe at a real pace and stride, the stance foot planted, the pelvis turning and rising over it, deterministic across LOD swaps; a child at a child's pace and stride, never on its knees, even nudged aside (T-3472, T-3520, T-3529)" \
  node tools/test_human_gait.mjs
step "Human shoe travel separates planted load from touchdown, push-off and swing, preserving every quarter-speed review interval (T-4290)" \
  node tools/test_human_walk_contacts.mjs
step "The motion classifier catches one injected shoe slip, body contact, pose snap, page churn, look swap and timing fault each at its frame, keeps art review apart, and three clean repeats agree (T-4329)" \
  node tools/test_people_motion_regression.mjs
step "Real CPU walks (start, stride, stop at 30 and 120 Hz) raise no motion error class above people_motion_baseline.json and repeat identically (T-4329)" \
  node tools/qa_people_motion_cpu.mjs --check
step "The browser motion recorder held in lockstep (virtual clock, seeded chance, every frame's bodies in before the next) records the same street three times frame for frame, whenever its bodies arrive; free-running it does not (T-4329)" \
  node tools/test_people_motion_lockstep.mjs
step "The 1904 maid's fingers on her brush, broom and pail turn no faster than GRIP_SLEW a frame, walking and working at 30, 60 and 120 Hz, on a skipping clock and through level swaps; the old 41 deg little-finger flip put back into the real walk is caught at each frame (T-4329)" \
  node tools/test_people_finger_grip.mjs
step "Walkers shoved aside and turned by spacing keep a walk's stride and what is in their hands, and walk off their work on a level just swapped in with both feet on the walk; a newsboy set to run still runs (T-4322)" \
  node tools/test_people_stride_parcel.mjs

step "The 1904 maid's hands close round her broom handle as she sweeps, at LOD0 and LOD1: the fingers come over it, no finger or palm through it; the old open hand put back into the real sweep is caught (T-4329)" \
  node tools/test_people_broom_grip.mjs
starts_first step "Every hanging garment (a skirt, a coat's skirts, tails, a capote, a breechcloth) swings off the legs on the walk and never parts between them, no leg through the cloth, trousers left on the leg, the rest pose exact (T-3472, T-3553)" \
  node tools/test_human_skirt.mjs
step "A Potawatomi man's belt sits on his shirt or blanket at every level, standing and walking, the shirt's skirt under it; his trade silver engraved by shader, no texture (T-3553)" \
  node tools/test_human_waist.mjs
step "Trousers, breeches, pantaloons and overalls bridge the seat from cheek to cheek, standing and striding, at every level; nothing else on them moves (T-3553)" \
  node tools/test_human_seat.mjs
step "Sat on a seat, coat skirts and tails lie on it and hang behind it, none in the seat at any level, more of them seen than before; skirts all but clear of it; sitting down and up without a pop, the cloth back as drawn (T-3553)" \
  node tools/qa_human_seated_skirts.mjs --check
step "Sat on a seat, the coat or skirt over the thighs lies on them to near the knee (no shelf over the lap, none standing out level at the hip), its sides down the thigh to the seat, a long skirt falling from the knees over the seat box's front; no more of it in the legs than at the hip's fold (T-3553)" \
  node tools/qa_human_seated_skirts.mjs --check --lap
step "Sat on a seat, coat tails, coat backs and skirts lie on it within 15 mm and hang down its back edge, not standing out past it in the air (T-3553)" \
  node tools/qa_human_seated_skirts.mjs --check --edge --town
starts_first step "Collars, straps and crossbelts sit on the cloth beneath with clean edges, nothing through them standing, walking or turning the head, at every level (T-3553)" \
  node tools/test_human_collar.mjs
starts_first step "A coat closes under the arm on every sleeved body and its back vent laps shut, standing and walking, at every level (T-3553)" \
  node tools/test_human_coat.mjs
step "Sleeve hems and cuffs bend with the wrist as one band, no ragged edge; the soldiers' cuffs never through or parted; a gloved hand shows no skin in the sleeve's mouth, walking, bending, carrying, at every level (T-3553)" \
  node tools/test_human_sleeve.mjs
step "Townsmen's 1830s trousers are full at the waistband, pleated, tapered to the ankle and strapped under the shoe; the shirt is white linen gathered into a wristband, nothing through, standing and walking, at every level, no mesh added (T-3553)" \
  node tools/test_human_tailor_1835.mjs
step "Everyday trousers fall straight from the knee and boys' jackets hang from the chest, outward only, sleeves untouched, buttons carried, at every level, in both cloth paths (T-3553)" \
  node tools/test_human_ease.mjs
step "No head or hair comes out through the crown of any made hat a dress file gives, every year and season, near and far (T-3553)" \
  node tools/test_human_hat_clear.mjs
step "Every arm stays whole on every body, near and far, in its own hat and every made hat: greeting, hands on hips or behind, carrying goods; no bone left not a number (T-3553)" \
  node tools/test_human_arms_whole.mjs
step "The 1812 garrison's men at their chores each in his own shade of fatigue linen, white to grey to beige, no two alike, waistcoats light, nobody else changed (T-3553)" \
  node tools/test_human_fatigue_shades.mjs
step "The 1812 private wears the regulars' coat: skirts below the coatee's and tape on his breast button holes, at every level, standing and walking; the 1835 garrison as drawn (T-3553)" \
  node tools/test_human_regulars.mjs
step "John J. Glessner's frock coat stops at the knee, is taken in at the waist, opens on the shirt front, has a white standing collar and a back vent, standing and walking, at every level (T-3553)" \
  node tools/test_human_frockcoat.mjs
step "The 1904 lady's skirt is close at the hips and flares from the knee, with gores, folds, braid, a cream lace front and wrist frills, clear of the legs walking, at every level, no mesh added (T-3553)" \
  node tools/test_human_gown.mjs
step "Clothing preparation preserves nearest points and releases loader scratch while retaining live assets (T-3747 integration)" \
  node tools/test_human_preparation_memory.mjs
step "Clothes are worked as cloth in background workers on a computer, the same passes in the same order as the page, laid onto the page's parse exactly, and the page works any source a worker cannot (T-3553)" \
  node tools/test_human_cloth_worker.mjs
step "Clothes hang, lie and are trimmed as cloth at load: nothing under shows through more than drawn, standing or striding; John J. Glessner's coat has its lapels, collar, front buttons and seams, the lapels off his shoulders; a lady's collar under her chin; skin rows whole, every step short (T-3553)" \
  node tools/test_human_drape.mjs
step "No shirt shows through the Potawatomi woman's blanket more than drawn, the trousers' front bridges the fork with no V into the groin, and the soldier's cartridge box hangs from the belt laid to the back, standing, walking and seated, at every level (T-3553)" \
  node tools/test_human_fit_layers.mjs
step "Walking (the gait as well as the clip) and with the ankle turned, no shoe comes out through the back of a pattern-cut trouser leg above its hem at any level: Philip Peck, the 1812 private and Patrick Mahoney, from behind and either side of it (T-3553)" \
  node tools/qa_human_heel_hems.mjs
step "Neck cloth and collars cover both shoulders as the figure walks (T-4543)" \
  node tools/test_1812_shoulder_cloth.mjs
step "Period sleeves, bustle and riding habits have distinct cuts (T-4543)" \
  node tools/test_human_period_shapes.mjs
step "Shortened hems keep the legs visible and aprons clear (T-4543)" \
  node tools/test_wardrobe_hem.mjs
step "Working waistcoats cover both shoulders through the walk at every detail level (T-4542)" \
  node tools/test_waistcoat_shoulders.mjs
step "Each man of the 1812 garrison has his own complexion, hair, eyes and height from the period's registers, drawn on clones, on his card with a stand-in portrait (T-3491)" \
  node tools/test_human_looks.mjs
step "1904 people use actual drawn pedestrian tops only beneath enabled terrain-cut masks, preserving decks, positive yards and other epochs (T-2795)" \
  node tools/test_pedestrian_ground.mjs --check
step "The 1812 garrison's looks files are what looks.py writes (T-3491)" \
  python3 docs/RESEARCH/people-1812-3491/looks.py --check
step "The 1812 garrison is dressed by rank and duty: NCOs' epaulettes on the shoulder, musicians' coats, drum and fife case, officers' sashes, men at work in fatigue clothes, sentries' muskets in the hand and the cornfield party's arms piled (T-3523)" \
  node tools/test_human_garrison.mjs
step "The driven team's generated walk and trot and their hoof-support domains reproduce byte for byte, hooves planted without slide (T-2803, T-3559)" \
  node tools/horse_walk_v2.mjs --check
step "The driven horse's mid and far levels ride its own bones through the trot, bound by bytes and swapped with a band; walk and trot blend by pace (T-3559)" \
  node tools/test_horse_rig.mjs
step "Ride a horse: each year's saddle horse, its tack on the coat, the rider seated at walk and trot without going into the horse, the reins, holds and getting down (T-3560)" \
  node tools/test_riding.mjs
step "Riders get on and off: foot in the stirrup, hands on saddle and reins, nobody through the horse, the horse still (T-4737)" \
  node tools/test_rider_mount.mjs
step "The visitor's own person: every choice one the renderer draws and a body the saddle seats, kept per year and sex, the chosen face drawn, kept with the account (T-3644)" \
  node tools/test_visitor_person.mjs
# The gate's runners have no browser: the creator's walk-through (the You tab opens it full
# screen, every category picture choices, Undo, Randomize, Esc, nothing off a phone's side) runs
# by hand with --browser; here, its rules by the source and its pure parts in node.
step "The character creator by its source and pure parts: five categories, the summary, a picture keyed by what is drawn, the portrait's pixels read behind a fence (T-3553)" \
  node tools/test_person_creator.mjs
step "A driver's plain garments read as cloth: weave, heather and sheen by shader patch, no texture, one program (T-2804)" \
  node tools/test_fabric.mjs
step "Every person's skin has pores, blood and a glow, hair a strand sheen and eyes a wet glint: shader patch, no texture (T-3400)" \
  node tools/test_human_skin.mjs
step "Skin answers light as skin: diffusion adds no energy, index-1.4 specular, sky reflection at gain 1, roughness in band, red light through thin ears only (T-4297)" \
  node tools/test_skin_calibration.mjs
step "Figures do not stripe themselves in a stage's light: normal bias per shadow texel on the review stages, jet beads millimetres, the weave off at review range (T-4297/T-4309)" \
  node tools/test_figure_shadow_acne.mjs
step "One normal across the skin's neck seam, so no line in the light from chin to ear; no red light through a face in front of the ears, the ears keep theirs; Node only (T-4297/T-4298)" \
  node tools/test_skin_light_edges.mjs
step "The eye's inner corner a moist pink, not the socket's red paint; the eyes carry a look down and the lids follow; no pale outline at a photographed child's hairline; the neck the face's colour; Node only (T-4297/T-4298)" \
  node tools/test_skin_eye_hair_r11.mjs
step "The photograph's lamp-lit brow taken back under a child's hairline; the eye's corner a pale pink; looking down the lids leave the pupil; the review stage's sky glints in the cornea; Node only (T-4297/T-4298)" \
  node tools/test_skin_eye_hair_r12.mjs
step "A child's solid cap drawn with a smoother outline; skin lit from behind glows at its silhouette; Node only (T-4297)" \
  node tools/test_skin_eye_hair_r13.mjs
step "Glancing at the ground the eyes at 3 m keep the whole pupil, the iris and a catchlight, the look landing a few metres ahead, the head no further down at any draw; Node only (T-4725)" \
  node tools/test_skin_eye_r14.mjs
step "Where a person's hair stands out of their skin the near levels draw it finer: the body's rows kept, closed across seams, freed with its source (T-3553)" \
  node tools/test_human_fine.mjs
step "A mouth that opens: the teeth a strip of their own behind the lips, the smile given to a visitor in front, the jaw moving with talk (T-3553)" \
  node tools/test_human_mouth.mjs
step "A host's lips follow the timed sounds of a reviewed line: closures median under 50 ms and p95 under 90 ms on synthetic lines, seek, interrupt, language and silence, else the voice's level as before (T-4301)" \
  node tools/test_human_visemes.mjs
step "A recorded line's lip closures found from its audio and words: three voiced stops in two voices within 50 ms median and 90 ms p95, and the host's jaw shuts on them where loudness alone missed half (T-4301)" \
  node tools/test_lip_alignment.mjs
step "The timed sounds shipped for the town's own recordings all read, and hosts and street talkers follow them; loudness for any other recording and with ?lips=loudness (T-4301)" \
  node tools/test_lip_timings.mjs
step "Coordinated human expressions preserve neutral identity and complete blinks within bounded lazy morph residency (T-3902)" \
  node tools/test_human_expression.mjs
step "Six speaking, blinking heads reach neutral, greeting, smile, concentration and surprise with independent lips and one-sided brows; exact neutral, attached clear teeth, still lid margins, four-head Full fallback (T-4300)" \
  node tools/test_human_face_articulation.mjs
step "Near people grow strand-card hair, beards and whiskers from their own scalp and face, cut under a hat, and their eyes a cornea: no texture (T-3414)" \
  node tools/test_human_hair.mjs
step "Scalp undercoats follow their strand palette without changing skin, hairlines or source assets (T-3905)" \
  node tools/test_human_scalp_coverage.mjs
step "Hair secondary motion is stable at low frame rates, bounded across a crowd and disabled on Light without hiding people (T-3792)" \
  node tools/test_human_hair_dynamics.mjs
step "A moustache stays rooted on the upper lip through speech and jaw opening, and facial hair stays clear of the lips and cheeks (T-4302)" \
  node tools/test_human_facial_hair_speech.mjs
step "Hairlines and sideburns around a full turn: no scalp gaps, steady card density, whiskers covered, the cap's open edge share held (T-4302)" \
  node tools/test_human_hair_rotation.mjs

step "Near hair blends in and out of the groom's budget by its size on screen, never swapping density in a frame, and its sway on real heads stays clear of ears, collars and hats, roots fixed, tied hair within 2 mm, through a pause (T-4303)" \
  node tools/test_human_hair_transfer.mjs
step "Every wardrobe file matches its recipe, each garment sourced or a liberty, clear of its seated body and vehicle, and is the one its row binds (T-3398, T-3409)" \
  python3 tools/human_wardrobe.py --check
step "The shared body-and-face kit reproduces from its pinned MakeHuman targets, and each drawn person's age from their record (T-3412)" \
  python3 tools/human_variation_kit.py --check
step "Every person gets their own face, height and build: no two of 400 alike, a seated driver's face only, clothes outside the skin, LODs agree (T-3412)" \
  node tools/test_human_variation.mjs
step "A year with its own persons table fetches it alone: it carries every row the main table files under that year, so 1835's first visit never downloads 1812's and 1904's people (T-3873)" \
  node tools/test_scene_persons_table.mjs
starts_first step "A named resident's face fitted to a cited portrait reproduces from its marks, and the card's still is of this fit (T-3413)" \
  python3 tools/fit_portrait_face.py --check
step "A pictured stand-in's skin, hair and eyes sheet is the bytes its record names, laid out as the app reads it, under a liberty and a source cleared for use as a texture (T-3553)" \
  python3 tools/bake_likeness_skin.py --check
step "The face library's cuts are the bytes its source record pins, each under CC0 evidence and in the licence register; its sheet, tones and gains rebuild as the record and the kit hold them, under the mask the app draws (T-3553)" \
  python3 tools/face_library.py --check
selftest "…and the face library's check refuses a broken copy: one painting kept twice, a face repainted in part, the sheet's colour halved, a count or a licence note with nothing behind it (T-3553)" \
  python3 tools/face_library.py --self-test
step "The 256-face photographic library keeps pinned sources, portable scalps and bounded atlas pages (T-3746, T-3761)" \
  python3 tools/photo_face_library.py --check assets/humans/web/photo_faces/pilot/review.json
step "Photo imports reject uncleared sources, changed photos, invalid crops and unsupported faces (T-3746)" \
  python3 tools/test_photo_face_library.py
step "Six-view intake preserves reviewed sources and exact person/year coverage distinguishes portraits, stand-ins, aliases and missing mappings (T-3861)" \
  python3 tools/test_photo_people.py
step "Photo rollout preserves personal portraits, children and eye detail; nearby pages obey a fixed residency budget (T-3746, T-3761)" \
  node tools/test_photo_face_rollout.mjs
step "Default photo faces cover every year and child proportions survive the shared photographic style (T-3767, T-3768)" \
  node tools/test_photo_face_deployment.mjs
step "Child photo sources, untouched child shapes and bounded atlas pages reproduce (T-3768)" \
  python3 tools/photo_face_library.py --check assets/humans/web/photo_faces/children/review.json
step "Named photo references preserve exact people, existing head fits, scene ages, source identity and bounded shared textures (T-3762)" \
  python3 tools/historical_photo_faces.py --check
step "Personal portraits and owner-chosen Stirling references stay with their exact person and scene (T-3762)" \
  node tools/test_historical_photo_faces.mjs
step "Each photo-face library's runtime.json is the part of its review.json the walk reads, and gives every drawn person the same face (T-3775)" \
  node tools/photo_face_runtime.mjs --check
step "Neighbours within 15 m never share a whole appearance where another compatible face exists; streets.json is current, and likeness, age and identity hold across loads, distances and outfits (T-4304)" \
  node tools/test_street_faces.mjs
step "streets.json is what tools/street_faces.mjs writes now, and no era has an avoidable identical face, look and outfit within 15 m (T-4304)" \
  node tools/street_faces.mjs --check
step "The You tab's face library pictures are the photo library's own source previews, one sheet in its order (T-3553)" \
  python3 tools/photo_face_thumbs.py --check
step "Each driver's wardrobe binds to the real driver by bone name, skins where it was draped, and its spring tails lag and settle, LOD0 and LOD3 (T-3398, T-3409)" \
  node tools/test_driver_livery.mjs
step "People are judged beside period pictures: reference sets cite their sources, the rig is 3 m and 10 m, and no verdict outlives its figure (T-3417)" \
  node tools/test_people_match.mjs
step "Driven-team clearance uses the complete occupied envelope and refuses blocked routes (T-2804)" \
  node tools/test_transport_clearance.mjs
step "Driven-team support reads actual ground and preserves physical contact limits (T-2804)" \
  node tools/test_transport_support.mjs
step "All named1904 driver LODs retain their native contract and seated geometry (T-2804)" \
  node tools/test_working_driver_1904.mjs
step "A person transfers to their driven vehicle without duplicate bodies or lifetime ownership (T-2804)" \
  node tools/test_human_driver_transfer.mjs
step "A figure's distance levels are parked and reused, not reloaded; People hidden stops every figure (T-3439)" \
  node tools/test_human_lod_park.mjs
step "The shared interaction key and touch control stop and resume the existing transport actor (T-2804)" \
  node tools/test_transport_interactions.mjs
step "A visitor climbs up beside any driver, takes and hands back the reins, and gets down beside the team (T-3557)" \
  node tools/test_transport_boarding.mjs
step "Ask the Glessner coachman for a ride: in beside Mr. Glessner, round the block, home to the coach house and out (T-3557)" \
  node tools/test_glessner_ride.mjs
step "The Glessner brougham's rear quarters are glazed so Mr. Glessner is seen, its cab lined inside, its waist rail no bright seam (T-4311)" \
  node tools/test_brougham_cab_glass.mjs
step "The brougham from its seat: no sight line out past the corners, and panes that mirror the dark cab inside (T-4736)" \
  node tools/test_brougham_cab_from_seat.mjs
step "The Glessner brougham stays while the visitor looks in at Mr. Glessner, seen from both sides; its quarters one pane from outside (T-4311)" \
  node tools/test_brougham_passenger_sides.mjs
step "Climb up and get down are drawn: the year's figure walks over, climbs by the hub and the rail and sits, its holds on the real vehicles, both sides, the eye watching (T-3560)" \
  node tools/test_board_climb.mjs
step "Every person placed in town is named by the look tag, found, and followed beside them (T-3404)" \
  node tools/test_person_interaction.mjs
step "Every person's name fits their floating name card; on by default, a tap opens their card (T-3614)" \
  node tools/test_name_cards.mjs
step "A click or tap near a person picks them, a moving one most easily, in front of the wall behind (teen playtest)" \
  node tools/test_figure_pick.mjs
step "The person looked at or carded waits and faces the visitor, never one followed or walked into (teen playtest)" \
  node tools/test_person_attention.mjs
step "A seat is one plain sentence outside Expert, never a stronger claim than the ladder's (teen playtest)" \
  node tools/test_seat_plain.mjs
selftest "…incompatible skeletons, missing slots and morphs, duplicate clips, non-metric scale, missing provenance and L1 refused by name" \
  python3 tools/human_contract.py --self-test
step "Every human GLB is the one the browser measured: sha256 and verdicts in data/humans/fixture.measure.json (T-1787)" \
  node tools/human_fixture.mjs --check

# THE MIRROR IS BUILT FIRST, BECAUSE IT IS NOT IN THE REPOSITORY ANY MORE (T-0938).
#
# `site/4d/` used to be committed, so every step below could assume it was
# simply there — and `check_published.mjs` ran under an `if [ -d ]` guard that made a
# fresh checkout skip the gate silently. It is untracked and .gitignored now (see
# /.gitignore for the measurement), which turns that assumption into an absence: a
# clone has no mirror at all until something publishes one.
#
# So the gate publishes one, here, before anything reads it. That is not a workaround;
# it is the honest reading of what check_published.mjs asserts. The claim was never
# "the mirror somebody committed matches its source" — it was "what publish.sh produces
# matches its source", and with the mirror off the PR surface that is the only reading
# left. Everything downstream now measures a mirror this run made, so a stale one is
# not a state that can exist.
#
# It costs about a second (measured: 1.0 s on a warm tree), and it is a REAL publish
# rather than a `--dry-run`, so publish.sh's own refusals — a derivative that no longer
# answers for its master — fail the gate here rather than at deploy time.
# THE 1871 TOWN, RE-DERIVED ACROSS THE PUBLISH (2026-12-26). It rebuilds the whole 1871 town
# on one core, 6.5 minutes in a sandbox and 8 to 10 on a CI runner since the Sanborn drawing
# (T-4183): longer than all that follows the publish in its part. Declared after the publish
# it was a part's first pool, then the publish, then this, end to end, and on 2026-12-25 that
# passed CI's 1200 s with nothing red. It may run beside the publish because it needs nothing
# from it: traced under strace, it opens 41 files (data/, generators/, tools/ and two
# assets/gltf terrain meshes) and nothing under site/, and the publish writes none of them.
# Keep it so. An emitter that starts reading the mirror must go back below the publish.
# tools/run_1871_emit_warm.py runs the emitter unchanged with its heavy imports made first:
# its division_fill() grows sys.path by one entry per lot, so those imports cost ~2 minutes.
# T-3896: when it is not, tools/explain_1871_emit.py names the meshes and the first vertex
# that moved, so a red on a runner the sandboxes cannot reproduce says where to look.
spans_barriers step "1871 city, infrastructure and terrain are reproducible" \
  bash -c 'python3 tools/run_1871_emit_warm.py generators/city_1871_emit.py --check || { python3 tools/explain_1871_emit.py; exit 1; }'

# THE TICKETS ARE A SEPARATE REPOSITORY (2026-09-23) — kevinrhaas/chicago-tickets,
# cloned at tickets/. Fetched first because the publish below builds tickets.json from
# them and `ticket.mjs check` gates them; a missing clone fails that check loudly rather
# than letting an empty queue read as a clean one.
# T-1548. Before anything else: are this clone's merge drivers registered? They live
# in .git/config, so they cannot be committed and a fresh clone starts without them.
# Unregistered they cost a hand-resolved changelog conflict per branch — four of them
# in one session on 2026-09-24 — and nothing anywhere says so. This says so.
every_part step "the merge drivers this clone needs are registered (T-1548)" \
  bash tools/check-merge-drivers.sh

every_part step "the tickets are here (kevinrhaas/chicago-tickets, cloned at tickets/)" \
  bash tools/tickets.sh
check_flush   # the publish below reads the clone; never race it under CHECK_JOBS>1

every_part step "publish the mirror the gate measures (site/4d/ is generated, T-0938)" \
  bash tools/publish.sh

# THE ONE ORDERING THIS GATE HAS, and under CHECK_JOBS>1 it has to be said out loud.
# Everything below reads the mirror the step above writes, so the pool may not start
# any of it until that publish has finished. `check_flush` is the barrier: it drains
# what is queued and returns, and it is a no-op on the serial path.
check_flush

step "Glessner v4 packaged GLBs match both generated outputs (T-1730)" \
  python3 tools/recover_glessner_v4.py --check
selftest "…materialization refuses corruption and never overwrites a new bake" \
  python3 tools/test_glessner_v4_package.py --self-test
selftest "…only the canonical v4 derivative producer refreshes the package" \
  python3 tools/test_glessner_v4_package_producer.py --self-test
selftest "…arched apertures preserve whole-stone relief without false joints" \
  python3 tools/test_glessner_block_clipping.py --self-test
selftest "Scene bundle: one commit packed reproducibly; tampered, missing, extra, forged refused (T-2067)" \
  python3 tools/scene_bundle.py --self-test
selftest "Year tiles: only changed units are imported; short, swapped, missing or forged exports refused (T-3910)" \
  bash -c "python3 renderers/unreal/web_slice/tiles_bundle.py --self-test && python3 renderers/unreal/web_slice/tile_floors.py && node renderers/unreal/web_slice/scene_day.mjs --self-test && node renderers/unreal/web_slice/test_texture_positions.mjs"
step "On-demand Mac build: only a dev commit whose gate passed is picked; pending, failed and foreign ones refused (T-1472)" \
  python3 renderers/unreal/web_slice/test_build_latest_app.py
step "Glessner's west roof has one continuous envelope and a lower rear eave (T-1830)" \
  python3 tools/test_glessner_roof_envelope.py
step "Glessner copper follows the low hood and both adjoining roof planes (T-2220)" \
  python3 tools/test_glessner_copper.py
step "Glessner rainwater reaches its collectors and grade without crossing openings (T-2221)" \
  python3 tools/test_glessner_rainwater.py
step "Glessner court surfaces are disjoint and approaches meet their thresholds (T-2224)" \
  python3 tools/test_glessner_courtyard_ground.py
step "Glessner plain brick and member grain preserve geometry and contacts (T-2226)" \
  python3 tools/test_glessner_finish.py
step "Glessner original plain-brick surface maps reproduce (T-2226)" \
  python3 tools/generate_glessner_finish.py --check
step "Glessner vines attach to masonry, clear openings and share their Light layout (T-2225)" \
  python3 tools/test_glessner_vines.py
step "Glessner foliage atlas rederives from its declared planting (T-2225)" \
  python3 tools/generate_glessner_vines.py --check
step "Glessner service posts seat on stone and gate hinges connect to masonry (T-2223)" \
  python3 tools/test_glessner_service_access.py
step "Glessner stacks meet both roof pitches and retain deep open flues (T-2222)" \
  python3 tools/test_glessner_chimneys.py
step "Print export makes one closed, solid, standing piece from a leaky render soup (T-3395)" \
  python3 tools/test_export_print_3mf.py
step "The Unreal slice's surfaces, light, Nanite rule and doubled street strips (T-3907)" \
  python3 tools/test_unreal_slice.py
step "Glessner's curved stone staggers, its eave clears the gable and its pipe meets the roof (T-2470)" \
  python3 tools/test_glessner_north_tower.py
step "Glessner's service openings stay whole and the stable roof meets the north range (T-2219)" \
  python3 tools/test_glessner_service_junction.py
step "Glessner carriage leaves: relief, swing and grain" \
  python3 tools/test_glessner_porte.py
step "Glessner courtyard treads, landing and rounded terminal stay solid" \
  python3 tools/test_glessner_terrace.py
step "Glessner entry retains its cutback, single threshold and recessed carving" \
  python3 tools/test_glessner_entry.py
step "Prairie 1904 K01 component contract holds, and the Glessner baseline is the package it measured (T-2265)" \
  node tools/k01_contract.mjs --check
selftest "…coincident faces, hidden origin offsets and tier scale drift are caught on synthetic GLBs" \
  node tools/k01_contract.mjs --self-test
step "every Glessner tier's stone occlusion was baked from its committed atlas, so a bake on any CPU reproduces it (T-2431)" \
  python3 tools/check_stone_occlusion_atlas.py --check
selftest "…a model rebaked without its atlas, an atlas holding another key and an orphan atlas are refused" \
  python3 tools/check_stone_occlusion_atlas.py --self-test
step "Glessner's canonical UV caches are complete and reject stale or corrupt layouts (T-2494)" \
  python3 tools/test_stone_occlusion_uv.py
starts_first step "the K01 assemblies are the bytes their records build (T-2266)" \
  python3 generators/k01_emit.py --check
step "the K01 structure versions are the bytes their version records build (T-3721)" \
  python3 generators/k01_versions_emit.py --check
step "the K13 conservatories in the scene are the bytes their records build (T-2306)" \
  python3 generators/k13_emit.py --check
step "the K16 timber fronts in the scene are the bytes their records build (T-2323)" \
  python3 generators/k16_emit.py --check
step "the K12 coach houses in the scene are the bytes their records build (T-2321)" \
  python3 generators/k12_emit.py --check
step "the Prairie district draft's records are what its rules build from the traced sheets (T-2329)" \
  python3 tools/draft_prairie_1904.py --check
selftest "…and the draft builder still fits rectangles inside a part, reads the notation and refuses a hand edit" \
  python3 tools/draft_prairie_1904.py --self-test
step "the Prairie district draft's houses are the bytes their records build (T-2329)" \
  python3 generators/draft_emit.py --check
step "the haystacks are the bytes their records build (T-2510)" \
  python3 generators/haystack_emit.py --check
step "the Potawatomi camp's groups are the bytes their records build (T-3342)" \
  python3 generators/lodge_camp_emit.py --check
step "the monuments are the bytes their records build (T-3567)" \
  python3 generators/monument_emit.py --check
step "the 1871 fire landmarks are the bytes their records build (T-3688)" \
  python3 generators/landmark_1871_emit.py --check

# T-0763. The gate's own OUTPUT is a gate. 114 of the steps below prove a derivation by
# breaking it and require its assertions to fire, so a green run prints dozens of lines
# that read exactly like a broken gate — and three tickets (T-0745, and the misreports in
# T-0522/T-0612/T-0683) were filed against those lines rather than against a fault. The
# harness answers that with `selftest`, which tags every line of such a transcript, and
# with the roll-up `check_summary` prints at the end. This holds both to it, and scans
# check.sh for a self-test that has drifted back onto plain `step`, where it would print
# untagged again.
# T-1083. WHAT THIS RUN CAN ACTUALLY ASK, declared before it asks anything.
#
# Thirteen steps below re-read a committed raster, and each degrades politely to a
# banked reading when the image and array libraries are absent — prints its skip and
# exits 0. Right for a tool; wrong for a gate, which then counts the skip as a pass.
# The dev gate installed jsonschema/pyproj/openpyxl/pypdf and had therefore never
# re-read a sheet, which is how `sauganash_range_m` sat 65.1 m out against a 1.0 m
# tolerance and green. CI now installs the readers and sets
# C4D_GATE_REQUIRE_READERS=1, which makes their absence RED here rather than silent.
# A sandbox without them gets the same enumeration as a warning and carries on.
step "the gate can ask what it claims to ask (raster readers present)" \
  python3 tools/check_gate_readers.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_gate_readers.py --self-test

step "the gate's own output tells a fired assertion from a failure" \
  bash tools/test_check_harness.sh

selftest "…and its own assertions still fire when broken" \
  bash tools/test_check_harness.sh --self-test

selftest "…and the post-deploy URL smoke still fires on a 404 (T-0968)" \
  node ../../.github/chicago-4d-url-check.mjs --self-test

selftest "…and the bounded clone abandons a bad draw and re-rolls (T-0232)" \
  bash ../../.github/chicago-4d-clone.sh --self-test

step "the steward surfaces spend the REST bucket, not GraphQL (T-0234)" \
  node tools/check_gh_rest.mjs

selftest "…and a reintroduced gh pr draw is refused (T-0234)" \
  node tools/check_gh_rest.mjs --self-test

# T-1652. `tools/bake.sh` documents `--only a,b,c` and passes its arguments straight
# through, so its usage is a promise about generators/build.py — which compared the id
# for EQUALITY, matched none of 422 records, printed `0 asset(s) built` and exited 1.
# The documented way to bake several buildings in one Blender start-up therefore baked
# nothing, and said nothing about why; a re-family lap on 2026-09-26 paid for ten
# separate start-ups instead. This is the gate beside the fix, in the shape
# check_haze_reach.mjs uses: read both texts and refuse them drifting apart again.
step "the --only form bake.sh documents is the form build.py implements (T-1652)" \
  python3 tools/check_only_selection.py --gate

selftest "…and the equality comparison and the falsy-empty test are both refused (T-1652)" \
  python3 tools/check_only_selection.py --self-test

selftest "…and the selection rule itself still fires on each of its assertions (T-1652)" \
  python3 generators/common/selection.py --self-test

# T-0135. The three scene-detail ceilings are a LADDER and nothing made them one.
# `sealLadder()` in main.js takes the running minimum down the tier order, so a rung
# typed too high cannot take effect; this is the gate beside that construction. It
# is here and not only in the renderer smoke because the dev gate is check.sh and
# nothing else (docs/PIPELINE.md) — a fault only a six-minute smoke part can see is
# a fault that reaches the dev preview. It reads the committed source, sliced.
step "the scene-detail ceilings are a ladder, and each rung says what it protects (T-0135)" \
  node tools/check_detail_ladder.mjs

selftest "…and the seal still clamps, marks and shouts a rung typed too high (T-0135)" \
  node tools/check_detail_ladder.mjs --self-test

# The other renderer constant that a DATA change can silently invalidate. L17's apron
# is re-derived from the terrain box by generators/terrain_gen.py, so extending the box
# moves the distance the haze has to close over — and the haze is a literal in two
# renderer files. This holds the one against the other, both ways. See T-1635.
step "the haze closes before L17's ground apron ends, and both its literals agree (T-1635)" \
  node tools/check_haze_reach.mjs

selftest "…and it refuses a thinned air, a shrunk apron and the two literals drifting apart (T-1635)" \
  node tools/check_haze_reach.mjs --self-test

step "dataset (schema, provenance, date gates, licenses, staleness, publish)" \
  python3 tools/validate.py --all $STRICT

# The validator's own suite re-validates the committed dataset as one of its tests;
# the step above already did, and more strictly, so the suite is told so (T-2117).
step "validator self-tests" \
  env CHECK_VALIDATE_ALL_IS_A_STEP=1 python3 tools/test_validate.py

# T-1727. STRUCTURE VERSIONS — `?structure=<id>&version=<label>` swaps one building for a
# committed alternate so competing builds can be compared side by side. validate.py above
# already holds every version to the structure rules and its mesh to --stale; these prove
# those reds actually fire (no mesh, a stale mesh, a model identifier as a label…), that
# the address bar falls back to the default out loud on every miss, and that the
# one-command promotion moves records, meshes and books together. docs/STRUCTURE-VERSIONS.md.
selftest "structure versions: no mesh, a stale mesh and a refused label are each red (T-1727)" \
  python3 tools/test_structure_versions.py --self-test

selftest "…the address bar swaps one committed version and falls back ALOUD on every miss (T-1727)" \
  node tools/test_structure_versions.mjs --self-test

step "Buildings share an image they carry identically: one decode, closed by its last holder (T-2464)" \
  node tools/test_shared_images.mjs

selftest "…and promote_version.mjs makes a version the default in one diff, reversibly (T-1727)" \
  node tools/promote_version.mjs --self-test

step "reconciled PRs preserve resident identities and refuse back-projected trades" \
  python3 tools/test_pr_reconciliation.py

# A book's page numbers are its locators, and for Hubbard's autobiography they are DERIVED:
# the committed text is the Internet Archive's djvu OCR, which carries no page breaks at all,
# so the leaf boundaries are carried onto it from the deposited scan. A derivation that is not
# gated drifts, and this one is cheap — it reads committed files only and needs no poppler.
step "book page indexes still match the text they index" \
  python3 tools/build_book_page_index.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/build_book_page_index.py --self-test

# T-1397. WHICH BYTES THE TRACES ARE MADE OF, held to a pin.
#
# The half-gate below compares the committed GeoJSON to the constants its generator
# writes. It cannot see the other half of the question: WHAT THE GENERATOR READ. That
# was an unpinned network fetch — `fetch_region` took whatever the cache held or the
# server returned, hashed it, and wrote the hash into provenance without checking it
# against anything. On 2026-09-19 the library re-encoded one region of the Wright
# sheet (263,865 bytes of JPEG became 231,112) and the lap, which runs
# `rederive.mjs --run` on every merge with numpy installed, re-traced the Chicago
# River from the new bytes and committed it onto two unrelated branches. #1518 and
# #1521 each failed the same four terrain gates over a ticket neither was about.
#
# Offline on purpose, like tools/refetch_control.py: it holds the register to the
# shas the committed readings record in their own PROVENANCE, and holds every
# manifest step that can reach the network either to fetching through
# tools/pinned_sources.py or to an enumerated offline command. Asking the server
# what it serves today needs the network and is `--verify-upstream`, by hand.
step "the traces' remote sources are pinned, and the readings record those pins" \
  python3 tools/pinned_sources.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/pinned_sources.py --self-test

# The river and the slough at the forks declare themselves "Generated by
# tools/trace_river.py — do not hand-edit", and until T-0687 nothing held them to
# it: the real reproduction (`--check`) re-traces a BPL scan and needs numpy,
# scipy, Pillow and the network, so it cannot be a per-commit gate and is not one.
# `hydrology.geojson` drifted from the generator on two PROVENANCE GRADES and sat
# that way for a month. This is the offline half — every literal those files
# carry, compared against the constants the generator writes them from, in
# milliseconds. Coordinates still need the deliberate `--check` re-run.
step "the traced forks still carry what their generator writes" \
  python3 tools/trace_river.py --check-properties

# The same half-gate for the South Branch south of the forks window (T-1071).
step "the traced South Branch still carries what its generator writes" \
  python3 tools/trace_south_branch.py --check-properties

# ...and for the South Branch BELOW TWELFTH STREET, which is the only trace in
# the corpus not taken from Wright (T-1150). It has the same offline half and one
# assertion the others cannot make: that both banks still meet the Wright window
# at the declared splice row and still cross the box floor, because the banks are
# a perpendicular offset and a re-trace moves both ends.
step "the South Branch below Twelfth still carries what its generator writes" \
  python3 tools/trace_south_branch_rees_1849.py --check-properties

# ...and the pre-fill lake shore beside it, off the same sheet (T-1151). This
# one's literals are a run's two ENDS and its two disagreements: it has to meet
# the Wright shore run on the declared row N -2159.9 and CROSS the box floor,
# because a run that stops on the floor leaves the floor row with no lake edge
# and 355 m of Lake Michigan comes out as dry prairie; and the seam step and the
# overlap offset have to stay negative and stay the size of the documented
# erosion, because a re-trace that lost the erosion signal would be reading
# something other than this shore.
step "the pre-fill lake shore below Twelfth still carries what its generator writes" \
  python3 tools/trace_lake_shore_rees_1849.py --check-properties

# T-1152. A late observation can bound an earlier shore; it cannot quietly
# become that shore, and a pair of fitted lines that disagree stays a polygonal
# band rather than an invented midpoint. The same contract keeps the planned
# 1880s state from aliasing the active 1835 terrain while its own scene ticket
# fills it — and, since T-1242, holds the 1812 state to the same rule from the
# other side: it HAS a line now, so the check is that the line is its own, that
# it re-derives from its readings, and that no drafted pier vertex rode in on it.
step "dated shorelines stay separate and source disagreement stays a band" \
  python3 tools/check_shoreline_states.py

selftest "…and shoreline-state assertions still fire when collapsed" \
  python3 tools/check_shoreline_states.py --self-test

# The 1812 shore is DERIVED, not traced — no survey of the pre-cut mouth exists —
# so the file has to fall out of data/terrain/1812_mouth_readings.json and the
# Wright 1834 trace byte for byte. The step above re-derives it semantically; this
# one catches the whitespace-and-ordering drift a semantic compare forgives.
step "the 1812 pre-cut shore still re-derives from its readings (T-1242)" \
  python3 tools/derive_shore_1812.py --check

# T-1286. The one pre-cut sheet held, Harrison 1830, read as a second line and
# measured against the derived one. Wright carries the state by the owner's ruling;
# this keeps the measurement of how far the only pre-cut reading disagrees with it
# true to the lines it was taken from, and the sentence the 1812 file's
# evidence_limit quotes from it true to the measurement.
step "the Harrison 1830 cross-check still measures what the 1812 shore quotes (T-1286)" \
  python3 tools/measure_shore_1812_harrison.py --check

# T-0470. The 15 August 1812 route and battle zone are DERIVED, not drawn: the
# readings (Heald's mile and a half, the Eighteenth Street tradition, the ridge
# line) laid along the 1812 shore the step above checks. The zone spans the
# readings' disagreement and claims no point; this holds the file to its readings
# byte for byte, and refuses it if the shore moves out from under the stations.
step "the 1812 evacuation route and battle zone re-derive from their readings (T-0470)" \
  python3 tools/derive_evacuation_1812.py --check

# T-2501. The South Branch below the box floor, down to the forks and the canal at
# Bridgeport, off the same Rees 1849 sheet: a MEASURING line, not yet a layer of any
# epoch. Its offline half holds the committed file to the trace's own literals and
# to the Bridgeport pick, the same way the reach above it is held.
step "the South Branch to Bridgeport still carries what its tracer writes (T-2501)" \
  python3 tools/trace_south_branch_bridgeport_rees_1849.py --check-properties

# T-2501. Lee's Place (Hardscrabble) is PLACED, not pinned: five printed placings
# measured along the river above, the adopted station and its reach of the
# north-west bank derived from them, and each disagreement printed. This holds the
# site file to its readings byte for byte, and refuses it if the river moves.
step "the 1812 Hardscrabble site re-derives from its readings (T-2501)" \
  python3 tools/derive_hardscrabble_1812.py --check

# T-2502. ...and the 1812 ground carried down to it: an apron field beside the box (the box
# itself is untouched), its land the floor row carried, its channel and banks T-2501's
# trace at the 1834 cross-section, every sample conjectural. Held byte for byte, and its
# rules (the north row IS the floor row, the side columns the carried land, the site's
# bank at or above the water) asserted. measure_anchors.mjs --gate holds the anchor on it.
step "the 1812 South Branch apron re-derives from the box floor and T-2501's trace (T-2502)" \
  python3 tools/derive_apron_south_branch_1812.py --check
selftest "…and its seams still hold when the apron is re-derived (T-2502)" \
  python3 tools/derive_apron_south_branch_1812.py --self-test

# T-2048. The first fort's one plan, Whistler's draught of 25 January 1808, read into a
# register the first fort will be built from (T-2049). The raster is not committed, so
# this holds what can be held without it: the scale is the 75 ft staff's arithmetic,
# every foot in the file is what its pixel box gives, and all 34 of the drafter's index
# numbers are accounted for. `--remeasure` re-finds the staff on the fetched sheet.
step "the Whistler 1808 reading of the first fort still adds up (T-2048)" \
  python3 tools/read_whistler_1808.py --check

# T-1249. A scene date is a claim about WHEN this reconstruction stands, and until
# now the 1880s one was the only claim in the terrain layer that nothing derived and
# nothing checked: the step above carried a bare `date(1885, 7, 1)` that T-1152 wrote
# in as scaffolding. It read like a settled figure. It is three and a half years
# before the Glessner House was finished, so the Prairie Avenue the 1880s epoch
# exists to carry could not have stood on it. The date is now the arithmetic of the
# committed readings — the latest documented lower bound, carried to the 1835 scene's
# own day-of-year, held inside the decade the parent ticket asked for — and the epoch,
# the shoreline state and check_shoreline_states.py all read the one file.
step "the 1880s scene date re-derives from its readings, and nothing has drifted off it" \
  python3 tools/check_1880s_scene_date.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_1880s_scene_date.py --self-test

# T-1250. The Prairie Avenue sheets -- Sanborn 1911 vol. 3 sheets 20, 28 and 35 and
# Robinson 1886 plate 10 -- georeferenced once, for every ticket that reads a line
# off them (the lake edge here; the streets, T-0474; the Glessner House, T-1729).
# The four GCP files in data/traces/gcp/ are generated from picks written in the
# tool and the modern control in data/traces/prairie_1904_control.json, and the
# rasters' sha256 are checked before any pick is trusted. The fit is a similarity
# at each sheet's PRINTED scale, and the tool's docstring says why the free affine
# is fitted and printed and not adopted; its contract fails if the street bands
# stop agreeing with the bar, or if the Glessner sheet's three standing houses stop
# landing within 5 m of their OpenStreetMap outlines.
step "the five Prairie Avenue sheets still re-derive their georeference (T-1250, T-3150)" \
  python3 tools/georef_prairie_1904.py --check

selftest "…and a moved control, a misread bar or a mislaid house still fails it" \
  python3 tools/georef_prairie_1904.py --self-test

# ...and the lake edge read off three of them. Both sheets are the wrong date for
# 1904, so both are bounds; the scene line between them is reconstructed (L287).
# --check re-reads the sheets, which needs Pillow and numpy
# (tools/check_gate_readers.py); without them it holds the committed file together
# and says it did not re-read.
step "the 1904 Illinois Central lake edge still re-traces from its sheets (T-1250)" \
  python3 tools/trace_ic_edge_1904.py --check

# T-0474. ...and the street grid read off the same three Sanborn sheets through that
# georeference: carriageways, every block face's margin / walk / parkway / curb, the
# alleys, and the lots on both faces of Prairie from 16th to 22nd, each with its 1911
# address. data/street_grid/1904.json is generated from picks written in the tool;
# its contract holds the Glessner lot's frontage inside what sheet 28 allows (T-1731
# left 74 or 77 ft for this ticket), refuses an address label that falls on no lot,
# and holds every band of the street section to the 1905 code's sidewalk space.
step "the 1904 Prairie Avenue street and parcel grid re-derives from its sheets (T-0474)" \
  python3 tools/trace_prairie_1904_grid.py --check

selftest "…and a misread lot line, a stray label or a broken section still fails it" \
  python3 tools/trace_prairie_1904_grid.py --self-test

# T-2474. ...the street section and the carriage walks laid on that grid's lots and faces,
# generated the same way; and (T-2473) the parkway elms planted on its parkway bands, clear
# of those carriage walks: the committed files are what the tools write, walk for walk and
# tree for tree.
step "the 1904 street section and carriage walks re-lay from the street grid (T-2474)" \
  python3 tools/lay_prairie_1904_street_section.py --check

step "the 1904 parkway elms re-plant from the street grid (T-2473)" \
  python3 tools/plant_prairie_1904_street_trees.py --check

# T-3274. ...and every house walk carried on to the public walk: the code lays the public walk a
# foot outside the lot line the yards are built to, so each walk's street end, read off its built
# GLB (or a K13 record's grounds) and its placement, is joined across that foot. A house lane that
# moves its walk or its placement reruns the tool.
step "every 1904 house walk meets the public walk: the walk joins re-lay from the built walks (T-3274)" \
  python3 tools/lay_prairie_1904_walk_joins.py --check

selftest "…and a walk a foot short is joined, one that meets or is no street end is not, at a turned walk's, a gated service walk's, a drive's and a K13 ground's end" \
  python3 tools/lay_prairie_1904_walk_joins.py --self-test

# T-3199. ...and the street furniture on those parkways (the gas lamps at every corner and along
# the faces, the pictured ones at their lots; T-3201 the fire hydrants, Pullman's and Tucker's where
# their pictures put them; T-3202 the poles and wires on 18th Street, the alleys and 22nd Street's
# trolley overhead), laid clear of the elms and the carriage walks: the committed file is what the
# tool writes, item for item.
step "the 1904 street furniture re-lays from the street grid (T-3199)" \
  python3 tools/lay_prairie_1904_street_furniture.py --check

# T-3225. ...and that file's --check also holds every pole, crossarm and wire clear of the 1904
# structures (the owner, 2026-10-28: "some of the electrical poles and lines are intersecting
# with buildings"). The self-test proves it by standing a pole in a building and a gable under a
# crossarm, a roof under an alley span and a block under a trolley span; a fence under a span passes.
selftest "the 1904 poles, crossarms and wires refuse to run into a building (T-3225)" \
  python3 tools/lay_prairie_1904_street_furniture.py --self-test

# T-3203, T-3223. ...and the house lots' front yards: lawns as the photographs show them, a few
# period shrubs, young trees and beds where no picture shows the lot, and the pictured ivy. Every
# planting, measured from its crown's edge, is held to clearing every house wall, stoop, step,
# fence, walk, door and front door's way the 1904 houses' baked models draw, whatever the file;
# then the file is what the tool writes, or merely behind a rebake that moved nothing a yard
# touches. The self-test plants a shrub on a door's way, beside a door and in a house, and each
# must be refused.
step "the 1904 front yards stand clear of every house, stoop, walk and door (T-3203, T-3223)" \
  python3 tools/plant_prairie_1904_front_yards.py --check
selftest "the front-yard check refuses a shrub on a door's way, beside a door and in a house, and ivy beside a door (T-3223, T-3227)" \
  python3 tools/plant_prairie_1904_front_yards.py --self-test

# T-3737. ...and each house's street number over its front door: the 1911 sheet's number (the old one
# where it prints both), on the transom of the door the house's own model draws, one to a house, never
# a second number for Glessner, whose grille carries 1800; then the file is what the tool writes.
step "the 1904 house numbers sit on each house's own front door, one number to a house (T-3737)" \
  python3 tools/place_prairie_1904_house_numbers.py --check
selftest "the house-number check refuses a number shown twice, a second 1800 for Glessner, foot-tall figures, an unread attested form and a letter for a figure (T-3737)" \
  python3 tools/place_prairie_1904_house_numbers.py --self-test
step "the house numbers read left to right from the street, sit on their doors through each house's placement, in one draw (T-3737)" \
  node tools/test_house_numbers.mjs

# T-3738. ...and 1871's: the old street number each named building's own record reads from its
# sources (the four DeKoven Street houses round the O'Learys'), on its front door's top rail; no
# number for a building known only by name and corner, nor for an unnamed context front.
step "the 1871 house numbers are each building's own record's reading, on its front door (T-3738)" \
  python3 tools/place_1871_house_numbers.py --check
selftest "the 1871 house-number check refuses an unread number, a context front's, a sourceless one, an attested unpictured form, a duplicate, a letter and foot-tall figures (T-3738)" \
  python3 tools/place_1871_house_numbers.py --self-test

# T-4033. ...and the documents a visitor can read where they lie: every word a reader card shows as a
# document's own is held word for word where its record points, no document is dated after its scene,
# no sheet covers a door or window, and its spot is the one the tool derives from the footprint.
step "the readable documents are held word for word, dated by their scene, and placed clear of doors (T-4033)" \
  python3 tools/readables.py --check
selftest "the readables check refuses an invented word, an unresolved source, a later date, a paper over a door, an unread wall, drift and a hard retelling (T-4033)" \
  python3 tools/readables.py --self-test
step "the readables draw in two draws, sit on their walls, boards and walks, read as Interact things and open word for word (T-4033)" \
  node tools/test_readables.mjs

# T-3906. ...and the street names on the corner lamps of both years: the city put them on the lamps
# (the 1865 ordinance, the 1871 Board of Public Works report, the 1881 and 1905 codes), so every corner
# lamp whose own street the data can tell carries its two names; the file is what the tool writes, and
# the bands read left to right on the right panes.
step "the street names on the 1871 and 1904 corner lamps are what the tool letters (T-3906)" \
  python3 tools/lay_street_signs.py --check
selftest "the street-sign check refuses a mid-block lamp lettered, a lamp lettered twice, one name both ways, a lower-case sign, an unknown source and most corners unlettered (T-3906)" \
  python3 tools/lay_street_signs.py --self-test
step "the street names read left to right on the panes facing the cross street, in one atlas (T-3906)" \
  node tools/test_street_signs.mjs

# T-3488. ...and the back and side yards behind them: a back door and its steps on each house's
# rear wall, a paved terrace at their foot, walks to the coach house, the alley and the front, drying
# yards, kitchen gardens and side-lawn planting. Nothing it lays may stand in a building, a fence or a
# stoop, or leave its lot, on the models as they stand now; then the file is what the tool writes.
step "the 1904 back yards lie clear of every building, fence and stoop, inside their lots (T-3488)" \
  python3 tools/lay_prairie_1904_back_yards.py --check
selftest "the back-yard check refuses a terrace in a house, a walk in the next lot, a material and a door's structure it does not know (T-3488)" \
  python3 tools/lay_prairie_1904_back_yards.py --self-test

# T-3407. The 1812 commanding officer's garden: Whistler's beds and walks inside the paling,
# and every plant inside a bed, re-derived byte for byte from the record and the draught.
step "the 1812 officers' garden is laid in the draught's beds and planted inside them (T-3407)" \
  python3 tools/plant_gardens.py --check
selftest "the garden check refuses a plant off its bed, a bed past the paling and an unknown crop (T-3407)" \
  python3 tools/plant_gardens.py --self-test
step "the 1812 officers' garden grows every crop it plants, near to far, inside a phone's budget (T-3407)" \
  node tools/test_gardens.mjs

# T-3488. The 1904 back yards' renderer, headless on a fixture (under a second): paving lies on the
# field cut on its lattice as a ground decal under the roadways, merged per material and chunk,
# stoops step from the ground to their sills, missing maps fall back to flat tones, the Season
# snows them and replants the kitchen rows, and a pick names lot, kind, material, grade, liberty.
step "the 1904 back yards drape as decals under the roads, step to their sills and say what they are (T-3488)" \
  node tools/test_back_yards.mjs

# T-1840. ...and what stands on that grid's sheet 20 lots in 1904: the sheet census
# (prairie_1904_v1/data/sheet_census/sheet-20.json) assigns every 1911 frontage row and
# every named record on the sheet's ground exactly once, owns every traced parcel, keeps
# the printed number the library and the trace carry in step, and never lets a 1911 GARAGE
# stand for 1904 without a note (the study's ruling 11).
step "the 1904 sheet census assigns every Prairie frontage and named record once (T-1840)" \
  python3 ../prairie_1904_v1/tools/sheet_census.py --check

selftest "…and a dropped row, a doubled record or a kept misreading still fails it" \
  python3 ../prairie_1904_v1/tools/sheet_census.py --self-test

# T-2327. ...and the ground each of those sheet 28 buildings stands on. The census names every
# building and says of itself "Footprints are not digitized"; this reads them off the same
# raster through the same fit, as outlines on the drawn walls (colour-classed fabric, joined
# across its own lines, split into parts at solid walls) and gives every census polygon its
# outline, data/traces/prairie_1904_footprints_s28.json. The contract holds every outline
# inside its lot, counter-clockwise, assigned once and to a polygon the census names.
# T-2328 adds sheet 20 (16th-18th, the T-1840 census, for T-2160) as one more SHEETS entry:
# data/traces/prairie_1904_footprints_s20.json, the same reading, the same contract.
# T-2340 adds sheet 35 (20th-22nd, the T-1842 census, for T-2161), read off a coarser copy
# with the pixel rules scaled to it: data/traces/prairie_1904_footprints_s35.json.
step "sheets 28, 20 and 35's 1904 building footprints re-derive from the raster and cover every census polygon (T-2327, T-2328, T-2340)" \
  python3 tools/trace_prairie_1904_footprints.py --check

selftest "…and a broken trace, a clockwise or out-of-lot outline, an unnamed or twice-named building still fails it" \
  python3 tools/trace_prairie_1904_footprints.py --self-test

# T-3008: the visibility census of the background behind Prairie Avenue — which Indiana,
# Calumet, end-street and unlotted ground the avenue's walks see past the traced fabric —
# re-derives from the street grid, the sheet censuses and the traces it reads.
step "the background behind Prairie Avenue: what its walks see re-derives (T-3008)" \
  python3 tools/census_prairie_1904_background.py --check
selftest "…and its sight-line and storey-height rules hold (T-3008)" \
  python3 tools/census_prairie_1904_background.py --self-test
# Every target that census SEES has one 1904 ruling: a sheet census's frontage or vacant
# ground, or a row of background_rulings.json (the seen ground those left out: 2133 Indiana's
# corner, Pullman's 1800 Calumet, the unnumbered strips, the Illinois Central's strip).
step "every patch of background Prairie's walks see has one 1904 ruling (T-3840)" \
  python3 tools/check_background_rulings.py --check
selftest "…and a seen lot with no ruling, a double ruling or a ruling on a missing building is refused (T-3840)" \
  python3 tools/check_background_rulings.py --self-test

step "the 1904 outer lakefront joins every through track, keeps rails dry and reproduces its mapped apron (T-2495)" \
  python3 tools/extend_ic_lakefront_1904.py --check

step "the outer 1904 apron GLB and runtime heights agree at both joins (T-2495)" \
  node tools/check_coast_extension.mjs

# T-2477. ...and the faded context city around them: every building those three sheets draw off
# Prairie Avenue as a sheet-coloured rectangle, and a projected city past the sheets' edges, with
# trees (data/context/1904.json). The contract keeps every stand-in off Prairie Avenue's lots and
# roadway and out of the water, and every sheet it reads a resolving source. T-2491 carried it to
# the haze's reach with faded streets, which the contract keeps off every traced carriageway and lot.
step "the 1904 context city and its streets re-derive and keep off Prairie Avenue and the lake (T-2477, T-2491)" \
  python3 tools/build_context_1904.py --check

selftest "…and a stand-in put on a Prairie Avenue lot or in the lake, or a street across Prairie, still fails it" \
  python3 tools/build_context_1904.py --self-test

# T-2741. Today's streets under every year: the City of Chicago's centrelines clipped to the
# scenes' ground (data/modern/streets.json), each with its block's address ranges, so the compass
# says the street and house number you stand at today. The check holds the clip's shape, its
# source record, and three corners this project already holds OSM control for.
step "today's streets clip holds its shape and lands on the OSM control corners (T-2741)" \
  python3 tools/build_modern_streets.py --check

step "today's street and house number read off the City's block ranges, both sides' parity (T-2741)" \
  node tools/test_modern_streets.mjs

# T-3601. The Today window: Google Street View, today, from where you stand. The scene's metres
# go back to latitude/longitude (UTM 16N less the datum origin, checked against pyproj and the
# Prairie & 18th control corner) and grid bearings to true headings; the window loads nothing
# while hidden, asks for a panorama only every few metres, and keeps to a keyless link with no key.
step "the Today window's spot and heading match the datum, and it stays quiet while hidden (T-3601)" \
  node tools/test_today_view.mjs

# T-1728. ...and what that grid is paved with. data/street_surfaces/1904.json is AUTHORED:
# every carriageway, alley and sidewalk band names a material, a tier, its sources and a
# range that bounds 1 July 1904. The contract holds it to the grid (nothing drawn without
# a surface, nothing surfaced that is not drawn), to data/sources/ (rule 1), to
# LIBERTIES.md (a reconstruction names its liberty), to the texture library the renderer
# binds, and refuses an ATTESTED block that rests only on the 1904 paving report or the
# 1905 code, which bound what a block could have been and never say what one was.
step "the 1904 street surfaces cover the grid, cite real sources and bound the scene date (T-1728)" \
  python3 tools/check_street_surfaces.py --check

selftest "…and a bare surface, an invented source, a report made to attest or a range that misses still fails it" \
  python3 tools/check_street_surfaces.py --self-test

# T-2296. ...and the relief those surfaces are lit with points the right way. The library's
# generator wrote green as -dh/drow, the DirectX sign, into every `normal_gl` map, and
# street-grid.js binds `normal_gl_web.jpg` into three.js, which reads OpenGL (+V up the
# image): every pothole, rut and joint was lit as a bump across the street. This
# correlates each map's red and green with its own height16's slopes, so a flipped
# channel is red whatever its strength.
step "the 1904 street normals are OpenGL-handed, as the renderer binds them (T-2296)" \
  python3 tools/check_street_surfaces.py --handedness

# T-2478. ...and the railway between those streets and the lake: the Illinois Central
# tracks sheets 20 and 28 draw, traced in a frame along the scene's waterline, joined
# across the sheets' gap and closed on their neighbours where no sheet draws them, each
# stretch recording how it was got. --check re-reads both sheets (Pillow and numpy,
# tools/check_gate_readers.py) and holds data/railway/1904.json to what a re-trace
# writes; without them it holds the committed file's properties together.
step "the 1904 Illinois Central tracks still re-trace from sheets 20 and 28 (T-2478)" \
  python3 tools/trace_ic_tracks_1904.py --check

# T-2292. ...and what the 1904 roofs are covered in. The K04 library's slates, tiles, pans
# and sheets are sized in data/components/prairie_1904/k04_roofs.json and drawn by the
# generator in assets/textures/prairie_1904_roofs/; a K01 roof maps TEXCOORD_0 = metres /
# tile_m, so a tile that is not a whole number of its own slates scales every slate on
# every roof that wears it. This holds the maps to the data, the double-lap rule, the
# reconstruction rules' slate range, a seamless wrap, and tile to the roofs a source shows.
step "the K04 roof library registers to its data, wraps seamlessly and cites what it rests on (T-2292)" \
  python3 tools/check_roof_library.py --check

selftest "…and a scaled tile, a broken lap, an odd bond, an oversized slate or a tile built from a barred source still fails it" \
  python3 tools/check_roof_library.py --self-test

# T-2297. ...and what the 1904 windows are. The K06 kit's parts are sized in
# data/components/prairie_1904/k06_windows.json and built by
# generators/archetypes/k06_windows.py. This rebuilds every variant and measures the
# geometry: each stage of the window strictly deeper than the last, every hole edge
# closed by a reveal, a dark room behind every pane, glass the only transparency and one
# layer of it per line of sight, no doubled face, even muntins, true arches, the
# triangle budget, and the specimen GLB the generator's bytes.
step "the K06 window kit builds every window as a closed recess over an enclosed room, one glass layer deep (T-2297)" \
  python3 tools/check_window_kit.py --check

selftest "…and a blind before the glass, a missing jamb, a holed backing, a doubled pane or a leaded street sash still fails it" \
  python3 tools/check_window_kit.py --self-test

# T-3750. ...and the Architecture site that shows the kits to expert readers. Its data is
# derived at publish (tools/publish.sh) from the kit, structure and sidecar records; this
# builds it into a temporary folder and holds it whole: sixteen kits in order, every named
# specimen written with nodes to pick, every kit read for parts, every kit-built building
# in the list with its model in assets/web. Nothing in the tree is written.
step "the Architecture site builds from the kit records: sixteen kits, their specimens, and every kit-built building with its model (T-3750)" \
  python3 tools/architecture_site.py --check

# T-2301. ...and how the 1904 roofs are built. The K05 kit's parts are sized in
# data/components/prairie_1904/k05_roofs.json and built by generators/archetypes/k05_roofs.py
# as closed solids joined by a boolean union. This rebuilds every variant and measures the
# built surface: watertight, one shell, no doubled face, no face through another (no
# plane across a gable, parapet or cheek), parapets clear of their roofs, the roof graph
# as declared, the budget, and the specimen GLB the generator's bytes.
starts_first step "the K05 roof kit builds every roof as one closed, uncrossed solid with its declared ridges, hips and valleys (T-2301)" \
  python3 tools/check_roof_kit.py --check

selftest "…and a hole, an inward face, a doubled face, a roof through its gable, a floating return or a low parapet still fails it" \
  python3 tools/check_roof_kit.py --self-test

# T-2305. ...and what the 1904 conservatories are. The K13 kit's houses are sized in
# data/components/prairie_1904/k13_conservatories.json and built by
# generators/archetypes/k13_conservatories.py. This rebuilds every house and measures
# the geometry: every primary prouder and wider than every plate and every plate than
# every glazing bar, panes inside the glass range with the bars dividing each run evenly,
# the glass one convex single-sided envelope (one transparency per line of sight), no
# glass below the plinth's coping, every eave to a K04 gutter and every pipe to grade
# clear of the coping, the planting opaque, clear of the glass and below the eave, the
# curvilinear roof on its curve, no doubled face, the triangle budget, and the specimen
# GLB the generator's bytes.
step "the K13 conservatory kit builds every glasshouse as a three-tier frame over one convex single-sided envelope, every eave to grade (T-2305)" \
  python3 tools/check_conservatory_kit.py --check

selftest "…and bars as heavy as plates, a transparent lantern, an inward pane, a gutterless eave, a short pipe or a plant scene still fails it" \
  python3 tools/check_conservatory_kit.py --self-test

# T-2322. ...and what the 1904 frame houses' timber is. The K16 kit's cladding, trim,
# Gothic woodwork and porch are sized in data/components/prairie_1904/k16_timber.json and
# built by generators/archetypes/k16_timber.py, its cased window's sash from K06. This
# rebuilds every sample and measures the geometry: clapboard and shingle exposure inside
# the reconstruction rules' range and the wall inside the K01 frame range (never a
# masonry wall's thickness), every course's butt one exposure above the last with a
# shadow line and resting on the course below, joints staggered course to course, a
# batten bearing on both boards over every gap, trim proud of the cladding it stops,
# every bargeboard piercing open and cut through, an end-grain face at every joint,
# every timber part on a painted, stained or end-grain material, restrained per-board
# wear, no doubled face, the triangle budget, metric UVs, and the specimen GLB the
# generator's bytes.
step "the K16 timber kit builds every frame wall board by board: lapped courses, staggered joints, battens over joints, piercings cut through, a frame wall's thickness (T-2322)" \
  python3 tools/check_timber_kit.py --check

selftest "…and an 8 in exposure, a masonry-thick wall, sunken corner boards, lined-up joints, an open batten joint, a floating course or a covered piercing still fails it" \
  python3 tools/check_timber_kit.py --self-test

# T-2307. ...and what the 1904 bays, oriels and towers are. The K08 kit's plans, supports,
# bands, eaves and roofs are sized in data/components/prairie_1904/k08_bays.json and built
# by generators/archetypes/k08_bays.py, its windows from K06. This rebuilds every variant at
# both tiers and measures the geometry: keyed to its wall and never behind it, closed (rays
# from inside meet the bay), every pane over its own recess one glass layer deep, recesses
# inside the bay and clear of each other, no doubled face, curves cut fine with true
# normals, a plinth or corbels within their oversail, the light tier on the full tier's
# silhouette, the triangle budgets, and the specimen GLB the generator's bytes.
step "the K08 bay kit builds every bay, oriel and tower closed against its wall, its curves unfaceted (T-2307)" \
  python3 tools/check_bay_kit.py --check

selftest "…and a window off its run, a recess through the wall, a faceted curve, an oriel on one deep course or a roof with a hole still fails it" \
  python3 tools/check_bay_kit.py --self-test

# T-2787. ...and a K01 frontage carries a K08 tower past its eave (the kit piece 1801
# Prairie's move needs). Built on two committed records with a tower added, a hip and a
# mansard: the cap over the main roof, the ring closed above the wall head in the wall's
# plane, the wall head's brackets and bed moulding stopped at its junctions, the lights
# behind it dropped; a tower under the eave, out of its size range or in front of a door
# refused.
step "a K01 frontage carries a K08 tower past its eave, closed above the wall head and the wall head stopped at it (T-2787)" \
  python3 tools/test_k01_tower.py

# T-1890. ...and a K08 round tower carries a corbelled upper stage, and a record sizes its cap's
# finial (1801 Prairie's 18th Street tower, off the Taylor print and HABS photograph 2): the
# shaft on its own ring, capped; the stage on the wider ring with the cone; its corbel courses
# stepped back to the shaft within the kit's oversail; the ring closed above the wall head
# across the shaft's junctions and then the stage's; a stage or finial out of range refused.
step "a K08 round tower carries a corbelled upper stage and a sized finial (T-1890)" \
  python3 tools/test_k08_tower_stage.py

# T-3370. ...and a K08 bay's pilasters stand in some storeys alone, on a whole stage's ring, and
# a K08 architrave stands on colonnettes (1936 Prairie's belvedere, off the Chicagology
# photograph): eight shafts at its four corners between its floor line and its eaves, its four
# frames on columns; storeys out of range or under the stage, and columns under no impost or no
# prouder than their band, refused.
step "a K08 belvedere carries corner pilasters and colonnetted frames (T-3370)" \
  python3 tools/test_k08_stage_pilasters.py

# T-3370. ...and a K08 architrave carries a scrolled pediment (1936 Prairie's dining range pairs,
# off the Chicagology photograph): two arms curling in to volutes and a capped cartouche, its
# cap rise_m over the lights' heads, past the floor band but never onto the light over it; a
# pediment beside a keystone, too flat, too low or rising into the storey over it, refused.
step "a K08 architrave carries a scrolled pediment over a pair (T-3370)" \
  python3 tools/test_k08_scrolled_pediment.py

# T-1890. ...and a K08 storey stands on a corbel table, and a gable panel is carved as a fan
# (1801 Prairie's 18th Street section, off the Taylor print and HABS photograph 2): the course
# under the storey line in place of its floor band, the corbels hung from it, the light tier
# keeping the course only; the fan's wheel on the panel; a gable up to 1.5 m in from its front's
# corners; a corbel table on the ground storey or out of range refused.
step "a K08 storey stands on a corbel table and a gable panel carries a fan (T-1890)" \
  python3 tools/test_k08_corbel_table.py

# T-1890. ...and a K08 oriel may be round, on a rear wing's wall (1801 Prairie's gabled section,
# off the Taylor print and HABS photograph 2): a bow's chord and rise in range, its corbel courses
# reaching back from the crown and still bearing on the wall, on one of the wing's floors; a bay on a
# wing, a bow past half its chord, or a bow beside a canted plan's points refused.
step "a K08 oriel may be round and stand on a rear wing's wall (T-1890)" \
  python3 tools/test_k08_round_oriel.py

# T-1890. ...and a K08 cap's finial may be turned over a crocketed collar, in zinc sheet, and a
# hooded dormer's face slated round a pale frame (1801 Prairie's tower and dormers, off the Taylor
# print and HABS photograph 1): the tower's tip at the print's 19.6 m, its collar down the cone,
# the plain spike unchanged; a collar off a cone, an unknown form or fabric, a frame on a stone
# face or as wide as its surround refused.
step "a K08 finial may be turned on a crocketed collar and a hooded dormer's face slated (T-1890)" \
  python3 tools/test_k08_turned_finial.py

# T-3616. ...and a K08 light may be PLAIN (no sill or lintel of its own, cut square in the stone)
# and, near the ends of a round tower standing into its wall over the eave, THROUGH-PLANE, its
# recess back through the wall plane inside a hole its host opens (2011 Prairie's turret band,
# five lights junction to junction off the Chicagology photograph and the 1895 Inland Architect
# plate); the hole taken away, an unmarked light behind the plane, a dressed or unreasoned plain
# light, and a through-plane light off an inset round tower or under the eave all refused.
step "a K08 light may be plain, and through-plane over the eave on an inset round tower (T-3616)" \
  python3 tools/test_k08_plain_through_plane.py

# T-1890. ...and a hooded dormer's hood may flare at its foot, wider than its face and out in
# front of it, sweeping in to its top (1801 Prairie's three, off HABS photographs 1 and 2 and the
# Taylor print): the foot and shelf flare_m wider and further out, the top unmoved, the slating
# box spanning it; a hood without it as before; a flare under 0.05 or over 0.3 m refused.
step "a K01 hooded dormer's hood may flare at its foot (T-1890)" \
  python3 tools/test_k01_hood_flare.py

# T-1890. ...and its shelf may be slated, read as the hood's own dark flared eave rather than a
# pale stone slab (1801 Prairie's three: no pale course at any hood's foot in the Taylor print or
# HABS photographs 1 and 2): every face of a slated shelf slated, its geometry the stone one's;
# a hood without `shelf` as before; any other fabric refused.
step "a K01 hooded dormer's shelf may be slated as its hood is (T-1890)" \
  python3 tools/test_k01_hood_shelf.py

# T-1890. 1801 Prairie's cross roof ends under a slated hood with its finial on the apex
# (HABS photograph 1; the Taylor print sets its rise through the finial's top).
step "a K01 mansard deck's cross roof may end under a slated hood, its finial on the apex (T-1890)" \
  python3 tools/test_k01_cross_roof_hood.py

# T-3634. 2017 Prairie's mansard curb carries a row of square merlons in Chicagology's
# photograph, not the K10 kit's scroll cresting.
step "a K01 mansard deck's cresting may be crenellated, square merlons on a band in iron (T-3634)" \
  python3 tools/test_k01_deck_crenellation.py

# T-3713. 2115 Prairie's pavilion crown carries iron cresting round its own deck in the Armour
# photograph, and K01 dressed the main deck only.
step "a K01 mansard crown over a pavilion may carry iron cresting round its own deck (T-3713)" \
  python3 tools/test_k01_crown_cresting.py

# T-3725. 2123 Prairie's basement light beside its bow stands north of the principal light over it
# in the Armour photograph, and K01 laid a front_bays front's basement lights under its bays only.
step "a K01 front laid by front_bays may name its basement lights' own centres (T-3725)" \
  python3 tools/test_k01_basement_lights_off_bay.py

# T-3634. 2017 Prairie's south gable carries two attic lights in Chicagology's photograph,
# and the K08 bay kit cut no light in a gable's face.
step "a K08 projection's coped gable may carry square-headed lights cut in its face (T-3634)" \
  python3 tools/test_k08_gable_lights.py

# T-3634. 2017 Prairie's two mansard dormers are classical pediments with a carved lunette in
# each tympanum in Chicagology's photograph, and the dressed pediment (T-3307) built none.
step "a dressed dormer pediment may carry a carved lunette in its tympanum (T-3634)" \
  python3 tools/test_k10_dormer_lunette.py

# T-1890. 1801 Prairie's south return (HABS photograph 1): the chamfer's stone cheek run back to
# the slate with a light in it and a capped top, and the house's slate set back behind it over
# the corner: bad returns and lights refused, no slate left in front of the return's back edge,
# a chamfer without either as before.
step "a K08 chamfer's cheek may run back as a return with a light, the K01 slate set back behind it (T-1890)" \
  python3 tools/test_k01_chamfer_return.py

# T-1890. 1801 Prairie's east range (HABS photograph 2): its 18th Street end pitched steeper
# than its sides to an apex 2.7 m back, and a stone stack standing on that apex — the first a
# K01 wing carries: bad ends, a stack outside the wall line or under the slate refused; an end
# at the sides' own pitch builds K05's hip exactly; a wing without either as before.
step "a K01 wing's hip may pitch its ends steeper, and a wing may carry its own stacks (T-1890)" \
  python3 tools/test_k01_wing_stack.py

# T-1890. 1801 Prairie's east range frontispiece (HABS photograph 2) straddles the 1911 sheet's
# junction of two ranges on one wall line: a wing's shallow projection may run past its wall's
# end onto the next wing's wall (`past_end`), that wall cut behind it; refused on a deep bay,
# onto a wing on other floors, past 1.5 m, or near the other wall's lights and bays.
step "a wing's shallow projection may run past its wall's end onto the next wing's wall (T-1890)" \
  python3 tools/test_k01_past_end.py

# T-3283. 1945 Prairie's door under its round arch (the Tribune's 1928 photograph): a brick
# front's principal door may be cut round-headed (`street_front_round_heads.door`) on the round
# lights' curve, under their arch band and key, with K07's round-headed entrance in it; refused
# on a stone front, with no key, on a segmental head or with a flat-headed K07 variant.
step "a K01 brick front's door may be cut round-headed under its round lights' arch band (T-3283)" \
  python3 tools/test_k01_round_door.py

# T-3283. 1945 Prairie's north bay under its own mansard with two dormers (the Tribune's 1928
# photograph): a symmetrical canted bay's mansard may carry dormers on its front run, clear of
# hips that leave its corners at half the cant's turn; refused across a hip, meeting, under the
# curb, hooded, with no mansard or on an unsymmetrical cant; a square projection's rule unchanged.
step "a canted bay's own mansard may carry dormers on its front run (T-3283)" \
  python3 tools/test_k08_canted_bay_dormers.py

# T-1886. 1816 Prairie's canted bays' lights crested as the front's hoods are (Chicagology's
# photograph): K09's carved crest on a bay light's lintel, in the front's ranges; refused on a
# round head, over voussoirs, on a frame bay or past its storey; one per light, on its lintel.
step "a bay light's lintel may carry the front's carved crest (T-1886)" \
  python3 tools/test_k08_bay_crest.py

# T-3370. 1936 Prairie's balconies as Chicagology's photograph draws them: a corner porch's
# cornice on modillions down to its arches' crowns, its entablature and balustrade (and a stone
# hood's railing) in the front's trim stone; refused past the crowns or out past the cornice.
step "a corner porch's cornice may stand on modillions, its balcony in the trim stone (T-3370)" \
  python3 tools/test_k01_porch_balcony.py

# T-3634. 2017 Prairie's porch parapet and north stack as Chicagology's photograph shows them: a
# hood railing may be a coped band pierced with rings (no balusters) under ball finials on its
# front posts; a stack on a mansard's cornice may stand through the deck's curb, the cresting
# stopping short of it; refused when the rings do not clear the band, oversized, or at a corner.
step "a hood's parapet may be pierced with rings under finials; a cornice stack may break the curb (T-3634)" \
  python3 tools/test_k01_pierced_parapet.py

# T-3634. 2017 Prairie's gable as Chicagology's photograph shows it: a K08 coped gable may stand on
# a dentilled foot cornice, carry bargeboards under its rakes and a latticed ventilator in its peak,
# each opt-in; refused shallower than the copings, onto the gable's lights, or past the top storey.
step "a coped gable may take a dentilled foot cornice, bargeboards and a ventilator (T-3634)" \
  python3 tools/test_k08_gable_dress.py

# T-3283. 1945 Prairie's corner block under a mansard about a storey over the rest (the Tribune's
# 1928 photograph): a crown over a stretch of the street front with no projection under it, cut
# on a canted corner's line when it runs onto it, carrying its own street and cant dormers; the
# cut that eats a narrow crown's end side closes it at one point at its own ring; refused on the
# cut, too short, across a hip, over the cut, with a stack in it.
step "a mansard crown may stand over a stretch of the front and turn a canted corner (T-3283)" \
  python3 tools/test_k01_front_crown.py

# T-3791. 2008 Calumet's pointed corner roof in the 1883 Inland Architect plate carries two gabled
# dormers of its own, on its street end and its south side: a hipped crown's dormers stand on its
# faces, rising from its cornice; refused across a hip, too tall, two that meet, on a ledged crown.
step "a hipped crown may carry dormers on its own faces (T-3791)" \
  python3 tools/test_k01_hip_crown_dormers.py

# T-1896. 1827 Prairie's sign-off against the Doane photograph: a hipped crown on a ledge of its
# cornice, closed to one point; a carved roundel on a K08 storey over its lights; an arched porch
# end on a column against the wall with a low parapet; each refused where it would not fit.
step "a hipped crown may close to a point, K08 carves roundels, a porch end stands on a column (T-1896)" \
  python3 tools/test_k01_doane_crown_porch_roundel.py

# T-1890. 1801 Prairie's street face leans back further than its side faces (the Taylor print
# and HABS photograph 2 put its curb's north-west corner about 1 m further back): the K05 ring
# stack's street rings scaled to their own run, every face planar, no other mansard moved; the
# deck, the covering and the street dormers on the street face's own pitch; refused when no
# longer than the side run, shallower than 55 degrees, or leaving the deck under 1.5 m.
step "a K01 mansard's street face may lean back on its own run (T-1890)" \
  python3 tools/test_k01_street_lean.py

# T-1881. 1729 Prairie's belt course under its second storey's sills (Taylor's photograph no.
# 1445, the 1890 Albertype), swept round its runs and their projections, and its dormers' eared
# architraves and hoods: a bad profile, a belt through a window or an ear out of bounds refused;
# the path round a projection and on round a flush corner; the hood one closed solid.
step "a K01 stone front may carry a moulded belt course round its projections, and a round dormer an eared hood (T-1881)" \
  python3 tools/test_k01_belt_eared_hood.py

# T-1890. 1801 Prairie's third storey behind the bow's balcony (the Taylor print, HABS photograph
# 2): a flat-capped stone wall dormer on the main mansard's street face, wider than its one light,
# the light off its middle; a hipped head there, a face too wide or too narrow, a light off the
# face, or a wide face on another head refused; the built face and glass where the record says.
step "a main-mansard dormer may be a flat-capped stone wall wider than its light, its light in a lugged architrave (T-1890)" \
  python3 tools/test_k01_wall_dormer.py

# T-1890. ...and a single light named by wall, place and storey (`street_front_trim.lights`)
# wears its storey's K09 head on a side wall too, and its own transom tiers: 1801's two
# lights over the loggia in the kit's surround on 0.8 m top lights; a bad name refused.
step "a K01 light named in street_front_trim.lights wears its storey's head and its tiers (T-1890)" \
  python3 tools/test_k01_loggia_lights.py

# T-2841. ...and a K01 rear wing takes a hipped or gabled roof in K04's slate, where it was
# decked flat in tin (the kit piece 1801 Prairie's gabled section and east range need).
# Built on 1604's two wings and on 1811 as all-stone with its range raised over the main
# eave: the slate's eave and ridge, the ridge across the wing into the host wall or along
# it, the gable's walling, the junction closed above the host's top and the host wall
# drawn from the wing's wall top; a slate cut short for its pitch, a hip in tin, a gable
# facing no side and two slates on one house refused; every committed wing still flat.
step "a K01 rear wing takes a slated hip or gable, its junction with the host closed above the host's top (T-2841)" \
  python3 tools/test_k01_wing_roof.py

# T-1872. ...and a K01 hip or gable whose pitch a source reads may stand below the ordinary
# band as well as above it (1712 Prairie's low hip, 18 degrees off the 1893 Rand McNally
# strip), down to the top of the flat band; a reconstructed pitch keeps the 25-degree floor,
# and an unsourced, a deck-low or a past-steep one is refused.
step "a K01 hip a source reads may stand below the ordinary pitch band, to the flat band's top (T-1872)" \
  python3 tools/test_k01_source_pitch.py

# T-3063. ...and a K01 gable roof's rear slope falls steeply to a flat deck under a level
# coped wall head (1811 Prairie's south wall behind its tall stack, level in both its
# pictures): the deck under the coping, the line level to the fall's foot and clear of the
# covering everywhere, 1811 built so, the plain coped line unchanged, and a fall over
# stepped ends, out of its pitch range, over the ridge or with too long a head refused.
step "a K01 gable roof's rear slope falls to a deck under a level coped wall head (T-3063)" \
  python3 tools/test_k01_rear_fall.py

# T-3713. ...and a K01 mansard may stop short of a side wall, the strip beyond it roofed flat at the
# wall head under a stone balustrade (2115 Prairie's front south of its pavilion: no mansard over it
# in the Armour photograph, the roof line dropping from the crown to a railing in the Tribune's 1928
# halftone): the mansard read on the narrower plan, nothing over the strip but its deck and railing,
# the plain mansard unchanged, and a south short end, a strip out of range, a short end beside
# walled ends and a balustrade out of its bounds refused.
step "a K01 mansard stops short of a side wall, the strip beyond it railed and flat (T-3713)" \
  python3 tools/test_k01_mansard_short.py

# T-3144. A K07 swept stoop's cheek drawn in to its newel (a negative flare) and a cheek pierced
# by a row of openings under its top, as Levy's print shows 1812 Prairie's: built so, each
# opening open through the cheek, the plain stair back without them, and the misfits refused.
step "a swept stoop's cheek drawn in to its newel and pierced under its top (T-3144)" \
  python3 tools/test_k07_stair_foot.py

# T-2842. ...and a K08 tower stands on a K01 rear wing's wall, past the wing's own eave (the
# kit piece 1801 Prairie's north-east turret on its east range needs). Built on 1604's
# brick range under its flat deck and on 1811 as all-stone with its rear section hipped in
# slate: the cap over the wing's roof, the ring closed over the wing's wall top in its
# wall's plane, the wing's wall open behind it and its lights there dropped; a tower under
# the wing's eave, a bay or an oriel on a wing, a gable end, a later wing's junction, a
# corner and a wall no wing has refused.
step "a K08 tower stands on a K01 rear wing's wall past the wing's eave, closed over its wall top (T-2842)" \
  python3 tools/test_k01_wing_tower.py

# T-3337. ...and a FLAT-TOPPED full-height projection stands on a wing's gable end, the gable
# rising behind its top (1919 Prairie's canted north bay on its rear range, the 1911 sheet and
# both Gatlin plates), and a flank-gabled wing's gables carry a stone coping, kneelers and
# finials (k01_wing_coping). Held on 1919's record; a pitched projection, a tower and a
# projection run past its end on a gable end, and a coping on a hip, a deck, a rear end or out
# of its bounds refused.
step "a flat-topped projection stands on a K01 wing's gable end, and a wing's gables are stone-coped (T-3337)" \
  python3 tools/test_k01_wing_coping.py

# T-3354. ...and a flank gable may stand back from one end over a flat deck (`roof.flat_end`), and a
# flank-gabled wing may carry gabled, coped and pinnacled dormers on its street slope
# (`roof.dormers`, k01_wing_dormers) — 1919 Prairie's middle range, flat-topped at its north-west
# corner, and the rear range's two dormers, all three Gatlin plates. Held on 1919's record; a flat
# end out of its bounds or on a rear gable, and a dormer out of its bounds, past its span, over the
# ridge, crowding another or with a light that does not fit, refused.
step "a K01 wing's gable stands back from a flat end, and pinnacled dormers stand on its street slope (T-3354)" \
  python3 tools/test_k01_wing_dormers.py

# T-3354. ...and a brick wing's lights may be cut as stone-mullioned groups on the sides its
# `mullioned` names: the window kit's grouped flat-headed K06 variant, one hole to a light, a
# stone mullion and lintel proud of the brick (1919 Prairie's middle range's street face, the
# 1919 and 1913 Gatlin plates' two-light windows). Held on 1919's record; a side with no windows
# or round-headed, a kit naming no grouped variant, lights out of range and stray keys, refused.
step "a K01 wing's lights may be cut as stone-mullioned groups (T-3354)" \
  python3 tools/test_k01_wing_mullions.py

# T-3353. ...and a brick wing may name stone `dressings`: belts on the walls it names, in place of
# K03's brick string course there, and quoins up the corners it names (1919 Prairie's rear
# ranges, the 1919 programme plate's pale corners and courses). Held on 1919's record; a corner
# the wing has not got, a stone or a belt through a light, a belt on a missing wall, an unknown
# dressing, a frame wing's and stones out of bounds refused.
step "a K01 brick wing's stone belts and corner quoins (T-3353)" \
  python3 tools/test_k01_wing_dressings.py

# T-3242. A two-level timber veranda on a K01 house's rear wall (k01_rear_veranda), held on
# 1701 Prairie's record: its decks, paired posts, balusters, frieze and flight built where
# the record puts them, nothing inside the main block; a wing's wall left standing behind an
# oriel; a veranda into a wing, a flight into a post and an over-high lower deck refused.
step "a K01 house carries a two-level veranda on its rear wall, and a wing's wall stands behind its oriel (T-3242)" \
  python3 tools/test_k01_rear_veranda.py

# T-3626. An open, roofed porch on a K01 rear wing's deck (k01_wing_porch), held on 2013
# Prairie's record: its posts, railings and roof built on the rear block's deck, its roof under
# the deck of the part it stands against; a pitched wing, a roof over the host, a post crowding
# a corner, an unknown railing side and an unknown key refused.
step "a K01 rear wing carries an open, roofed porch on its deck (T-3626)" \
  python3 tools/test_k01_wing_porch.py

# T-1881. A raised stone terrace under a striped awning on a K01 house's rear wall
# (k01_rear_terrace), held on 1729 Prairie's record: its podium, balustrade, posts and
# striped canvas built where the record puts them, nothing inside the main block, the old
# brick block gone; an over-high floor, a low eave, a run past the wall and an unknown key refused.
step "a K01 house carries a raised terrace under a striped awning on its rear wall (T-1881)" \
  python3 tools/test_k01_rear_terrace.py

# T-1881 (2026-11-06). A hanging lantern on a wrought-iron arm off a K01 house's street front
# (k01_wall_lanterns), held on 1729 Prairie's record: off the entrance's south return beside the
# portico, as the 1890 Albertype plate draws it, with the banded pier at the inner angle; a low
# lantern, a short arm, an unknown face and an unknown key refused.
step "a K01 house hangs a lantern on an iron arm off its street front (T-1881)" \
  python3 tools/test_k01_wall_lantern.py

# T-1881 (2026-11-02). A K01 house's mansarded K08 sections joined to its own mansard under one
# rail (k08_bays._hip back_m/open, k01_mansard_deck.dress_joined), held on 1729 Prairie's
# record: every section joined at the house's curb, no rail of its own, the rail closing round
# the joined curb, the entry's deck meeting the north block's; bad reaches and curbs refused.
step "a K01 house's mansarded sections join its mansard under one rail of cresting (T-1881)" \
  python3 tools/test_k01_joined_mansard.py

# T-1881. A K01 named street window's round head framed by a moulded architrave (jambs, arch,
# impost and keystone), held on 1729 Prairie's record off the 1890 Albertype plate: the four
# lights the front shows framed, the one behind the forward block left in its voussoirs, every
# band springing with its head and clear of the piers; voussoirs with an architrave, a band out
# of range, a low keystone, an unknown key and two architraves run together refused.
step "a K01 house's named round-arched street lights stand in moulded architraves (T-1881)" \
  python3 tools/test_k01_architrave.py

# T-3364 (T-1914). A K01 door under a flat (elliptical or segmental) arch glazed as a fanlight
# over a transom bar, hung with its own count of leaves (`fanlight_transom`), held on 2009
# Prairie's record off the Chicagology photograph; a round head, a side light, a bar or a leaf
# out of range, three leaves and an unknown key refused.
step "a K01 door under a flat arch takes a fanlight over a transom bar (T-3364)" \
  python3 tools/test_k01_fanlight_transom.py

# T-3365 (T-1914). On a front that names its windows one by one: basement lights named by their
# centres in the rusticated base (`basement_lights.at_m`), the low-s corner dressed in stone to the
# wall head (`corner_stone`), and a carved band laid as a panel over its run alone (`panel`), held
# on 2009 Prairie's record off the Chicagology photograph; each refused out of its range.
step "a K01 named-window front takes named basement lights, a corner stone and a carved panel (T-3365)" \
  python3 tools/test_k01_named_base_lights.py

# T-3365 (T-1914). A shaped gable's crest (`finial.form: "crest"`: a carved block on a flat-topped
# apex, not a turned finial) and a door's pilasters carried up to pinnacles, with a stem and bud
# over the arch's crown (`arch.pilasters.pinnacles`), held on 2009 Prairie's record off the
# Chicagology photograph; each refused out of its range.
step "a K01 shaped gable takes a carved crest and a door's pilasters take pinnacles (T-3365)" \
  python3 tools/test_k01_crest_pinnacles.py

# T-3365. A K08 bay's carved apron band under its lowest lights (2009 Prairie's oriel, the
# Chicagology photograph): held on the committed record, its rosettes counted, the light tier
# dropping them; each key refused out of its range, and a band into the sill stones refused.
step "a K08 oriel takes a carved apron band of rosettes under its lights (T-3365)" \
  python3 tools/test_k08_apron_band.py

# T-3783. A K08 oriel's round apron as deep as 217 East Twentieth's copper bowl (0.6 m of the
# kit's 0.1-0.8 m, 0.5 m until then): held on the committed record at both tiers, its underside
# meeting the wall's face at both ends on a ring set across the corner; a round too deep for its
# plan, one over 0.8 m and a foot further under the floor than its radius each refused.
step "a K08 oriel's round apron turns under as deep as 217 East Twentieth's copper bowl (T-3783)" \
  python3 tools/test_k08_round_apron_deep.py

# T-3365. The moulded hoods of a K01 named-window front's lights (2009 Prairie, the Chicagology
# photograph): a drip band with label stops and a carved pendant over the paired light, standing
# proud of the shaped gable's slab; consoles under the oriel; a splayed key in place of the small
# light's lintel. Held on the committed record; each part refused out of its range.
step "a K01 named-window front takes moulded hoods, consoles, a key and a pendant (T-3365)" \
  python3 tools/test_k01_window_hoods.py

# T-3626. The stone frame of a K01 named-window front (2013 Prairie, the Inland Architect's 1895
# plate): pilasters carrying one corniced hood over the top storey's lights, a sunk panel under
# each of them, a lunette over the hood and two oval lights in moulded rings, every part proud of
# the brick and clear of every light. Held on the committed record; each part refused out of range.
step "a K01 named-window front takes a stone frame of pilasters, panels, a hood and oval lights (T-3626)" \
  python3 tools/test_k01_front_frame.py

# T-3255. Eared and crested stone hoods over a K01 wall's round-headed lights, and the main
# block's corner pilasters (k01_dressings), held on 1701 Prairie's record: every round light on
# the named walls hooded and no other, a pair meeting ear to ear, every crest under the eave,
# the pilaster wrapped round its corner; unknown keys, corners and over-high crests refused.
step "a K01 house's round-headed lights stand under eared, crested hoods and its corner under a pilaster (T-3255)" \
  python3 tools/test_k01_dressings.py

# T-2843. ...and what 1801 Prairie's move onto K01 needed, held on its record: a mansard face
# holding two storeys rises 4.5-7.5 m (one stays the attic's 2.0-4.5 m), a K08 projection
# carried past the main eave is closed on the wall plane behind it and at its cap's end (one
# at the eave, 1812's, gains nothing), and a wing slated in the main roof's slate keeps its
# own material, so the publish path's dedup cannot merge its name away.
step "a mansard face holds two storeys; a K08 pavilion past the eave is closed behind it (T-2843)" \
  python3 tools/test_k01_pavilion_past_eave.py

# T-3002. ...and 1801 Prairie's carved stone: K10's moulded stone cornice under a mansard, run
# round the walls the record names and dying into the bays on them; a K08 storey's head
# frieze with its roundel; and a K08 gable's carved panel, its relief dropped on the light tier.
step "a stone cornice runs under a mansard; a K08 head frieze and gable panel (T-3002)" \
  python3 tools/test_k10_mansard_cornice.py

# T-3097. ...and its second-storey lights: K01's side_bays take windows read off a picture, as
# north_bays do, each laid once at its own sill; a read round head on an all-stone side face
# stands in the coursing under no flat arch, its spandrels in the wall's stone.
step "side_bays take read windows; a read round head on a stone side face has no flat arch (T-3097)" \
  python3 tools/test_k01_side_read_windows.py

# T-3562. ...and the street front's upper storeys the same way: 1815 Prairie's narrow light
# over the door, read off the square-on photograph, laid once at its own sill and size.
step "front_bays_by_storey takes a light read off the picture on an upper storey (T-3562)" \
  python3 tools/test_k01_front_read_light.py

# T-3730. ...and a light in a gable roof's end parapet: 2130 Prairie's attic light in its south
# gable, read off the Chicagology print, cut to K06's reveal in the roof's solid with its sash
# and lintel, and refused unless it stands wholly in the parapet.
step "a K01 gable parapet takes a light read off the picture, wholly inside it (T-3730)" \
  python3 tools/test_k01_gable_lights.py

# T-3634. ...and a K11 open front's picket fence: 2021 Prairie's street front open, as its
# photograph shows it, and its low pickets on two rails along the south lot line, laid on the
# line in their own painted slot; a run off the line, against the house, too short, out to the
# walk or too tall is refused.
step "an open front lays a picket fence along a side lot line, and nothing across the street (T-3634)" \
  python3 tools/test_k11_side_pickets.py

# T-3634. ...and 2021 Prairie's stoop cheeks: a swept cheek may fall in one straight rake from
# beside the landing to its foot block (`cheek_form.fall: "straight"`, the Chicagology
# photograph's coping) instead of the kit's reversed curve; one that would come within 0.1 m
# of a tread is refused.
step "a swept stoop cheek falls straight where its record says so (T-3634)" \
  python3 tools/test_k07_swept_straight.py

# T-3791. ...and 2008 Calumet's south cheek: a swept cheek may carry a square-headed doorway
# from grade in its outer face beside the landing (`cheek_form.door`, the 1883 Inland Architect
# plate's dark opening), a dark void behind it inside the cheek; one past the landing, over the
# cheek's top or deeper than the cheek is refused.
step "a swept stoop cheek carries a doorway beside its landing where its record says so (T-3791)" \
  python3 tools/test_k07_cheek_door.py

# T-2900. ...and what 1801 Prairie's east range needed, held on its record: a K01 wing may run
# past its host wall's ends when it says `past_host` (still standing on 1.0 m of that wall),
# with a front wall of its own drawn only past the host and its roof cut only along it; and a
# K08 corner turret on a rear wing's wall (`corner`), its ring 0-0.3 m inside the end wall's
# plane, its eaves the wing's own and its cone whole over the wing's roof, closed behind by
# nothing. Each refusal round both says why.
step "a K01 wing runs past its host wall; a K08 corner turret stands at a wing's end (T-2900)" \
  python3 tools/test_k01_wing_past_host.py

# T-3634. ...and a wing running past its host may cut its front's north corner on a face of
# its own (`cut_corner`, 2021 Prairie's south wing on the 1911 sheet and the Chicagology
# photograph): walled from grade to its wall top with its own lights, nothing of the front or
# the north wall left in the corner, the roof carried on square over it and closed under.
step "a K01 wing's front corner cut on a face of its own, its lights on it (T-3634)" \
  python3 tools/test_k01_wing_cut_corner.py

# T-3713. A K01 rear wing may be roofed with the house's own mansard (`roof.kind` "mansard",
# 2115's rear range in the Armour photograph): on the main rear wall, its wall top the main
# eave, the ring stack carried over it and joined into the main one, so a flush side face is
# one slated plane to the wing's rear and the main mansard's dormers may stand on it. Each
# refusal says why.
step "a K01 rear wing carries the house's mansard on over it (T-3713)" \
  python3 tools/test_k01_wing_mansard.py

# T-3006. A K01 front block may round a corner (`round_corner`, 1811's south corner off the
# 1888 plate): a quarter round in the front's stone, coursed on its beds and corbelled to the
# square in its last course, the front and side wall stopped at its tangents; a front pipe may
# stand behind the front's plane only on the round, clear of it. Each refusal says why.
step "a K01 front block rounds a corner in its own stone (T-3006)" \
  python3 tools/test_k01_round_corner.py
# T-3186: or cuts a corner of the main body on a canted face (1901's, both Chicagology
# photographs): the front and its side wall stop at the face, which is a wall of its own with
# its window column, and the cornice, the mansard, the gutter and the curb's cresting turn it.
step "a K01 main body cuts a corner on a canted face, carried through the cornice and the mansard (T-3186)" \
  python3 tools/test_k01_cant_corner.py
# T-3186: a portico's columns carved at the capital (1901's Corinthian shafts, the 1898
# photograph) and a scrolled stoop beside open terraces, its sweep falling straight by `bow`.
step "a K01 portico's capitals carved and a scrolled stoop beside its open terraces (T-3186)" \
  python3 tools/test_k01_porch_capitals_cheeks.py

# T-3093. 1812 Prairie's sign-off keys: a street front's brick toned apart from its side walls
# (`street_front_brick`), a carved band's `interlace` of two crossing straps, and a dress oval's
# `shape: shield`; a record naming none builds as before, and each refusal says why.
step "a K01 front's brick toned, its frieze an interlace, its bosses shields (T-3093)" \
  python3 tools/test_k01_wheeler_signoff.py

# T-3064. A wall gable's pinnacle shaft may stop under its block (1811's north pinnacle off the
# 1888 plate): a band below the face's eave, a scaled stone leaning in from it to the block's
# plinth, and the eave's end dying into that stone. Each refusal says why.
step "a K01 wall gable's pinnacle stops under its block in scaled stone (T-3064)" \
  python3 tools/test_k01_pinnacle_under_block.py

# T-2998. ...and 1801 Prairie's south pavilion's coped stone gable, from the Taylor photograph:
# a K08 projection's roof may be a `gable`, its front carried up between kneelers under raking
# stone copings, a slope from each kneeler to a ridge on its middle run back to the wall, a
# pinnacle on each kneeler and a stone finial on the apex; the front has no eaves and the
# returns' stop on its plane inside the kneelers. Every other roof builds as before, and each
# refusal round it says why.
step "a K08 projection takes a coped stone gable (T-2998)" \
  python3 tools/test_k08_gable.py

# T-2788. ...and what an all-stone house is. A K01 record naming `construction: "stone"`
# lays its K02 stone_front round every face, not a stone front on a brick box. No record
# names it yet (1801 Prairie, T-2789, is the first), so this builds four houses that carry
# a K02 front as all-stone, in memory, and measures them: every wall coursed in the
# record's stone, no brick under the eave, every course on the front's beds (level round
# each corner), a stone flat arch over every opening off the front, no coincident face;
# a quoin bond, a brick bay or a missing stone_front refused; every record as committed
# still brick on its flanks.
step "the K01 kit lays an all-stone house in its K02 stone round every face (T-2788)" \
  python3 tools/check_stone_house_kit.py --check

selftest "…and flanks left in brick, a corner off the front's beds, a headless opening, a doubled face or a refused record built anyway still fails it" \
  python3 tools/check_stone_house_kit.py --self-test

# T-2303. ...and what the 1904 entrances are. The K07 kit's parts are sized in
# data/components/prairie_1904/k07_entrances.json and built by
# generators/archetypes/k07_entrances.py. This rebuilds every variant and measures the
# geometry: the landing level with the threshold, the stair's foot on grade, equal
# risers and goings inside the reconstruction rules' ranges, every step closed, the walk
# clear, a carriage opening through its wall under a bearing lintel, a closed reveal,
# leaves clear of the floor, a hall behind every light, no doubled face, the triangle
# budget, and the specimen GLB the generator's bytes.
step "the K07 entrance kit lands every stair on its threshold and on grade, risers equal, the walk clear (T-2303)" \
  python3 tools/check_entrance_kit.py --check

selftest "…and an unequal riser, an open step, a stoop on the walk, an unbearing lintel or a floating leaf still fails it" \
  python3 tools/check_entrance_kit.py --self-test

# T-2309. ...and what the 1904 trim is. The K09 kit's parts are sized in
# data/components/prairie_1904/k09_trim.json and built by generators/archetypes/k09_trim.py.
# This rebuilds every variant and measures the geometry: every open edge of a piece lying on
# another surface (nothing floats, nothing hangs, nothing over a hole), every closed leaf,
# crocket and finial passing through its host, no doubled face, each piece's relief as the
# data says and never under the floor, radial joints and a centred crown stone, colonnettes in
# order, the panel's leaves inside their field, the hero entrance beyond the rowhouse, the
# triangle budgets, and the specimen GLB the generator's bytes.
step "the K09 carved-trim kit builds every ring, hood, capital, tracery and leaf as seated relief (T-2309)" \
  python3 tools/check_trim_kit.py --check

selftest "…and an even ring, a painted-thin stone, a floating block, a loose leaf, a back face on the wall or a skewed joint still fails it" \
  python3 tools/check_trim_kit.py --self-test

# T-2316. ...and how the 1904 wall heads end. The K10 kit's parts are sized in
# data/components/prairie_1904/k10_cornices.json and built by generators/archetypes/k10_cornices.py.
# This rebuilds every variant and measures the geometry: every open edge of a piece lying on
# another surface (no hanging end, no floating bracket), every closed kneeler, finial, ridge cap
# and iron bar passing through its host, no doubled face, every run turning both corners of its
# face by its own projection, brackets evenly spaced with one at every corner on both faces,
# baluster gaps, no dormer below its roof, cresting posts, budgets, and the specimen GLB.
step "the K10 cornice kit turns every corner and seats every bracket, rail, coping, dormer and bar (T-2316)" \
  python3 tools/check_cornice_kit.py --check

selftest "…and a dropped bracket, a lifted finial, a doubled dentil, a short crown, a sunk dormer or a missing post still fails it" \
  python3 tools/check_cornice_kit.py --self-test

# T-2312. ...and how a 1904 chimney meets its roof. The K15 kit's parts are sized in
# data/components/prairie_1904/k15_chimneys.json and built by
# generators/archetypes/k15_chimneys.py: each stack joined to a K05 roof by the boolean
# union, its flues cut out by the difference. This rebuilds every variant and both tiers
# and measures the built surface: watertight, one shell with its roof, no doubled face,
# no face through another, nothing below the covering, every flue a dark recess of its
# depth, the draught clearance, cricket or back flashing as the width asks, stepped
# flashing on every side, a light tier on the same centre and top, the budget, and the
# specimen GLB the generator's bytes.
starts_first step "the K15 chimney kit seats every stack in its roof as one closed solid, flues recessed and flashed on every side (T-2312)" \
  python3 tools/check_chimney_kit.py --check

selftest "…and a hole, a floating or sunken shaft, an uncut or grey flue, a short stack, a missing cricket or flashing, or a light tier off its stack still fails it" \
  python3 tools/check_chimney_kit.py --self-test

# T-2318. ...and what bounds the 1904 lots. The K11 kit's parts are sized in
# data/components/prairie_1904/k11_ironwork.json and built by generators/archetypes/k11_ironwork.py.
# This rebuilds every variant and measures the geometry: every member a closed solid let into
# what carries it (a picket through its rail, a rail into its post, a post, pier, curb or wall
# past grade), no doubled face, no iron member under the walking-distance shimmer floor, even
# panels inside the clear-gap range, a gate on two hinges that swings into the yard clear of its
# pier with nothing else in its opening, wall piers and coping drip, canopy fall, budgets, the GLB.
step "the K11 ironwork kit lets every member into its carrier, keeps runs out of entrances and nothing under the shimmer floor (T-2318)" \
  python3 tools/check_ironwork_kit.py --check

selftest "…and a lifted picket, a 6 mm rail, a curb across the gate, a one-hinge gate, a flat canopy or a missing pier still fails it" \
  python3 tools/check_ironwork_kit.py --self-test

# T-3206. ...and every worked 1904 house can be walked into. The owner, 2026-10-27: "make sure
# for the future that ... you have their walkways to their house correct and the front
# gate/fence/borders ... others are missing, cant enter, or are just plain wrong". Read off the
# built GLBs and the walker's own footprints: a K14 front walk from the stoop's foot to the
# public walk's inner edge, that crosses the K11 boundary only at a gate or opening, and that no
# solid footprint stands across. The 1600 and 1700 blocks' houses that fail it today are in its
# PENDING list, each naming the lane that fixes it (T-3204, T-3205); a pending house that passes
# fails the gate until it is taken out.
step "every worked 1904 house has a walk from the public walk to its door, through an opening, that the walker can follow and that stands clear of the lawn (T-3206, T-3883)" \
  python3 tools/check_house_walks.py --check

selftest "…and no walk, a fence with no gate on the walk, a walk short of the public walk, a footprint across it, a coping run across it, ground through its flags and a stale PENDING entry are each refused" \
  python3 tools/check_house_walks.py --self-test

# T-2320. ...and what stands at the back of the lot. The K12 kit's parts are sized in
# data/components/prairie_1904/k12_coach_house.json and built by
# generators/archetypes/k12_coach_house.py. This rebuilds the coach house and measures the
# geometry: every open edge lying on another surface (a wall's foot on the ground, its end on
# the wall it meets, a rake on the roof, a leaf on its reveal, the wing on the coach house and
# the house), every strap, beam, coping and cleat passing through its host, no doubled face,
# every elevation closed, every opening cut through its wall, the ramp and the stair at grade,
# no ventilator without a source, budgets, and the specimen GLB.
step "the K12 coach-house kit closes every elevation, cuts every opening through and sets its ramp and stair on grade (T-2320)" \
  python3 tools/check_coach_house_kit.py --check

selftest "…and a wing off its wall, a loose hoist beam, a doubled sill, an open elevation, a painted-on door or a sourceless ventilator still fails it" \
  python3 tools/check_coach_house_kit.py --self-test

# T-2324. ...and how old each of them looks. The K14 condition kit's layers (ground damp, eave
# soot, water trails, chimney plume, mortar, paint, grass edge, path wear) are data in
# data/components/prairie_1904/k14_condition.json, evaluated by generators/archetypes/k14_condition.py.
# This evaluates every layer over every fabric, age and height and holds it to 1904: every tone in
# [floor, 1], nothing cleaner with age but repainted wood, new work clean, a 38-year wall visibly
# older and still its own material, the full-age damp and soot equal to K03's, and the study's
# costs re-derived.
step "the K14 condition kit weathers each building to its own age in 1904, new work clean and nothing a ruin (T-2324)" \
  python3 tools/check_condition_kit.py --check

selftest "…and a black facade, a moss layer, a plume into the wind, a widening trail or a 40-year repaint still fails it" \
  python3 tools/check_condition_kit.py --self-test

# T-1963. The walls' relief is bound by reading the RECORD (route 2 of the photographic
# fabric preparation, docs/GLB-CONTRACT.md § Wall substrates, PROPOSED): which wall is
# clapboard, and how much of the wood's grain its finish lets through. That route's
# stated price is a renderer rule that must stay in step with materials.py, so this runs
# renderers/web/js/wall-grain.js itself over every record and holds it to
# wall_substrate() / wall_finish(), and to the `wall` materials the GLBs actually carry.
step "the walls' relief rule matches the substrate and finish the generators build (T-1963)" \
  python3 tools/check_wall_relief.py --check

selftest "…and a coat read as bare, a vertical board bound as clapboard or a finish_key outranking a coating still fails it" \
  python3 tools/check_wall_relief.py --self-test

# T-1973. The relief maps the walls, roofs, street edge and signboards bind ship as
# lossless WebP beside their PNG masters — boot bytes every visitor downloads, a third
# smaller on the wire. "Lossless" is a claim about pixels, so the gate reads them back:
# every derivative decodes to exactly its master, and none is an orphan.
step "the WebP maps the renderer binds decode pixel-identical to their PNG masters (T-1973)" \
  python3 tools/web_textures.py --check

selftest "…and a missing, lossy, resized, mislabelled or orphaned derivative still fails it" \
  python3 tools/web_textures.py --self-test

# T-2582. The KTX2 beside each drop-in sheet (roof relief, 1904 streets, the ground strip's
# muck), which js/ktx2.js loads in place of the image where the GPU takes a block format.
# KTX2 is lossy by design, so this reads what the renderer relies on, not pixels: the file
# is there and is a KTX2, it is its web map's size, it carries the full mip chain the
# light tier drops the top of, and no .ktx2 sits in the library that no sheet names.
step "every drop-in library sheet carries its KTX2: its web map's size, a full mip chain, no orphans (T-2582)" \
  python3 tools/ktx2_sheets.py --check

# T-3501. ...and the pinned `ktx` those sheets (and every textured GLB) are encoded with
# survives the release asset's 504s: a transient answer is waited out, a 404 and a .deb
# whose sha256 is not the pin are refused at once. Against a local server, with no sleeps.
selftest "…and the pinned KTX-Software fetch waits out a 5xx but refuses a 404 or a wrong sha256 (T-3501)" \
  python3 tools/ktx2_sheets.py --self-test

# T-2299. ...and the relief in them points the way its name says. The 1835 library's
# generator wrote green as -dh/drow, the DirectX sign, into every `normal_gl` and filed
# the OpenGL map as `normal_dx`, as the 1904 street library did until T-2296. Every
# board, log, shingle and signboard binds `normal_gl` through a flipY'd texture, so all
# of it was lit upside down along +V. This correlates both files of all 27 materials,
# and the WebPs the renderer binds, with their own height16's slopes.
step "the 1835 library's normal maps are handed as named, OpenGL and DirectX (T-2299)" \
  python3 tools/check_1835_normals.py --check

selftest "…and a DirectX map filed as OpenGL, the reverse, or a mirrored red still fails it" \
  python3 tools/check_1835_normals.py --self-test

# T-2300. ...and the maps the page derives beside them lie the same way up.
# wall-relief.js's `orl` and frontage.js's board grain are packed from canvas pixels
# (top row first) into a DataTexture, which three uploads unflipped, and are sampled
# on the uv of a normal_gl uploaded with flipY — so until T-2300 every wall's and
# walk's AO, roughness and grain was its relief's mirror along v.
step "the derived wall and board-face maps lie the way their normal_gl does (T-2300)" \
  node tools/check_relief_rows.mjs --check

selftest "…and a packer that writes them in canvas order still fails it" \
  node tools/check_relief_rows.mjs --self-test

# T-1251. The ground's zone table for the same scene. Its street crowns are READINGS
# (data/terrain/e1871_grade_readings.json) put through the spec's own datum
# conversion, its fill is the difference to the committed 1835 heightfield and
# must not come out constant (the ticket's claim that the two epochs are not
# offsets of one another), and its evidence limit is derived here rather than
# carried over from 1835. Every elevation cites a zone the research doc has.
step "the e1871_postfire zone table re-derives from its readings (T-1251)" \
  python3 tools/check_terrain_e1871.py --check

selftest "…and a hand-edited crown, a constant fill or an inherited limit still fails it" \
  python3 tools/check_terrain_e1871.py --self-test

# T-2002. The 1812 ground's zone table, written as an OVERLAY on the 1834 one: every
# 1834 block is carried, excepted, replaced or dropped with a reason, so a block added
# to 1834 later cannot reach the 1812 ground by default. The blocks it authors (the
# lake stage, the spit, the isthmus L240 left open, the live outlet channel, the shore
# north of the spit root, the west-bank ruling T-1286 asked for) cite dossier zones and
# stay inside their ranges, and the effective table resolve() builds carries no work.
step "the e1830_natural zone table accounts for every 1834 block (T-2002)" \
  python3 tools/check_terrain_e1830.py --check

selftest "…and an undecided block, a harbour work carried back or a breached isthmus still fails it" \
  python3 tools/check_terrain_e1830.py --self-test

# T-1738. …and the heightfield that zone table and the scene line generate. The
# field is numpy arithmetic and re-derives byte for byte; the meshes are Blender's
# and are held by their input hash (validate.py --stale) and the fit gates below.
step "the 1904 heightfield re-derives from its zone table and scene line (T-1738)" \
  python3 generators/terrain_gen_graded.py --check

# ...and for the North Branch north of it (T-1072). Two tools write one
# branches.geojson through tools/branches_file.py, and each of these two steps
# also holds the collection's shared fields and its declared feature order, so
# a writer that dropped the other's reach is caught by BOTH of them.
step "the traced North Branch still carries what its generator writes" \
  python3 tools/trace_north_branch.py --check-properties

# T-1078. The North Branch's east bank was short of Wright's inked bank by up to
# 32.7 m at the splice row, because a dry seam cut 402 px of bank wash off the
# channel and the speckle floor threw it away. `tr.seam_wash` puts it back, and
# the repair is only safe in one direction: it must not have bought back the 93 m
# leak into Wabansia's platted lots that `hue_tol` 7 exists to prevent. This holds
# the committed measurement to that — 0 rows west of the inked west bank — and to
# the two trace windows agreeing on the channel's drafted width across the line
# they are spliced on, which is what independently says the repair is right.
step "the North Branch's repaired east bank has not leaked the west one" \
  python3 tools/measure_north_branch_banks.py --check-properties

# T-0862. The NARA/Historic Urban Plans registration is the enabler the whole Wright
# band stands on — at 600 dpi it resolves the Original Town's block numerals where the
# BPL scan does not — and until now `grep -i nara` over this gate returned nothing but
# unrelated Playwright comments. A hand edit to a coefficient, a residual or the
# checksum would have passed every gate this project has, silently moving every reading
# taken through the fit. This is the offline half, the same split trace_river.py makes:
# each control point's residual, the RMS, the axis scales, the rotation, the scan-to-scan
# departures, the scale bar's px-per-foot and each lacuna's ground extent, all re-derived
# from the coefficients and the eight picked points. It re-picks nothing; re-locating the
# correspondences off the raster stays the deliberate second tier.
step "the Wright NARA registration still re-derives from its own control points" \
  python3 tools/check_wright_nara_registration.py --check-properties

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_wright_nara_registration.py --self-test

# T-0792 piece 1. The nine coloured chips of Wright's legend are the only place any
# sheet in this project says who surveyed what ground and when, and three open tickets
# ask to read a wash "against the legend's swatches". This holds the reading offline:
# every pairwise chip distance re-derives from the committed medians, the grouping into
# separable colours re-derives at the committed threshold, each band's local metres
# re-derive through the committed affine, and the one chip-to-ground claim — that every
# committed side of section 16 falls inside chip 5's band — re-derives from the blocks
# file's own anchor. The REFUSAL is gated too: if a future edit ever made the nine chips
# look separable, the step says so, because the two ambiguous swatches are refused on
# exactly that arithmetic.
step "Wright's legend chips still refuse what they cannot separate" \
  python3 tools/read_wright_legend_swatches.py --check-properties

selftest "…and that reading's assertions still fire when broken" \
  python3 tools/read_wright_legend_swatches.py --self-test

# T-0795. The whole-sheet watercourse count, and what it costs to be wrong about it:
# the audit's headline is that Wright draws ONE watercourse that is not the river, so
# every number it rests on has to stay re-derivable or the count becomes an assertion.
# Offline half — the two bank re-entrant picks carried through the committed affine and
# checked against the E-ranges the traced 1834 waterline gives for the La Salle and
# State Street mouths, the station count against the committed centreline, the scale
# against the fit's axes, and every id the audit names against the terrain that holds
# it. The raster half is `--check-sheet` and needs Pillow and numpy, which this gate
# does not have.
step "Wright's whole sheet still counts one watercourse that is not the river" \
  python3 tools/audit_wright_watercourses.py --check-properties

selftest "…and that audit's assertions still fire when broken" \
  python3 tools/audit_wright_watercourses.py --self-test

# T-1080. The second, INDEPENDENT read of that one watercourse — off the 600 dpi NA/HUP
# sheet under its own registration, where `north_side_slough` was traced off the BPL
# master scan. It began life as a road record and the road was withdrawn: the two
# readings are one feature, and this is the only cross-check that record has. `--check`
# re-derives every metre, and the identity figure with it, from the committed pixels
# without opening the raster, so the gate can ask it. The raster half is `--check-sheet`
# and needs Pillow and numpy, which this gate does not have.
step "the NA re-read of the north-side slough still lands on the committed centreline" \
  python3 tools/read_north_side_slough_na.py --check
# T-1630. The same instrument on the South Division bank: the committed waterline from the
# bend to past the La Salle mouth, measured against the bank Wright INKED on the NA/HUP
# sheet, and the swell the owner reported measured inside each 1834 sheet separately so no
# registration enters it. The master scan cannot be re-fetched (its pin refuses the bytes
# BPL now serves), so this is the only check that record has. `--check` re-derives every
# metre offline from the committed pixel stations; the raster half is `--build`. The step
# also holds the reading's own VERDICT — if a later edit moves the committed bank off
# Wright's ink, the prose here would still read correctly and only this would notice.
step "the South Division bank still stands on Wright's inked bank" \
  python3 tools/read_south_bank_swell_1834.py --check
selftest "…and that reading’s gate still fires when its figures are broken" \
  python3 tools/read_south_bank_swell_1834.py --self-test
# T-1101. The nine chips, put on the ground. Seven of the nine tracts are polygons now —
# every one of them re-derived here from geometry this project already committed, never
# traced off a wash — and the two that name no tract are REFUSED, with the number that
# would change the refusal attached. This step rebuilds all seven rings from their own
# inputs and re-takes all 116 band verdicts from the band centroids the record carries,
# so a street line that moves, a section corner that drifts, a seating that is re-fitted
# or a grade quietly upgraded is a failure here rather than a claim nobody re-checked.
# The REFUSALS are gated too, for the same reason the swatch step gates its own: if a
# later edit gave Wabansia colour evidence it does not have, or handed one of the unnamed
# chips a polygon, the prose would still read correctly and only this would notice.
step "the nine survey tracts still stand where their committed ground puts them" \
  python3 tools/build_survey_tracts.py --check-properties

selftest "…and the tract layer's assertions still fire when broken" \
  python3 tools/build_survey_tracts.py --self-test

# T-1104. The tract layer names who surveyed the ground; the register names who bought it,
# and since T-0609 it has been on the ground. This joins them, and the join is where two
# committed files can quietly stop agreeing: a section corner that drifts, a seating that is
# re-fitted or a school-section block that moves changes which polygon a parcel falls in
# WITHOUT changing either file's own gate. So every share is re-clipped here from the
# committed rings and compared to the last decimal. The prose claims are gated as numbers
# too — that none of the seven 1830 canal entries touches the Original Town, that no row
# refused for being off the modelled ground names one of the four carried sections, and
# that the town-plat lots are still refused rather than sorted on a guess at their code.
step "the register's parcels still fall on the same survey tracts" \
  python3 tools/sort_land_sales_onto_tracts.py --check

selftest "…and the clip, the precedence clause and both refusals still fire when broken" \
  python3 tools/sort_land_sales_onto_tracts.py --self-test

# T-1082. The swatch reading above is of the NA/HUP facsimile; the North Branch's
# disputed bank wash is on the BPL master, and the same nine chips are not the same
# nine colours on the two sheets. This holds the master-side reading offline: the
# chips' pairwise separations and their grouping re-derive from the committed
# medians, each stretch's dilution rays re-derive from its band and paper colours,
# each verdict re-derives from the stated rule, and the stretches themselves are
# read from the bank baseline rather than re-declared. BOTH REFUSALS ARE GATED —
# if a future edit ever made the two sheets' chips agree, or put a facsimile band
# on this reach, or identified the east stretch's colour, the step says so, because
# those are exactly the three things docs/RESEARCH/north_branch_wabansia.md § 5
# refuses on.
step "the North Branch's bank wash is still a colour the legend cannot name" \
  python3 tools/read_north_branch_bank_wash.py --check-properties

selftest "…and that reading's assertions still fire when broken" \
  python3 tools/read_north_branch_bank_wash.py --self-test

# Runs early and costs milliseconds, because the fault it catches is cheap to
# make and expensive to ship: on 2026-08-24 three conflict-marker lines rode a
# merge into docs/LIBERTIES.md, compiled into data/liberties.json, published to
# the mirror and PROMOTED TO PRODUCTION, where a visitor opening L180 or L181
# read `# the liberties gate asks whether the markdown and the compiled JSON agree, and
# they agreed perfectly — both carried the same garbage.
step "no committed file carries a conflict marker" \
  python3 tools/test_no_conflict_markers.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/test_no_conflict_markers.py --self-test

# T-0820, and it sits here because it is the same fault as the line above: a
# merge that kept both sides. `dev` went red TWICE on 2026-09-05 on a duplicated
# id — two branches minting ticket T-0739, then a second byte-identical
# `west_water` in data/streets/1835.json from a branch cut before the first one
# landed — and a third came the same evening from an agent staging a `UU` with
# `git add -A`. None was caught on the branch that wrote it; all three were found
# by this script running against dev AFTER the merge, which is the expensive
# place to find anything, because the dev gate is the base every open PR
# inherits. One duplicate parked nineteen PRs behind a red they had not caused.
# It is worse now than it was then: dev carries a ruleset requiring `gate`, so a
# red dev no longer discourages merging, it forbids it.
#
# The rule is DISCOVERED, not listed — it applies wherever the shape appears (a
# list of two or more objects that all carry an `id`), so a list added tomorrow
# is covered without anybody remembering to register it. 2,835 files, 0.6 s.
# T-0829 extended it to lists of STRINGS — provenance, coverage, citations — which
# carry no `id` for the rule above to read: every one is held as a set unless the
# tool's MULTISETS table names it (one element per row, rows allowed to agree).
step "no committed list carries the same id, or the same string in a set, twice" \
  python3 tools/check_unique_ids.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_unique_ids.py --self-test

# NO DERIVED FIGURE HAS ITS LAST DIGIT DECIDED BY ACCUMULATION ORDER (T-1486). `sum()`
# adds left to right and drifts a few parts in 10^15 — nothing on a height or an easting
# until the true value sits exactly on the rounding boundary, at which point the drift,
# and not the measurement, prints the last digit. Two gated writers flapped their
# committed output between this loop's machine and CI's for that reason (T-1477): a
# ground reading that printed a mean OUTSIDE its own min and max, which rounding being
# monotonic says is impossible, and twenty block centroids sitting precisely on the 2 dp
# boundary because Kinzie's Addition is platted in feet. Measuring it found the cause the
# fix had only guessed at: CPython 3.12 compensates `sum()` for floats and 3.11 does not,
# and chicago-4d-check.yml pins 3.11 — so the same code on the same data genuinely
# printed a different digit in CI than on the machine that committed it. This step keeps
# the sweep swept (an AST census, because four of the sites put `round(` and `sum(` on
# different lines and no grep can see them), re-adds the committed aggregates whose
# components are committed beside them and reports any figure sitting within a part in
# 10^12 of its boundary, and mutation-tests the min-max-mean refusal by restoring the
# uncompensated sum and watching it fire.
step "no derived figure is rounded by accumulation drift" \
  python3 tools/check_exact_sums.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_exact_sums.py --self-test

# THE STRUCTURE FUNCTION VOCABULARY IS CLOSED (T-1311). `function.value` was a free
# string and 384 records had spelled it 109 ways — three of them the same word twice
# (`blacksmith_shop` and `blacksmith shop`, `store_residence` and `store-residence`,
# two spellings of the cooper/wheelwright shop). The signage rule, the yard goods,
# the street-edge furniture and the register's occupation crosswalk all match this
# value EXACTLY, so a second spelling is a trade those rules cannot see: closing the
# vocabulary gave nine anonymous roofs a WRITTEN refusal apiece in three derived
# layers that had simply not noticed them. `data/structures.schema.json` carries the
# vocabulary and validate.py refuses a value outside it; this asks the two questions
# the schema cannot — that every committed value is its own canonical form under the
# folding rule, and that no OTHER copy of the vocabulary has gone stale against it
# (the signage rule's trade names, the card's FUNCTION_WORDS, where `store-residence`
# sat as an unreachable branch for as long as the free string existed).
step "every structure function is a term of the closed vocabulary" \
  python3 tools/normalise_structure_function.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/normalise_structure_function.py --self-test

# THE QUEUE'S MERGE DRIVER. QUEUE.md is reconciled by tools/merge-queue.mjs —
# ours' order, theirs' closes and theirs' new tickets — because a text merge of
# a re-ranked queue against a branch that closed tickets conflicts on every hunk,
# and `union` would hand back both orderings with every ticket twice. Landing one
# re-rank on 2026-09-04 cost four merges of dev and four hand reconciliations.
selftest "the QUEUE.md merge driver still does what .gitattributes promises" \
  node tools/merge-queue-selftest.mjs

# T-0817, AND IT IS A GATE BECAUSE A DRIVER CANNOT REACH FAR ENOUGH. The ranking
# has been lost three times: 2026-09-04 ("the queue got massively reordered"),
# again on 2026-09-05 via PR #801 — a branch cut long before the re-rank, which
# took dev from the restored 415-line file back to the 2026-08-30 revision — and a
# third time to the drain band (#909). The driver above REFUSED the #801 merge and
# it made no difference, for the reason T-0817 names exactly: GitHub does not run
# this repository's merge drivers, so a squash-merge on the server never loads one.
# The driver protects a local `git merge` and cannot protect the thing that lands.
#
# check.sh is the required `gate` on dev's ruleset, so this refuses the merge
# BUTTON, which is the only place the regression actually arrives. What it asserts
# is not a judgement about ranking — it is that every re-rank the base already
# records is still present in the compact tickets/QUEUE_ORDER.md ledger. A branch
# missing one predates it, and merging it would put the old order back.
step "the owner's queue ranking has not gone backwards" \
  node tools/check_queue_order.mjs

# THE CHANGELOG-ENTRY GATE ANSWERS THE RIGHT QUESTION ABOUT THE RIGHT FILES, and
# until 2026-09-13 nothing tested that it did. `check-changelog-entry.mjs` runs
# only from the PR workflow (its own header says why: the nightly bake regenerates
# data/ and a gate inside check.sh would fail every bake), so its behaviour was
# never exercised anywhere — and it was the commonest cause of a red PR that day.
# Not for being strict about the town: `tools/dev-smoke-state.json` is T-0216's
# register of smoke RESULTS and sits under the watched `tools/` prefix, so a run
# that filed its readings — which AGENTS.md REQUIRES — drew a red gate for obeying
# the contract. #1264 and #1269 were red with that file as the only watched path
# they touched, and the same hand-written `Changelog: none` trailer had been added
# to #1090, #1108, #1126 and #1247 two days earlier. #1255 is NOT that shape and
# stays red correctly — it changed smoke_renderer.mjs too — which is the case the
# test's last two assertions pin.
#
# The exemption fixes it once; this keeps it fixed, and holds the gate's other
# answers while it is there — an exemption list is exactly the kind of edit that
# quietly widens. It asserts the gate STILL BITES on a real change with no entry,
# that the opt-out still needs a reason, and that a moved BASELINE beside the smoke
# register is NOT exempt, because a baseline is a claim about the town.
step "the changelog-entry gate exempts a smoke reading and still bites on a change" \
  node tools/test_changelog_entry_gate.mjs

selftest "…and its own assertions still fire when broken" \
  node tools/check_queue_order-selftest.mjs

# THE CHANGELOG'S MERGE DRIVER. Same reasoning, higher stakes: this file's history
# is seven repairs long, five of them in one day when `union` spliced one entry
# into another and left valid JavaScript nobody noticed. The driver never works
# below entry granularity, and REFUSES if both sides edited one shipped entry.
selftest "the changelog merge driver still does what .gitattributes promises" \
  node tools/merge-changelog-selftest.mjs

# T-0831. THE BUILD PRODUCTS' DRIVER, AND THE LEDGER'S. The measurement that
# bought these: PR #906 was open seventy minutes, `dev` moved FIVE times under it,
# and all five merges conflicted — always in generated files, never once in the
# substantive diff. #894 and #850 record the same, #850 pricing a lap at ~19
# minutes of verification during which dev took three more merges. Keeping ours is
# safe on those five because the gate ALREADY refuses each of them stale
# (ticket.mjs check, test_ticket_mirror.mjs, check_published.mjs), so the conflict
# was never what protected them.
#
# The half worth testing hardest is the file that is NOT one of them:
# tools/dev-smoke-state.json sits in the same conflict set and is an append-only
# ledger whose rows carry no id and which no step here reads — "keep ours" would
# have dropped the other side's readings silently. The suite proves no reading is
# ever lost, and ends with a REAL git merge, because a driver that works perfectly
# and is never invoked looks exactly like no driver at all.
selftest "the build-product and smoke-ledger merge drivers do what .gitattributes promises" \
  node tools/merge-generated-selftest.mjs

# T-0833. THE LAP THAT USES THEM. Every driver above only ever protects a LOCAL
# merge — git keeps a driver's command out of tracked content, so GitHub loads
# none of them and reports a conflict a clone does not have (measured on PR #940).
# Six PRs stood open against dev on 2026-09-13, all six called conflicting by
# `git merge-tree`, and on only four files: changelog.js (6), QUEUE.md (6),
# dev-smoke-state.json (5) — all three driver-covered — and assets/manifest.json
# (1), which is a real one. tools/drain.mjs is the clone that can apply the first
# three and hand back the fourth, and what is tested hardest is the handing back:
# a batching tool that quietly picks between two research claims looks exactly
# like one that works. The suite asserts the refusal exits non-zero and LEAVES THE
# MARKERS, which is the property a person actually uses.
selftest "the drain lap still refuses every conflict its drivers do not cover" \
  node tools/drain-selftest.mjs

# ADVISORY, NEVER A FAILURE. .gitattributes can declare `merge=queue` but cannot
# say what `queue` runs — git keeps a driver command out of tracked content on
# purpose. So each clone registers it once, and a clone that has not is NOT
# broken: git falls back to the ordinary text merge, which is what this repo did
# before the driver existed. Say so and move on.
MISSING_DRIVERS=""
for d in queue changelog generated smokestate; do
  [ -z "$(git config "merge.$d.driver" || true)" ] && MISSING_DRIVERS="$MISSING_DRIVERS $d"
done
if [ -n "$MISSING_DRIVERS" ]; then
  printf '\033[33m   note: this clone has not registered the custom merge driver(s):%s\033[0m\n' "$MISSING_DRIVERS"
  printf '\033[33m         those paths will conflict the old way until you run:\033[0m\n'
  printf '\033[33m           bash chicago/4d/tools/setup-merge-drivers.sh\033[0m\n'
  # Worth saying once rather than leaving to be rediscovered: registering
  # `generated` is what stops BOARD.md, tickets.json x2, build.json and
  # walk/index.html conflicting on EVERY merge (T-0831 — five for five on #906).
fi

# Anonymous reconstruction infill is authored as a compact parcel recipe, then
# expanded to ordinary one-file-per-structure records and visibly flagged GLBs.
# Both derivations must stay reproducible without Blender.
step "inferred infill records match the 665-roof programme" \
  python3 tools/generate_inferred_infill.py --check

step "North Division initial parcel matches its reviewed recipe" \
  python3 tools/generate_north_infill.py --check

step "West Division approaches parcel matches its recipe" \
  python3 tools/generate_west_infill.py --check

# T-1773: the West Division's second freight roof, at Lake and West Water. Its own
# generator because the West grid is unscheduled (reconcile_665.py, T-1455) and the
# block parcels cannot deal onto it; the record re-derives from its recipe and the
# validator is proved by breaking it. T-2150 adds the second recipe: the F2 the schedule
# dealt to plat block 50, seated on block 51's West Water corner at Washington Street on
# the policy's `bank_landing` clause, and the validator refuses it beyond that reach.
step "West freight roofs on West Water match their recipes" \
  python3 tools/generate_west_freight.py --check
selftest "…and its validator refuses bad ground" \
  python3 tools/generate_west_freight.py --self-test

# T-2022: the North Division's seventh freight roof, on the North Water bank at LaSalle.
# Its own generator because North Water is graded `light` and the block parcels refuse a
# warehouse there; it stands on the policy's `bank_landing` clause, the record re-derives from
# it, and the validator is proved by breaking it.
step "North freight roof on the North Water bank matches its recipe" \
  python3 tools/generate_north_freight.py --check
selftest "…and its validator refuses bad ground" \
  python3 tools/generate_north_freight.py --self-test

# T-2269: the South street line's owed lumber shed, on the South Branch's east bank south of
# Washington. Off the plat, on the placement policy's `lumber_landing` clause; the record
# re-derives from the recipe, and the validator is proved by breaking it.
step "South Branch lumber shed matches its recipe" \
  python3 tools/generate_south_lumber.py --check
selftest "…and its validator refuses bad ground" \
  python3 tools/generate_south_lumber.py --self-test
# T-2268: two of the South street line's owed freight roofs, on the South Branch's east bank
# between Madison and Washington. Off the plat, because no South Water lot is free and the
# Dearborn reach takes no more; they stand on `bank_landing`, the records re-derive from the
# recipe, and the validator is proved by breaking it.
step "South freight roofs on the South Branch bank match their recipe" \
  python3 tools/generate_south_freight.py --check
selftest "…and its validator refuses bad ground" \
  python3 tools/generate_south_freight.py --self-test

step "Canal approach trade roofs match their bounded recipe" \
  python3 tools/generate_canal_approach_trade.py --check
selftest "Canal trade placement refuses collisions and missing ground" \
  python3 tools/generate_canal_approach_trade.py --self-test
# T-3605: the Lake and Dearborn street faces round the first Tremont House, built to the
# Gifford drawing the Tremont was photo-matched to (L-number in docs/LIBERTIES.md).
step "Gifford street-face roofs match their photo-matched recipe" \
  python3 tools/generate_gifford_street_faces.py --check
selftest "…and its validator refuses overlaps and roofs off the frontage" \
  python3 tools/generate_gifford_street_faces.py --self-test
# T-3605 phase 2: the commercial core's block fronts filled toward 70 % at the density the
# Gifford drawing shows (L-core-row-fill-3605).
step "Commercial-core row-fill stores match their measured fronts" \
  python3 tools/generate_core_row_fill_1835.py --check
selftest "…and its validator refuses stores on one spot or off the frontage" \
  python3 tools/generate_core_row_fill_1835.py --self-test
step "Canal trade roofs have existing keepers without invented homes" \
  python3 tools/canal_approach_occupancy.py --check
selftest "Canal trade occupancy preserves identities and lodging constraints" \
  python3 tools/canal_approach_occupancy.py --self-test

# T-1816: the anonymous-roof generators above deal every anonymous roof's finish, paint, roof
# condition and age through ONE rule — whose house it is — and each record says so in
# `reconstruction.fabric_basis`. The rule re-reads every record against itself, and its
# self-test proves no class can deal the Sauganash's white paint or a finish off the sheet.
step "every anonymous roof's finish is the fabric-by-household rule's" \
  python3 tools/fabric_rule_1835.py --check
selftest "…and the rule refuses white paint, off-sheet finishes and drift" \
  python3 tools/fabric_rule_1835.py --self-test

# KINZIE'S ADDITION'S STREET GRID, in two halves for the reason tools/trace_river.py
# is in two halves: the reading's own re-read opens a 5050 x 6628 raster and costs
# about half a minute, which a per-commit gate may not spend. What runs here is the
# cheap half — every metre committed in the trace re-derives from the pixels
# committed beside it, through the committed affine, and the eleven street lines
# re-derive from the module that trace measures. The raster half is
# `--check-sheet` and the PR runs it.
step "Kinzie's Addition's street reading re-derives from its own pixels" \
  python3 tools/read_kinzie_addition_streets.py --check

step "Kinzie's Addition's street lines re-derive from the module they are seated on" \
  python3 tools/seat_kinzie_addition_streets.py --check

# And the numbers in the cells those streets leave. The reading is a table of 52
# figures and a table is a list somebody typed, so this re-derives it twice over: the
# cell boxes come from the street trace above rather than from numbers of their own,
# and the run itself is re-derived from the boustrophedon rule, written independently
# of the table it checks. The raster half is `--check-sheet` and the PR runs it (T-1061).
step "Kinzie's Addition's block numerals re-derive from the reading and the run" \
  python3 tools/read_kinzie_addition_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_kinzie_addition_numerals.py --self-test

# AND THE LOT LINES INSIDE THOSE CELLS (T-1741). Same raster, same registration, same
# cell boxes — what is added is which cells Wright rules into lots and which he leaves
# whole. The reading is what lifted the Addition's blanket `lot_subdivision_withheld`,
# so it is gated at the same strength: every cell re-derives from the committed pixels
# or the cut standing on it is not the cut the sheet draws.
step "Kinzie's Addition's lot lines re-derive from the committed pixels" \
  python3 tools/read_kinzie_addition_lots.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_kinzie_addition_lots.py --self-test

# THE NORTH DIVISION'S SEVEN BLOCK NUMERALS (T-1088). The reading lives in
# data/traces/thompson_block_numbering.json; what is gated here is the CITATION — every
# crop region it cites is re-cut from the committed street lines by the same rule, so a
# street that moves invalidates the crop rather than silently outliving it.
step "the North Division numeral crops re-cut from the committed street lines" \
  python3 tools/read_north_division_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_north_division_numerals.py --self-test

# THE WASHINGTON-MADISON TIER'S SEVEN BLOCK NUMERALS (T-1094), gated for the same reason.
# Three of each box's four sides are a committed line; the fourth pair is the flanking
# north-south lines continued south along their own bearing, because they stop at y = -400.
# The gate re-cuts every box and also checks that each read window still lies inside the box
# it is cited under — block 52's declared overhang included.
step "the Washington-Madison numeral crops re-cut from the committed street lines" \
  python3 tools/read_washington_madison_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_washington_madison_numerals.py --self-test

# THE WEST DIVISION'S EIGHTEEN BLOCK NUMERALS (T-1098, out of T-1095), the last eighteen
# of the fifty-eight and the ones that had no control at all. Four boxes are flanked by
# two committed lines; the six tier lines are committed but clipped at east -320 m and are
# continued WEST along their own bearings; and the two flanks Jefferson and Des Plaines
# would give are `clinton` stepped one and two modules west, because when these eighteen
# numerals were READ both streets stood refused for want of modelled ground. T-1430 has
# since seated them, 8.70 m and 8.22 m from where the step puts them, and the crops still
# come off the step: they are citations of a reading already taken, and re-cutting them
# would re-read eighteen numerals to no purpose. What the seating changes is what the
# agreement MEANS — two instruments agreeing, rather than one licensing the other. The gate re-cuts every box,
# checks every read window still lies inside the box it is cited under, re-measures the
# three agreements that licence the step, and asserts the boustrophedon ACROSS the blocks
# other tickets already read — so a numeral misread here breaks against T-0788's 28 29 and
# T-1094's 52 rather than quietly standing alone.
step "the West Division numeral crops re-cut from the committed street lines" \
  python3 tools/read_west_division_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_west_division_numerals.py --self-test

# AND THE FIGURES INSIDE THOSE BLOCKS, read off the Thompson plat itself (T-0689). T-0444's
# acceptance point 1 asked for the West Division's lot dimensions and lot-counts to be read
# off the sheet rather than carried west from the South Division; #681 answered the rest of
# T-0444, said point 1 was still owed, and the ticket closed without it. The reading is
# `data/traces/thompson_west_division_lots.json` — 22 blocks, 203 lots, every figure citing
# the pixel region of the committed PNG it was read on. The gate holds the reading to that
# sheet's sha256 (a re-scan invalidates all 22 blocks' citations at once), refuses any West
# Division frontage of 80 ft — the South Division's figure, and the exact inference the
# ticket exists to keep out — and asserts THE CLOSURE: 180 + 18 + 180 off the block faces
# and the legend, and 5 x 75 3/5 off a margin, are 378 ft apiece from inputs that share
# nothing, so the block is square and the 458 ft module comes back from figures.
step "the West Division's lot figures still answer for the sheet they were read on" \
  python3 tools/read_west_division_lots.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_west_division_lots.py --self-test

# BLOCKS 14 AND 15, THE LAST TWO OF THE FIFTY-EIGHT (T-1099). They were refused for want of a
# street, and the street was there: Market Street flanks both, and the fourth side is Carroll
# continued east along the bearing of its own committed path. The same correction settles the
# collision T-1098 found — block 7's box took Market's own southern endpoint for its south,
# because block 7 is the one block in its tier with a single flank, and so reached 89 m past
# itself and cited a crop with TWO block numerals in it. The gate re-cuts both boxes, checks
# each read window lies inside the box it is cited under, and asserts directly that neither
# block's numeral lies inside the other's crop.
step "blocks 14 and 15 re-cut from Market Street and Carroll continued east" \
  python3 tools/read_wolf_point_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_wolf_point_numerals.py --self-test

# WABANSIA'S EAST-WEST STREETS, split the same way and for the same reason (T-1068).
# The cheap half re-derives every metre of the seven corridors from the pixels committed
# beside them, through the same NA affine, and re-derives the module and the Kinzie
# cross-check from those metres — so a hand-typed corridor width, a street moved out of
# Wright's north-to-south order, or a corridor centre that has wandered outside the crop
# its name was read in fails here. The raster half is `--check-sheet` and the PR runs it.
step "Wabansia's street reading re-derives from its own pixels" \
  python3 tools/read_wabansia_streets.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_wabansia_streets.py --self-test

# AND THE FIGURES IN THE CELLS THOSE CORRIDORS LEAVE (T-1074). Wabansia's tiers come
# from the street trace above and its COLUMNS are measured by the numeral reading itself,
# because Wright letters no north-south street here. So this re-derives the reading twice
# over, as T-1061 does for the Addition: every cell box is built from the committed
# corridors and column rules rather than typed, and the run 59-79 is re-derived from the
# boustrophedon rule written independently of the table it checks. A hand-typed figure, a
# crop that has left its own cell, a lot divider that has drifted far enough off a block's
# midpoint to be a street, or a closed gap where blocks 55-58 are unaccounted for all fail
# here. The raster half is `--check-sheet` and the PR runs it.
step "Wabansia's block numerals re-derive from the reading and the run" \
  python3 tools/read_wabansia_block_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_wabansia_block_numerals.py --self-test

# AND THE STRIP BETWEEN THAT GRID AND THE WATER (T-1077). The water-lot tract is a wedge,
# not a grid: its lot rules run with the river and its west boundary runs north-south, so
# a rank exists only south of the y where the two have drawn far enough apart for one.
# This re-derives that — every rank's north tip is solved for from the committed rules
# rather than typed — along with the run 1-22 the sheet closes, the two-figure gap it does
# NOT close, the lot module measured independently in three ranks, and the two named
# corridors that cross the strip rather than front the river. A figure guessed into the
# obliterated corner, a rank rule taken off a lot line, a refused figure quietly placed or
# a pinched figure upgraded to `documented` all fail here. The raster half is
# `--check-sheet` and the PR runs it.
step "Wabansia's water-lot strip re-derives from its rules and the run" \
  python3 tools/read_wabansia_water_lots.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_wabansia_water_lots.py --self-test

# AND THE SEATING OF ALL THREE (T-1070). The three readings above are pixel statements
# and each says in its own words that it authors no ground; this is the step that does.
# It re-derives every committed Wabansia street line, and the block grid's outline, from
# those pixels and the committed `kinzie` line — so a hand-nudged endpoint, a corridor
# moved off its rule, a changed corridor width or a street quietly carried east into the
# committed water all fail here. The seating is a translation north and not a fit: no
# control point stands within 900 m of this tract and none is invented.
step "Wabansia's streets re-derive from the readings and the committed Kinzie line" \
  python3 tools/seat_wabansia_streets.py --check

# T-1085, and it is the seam that step above hangs from. `kinzie` is committed off the
# Thompson plat and stops at the town's west line; Wright rules and letters the same
# street across the whole of Wabansia, so the reach west of local east -320 is carried as
# its own record — a different claim about wear, about traffic and about what attests the
# geometry, on the same line. This holds the reach to its two readings AND to the two
# things that would quietly invalidate the seating above: that it still meets `kinzie` at
# the seam, and that it adds no bend to the plat line. A bend there moves platted lot
# lines the whole length of the street and re-scores the corridor-intrusion count, which
# is why the carry is a record beside the line and never a vertex inside it.
step "Kinzie Street's Wabansia reach re-derives, meets the committed line and bends nothing" \
  python3 tools/carry_kinzie_west.py --check

# T-1443, and it is the same argument turned through ninety degrees. `carroll`, `fulton`,
# `lake`, `randolph` and `washington` all stopped at local east -320 — a clip that was
# this reconstruction's own extent and never a claim about the street, as `fulton`'s own
# note said. T-1416 built the field out to east -705 and T-1430 seated `des_plaines`, so
# both reasons are gone and the five are carried to that street. This holds the carry to
# the two things that would quietly invalidate it: that each reach is the committed line
# EXTENDED and not re-fitted — the old west vertex stays on the new line, so no platted
# lot line moves and no corridor is re-cut — and that every metre of it stands on dry
# modelled ground. `fulton`'s two surviving intersections west of the clip are the
# corroboration and they are re-measured here, not quoted.
step "the West Division's five tiers re-derive to Des Plaines, bend nothing and stand on dry ground" \
  python3 tools/carry_west_tiers_west.py --check

# THE KINZIE BLOCK, split the same way and for the same reason. The cheap half
# re-derives the block's ground from the four committed streets, the lot-rule
# counts from the peaks committed beside them, the answer about the modelled
# ground from the committed heightfield meta, and the phrase search over the
# committed research corpus — so a hand-edited count or a page that starts
# saying "Kinzie Block" fails here. The raster half is `--check-sheet`.
step "the Kinzie Block's reading re-derives from its own pixels and the corpus" \
  python3 tools/read_kinzie_block_name.py --check

# THE MICHIGAN ST TRACT north of Kinzie Street, split the same way for the same reason
# (T-0796). The cheap half re-derives every metre, every corridor, both identifications
# and the section arithmetic from the pixels and RGB triples committed beside them,
# through the committed affine — so a hand-edited number, a moved border or a retouched
# swatch fails here. The raster half is `--check-sheet` and the PR runs it.
step "the Michigan St tract's reading re-derives from its own pixels" \
  python3 tools/read_michigan_st_tract.py --check

# ...and the SEATING of that reading (T-1075). The reading is in the sheet's own fit; the
# four street lines and the polygon this project committed are that ladder hung on
# `michigan_north` and `market_north`. Two files hold one statement again, and this one has
# a standing temptation behind it: the seating stands 38.5 m north of where the sheet draws
# the tract, so a later pass that "corrects" a line back toward the drawn position, or
# nudges either datum street for an unrelated reason, would silently detach the tract from
# the argument its own notes go on making. The gate recomputes all of it every run.
step "the Michigan St tract is still seated on the two committed lines it was hung from" \
  python3 tools/seat_michigan_st_tract.py --check

# THE WATER LOTS (T-1063) take BOTH halves here, unlike the street reading above, for
# one measured reason: the re-read costs 2.1 s rather than half a minute. It walks one
# 930-pixel line and scans a twenty-pixel band beside it, where the street reading
# profiles five windows of a million pixels each. A gate that can afford the raster
# should spend it — the cheap half only proves the file is self-consistent, and the
# expensive half is what proves it is still what the sheet says.
step "the water-lot strip's metres re-derive from the pixels committed beside them" \
  python3 tools/read_kinzie_addition_water_lots.py --check

step "…and the strip still reads the same off the sheet" \
  python3 tools/read_kinzie_addition_water_lots.py --check-sheet

# The block parcels are the same shape of derivation with one difference worth the
# extra step: they author no coordinates at all. Every metre comes from the committed
# lot polygons, so a hand-nudged building would show up here as drift rather than as a
# plausible-looking number sitting beside a derived grid.
starts_first step "platted block parcels match their recipe and the committed lots" \
  python3 tools/generate_block_infill.py --check

# T-2133 (of T-1684). The cross-street term — a roof fronting its corner lot's SIDE
# street — is dealt by no recipe slot yet, so `--check` above never reaches it. This
# stands synthetic roofs on Dearborn and State and holds them to the lot, corridor and
# bearing gates, then breaks it five ways: an interior lot, a workshop on light State,
# a workshop where Lake outranks Dearborn, a yard building, a street that bounds no face.
selftest "…and a roof can front its corner lot's side street, and every refusal fires" \
  python3 tools/generate_block_infill.py --self-test

# A frontage entry declares the lots its party-line run stands across, and until T-0429
# nothing measured whether it did. That entry's run was anchored on the east end of its
# own strip and packed back west until the roofs ran out, which happened two lots short
# of the west end it had declared — and the declaration is read by three different files
# for three different purposes, so an untrue one is not inert. This re-derives the reach
# of every run in the town off the committed footprints and the committed plat, and the
# three South Water entries it cannot correct without moving a roof are conceded BY NAME
# in the tool with the measurement that found them (T-0449).
step "every frontage run stands across the lots its recipe declares" \
  python3 tools/measure_frontage_declaration.py --check
selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_frontage_declaration.py --self-test

# The note on every unit of a party-line row makes geometric claims — which street, how
# far back, which wall the anchor fixes and where — and the regeneration gate above
# cannot catch a wrong one: it re-derives each record FROM the same template, so a
# template that names the wrong wall re-derives the wrong wall perfectly. T-0189 and
# T-0208 were both found by a person reading the file. This reads the prose and holds
# each claim to the committed footprint and the committed plat (T-0239).
step "every party-line note says what its placement did" \
  python3 tools/check_frontage_notes.py --check
selftest "…and a note naming the wrong wall still fails" \
  python3 tools/check_frontage_notes.py --self-test

# The residents manifest is DERIVED, and now it is gated like one (T-0715). Four
# minting passes and four rewriting passes each rebuilt the SLICE of
# data/residents/index.json they owned and left the rest verbatim, so a household no
# pass owned could be regraded elsewhere and keep a row saying something else for
# ever - and the counts, summed from the rows, inherited the error. Landing #797
# found 18 such households by hand. This re-derives every row and every derived
# count from data/residents/households/*.json and fails if the committed file is not
# what the derivation produces.
#
# T-1144 acceptance 6 put the REDIRECT TABLE under the same rule. `merged` is one
# row per card folded onto another, it is the only way a retired id resolves, and
# it was the one list here nobody re-derived - so it had drifted both ways:
# `hh_vanderbogart_h` (T-0842) had a record and no row, so the id resolved to
# nothing while its own note said the table redirected it, and
# `hh_blanchard_gantry` was carried under `C7` after T-0993 minted `C8` for that
# fold, naming a reader the compound-surname rule for a middle-name argument. Both
# are now derived from data/residents/merged/*.json, and on top of the tally this
# refuses a redirect that does not ARRIVE - a target that is not a live card, a
# person in no card, a redirect onto another retired card, a retired id shadowing a
# live one - because a table can re-derive perfectly and still be a dead end.
step "the residents manifest re-derives from the household cards and the retired records" \
  python3 tools/rebuild_resident_index.py --check

# T-0871. It was the only re-derivation gate in this tree whose own assertions had
# never been shown to fire, and its argument list was read as `"--write" in argv` and
# nothing else - so `--wrtie` typed for `--write` fell through to the compare path,
# printed that the manifest re-derives, wrote nothing and exited 0. The parser refuses
# an unrecognised flag now, and this proves both: every refusal above broken on
# purpose, and the typo answered with a non-zero exit rather than a green check.
selftest "…and its own assertions still fire when broken" \
  python3 tools/rebuild_resident_index.py --self-test

# T-1386. 827 of the 2,269 people this layer carries sat outside the town's population on
# `present_on_scene_date: uncertain` — 276 of them graded `attested` — while 983 of the 984
# the project RECONSTRUCTED were ruled `present`, because the reconstruction stages rule a
# presence as they mint one. The layer believed in the people it made up and was undecided
# about the people it read, and `uncertain` there never meant disputed: it meant nobody had
# adjudicated. Exactly two cards are out on evidence of absence. The ruling puts all 827
# in, one at a time, at the tier each card's OWN dated readings reach — attested where a
# reading covers 1 July 1835, inferred where a source span or a pair of readings brackets
# it, reconstructed where the corpus stops before the day and the standing rule carries it.
# A tier is the whole safety property here (a blanket flip would put an undeclared claim on
# 276 cards), and a tier derived from a card's evidence is only as good as its
# re-derivation, so this is a gate and not a report: the town census, the population
# profile, the order book and the gate screen all count off this file.
step "the presence rulings re-derive from the cards' own dated readings" \
  python3 tools/rule_presence_1835.py --check

selftest "…and every ruling still passes the project's tier contract" \
  python3 tools/rule_presence_1835.py --self-test

# The kinship the corpus already states (T-0734). The audit that opened that ticket
# found 14 of 1,404 people related to anybody at all, and the reason was never that
# the sources were silent: the register marries couples this town holds both halves
# of, and nothing read it. The survey is DERIVED from the corpus, so it grows when a
# reading lands, and this step is what makes that growth impossible to ignore - a
# newly stated kinship whose two ends the town holds is a proposal, and a proposal
# nobody has ruled on is a red build rather than a thing to notice one day.
step "every stated kinship the corpus offers has been ruled on" \
  python3 tools/survey_stated_kin.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/survey_stated_kin.py --self-test

# T-2191. The survey above reads households/ only, so the register's parent ties whose
# other end is a card a BUILD writes whole (a readmission, the register's own
# underdocumented cards) are derived here instead: the generator writes its own row, and
# --land writes the mirror on households/. Both ends from one entry, or neither.
step "the register's parent ties onto generated cards stand on both ends (T-2191)" \
  python3 tools/generated_card_kin.py --check

selftest "…and a duplicate, a two-card far end and a two-word entry still write no tie" \
  python3 tools/generated_card_kin.py --self-test

# The inferred-household layer (K1 phase two) is the same shape of thing: an
# authored recipe — an occupation census, a roof-adoption table and a placement
# list — expanded into households, occupancy blocks and structure records. It also
# re-runs its own placement gates, so a centre that drifts onto another building,
# onto water or off the modelled ground fails here rather than in a bake.
# AND IT IS GATED HERE AT LAST (T-1228), on the part of it the owner kept.
# This slot read as though it were gated until T-0662 found it running a different
# pass under this label, and the programme's own `--check` was then red for a reason
# no run could fix by fixing code: the owner's T-0489 ruling of 2026-09-02 retired
# the reconstructed resident population and kept the geometry, and nothing told the
# generator. It still derives all 101 households — 96 of which the ruling removed —
# so demanding its whole output back was demanding the ruling be reversed once per
# commit. Byte-identity is the wrong contract for a pass that is not the last writer
# of the files it derives, which is what T-0662 found for the letter-list mint too.
# So the contract is FIELD-LEVEL and has two halves, both checked: every field this
# pass still owns re-derives exactly, and every field a ruling or a later ticket took
# off it is asserted to still say what that ruling left — a retired household that
# reappears, or an `occupants` block that stops saying anonymous stock, is red. The
# settlement is authored at
# data/reconstruction/1835_inferred_household_pass_ownership.json.
step "the inferred-household programme re-derives the 38 roofs it still owns" \
  python3 tools/generate_inferred_households.py --check

selftest "…and both halves of that ownership contract fire when broken" \
  python3 tools/inferred_household_ownership.py --self-test

# The naming pass (K18) owns NOTHING in the tree and that is the finding: every
# person it ever named was graded `reconstructed`, so T-0489 took all of them, and
# not one household carries a name_basis block today. Its `--check` used to CRASH
# rather than report — an unhandled FileNotFoundError on one of the 96 removed
# households. It now proves the two properties that are still load-bearing, because
# the other two passes overlay it to derive their own comparisons: the allocation is
# deterministic, and every invented name carries a name_basis graded `reconstructed`
# and may claim nothing better. Then it asserts the retirement itself.
step "the invented names re-deal identically and not one of them stands in the tree" \
  python3 tools/generate_inferred_names.py --check

# T-0838 (of T-0814). The step above re-derives the population IN MEMORY and checks its invariants;
# it never asks whether that derivation matches the cards on disk, and on 2026-09-05 it
# reported `OK: 1404 people` while the writer stood 132 household files from the tree,
# with T-0509's eight corroborations sitting in the gap. This is the missing half — the
# same re-derivation contract datum.json and the baked GLBs are held to, run against a
# throwaway copy of the tree so it cannot touch the real one. It is a RATCHET over the
# drift standing on 2026-09-05: undeclared drift fails, and drift that heals has to
# shrink the baseline in the commit that heals it. T-0837 owns spending what is standing.
step "the resident synthesizer has not drifted further from the cards it writes" \
  python3 tools/synthesize_resident_research.py --drift

selftest "…and that ratchet fires in both directions" \
  python3 tools/synthesize_resident_research.py --drift-self-test

# T-1232. The 94 research blocks whose identity this project asserted held dated arrivals,
# origins, marriages, deaths and expansions of initials in PROSE, beside structured fields
# that read "Not attested." `tools/spend_person_facts.py` turns every candidate in every
# research block into an adjudicated row and writes only the asserted ones onto the records.
# `--check` holds the table against the readings AND the records against the table, in both
# directions, so a hand-edited card and a lost row are the same red line.
step "the person-fact table and the facts it spent agree with the records" \
  python3 tools/spend_person_facts.py --check

# The adjudication rules, each mutated into the failure it exists to catch: a later volume
# promoted, an out-of-town fact asserted as a Chicago arrival, a reading graded
# `reconstructed`, a value the record already holds asserted twice.
selftest "…and every one of those rules bites when it is broken" \
  python3 tools/spend_person_facts.py --self-test

step "inferred placeholder GLBs match their records" \
  python3 generators/inferred_placeholder.py --check

# The renderer-track fixture. It is the only asset in the tree whose job is to be
# the thing the confidence view is TESTED against, so it has to carry all three
# levels on real vertices — and it stopped doing that when the record grew a mass
# the placeholder did not model. T-1112 owns the repair; this is the gate that
# keeps it repaired, and it also re-checks the sidecar against the record.
step "the confidence fixture carries all three levels, and agrees with its record" \
  python3 generators/placeholder.py --check

# The clapboard stock, both halves of it. The named deal re-derives its own 24 records
# (T-0049) — that half was never gated, so a hand-edited board width would have sat in
# the tree looking exactly like a dealt one. The recipes deal the other 131 and their
# own --check above holds those values byte for byte, but a recipe that stopped dealing
# ALTOGETHER would pass every one of those checks: a record with no siding_exposure_m is
# a perfectly well-formed record. It just puts 131 walls back on one course, invisibly,
# which is the defect T-0112 closed. So this asks the town-wide question instead.
step "every clapboard wall's stock re-derives from its deal" \
  python3 tools/deal_siding_stock.py --check

# The platted block and lot grid is generated from the Thompson module and the
# committed street lines, never traced off the 1834 sheets. Re-deriving it here is
# what keeps it a derivation: a hand-nudged block face would otherwise sit in the
# repo looking exactly like a surveyed one.
step "the platted block and lot grid re-derives from the module" \
  python3 tools/generate_plat_lots.py --check

# And the grid's own refusals still fire. The one that matters is the youngest: four
# crossings can be found and still describe no block, because two committed centrelines
# can converge to less than a corridor apart before they get there. Measured 2026-08-29
# by T-0183 on the closure the owner ruled for at Market x South Water, which emitted a
# 4,411 m2 bowtie with a plausible depth rather than refusing.
selftest "…and a block whose rows have crossed is refused rather than emitted" \
  python3 tools/generate_plat_lots.py --self-test

# T-1479. Two cells stand in both plat grids — blk_lake_clinton (plat block 28) and
# blk_randolph_clinton (block 45), between Clinton and Canal, which is West Division
# ground already emitted by the Original Town's grid on the SOUTH Division module. The
# sheet counts TEN lot numerals in each, two columns by five rows; the layer cuts EIGHT,
# four to a face. That gap is a ticket, and what this pair gates is the REFUSAL that
# keeps it open, so the refusal cannot quietly stop being true. Nothing moves: the tool
# writes numbers, exactly as measure_west_division_module.py did for T-0444.
# The assertions worth naming: both halves of the module refusal must BIND — the two
# 180 ft lot columns alone must not fit the committed face, and the depth must not
# divide into five whole lots of the printed frontage — because if either stopped
# holding, the re-cut would be derivable and this gate would be guarding a stale no.
# The seating is gated too (17 structures and 46 rows across 13 lots), since a withheld
# re-cut strands exactly that and a count which fell to nothing would make the move
# cheap. And the last one is the sharpest: NO withheld block anywhere in town may carry
# a seating. That is what makes the ticket's own first question — what a structure on a
# withdrawn lot is seated on — genuinely unanswered rather than answered somewhere this
# ticket failed to look.
step "the West Division re-cut of blocks 28 and 45 is still refused by the committed lines" \
  python3 tools/measure_west_grid_migration.py --check

selftest "…and both halves of that refusal, the seating it would strand and the unanswered first question still fire" \
  python3 tools/measure_west_grid_migration.py --self-test

# T-1540. The precondition BEHIND that refusal, which for three days pointed a reader at
# a ticket already done: Clinton to Canal stands at 367.9 ft against the plat's 458 ft,
# T-0444 reported it and T-0445 closed without moving a centreline. The owner ruled on
# 2026-09-21 that the successor must own the whole question rather than the one number —
# so this pair gates the WHOLE question. What is worth naming: the gap is on every
# interval of the West Division grid, not on Clinton to Canal alone, and the assertion
# that carries the finding is a COUNT rather than a metric — three intervals are short
# and a centreline moved reaches two, so no single street move closes it, and that
# holds whatever the datum residual is. The residual is gated both ways on purpose: at
# least one interval must be short by more than 17.5 m (or the whole gap is inside the
# georeferencing and there is nothing to repair) and at least one must sit inside it (or
# the measurement is not discriminating and any interval could be called a defect). And
# the sharpest one is the quotation: the sheet reading must still say `documented` "does
# not grade any position", because that sentence is the only reason the plat cannot be a
# position control — the day it changes, "the plat wins" becomes a move this project
# could actually make, and the ruling in this file has to be rewritten rather than reused.
step "the West Division's north-south lines are still seated on the survey, not on the plat's module" \
  python3 tools/measure_west_division_spacing.py --check

selftest "…and the gap on every interval, the datum test cutting both ways, the count no residual touches and both anchors' price still fire" \
  python3 tools/measure_west_division_spacing.py --self-test

# The band the two halves of that plat leave between them (T-0419). Since the owner ruled
# on 2026-08-29 that a corridor is derived from the street CONTROL, south_water's corridor
# stands 8.58 m north of block faces still offset from the DRAWN line, and 6,132 m2 of
# ground belongs to neither. Which of the two is wrong is the owner's question; this gate
# does not answer it. It pins the figures the question is asked ABOUT, so the fork cannot
# drift under him while it waits — and it has already caught that drift once: between the
# 2026-08-30 measurement and 2026-09-13 the shore work moved the claimed band's dry share
# 47.6 -> 46.0 %, and ordinary building took branch A's price from 43 roofs to 53.
step "the band between the re-centred corridor and its block faces is what T-0419 measured" \
  python3 tools/measure_corridor_strip.py --gate

selftest "…and that measurement's own assertions still fire when broken" \
  python3 tools/measure_corridor_strip.py --self-test

# AND THE RULING THAT CLOSED IT (T-0419, the owner, 2026-09-21): the block grid is NOT
# re-cut onto the control, the two lines are answers to two different questions, and EVERY
# READER SAYS WHICH IT TOOK. That is the substance of the ruling and the only part of it
# that is enforceable — the fault the ticket found was not a wrong line but a reader that
# never said, so nobody could tell whether its number was about the plat or about the town.
# The check reads the SYNTAX TREE and not the text, because every one of these modules
# discusses both lines at length in its prose and a grep for `from_control` reports almost
# all of them as control readers. `docs/CORRIDOR-LINES.md` is the ruling, the disagreement
# the owner declined to resolve, and the price branch A was refused at.
step "every reader of the platted grid says which of its two lines its answer stands on" \
  python3 tools/check_corridor_line.py --gate

selftest "…and the declaration is checked against the calls, in the tree and not in the prose" \
  python3 tools/check_corridor_line.py --self-test

# T-1812. The graded street section: the 1835 ground lowers every opened street's worked
# roadway below the shelf its walks and doors stand on. The painted width (streets.js
# WORKED_SHARE) and the graded width (the spec's worked_share) are one number in two
# files, and the committed heightfield has to carry the cut — both read here.
step "every opened street's bed lies below its walks, as wide as the road is painted (T-1812)" \
  python3 tools/check_street_section.py --gate

# T-0875. The School Section's 142 block numerals, read off the 600-dpi NA sheet.
# It sits beside the Thompson grid because it is the same question answered the
# other way round: there, two legible numerals could not say how a run passes from
# one tier to the next and the numbering is refused past one tier; here the whole
# grid is legible and the boustrophedon is observed, not argued. The trace is
# GENERATED from the reading table and the committed registration, so `--check` is
# what keeps a hand-edited numeral out — and the assertion that earns its keep is
# the one that re-derives 120 of the 142 from the scheme alone, written
# independently of the table it checks.
step "the School Section's block numerals re-derive from the reading and the scheme" \
  python3 tools/read_school_section_numerals.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_school_section_numerals.py --self-test

# The grid those numerals sit on had no gate at all, which is how its writer came to be
# silently destructive for weeks: `splice()` rewrote each target file from its own first
# record to the end, so re-running it deleted the twenty-two streets appended after its own.
# T-0877 and T-0959 found that independently the same morning and T-0877's fix is the one in
# force. Nothing NOTICED it because nothing re-ran the generator. This does (T-0959).
step "the School Section's block grid, streets and reservations re-derive" \
  python3 tools/generate_school_section_grid.py --check

# The dooryard garden pickets are the first record on the enclosure layer whose evidence
# is a TREATMENT and not a place — the Kinzie-view plate shows picket-fenced garden plots
# and no source puts a garden on any lot in this town. So the answer to "why this lot" is
# a RULE, and a rule that is not re-derived is a list somebody typed: this re-runs it
# against the committed lots, footprints, functions and households (ROADMAP K5 (a), T-0052).
step "the dooryard garden pickets re-derive from the rule that chose their lots" \
  python3 tools/generate_dooryard_pickets.py --check

# The lot-line yard fences are the same shape of claim at town scale: the owner asked for
# more fences, image 12 of his brief shows an 1830s town where every property is enclosed,
# and no source names a fence on any lot in Chicago. So WHICH lots and WHICH fence is a
# rule again — the committed plat for the lines, the committed footprints for where the
# yard begins, and the street records' own traffic classes for the type — re-derived here
# so kilometres of fence stay auditable rather than several hundred typed numbers (T-0068).
step "the lot-line yard fences re-derive from the rule that chose their lots and types" \
  python3 tools/generate_lot_line_fences.py --check

# And every one of those runs can now say WHOSE ground it stands on (T-0637). The join is a
# derivation off the committed lots, the committed footprints and the committed household
# index, so it is worth nothing unless it stays derivable and stays truthful about what it
# could not answer: this asks that every run on the whole layer names an owner or records a
# refusal, that no belongs_to names a structure or a household this repository does not
# hold, and that the two hand-authored yards keep the owners somebody read out of a source.
step "every enclosure run says whose ground it stands on, or records why it cannot" \
  python3 tools/check_enclosure_owners.py

# The dooryard plantings are the same shape one layer greener: the owner's brief and its
# image 12 attest a TREATMENT — trees and bushes kept close around the houses — and no
# source counts or places any particular house's stems. So which house keeps what is a
# RULE over the committed dwellings, streets, fences and ground, re-derived here so the
# 125 stems stay auditable rather than 125 numbers somebody typed (T-0074).
step "the dooryard plantings re-derive from the rule that dealt their stems" \
  python3 tools/generate_dooryard_plantings.py --check

# The settled town's ground is DERIVED, not drawn (T-2084): every plat block, every
# standing footprint and the forks seed, grown by the dossier's 50 m grazed halo, with
# the beach and the public square's slough held out. A hand edit of the polygon, or a
# district built without re-running the tool, leaves its houses standing in prairie —
# which is what the owner walked through on 2026-10-04 — and this refuses both.
step "the settled town's ground re-derives from the plat and every standing roof (T-2084)" \
  python3 tools/derive_settled_town_extent.py --check

# And the planted rows are the same shape again, on the one flora treatment this project
# has in WORDS rather than in pictures: Wau-Bun states "a broad green space was inclosed
# between it and the river, and shaded by a row of Lombardy poplars", at a house that is
# excluded from this scene. Seven committed plates draw that row and five agree on four
# stems at 0.195 of their own height apart; not one of them shows a poplar anywhere else
# in Chicago. So the treatment is the source's, the count and the rhythm are measured,
# and WHICH GROUND GETS ONE is a rule over the committed dwellings — re-derived here so
# the twelve stems and the refusal beside them stay auditable (T-0117).
step "the planted poplar rows re-derive from the rule that chose their greens" \
  python3 tools/generate_planted_rows.py --check

# Robert G. Clarke's 1835 shore grove, "perhaps fifty to seventy-five large cottonwoods"
# from a little north of Sixteenth to a little south of Eighteenth Street, with its
# clump of eight or nine on Wirt Dexter's lot end. The count, the strip's depth and every
# stem's place but the clump's are a rule's, re-derived here (T-2766,
# L-shore-grove-1835-2766).
step "the 1835 shore cottonwood grove re-derives from the rule that dealt it" \
  python3 tools/generate_shore_grove_1835.py --check

# The same grove in 1812, twenty-three years younger: the 1835 record's positions at
# half its heights as z08's dune cottonwood (T-2745, L-woods-1812-2745).
step "the 1812 shore cottonwoods re-derive from the 1835 grove" \
  python3 tools/generate_shore_grove_1812.py --check

# The fort's company gardens and Dr. Harmon's orchard (Wau-Bun, 1831): which fruit,
# how many and where are a rule's, re-derived here (T-2809, L-fruit-trees-1835-2809).
step "the 1835 company-garden and Harmon orchard plantings re-derive from their rule" \
  python3 tools/generate_fruit_plantings_1835.py --check

# The business signboards are the same shape of claim one layer over: exactly one record
# in this dataset ATTESTS a sign, and the boards on the other two dozen frontages are a
# reconstruction chosen by a rule about trades rather than a list of shops somebody liked.
# Re-derived here against the committed sidecars, so the rule stays the answer to "why
# this frontage" (ROADMAP K5 (b), T-0039).
step "the business signboards re-derive from the rule that chose their frontages" \
  python3 tools/generate_business_signboards.py --check

# ...AND NO FLAT BOARD HANGS ACROSS A LOG FRONT'S MID-WALL NOTCHES (T-3268). The T-2381
# Miller House front joins a log core to a two-storey range mid-wall, and its board was
# hung across the junction's notched log ends: dev's desktop smoke part 1 found 4 of 35
# lettering rays behind them. The front-wall reader now names the notch; this holds that
# reading to the module that lays the notches, and every committed board clear of it.
step "no flat signboard hangs across a log front's mid-wall corner notches (T-3268)" \
  python3 tools/test_log_notch_front.py

# ...AND A STATED COMPOUND APERTURE SET STAYS INSIDE ITS OWN WALL AND RAKE (T-2374). The
# Agency House's picture draws two upright marks on the ground and a small one above
# them, which the one-opening-per-room compound rule could not say. The opt-in that says
# it is bounded here: its gable geometry tracks the builder's own overhang, its set
# OVERRIDES the room's centre opening rather than standing beside it, the entrance reader
# still finds exactly one grounded way in, and every other log_dwelling record resolves
# with the set absent and its legacy front unchanged.
step "a stated compound aperture set is read once, overrides its room's opening and leaves every other log front alone (T-2374)" \
  python3 tools/test_log_compound_apertures.py
selftest "a stated compound aperture set is refused outside its room's wall, through its own rake, with two ways in or on the bounded elbow" \
  python3 tools/test_log_compound_apertures.py --self-test

step "compound room heights and ridge stacks follow their stated rooms without changing legacy compounds (T-2374)" \
  python3 tools/test_log_compound_form.py
step "a pictured taller end door stays below its plate and leaves unselected log openings unchanged (T-2484)" \
  python3 tools/test_kinzie_end_door.py
step "explicit barn cupolas seat on the roof while absent cupolas leave legacy outbuildings unchanged (T-2388)" \
  python3 tools/test_outbuilding_cupola.py
step "an explicit outside piazza stair reaches its gallery and leaves existing fort buildings unchanged (T-2388)" \
  python3 tools/test_second_fort_piazza_stair.py

step "partial compound clapboards preserve the old shell, clear its openings and leave other log dwellings alone (T-2374)" \
  python3 tools/test_log_compound_clapboards.py

# ...AND THE RULE IS LOCAL (T-0405). "Re-derives" only says the committed file matches the
# rule; it says nothing about how far one frontage reaches. Until T-0405 the mounting was
# dealt from a counter walked down the town in id order, so admitting one frontage in the
# middle of the alphabet re-dealt every frontage after it — 103 of 109 consequences landed
# outside the 40 m the rule is about, the furthest 1,163 m off, and because the mounting
# decides how many lines a board has room for, some of them changed what the board SAID.
# This withholds each board in turn, re-derives the town without it, and holds every
# consequence against the distance from the board withheld. ~4 s.
step "admitting one signboard reaches no board further off than the rule's own 40 m" \
  python3 tools/generate_business_signboards.py --prove-locality

# ...AND AN INVENTED FIRM'S BOARD NEVER MOVES AN EVIDENCED ONE (T-1834). Reconstructed
# firms the business layer records IN a reconstructed roof now take a board, dealt after
# every named frontage; this re-derives the town without them and holds every evidenced
# board byte-identical. ~2 s.
step "a reconstructed firm's signboard moves no board the evidence carries" \
  python3 tools/generate_business_signboards.py --prove-recon-yields
# ...AND A REGISTER FIRM THE STREET-FACE ADOPTION HOUSES MOVES NO BOARD ALREADY HUNG
# (T-1835). Those boards are dealt last; this re-derives without them and holds the rest
# byte-identical. ~2 s.
step "an adopted register firm's signboard moves no board already hung" \
  python3 tools/generate_business_signboards.py --prove-adopted-yields

# The yard goods are the third record of this shape and the first whose evidence is an
# ORDINANCE: the village corporation legislated in November 1833 about timber, stone,
# brick, boxes and barrels stacked in the streets, which attests the treatment and not one
# location. So "which frontage gets goods" is a rule again, re-derived here against the
# committed sidecars and the wagon-yard perimeter (ROADMAP K5 (c), T-0040).
step "the yard goods re-derive from the rule that chose their frontages" \
  python3 tools/generate_yard_goods.py --check
# T-1984. EVERY DOOR, ONCE, AND NOTHING IN FRONT OF IT. The owner, walking Lake Street on
# 2026-10-02, found goods in front of doors, a sign on a door leaf, a window run into a door
# and prairie up to every threshold. `generate_entrances` reads each door off the front
# elevation its mesh is built from, re-derives the trodden apron in front of it, and
# refuses any front whose holes run together; `measure_doorways` holds every placed object
# in the town — goods, carts, posts, fittings, fences, sign posts, wells, planted stems —
# out of every doorway.
step "every door is read once, its apron re-derives, and no two holes on a front run together (T-1984)" \
  python3 tools/generate_entrances.py --check
step "nothing placed in the town stands in a doorway (T-1984)" \
  python3 tools/measure_doorways.py --gate
# T-2095. THE ALLEYS ARE LANES. The plat model's mid-block alley strip, on every block a
# structure stands on, laid in the road's dirt and carried to the cross street's track —
# re-derived here, and refused if a ring winds clockwise (yards.js culls it unseen).
step "the alley lanes re-derive from the plat's strips and the blocks built on (T-2095)" \
  python3 tools/generate_alley_lanes.py --check
# The yard outbuildings (T-1960) are the same shape again: a privy in a rear corner of every
# dwelling lot the plat reaches and a stable for the horse-keeping households, dealt from the
# lot survey the fences read and the house's own class and age — a rule, so re-derived here.
step "the yard outbuildings re-derive from the rule that dealt them by household" \
  python3 tools/generate_yard_outbuildings.py --check
# The kept ground (T-2086) reads those outbuildings: per improved lot, the kept ring where the
# forb layer stands back, the refuges at the foot of each outbuilding and the worn paths to
# them — which ground is kept is a rule, so it is re-derived here.
step "the kept yards, their refuges and their worn paths re-derive from the lot survey (T-2086)" \
  python3 tools/generate_kept_ground.py --check
# And the lots with no building on them (T-2101): grazed prairie remnant, a flora community
# whose extent is every vacant platted lot and whose species are the prairie's and the town's
# own under a stated crop — derived, so a district built later takes its lots out by re-running.
step "the vacant lots' grazed prairie remnant re-derives from the plat and the lot survey (T-2101)" \
  python3 tools/derive_lot_remnant.py --check

# And the OTHER HALF of that ordinance, which the goods record refused in writing:
# timber, stone and brick are building material on a lot that is going up, not a
# trader's stock on his own frontage. The rule's load-bearing clause is that the
# structure record has to STATE the construction state itself — a date test would read
# a first-attestation year as a groundbreaking and deal stacks of brick to buildings
# that had stood for a year — so exactly one lot in this scene qualifies, and this
# re-derives which one and where the piles stand (T-0057).
step "the building material re-derives from the rule that chose the lots" \
  python3 tools/generate_lot_building_material.py --check

# The working trades' yards (T-1961, piece 4 of T-1212): casks at the cooperages and
# packers, boards at the joiners', hides at the tannery, hay ricks at the stables outside
# the 1835 hay limits, wagons at the forwarders and the teamster's yard. Re-derived from
# the sidecars, the committed ground and the other yard records, so where each stands
# stays a rule.
step "the trade yards re-derive from the rule that dealt them" \
  python3 tools/generate_trade_yards.py --check

# A woodpile at every dwelling, by whose house it is (T-1959): the yard-by-household rule
# in tools/yard_rule_1835.py (printed in the placement policy under `yard`) says what
# each household kept — a slab heap, a log heap, stove ricks, bought cords — and where
# it stands is arithmetic on the house's own back wall. Re-derived here byte for byte,
# and the rule's own guarantees proved by breaking them.
step "the woodpiles re-derive from the yard-by-household rule" \
  python3 tools/generate_woodpiles.py --check
selftest "…and the yard-by-household rule's guarantees fire when broken" \
  python3 tools/yard_rule_1835.py --self-test

# Nothing stands inside a building (T-3078). The owner, 2026-10-23, of two shops grown
# into one another at Lake and Canal with a rail fence running into them: "make sure this
# does not happen again". Every tool above tests what it places against what IT knows
# about; this asks once, across layers and scenes, of the shapes the renderer draws — no
# building inside another past a party wall, no fence, walk or palisade through a
# building, no yard prop with its middle in a room, in 1812, 1835 and 1904. The four
# ways it was found broken are its self-test, the counter-clockwise footprint included.
step "no building, fence, walk or yard prop stands inside a building, in any scene (T-3078)" \
  python3 tools/check_structure_clearance.py
selftest "…and two shops on one corner, a fence through a turned house, a woodpile in a room and a stale ruling are each refused" \
  python3 tools/check_structure_clearance.py --self-test

# The fort apron is the same shape of claim about GROUND rather than about things standing
# on it: both committed Fort Dearborn plates draw the ground round the stockade as bare
# trodden earth, no source states a foot of it, and the render grew prairie to the pickets.
# So "how far out is it bare" is a rule, derived from the palisade's own committed footprint
# and placement, and re-derived here — along with the four assertions the rule has to be true
# for, which fail this gate rather than a reviewer's attention (T-0097).
step "the fort apron re-derives from the palisade it is measured off" \
  python3 tools/generate_fort_apron.py --check

# And the ground INSIDE the walls (T-3320): each fort's parade is trodden earth feathered
# into the sward, derived from the parade record's own footprint, with the feather asserted
# to finish inside the walls; 1812's lives in its own enclosure folder.
step "the forts' parade grounds re-derive from their parade records" \
  python3 tools/generate_fort_parade_ground.py --check
# T-3342: the 1812 Potawatomi camp's grounds are worn earth, one rounded patch inside each
# lodge_camp footprint, derived from the camp's sidecars and listed in the 1812 manifest.
step "the 1812 camp's worn ground re-derives from its camp records (T-3342)" \
  python3 tools/generate_camp_ground_1812.py --check
# T-3526: and that ground states every lodge and bark house standing on it, so yards.js
# leaves its earth out from under them: the cut is inside every foot, the mask uploads, and
# a scene with no dwellings compiles no cut (the lodges "floated" over a navy band from afar).
step "no yard earth under the 1812 camp's lodges, so their feet stand on the ground at any range (T-3526)" \
  node tools/test_yard_dwelling_cut.mjs
# T-3527: and the gathering's camps come and go with the date (the owner's pick, 2026-11-08,
# after walking them empty in April): the camp records say `drawn_only_within`, the camp
# ground and camp paths carry the same days, yards.js cuts that ground on any other day while
# the every-day trails keep theirs, and buildings.js and main.js hand the date to both.
step "the 1812 gathering's camps and their worn ground stand only on its August days (T-3527)" \
  node tools/test_yard_dated_cut.mjs

# And the ground BETWEEN the 1812 buildings (T-3339): the worn trails (the beaten lake-shore
# trail, the Vincennes trace, the cart road south from the gate, the paths along both banks)
# and the trodden yards round each house. Every line is routed by a fixed rule over the
# committed terrain and footprints, so it re-derives here with its assertions: no trail on
# water, none through a building or a garden, every yard on dry ground.
step "the 1812 worn trails and yards re-derive from the terrain and the footprints" \
  python3 tools/generate_worn_ground_1812.py --check

# And what stands on that ground (T-3458): the woodpiles, chopping blocks, casks, cases and carts
# round the 1812 houses, each placed by a fixed rule off its building's own walls and refused in
# writing where the ground is wet, taken, fenced, on a trail or under a planted stem.
step "the 1812 yard goods re-derive from the houses, fences, worn yards and trails (T-3458)" \
  python3 tools/generate_yard_goods_1812.py --check

# And the buildings themselves on that ground (T-3492): the renderer beds a building at the
# lowest ground under its walls, which on the river bank put the factory's front door half in
# the ground. A walled 1812 building on more than about a foot of fall carries its sill on an
# underpinning (renderers/web/js/underpinning.js), and one on level ground may not.
step "no 1812 building stands in the ground: a sill on sloping ground is carried on stone (T-3492)" \
  python3 tools/check_sunken_sills.py
selftest "…and the factory stripped of its underpinning, a level house given one, and a house moved onto the bank are each refused" \
  python3 tools/check_sunken_sills.py --self-test
step "the underpinning's pieces: outward faces, below the ground to the sill, a pier per stack, even doorsteps (T-3492)" \
  node tools/test_underpinning.mjs

# And the layer above that ground: the wood p4_0 draws outside the same walls (T-0098). Same
# shape again — the plate attests a tree mass and places nothing, so which ground carries a
# stem is a rule off the palisade's own footprint and its apron's own width, re-derived here.
# The rule also picks the SPECIES rather than a preference: of the zone's three recorded
# trees only one is banded low enough to carry the crown height measured off the plate, and
# a re-banded zone record must therefore fail this gate rather than quietly plant a
# cottonwood that would tower over the fort the plate draws it level with.
step "the fort wood re-derives from the palisade and the apron it stands off" \
  python3 tools/generate_fort_trees.py --check

# T-0008 took every chimney in the town off the ROOF material — R-W2a finding 1, a stack
# painted whatever weathering condition its own roof was dealt — and nothing measured the
# result, so it left ten stacks behind for four months: `fort_structure` was excluded
# deliberately (1816, before the town had a brick-yard) and the exclusion outlived the
# reason for it, which T-0137 answered off the fort's own attested brick. This gate is what
# stops that class of miss recurring, and it is stated on the BYTES rather than on any
# generator: a stack has to clear the roof to draw at all, so a building whose record counts
# a chimney and whose highest geometry IS the roof material has its stack inside the roof's
# own primitive. It reads the committed masters' accessor bounds and decodes no mesh.
step "no stack in the town is painted the colour of the roof it passes through" \
  python3 tools/measure_stack_fabric.py --gate --quiet

# Its neighbour, on the same accessor bounds and the same principle (T-0333). The Town of
# Chicago's by-law of 5 August 1835 section 18 — chicago_democrat_1835_08_19#c005 — carries
# every stove pipe or chimney "at least eighteen inches above the roof" under a five-dollar
# penalty, which is the first documented DIMENSIONAL constraint this project holds on
# anything above a roof line. Every stack in the town already clears it; this is the ratchet
# that stops one dropping back under. It does NOT decide which buildings the by-law reaches:
# section 22's corporation limits are T-0334's and are not drawn yet, and nothing here is
# conformed to a rule that may not bind it, because nothing has to move. SINCE T-0436 it
# also REPORTS the reach: the corporate boundary is committed, eight of the chimneyed
# buildings stand outside it, and section 18 never bound one of them. (The line is the
# Trustees' own of 7 November 1833 — NOT section 22, which draws the narrower
# hay-stacking boundary and is T-0334's.)
step "every stack is carried eighteen inches above its roof, as the by-law of 5 August 1835 requires" \
  python3 tools/measure_stack_ordinance.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_stack_ordinance.py --self-test

# The river wharves are the fourth record of this shape and the first whose rule
# reads a record's OWN attribute rather than a trade table: a sidecar standing on
# the scene date whose `dock` is true and graded attested or inferred. Two
# records in this town qualify and both state their dock in the same sentence of
# the same dossier; every other river frontage is refused by the same clause. The
# outline is derived from the traced bank, the committed footprint and the
# committed heightfield, so a re-traced bank or a moved warehouse must move the
# wharf with it or fail here (ROADMAP K5 (e), T-0041).
step "the river wharves re-derive from the records that state a dock" \
  python3 tools/generate_river_wharves.py --check

# The landing-place camps (T-1803) are placed against the drawn South Water line, the
# traced bank, the heightfield and every committed obstacle on the bank, so a moved
# deck, walk, boat or footprint must move a camp with it or fail here.
step "the landing-place camps re-derive from the bank they stand on" \
  python3 tools/place_landing_camps_1835.py --check

# The camps of the two conjectural grounds (T-1804) — the land-sale crowd on the
# reservation shore and a wagon party at the west approach — are placed against every
# drawn roadway, fence run, footprint, refused region and the heightfield, so anything
# built or drawn into their ground must move a camp with it or fail here.
step "the shore and west-approach camps re-derive from the ground they stand on" \
  python3 tools/place_camp_grounds_1835.py --check

# ROADMAP K5 (e) also asked for "a river-wharf mode of pier_crib", so that a town
# assembled from GLBs alone would carry its docks; T-0059 was that clause and was
# WITHDRAWN on 2026-08-27 on the three readings this holds. Not on an opinion about
# wharves: on the count of renderers that could read such a GLB (one, and it draws
# the wharves already), on the count of drawn-at-load layers that owe a generator
# half (nine of nine, so the debt is general and the wharf is not special), and on
# what each route into the bake re-stales. The last of those cuts BOTH ways and the
# gate states it either way — a mode inside pier_crib.py costs two meshes, which is
# cheap, while a new archetype edits build.py's registry and costs the town. The
# reading is gated rather than remembered because every figure in it is a thing the
# tree can change underneath the decision: a second renderer, a tenth layer, or the
# first drawn layer to grow a generator each fail here and send somebody back to the
# ticket.
step "the case T-0059 was withdrawn on still holds" \
  python3 tools/measure_generator_half.py --gate --quiet

# T-1654, and the sentence directly above is what pays for it: "a new archetype edits
# build.py's registry and costs the town". So did an argparse fix — 422 of 422 assets,
# for a change that could not move a vertex, because mesh_inputs.py hashed build.py
# WHOLE. The pipeline now lives in generators/emit.py, which the recipe hashes, and
# build.py kept the command line, which it does not. That split is an allowlist by
# construction, and code_inputs.py is the standing argument that an allowlist silently
# drops the next thing somebody adds — so it is asserted here on every run rather than
# trusted: an archetype import, a shared builder import, or any reach into bpy beyond
# bpy.app puts geometry back where the staleness gate cannot see it.
step "the bake's command-line half still makes no geometry" \
  python3 tools/test_build_cli_has_no_geometry.py

selftest "…and each way of breaking that split is still refused" \
  python3 tools/test_build_cli_has_no_geometry.py --self-test

# The frontage works are the fifth record of this shape and the first derived from
# a building AND a street at once: where a plank walk may lie is decided by the
# travelled track's own half-width out of data/streets/1835.json, not by the wall
# alone. Re-derived here for the same reason as the four above — "which wall gets a
# walk" is a rule, and a rule that is not re-run is a rule nobody is keeping (T-0082).
step "the frontage works re-derive from the rule that chose their walls" \
  python3 tools/generate_frontage_works.py --check

# AND THE HALF OF THAT RULE NO RECORD EXERCISES. A cross street bounds a block on
# its EAST and WEST faces; every street this record carries today bounds one on the
# north and south. T-0192 enumerated all four and made every ordering in that
# generator axis-aware, then measured the seven cross streets over all three
# scene-detail ceilings and left them out — so the east/west path ships with an
# empty covered tuple and the re-derivation above cannot touch it. This drives it
# over all seven, in hundredths of a second, so it is code somebody is keeping
# rather than code waiting to rot until the frame budget is won back.
# The freight shed's cargo openings, and specifically the thing no other gate can
# see: THREE callers have to agree about where they are. The builder frames them,
# `openings()` cuts them out of the boarding and tells the signboard generator where
# a board may not hang, and the validator refuses a count the wall cannot carry. They
# agree by all reading one set-out; if any of them ever computes its own, the frames
# land on solid board beside rectangular holes and the mesh is still perfectly valid.
# It also holds the reading the family was re-doored on: a wagon door clamped F1's
# eave FLOOR 32 mm above the bottom of the 10-13 ft band its own crosswalk authors.
step "the freight shed's cargo openings set out once and are read three times" \
  python3 tools/test_outbuilding_cargo.py

selftest "…and that agreement still fires when the frames drift off the holes" \
  python3 tools/test_outbuilding_cargo.py --self-test

# T-2376/T-2383/T-2385: pictured frame controls on the real accumulator.
step "pictured frame taverns preserve defaults and build their opt-in details" \
  python3 tools/test_frame_tavern_picture_features.py

# T-3359: the tavern front reader the 1835 flat signs stand clear of copies the
# builder's literals (it cannot import Blender); hold the two together.
step "frame_tavern_params.front_wall matches frame_tavern.py's frontage literals" \
  python3 tools/check_tavern_front_reader.py
selftest "the tavern front reader's check refuses a sash moved in the builder alone" \
  python3 tools/check_tavern_front_reader.py --self-test

# T-3105: gallery supports must clear the declared pictured front.
step "first-fort explicit fronts preserve positional defaults and keep supports off apertures" \
  python3 tools/test_fort_picture_fronts.py

# Roof cloth uses a phase-local staff, never an entire building box.
step "explicit flag anchors preserve fort defaults and reject stale roof mounts" \
  node tools/test_flag_anchors.mjs

# Compiler/validator recognize real runtime consumption and honest card labels.
step "flag form values have an actual renderer and honest geometry labels" \
  python3 tools/test_flag_form_contract.py

# W1's forge stack, and the reason it is gated here rather than only on the baked
# master: `measure_stack_ordinance` reads the by-law's eighteen inches off the GLB, so
# a stack authored under the floor is caught a bake later by a gate that cannot say
# which archetype did it. This holds both ends of the bracket — the by-law's floor and
# Andreas's four feet — on the parameters, across every plan W1's own band admits, and
# with them the end wall the flue rises on and the three refusals the archetype makes.
step "W1's forge stack clears the by-law on every plan its family band admits" \
  python3 tools/test_outbuilding_forge.py

selftest "…and that bracket still fires when the head drops under the by-law" \
  python3 tools/test_outbuilding_forge.py --self-test

# The warehouse families' cargo-door rhythm, one storey up from the freight shed's.
# Same reason as above and two more of its own: an upper freight door stands over a
# cargo opening, so the doors on the two storeys have to read ONE set-out or they
# drift apart in a mesh that stays perfectly valid; and a single-bay record's set-out
# has to be the very float the archetype drew before the rhythm existed, or 43
# storefronts churn a bake for a change about warehouses. It also holds the beam's
# gable test at an OFF-CENTRE bay, which no committed record reaches — both of the
# town's F2 gables are deep enough to carry every bay — so it is held here or nowhere.
step "the warehouse's cargo doors and the freight doors over them set out once" \
  python3 tools/test_storefront_cargo_rhythm.py

selftest "…and that still fires when a single-door store moves by a nanometre" \
  python3 tools/test_storefront_cargo_rhythm.py --self-test

# T-2104: every shopfront's header board was built with no street face and a face
# lying ON the wall behind it (add_box's "back" is the y1 face, which on a +y facade
# is the one the street sees), and the two fought for depth as a visitor turned. The
# house stoops had the same skip. This builds the frame town without Blender and
# refuses a trim face lying on a wall that is not the hidden side of a board.
step "no trim board in the frame town lies flat on its own wall" \
  python3 tools/test_facade_board_faces.py

selftest "…and that still fires when a board's street face goes missing" \
  python3 tools/test_facade_board_faces.py --self-test

step "the street edge's cross-street faces enumerate as the plat says" \
  python3 tools/test_frontage_faces.py

selftest "…and those assertions still fire when the enumeration is broken" \
  python3 tools/test_frontage_faces.py --self-test

# T-1665, and it is a READING of the specification rather than a measurement of the
# town: the crosswalk's "2-3 shop bays" counts the door and `shopfront_bays` does not,
# so C3 looked short of its own band by one on every store and looked unsatisfiable at
# the top of it. The argument for the door-inclusive reading is D4's "3/5 bays; center
# or side door" and H1's "5 bays; center hall" — a centre door is centred in an odd
# count — and it is re-derived from the crosswalk here rather than remembered, because
# a reading whose evidence has been edited out of the file is a reading nobody is
# keeping. The same step holds the storefronts to their families' authored bands and
# holds `default_shopfront_bays`'s floor to fronts the frontage forced: on 20 of 26
# floors the one remaining window takes 50.0-66.7% of the front against a stated
# maximum of 45%, and until this step existed the floor overruled the ceiling in
# silence. docs/FACADE-BAYS.md is the settlement.
step "the shop-bay counts read as the specification's own words" \
  python3 tools/test_shopfront_bay_count.py

selftest "…and that reading's assertions still fire when each input is bent" \
  python3 tools/test_shopfront_bay_count.py --self-test

# The 665-roof programme's remainder is a function of what has been built, and the town
# grows most nights. Left as an authored number it goes stale silently — the crosswalk
# called 617 roofs remaining while 232 were standing — and the next block parcel schedules
# against a figure that is wrong by a third of the programme.
step "the 665-roof programme reconciles with the town that stands" \
  python3 tools/reconcile_665.py --check

# T-1196. The 668-roof schedule is a production decision from the owner's 2026
# specification, taken before the population layer existed, and the order book carries five
# `programme_deltas` rows stamped for this ticket so the comparison would be made
# deliberately. It is made here, once per gate, and it is the re-derivation rather than the
# spec that is asserted: every group says what it was compared WITH, three of the five
# deltas turn out to be unit mismatches or tautologies rather than disagreements about
# roofs, and the 308-household one resolves as an occupancy rate the November census
# brackets. The step also holds the two files that deal the same 668 roofs to each other:
# the crosswalk's counts had drifted to 662 and nine of its priority ranks were one place
# out, which is what an authored count field does when nothing re-derives it.
step "the roof programme re-derives against the order book, and the crosswalk deals its 668" \
  python3 tools/reprogramme_roofs_1835.py --check

selftest "…and its own refusals still fire when the programme is bent" \
  python3 tools/reprogramme_roofs_1835.py --self-test

# T-1445, and it reads the step above. Once the programme is re-derived, the 285 roofs
# the 2026-08 block recipes dealt anonymously can be asked whether the town still wants a
# roof of their kind in their place — against the order book's district/group head and
# the placement policy's clauses. 32 do not: trade roofs stranded sixteen to forty-seven
# metres back inside a block, and yard buildings fronting a principal street. The verdict
# is a SUBSTITUTION and the gate asserts it as one: a refamily moves the roof between
# order-book buckets and moves the roof COUNT by nothing, a seated roof is never re-dealt
# behind its household's back, and the whole audit re-derives from committed files or
# this step fails. T-1451 carries the verdicts into the recipe files and the bake, and
# the step below gates that execution; the 26 whose record id carries the family are
# T-1452's, and until it runs this remains a decision published and not yet executed.
step "the anonymous roofs re-audit against the programme the step above re-derived" \
  python3 tools/redeal_anonymous_roofs.py --check

selftest "…and the redeal's own refusals still fire on a bent order book" \
  python3 tools/redeal_anonymous_roofs.py --self-test

# T-1451, and it asks the question the step above cannot. The adjudication is DERIVED
# over the town as it stands, so carrying a verdict out deletes it: the roof conforms,
# the next re-derivation returns `keep`, and the evidence that anything happened is gone
# from the ledger. The permanent record is the recipe's own `redealt` block, and this
# step holds the recipe, the placements and the live adjudication to each other —
# including the one assertion that makes an execution worth anything, which is that
# every roof re-dealt now reads `keep`. A refamily that left the roof still breaching
# its policy would move a building for nothing, and would otherwise look identical.
step "the redeal's carried-out verdicts hold, and every re-dealt roof now conforms" \
  python3 tools/execute_roof_redeal.py --check

selftest "…and the executor's own refusals still fire on an unbuildable deal" \
  python3 tools/execute_roof_redeal.py --self-test

# T-1480, and the half of the redeal the step above CANNOT ask about. Nine North
# Division roofs carry their family in their id, so carrying their verdicts out
# renamed them — and the id was named by the sidecars, the liberties, the signage
# and trade goods, the lodging model, two lodger households, the reconstructed
# seating, the business layer, the hay limits, the Newberry leads, the land-sale
# ground index and both asset manifests. The failure this step exists to catch is
# not "the recipe says D4": it is a committed file still pointing at a roof that
# no longer exists, which reads as a merged migration and renders as a gap. So it
# sweeps the whole tree for the ids the nine left behind, and it says which dated
# receipts and transcripts are PINNED rather than quietly skipping them.
step "the redeal's migrated ids left nothing behind, and every migrated roof conforms" \
  python3 tools/execute_roof_redeal.py --check-migration

# T-1611, and the LAST of the 32 refamily verdicts. Six yard buildings on three platted
# blocks were re-dealt into dwelling families: the slot's family moved, its class was
# ASKED of `reconcile_665.inventory_class` rather than typed over, the record ids moved
# with the family and every committed file that named one was carried across. This step
# asks four things the step above cannot, because a block is dealt more than once and its
# schedule counts its own slots: that each re-dealt id still derives at its own sequence
# in its own programme phase; that the class it stands as is still the class the
# rear-cottage clause DERIVES for it, so losing that clause is red here rather than
# quietly making six second principal roofs again; that the live adjudication now returns
# `keep` for every one, which is the only thing a refamily is for; and that no committed
# file — outside the dated receipts and the two sweeps' own fixtures, which it names — is
# left pointing at one of the six ids that no longer exists.
step "the platted blocks' six are re-dealt, still derive their class, and left nothing behind" \
  python3 tools/execute_roof_redeal.py --check-blocks

# T-1483, and the step that had to exist before the 26 outstanding verdicts could be
# carried out at all. Their record ids encode the family, so executing them RENAMES a
# roof some seventy files name — and a scripted rename over those files would pass every
# gate here while printing a cooper employed at a cottage and a hitching post refused to
# a dwelling for a reason about a smithy. This measures, for every reference, whether the
# migration renames it, re-derives it, leaves it frozen as a record of a dated run, or
# has to adjudicate it; the report is the surface T-1481, T-1482 and T-1484 each stand
# on, and this step refuses it drifting away from the tree it describes.
step "the 26 moving roof ids' migration surface still describes the tree" \
  python3 tools/measure_roof_id_migration.py --check

selftest "…and it still tells a pointer from an assertion about what a roof is" \
  python3 tools/measure_roof_id_migration.py --self-test

# T-1494, and it is the OTHER half of the same execution. The step above covers the six
# verdicts whose id stayed put; these eleven changed name, and a renamed roof is a
# different kind of risk — a file that still says `recon_1835_south_c1_003` points at
# nothing, and nothing else here would notice, because a dangling id in an enclosure or
# a signage run reads as a record about a building this scene simply does not draw.
# So the step asks two things: that the recipe still derives each migrated id at the
# sequence it was migrated at, and that NO committed file names an old one. The
# handful that deliberately keep the old name — the Unreal receipts of an import that
# really did load it, the executor's own fixture — are listed in the tool with the
# reason, not skipped silently.
step "the migrated roof ids re-derive, and nothing still names an old one" \
  python3 tools/migrate_roof_ids.py --check

selftest "…and the migration's own refusals still fire on a moved recipe" \
  python3 tools/migrate_roof_ids.py --self-test

# T-1482, and the step that holds the last six of the 32 refamily verdicts to what was
# ruled about them. The two migrations above carried 20 out; these six are yard buildings
# standing off a block alley behind the principal roof on their own lot, and the
# adjudication moves every one into a dwelling family. The inventory class was read off
# the GROUP alone, so that promotion made each one a SECOND principal roof on an occupied
# lot — refused by the parcel gate, over `lot_ceiling_principal`, and not fixable inside
# the verdict, because all 36 offered families are ordinary dwellings. This tool measured
# that and the owner ruled on 2026-09-23 (option (a)): a rear cottage is ANCILLARY, so a
# lot may carry a main house plus a rear dwelling.
#
# T-1610 carried the ruling into `reconcile_665.inventory_class`, which now reads the
# position as well as the group, and into the placement policy as
# `rear_dwelling_behind_its_own_roof`. T-1611 then carried the six OUT, so this step's
# ordinary reading is now ZERO outstanding verdicts — which is what a carried-out
# adjudication looks like from here, because the ledger is re-derived over the town as
# it stands and a roof that conforms returns `keep`. What the step still holds is the
# re-derivation itself: the report must re-derive from the ledger, the block recipe and
# the placement policy, and it carries the ruling, the three remedies as each was costed,
# and the clause's own evidence — three of whose four documented stables stand exactly
# where the six were refused for standing. The record of the MOVE is the block recipe's
# `redealt` block, gated by the step below.
step "the platted blocks' remedies report still re-derives, and the rear-cottage ruling is still on the record" \
  python3 tools/measure_block_redeal_remedies.py --check

selftest "…and the derivation, both gates and the ruling's own record still fire when broken" \
  python3 tools/measure_block_redeal_remedies.py --self-test

# T-1499, and the silence it closes. Two tools sweep that same surface — the
# migrator above and `execute_roof_redeal.py --check-migration` — and until now each
# kept its OWN list of the files that legitimately keep an old name, with the same
# reasoning written out twice. They could disagree, and a disagreement was silent in
# the direction that hurts: a file pinned in one and not the other is red on whichever
# gate happens to run, and a file that should be stale but is pinned in both is a
# dangling id nothing catches. `tools/roof_id_pins.py` is the one list; this step asks
# BOTH sweeps their own verdict for every file in the tree and refuses a disagreement,
# so a future run that re-introduces a private list fails here instead of quietly
# diverging. It also refuses a dead pin and a pin that reaches outside the kind of
# name it claims to be.
step "the two roof-id sweeps read one list of pinned names, and agree on all of it" \
  python3 tools/roof_id_pins.py --check

selftest "…and the pin list's own refusals fire on a mutated list" \
  python3 tools/roof_id_pins.py --self-test

# T-0233, and the question the recipes cannot answer by being read: does a party-line
# run stand on the lots it was dealt? It does not — 8 of the 19 dealt lots carry none of
# their own run's roofs — and the ticket ruled that a RESERVATION rather than a defect,
# because `reconcile_665`'s free-lot arithmetic is derived from committed footprints and
# has never read a recipe's deal, so nothing is withheld from the programme by it. What
# was wrong was only that nobody could see it, which is why the measurement is wired in
# here instead of left as a command somebody remembers. The gate itself is the ceiling
# T-0079 established — `ROW_UNITS_PER_LOT` units per dealt lot, every roof already
# standing on those lots counted against it — and it passes today, so it is cheap.
step "no party-line run carries more roofs than the frontage it was dealt" \
  python3 tools/measure_frontage_entitlement.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_frontage_entitlement.py --self-test

# T-0163. The plat grid is the cartesian product of its east-west rows and north-south
# columns, so it proposes blocks that never existed, and it reports every refusal the same
# way — as a distance. A distance cannot tell "the centreline has not been carried there
# yet" from "these two streets never met", and both were being scheduled as headroom
# waiting on the same owed trace. This carries each refused block's named street toward it
# and samples the run against the committed heightfield: a run that crosses water is two
# banks, not a gap. It is what keeps the classification in the programme honest, so a block
# cannot quietly go back to promising roofs that no street control can deliver.
step "a refused block is short of control, or was never a block" \
  python3 tools/measure_block_gating.py --check

# T-0026, and the same fault one district wide. The programme's South balance — 120 roofs,
# the largest of the three gated ones — named STREET CONTROL as its blocker and sent the
# next parcel to go and carry a centreline. Measured, the blocker is the ground: the box
# ends at local N -400 m, INSIDE Washington Street's platted corridor, every north-south
# column of the south plat has its committed line cut at that same edge, and Madison — the
# plat's south boundary — is 125 m further south. The plat's last tier, six blocks and 48
# lots, is 100 % unmodelled. Two assertions: no committed platted block stands off the
# modelled ground (absolute, and it is what fires the day control is carried south without
# the terrain following), and the programme's stated southern coverage is the measured one.
step "no platted block stands off the modelled ground, and the south's blocker is the measured one" \
  python3 tools/measure_southern_ground.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_southern_ground.py --self-test

# T-1722, the same fault at the other end of the box. The North balance said "terrain,
# hydrology, flora and map coverage stop short of local N +760 m" for as long as it took
# somebody to measure it — by then the field carried to N +1120, the branch and its banks
# were traced to N +1079.21 and the lake margin to N +1117.30, and only the FLORA was
# short: z06's timber ring was still the 19 vertices cut to the old box wall, so the whole
# division north of Michigan Street drew as open prairie over ground Andreas documents as
# timbered. Two assertions: the committed timber ring (and the exclusion mirror z01 and z02
# carry, and the manifest's denormalised copies) is the one the committed waterline
# derives, and the division's ground reaches the line its own memo asks for.
step "the North Division's timber stands on the waterline, and its ground reaches the memo's line" \
  python3 tools/measure_northern_ground.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_northern_ground.py --self-test

# The two numbers on the FRONT screen (T-0036): buildings standing and people housed.
# Both are reads of the roof programme and the residents layer, and the most visible
# possible place to carry a stale number is the panel a visitor sees before anything
# else. Re-derived here so a run that builds ten roofs and forgets to regenerate the
# census fails at the commit rather than shipping a town that says it is smaller than
# it is. Also refuses a household whose `lives_at` names a structure the scene does not
# carry, which would silently drop people out of the count.
step "the gate's town census re-derives from the roofs and the residents" \
  python3 tools/town_census.py --check

# How far the town is from complete (T-1964, piece 1 of T-1215): the four joins the
# closeout names — every household housed, every working person at a workplace, every
# business roofed or its limit stated, every standing roof occupied or its use stated —
# counted by tier into data/render/town_completion_1835.json. The GAPS are the work the
# rest of T-1215 owes and do not fail this step; a DANGLING id (a lives_at, a seat, a
# workplace or a premises naming something that does not exist) does, and so does a
# ledger a run forgot to regenerate.
step "the town's completion audit re-derives, and no join names a missing record" \
  python3 tools/audit_town_completion_1835.py --check

selftest "…and it still refuses each kind of broken link" \
  python3 tools/audit_town_completion_1835.py --self-test

# Ground the town held in common is not building ground, and every gate this project
# had asked whether a building CLEARED the roadway, stood inside its own lot lines and
# missed its neighbours — never whether the ground it stood on was for sale. Two
# documented rental cottages spent five days standing on the public square for exactly
# that reason (ROADMAP T-A16). The reservation is authored data; this runs it.
step "nothing unpermitted stands on reserved ground" \
  python3 tools/measure_reserved_ground.py --gate

# The same question outside the plat, where it is bigger: 26.5 % of the modelled land
# above the water surface is the United States Reservation or the sand bar across the
# river mouth, neither was ever open to a private builder, and neither was refused by
# anything (ROADMAP T-E2). This also carries the under-coverage assertion — the polygons
# are resolved from the traces, so a terrain extension that outruns them fails here.
step "nothing unpermitted stands on refused ground, and the refusal still reaches it" \
  python3 tools/measure_no_build_ground.py --gate

# T-0891. The gate above now resolves a third KIND of ring: one read off a plate, rebuilt
# from the corner pixels and the transform a committed trace records rather than authored
# as vertices. Its worth is what it refuses — a ground corner edited without its pixel, a
# transform swapped under a reading taken before it — and not one of those is reachable
# from the committed data, so nothing would ever run them. This does, against fabricated
# copies of the real reading, so the refusals cannot rot into passes unnoticed.
selftest "…and the plate-reading resolver’s refusals still fire when broken" \
  python3 tools/measure_no_build_ground.py --self-test

# T-0436. The other kind of line over the same ground: not who could build on it, but
# whose by-laws reached it. The Trustees walked the corporate boundary on 7 November 1833
# and printed it three weeks later (chicago_democrat_1833_11_26#c024, tier 1); the legs
# are authored and the ring is RESOLVED from the committed streets and the committed
# shoreline, so a re-traced shore or a moved street must re-derive it or fail here. This
# never fails because a building stands outside the limits — twenty-four do, and that is
# a fact about 1835. It fails when the boundary stops being readable, or when a leg
# carried past the end of its own committed centreline comes near enough to a drawn
# building that the EXTENSION, rather than the ordinance, decides its side of the line.
step "the corporate boundary of 7 November 1833 still re-derives, and decides nobody by extrapolation" \
  python3 tools/measure_corporation_limits.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_corporation_limits.py --self-test

# T-1544, and it is the west leg's last 288.3 m read rather than only declared. That leg
# walks "north along said last mentioned street and its continuation to Ohio street", and
# the continuation is arithmetic: modern Jefferson does not survive north of Hubbard
# Street, so there is no third node to carry the line on. A NODE is not the only control.
# The ground the extension crosses is Wabansia, drawn whole on Wright's 1834 survey and
# already read into this repository, and this asks that reading whether Wright draws the
# continuation. He does not — the nearest drawn corridor is 73-80 m west, four times the
# sheet's own 16.02 m RMS — and the one line that could be mistaken for it, the tract's
# east rule against the North Branch, DIVERGES from the extension by 7.07 m over its
# length, so the identification is refused on bearing rather than on an offset that the
# registration's error could have argued away. This never fails because the leg is
# extrapolated; it fails when that refusal stops holding.
step "the west leg's continuation to Ohio is still bounded by Wright's sheet and not drawn on it" \
  python3 tools/measure_jefferson_continuation.py --gate --quiet

step "…and its committed reading re-derives from the committed geometry" \
  python3 tools/measure_jefferson_continuation.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_jefferson_continuation.py --self-test

# T-0134. The plate the Dearborn reach was built from draws warehouses on BOTH banks and
# only the north one stands. The south side was refused on a single spot reading taken by
# hand — "the corridor reaches to within about 1.7 m of the waterline" — and the whole bank
# was left empty on it. This is that refusal as a command, at every relief tolerance it
# could turn on: beside the platted street not one position takes the smallest footprint
# family F1 allows. It fails if a fit ever APPEARS, because a fit is the question re-opening
# and not a number to bank — which is the assertion that fires the day the terrain is
# extended, the plat is re-derived or the waterline is re-traced.
step "the south bank at the Dearborn reach still carries no ground outside its own street" \
  python3 tools/measure_south_bank_ground.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_south_bank_ground.py --self-test

# The terrain spec defers four in-town water features — the slough, the public-square
# pond, the Frog Pond and the Wells Street marsh — under one shared phrase, "existence
# documented, geometry conjectural". Existence is a claim about a PLACE and the scene is
# a date, and not one of the four had ever been asked where it stands on 1835-07-01
# (ROADMAP T-E5(a)). They do not answer alike: the slough is dated by the bridge this
# project already stands over it, the Frog Pond by a newspaper one year late, and the
# pond is argued in both directions by the same document. This holds the correspondence
# in both directions, so a fifth feature cannot be deferred undated and a dating entry
# cannot outlive the deferral it grades.
step "every deferred in-town water feature is dated against the scene" \
  python3 tools/measure_intown_water.py --gate

# The fifth of those features is no longer deferred, and the thing that most obviously
# depends on it had nobody watching it. The Slough Log Bridge is the only built thing in
# this dataset that exists to answer the terrain, and for two months it stood over dry
# prairie because zone 14 was not carved (T-0109). T-0005 carved it and T-0118 put its
# last reach square under this deck — both aimed elsewhere, neither gated here, and a
# swale line nudged a metre west would put the crossing back over solid ground with every
# other check still green. This joins the bridge's placement to the ground beneath it.
step "the slough crossing spans open water, and nothing else stands in the cut" \
  python3 tools/measure_slough_crossing.py --gate

# And the other side of the same coin: a road that meets this drain where NO crossing is
# recorded. T-1637. `fort_road` is the largest invention on the United States Reservation
# and its own record promised the water mask would make "honest gaps rather than fords" —
# written when no water was near it. T-1629 then moved the drain's mouth east of State
# Street, its new reach crossed the road, streets.js dutifully clipped the wet panels, and
# the way to the fort came out cut in two with every step in this gate still green. The
# line moved to leave the town over the crossing the town is DOCUMENTED to have built;
# this holds it there, and fires again if the drain is re-carved across it.
step "the way to the fort runs dry and crosses no water the town never bridged (T-1637)" \
  python3 tools/measure_fort_road_way.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_fort_road_way.py --self-test

# And the water the town DRANK, which is a different argument about the same surfaces.
# `data/yard/town_water_cart.json` stands one cart where Andreas says the watermen drove
# into the lake, and the committed field says that water is the old southward channel with
# the sand bar and a quarter of a kilometre of open lake beyond it. T-0886 ruled the
# contradiction — the phrase names a stretch of bank, and 167 m south along that bank the
# traced bar ends and the water IS the lake — and the ruling is a set of distances read off
# a derived surface, written out in two documents. Nothing but this joins the prose to the
# field; a re-carve that drowns the bar or moves the waterline would leave both standing
# over a shore that is no longer there.
step "the watering place's ruling still matches the committed surfaces" \
  python3 tools/measure_watering_place.py --gate --quiet

selftest "…and the run classifier that reading rests on still fires" \
  python3 tools/measure_watering_place.py --self-test

# T-1765: reconstructed stock at the four branch-bridge ends. Validate the
# chosen offsets against committed deck centerlines and dry terrain corners.
step "the bridge-head timber still stands where the decks and the ground put it" \
  python3 tools/measure_bridge_head_timber.py --gate --quiet

selftest "…and every assertion that set-out rests on still fires" \
  python3 tools/measure_bridge_head_timber.py --self-test

# And the feature that crossing's own drain runs OUT of. "How much of the public
# square was wet" (T-0027) presumes a fraction can be read off the block, and it
# cannot: the terrain draws the square at the South Division plain's +2.9 ft with
# an inch and a half of relief — inside the spec's own declared micro-relief
# noise — so there is no basin there and a wet fraction read off it would be a
# read of the noise seed. The answer is a DEPTH: the dossier's own bed for zone 15
# is +1.0 to +2.0 ft, which the committed ground stands 0.84 to 1.96 ft above. So
# the square is planted as the flora dossier names it — ZONE 3, by name, the
# heading of the section that authors sedge meadow — and NO WATER IS DRAWN. This
# holds all of that: zero water, absolutely; no landform, so the zero stays a
# statement about the model; the sedge polygon still the committed plat's ring;
# and the drain still heading at the block it is named for.
step "no water stands on the public square, and its sward is the one the dossier names" \
  python3 tools/measure_public_square.py --gate

# Every generator asks whether the roof it is about to place stands in a platted street,
# and no invented roof has ever been allowed to. Nothing had ever asked it of the records
# a PERSON placed, so the answer arrived as anecdotes — three buildings in T-A9, two more
# in T-A12 — and the distribution behind them was never measured (ROADMAP K30). It is 29
# records, all of them documented and none of them generated. This holds that: a ratchet
# on the 29, and an ABSOLUTE assertion that no generated roof laps a corridor, which the
# placement gate already guarantees and which is therefore enforceable at zero.
step "no building has newly been drawn standing in a platted street" \
  python3 tools/measure_corridor_intrusion.py --gate --quiet

# The absolute half of that gate rests on ONE reading: which evidence layer a record
# belongs to. It used to be read off the record's ID PREFIX, and `physicians_office`
# carries no prefix while being a product of the inferred-household programme — so a
# generated record was scored against the ratchet, which may be re-baselined, instead of
# against the absolute, which may not (T-0221). The reading moved onto the record itself
# in plat_occupancy.layer_of_record; this puts a generated roof in a roadway, in memory,
# under both readings and checks which one the gate catches.
selftest "…and its absolute assertion still fires when a generated roof is put in a street" \
  python3 tools/measure_corridor_intrusion.py --self-test

# That gate and every generator ask the PLATTED corridors only, and the reservation had no
# plat — so T-1712 placed two Beaubien buildings on the centreline of `fort_road` and
# nothing asked (T-1743). This asks every street in data/streets/1835.json, at its own
# declared width, of every phase standing on the layer's date: a ratchet on the 48 laps
# banked on 2026-10-03, refusing a new one, a deeper one, or a cleared one left banked.
step "no building is newly drawn standing in any street corridor, the fort road included (T-1743)" \
  python3 tools/check_structure_corridors.py --gate

selftest "…and it refuses the trading post put back on the fort road (T-1743)" \
  python3 tools/check_structure_corridors.py --self-test

# The platted corridor above is an Original Town and West Division question: not one of the
# eleven corridors street_control.json measures is north of the river, and plat_corridors
# gives no north-bank street a ring at all. So nothing re-derived a north-bank frontage, and
# on 2026-09-06 two reconciliations of one ruling (PRs #974 and #975) put the Steamboat Hotel
# 36.79 m apart with both of them green. This is the missing half: the north bank's own rule
# — the drawn track's kerb plus a 2.00 m clearance — re-derived from the committed street on
# every commit, with every frontage that is not on it named and held to its own figure.
step "north-bank frontages still stand on the rule the north bank is placed by" \
  python3 tools/measure_north_bank_frontage.py --gate --quiet

selftest "…and that assertion fires when a roof leaves the frontage line" \
  python3 tools/measure_north_bank_frontage.py --self-test

# T-0421. Canal is the one street whose control does not agree with itself — three points
# spreading 2.33 m, so `disagree`, so its corridor stays on the drawn line. That figure was
# read for a year as an open question about where Canal ran. It is not: two of the five
# OpenStreetMap nodes averaged into `kinzie_canal` are the Kinzie Street Bikeway, and on the
# three road nodes the same three control points spread 0.09 m. The road-only reading is now
# committed data (`control.kinzie_canal.road_only_reading`) rather than three paragraphs of
# prose, and this re-derives BOTH spreads, the per-point offsets, and the 2.93 m variance the
# North Branch bridge declares against that same field. Nothing moves on either reading — the
# gate exists to keep that true, not to argue for the correction.
step "canal's corridor still reads the same on both readings of Kinzie x Canal" \
  python3 tools/measure_canal_control_spread.py --check

selftest "…and its assertions fire when either reading, the line or the bridge drifts" \
  python3 tools/measure_canal_control_spread.py --self-test

# Two generators build party-line rows onto the committed block faces and each asserts
# that ITS OWN run stands on one line; neither could see the other. The Lake face of
# blk_lake_clark is built by both and carried two lines 0.70 m apart, ten metres apart
# along the face and so not yet reading as a step (T-0104). This is the gate beside the
# two: it takes the face line out of the committed plat, projects every front wall onto
# it, and refuses a face carrying more than one — absolutely, with no ratchet, because
# after T-0104 the number is zero. It also closes party walls from BOTH sides, which is
# the case neither run-local gate can reach when the other half belongs to another
# generator.
# T-0226. North Water Street's line was a hand-drawn schematic that ran 477.4 m of its
# 843.3 m inside the water mask, so the renderer drew no roadway at all across that
# reach — and NOTHING SAW IT, because the panel-accounting gate asks whether every panel
# with a DRY centreline reached the ribbon and every one of them did. A street whose
# centreline is wet is invisible to that question by construction. The line is now
# derived from the committed north bank, and this is the gate that keeps it derived: it
# re-runs the derivation and refuses a committed line that is not the one it produces,
# so a bank that moves under the street is a red build rather than a silent hole.
step "north water street is still the line its own derivation produces, and still dry" \
  python3 tools/derive_north_water.py --gate

# T-0372. "Still dry" was a weaker question than it sounded: the gate above asks whether
# any BEND stands in water, and a street can hug a bank for a hundred metres without
# putting a vertex in it. The derivation now carries a clearance rule with two tiers —
# the open reach owes the half module less the fit's own give, and the two ends, where
# the street meets the water on purpose (it stops at the fork and crosses on a deck),
# owe five metres. This is the proof the rule refuses each tier, and that the two
# exemptions are load-bearing rather than a way of saying nothing.
selftest "…and its own assertions still fire when broken" \
  python3 tools/derive_north_water.py --self-test

step "a block face carries one street line, across every generator that builds on it" \
  python3 tools/measure_street_line.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_street_line.py --self-test

# T-0444. The West Division's module is derived from committed files and the owner's
# shift report is answered by a ceiling the river imposes, so both can rot silently
# if the bank trace or either committed west line moves. The self-test is the alarm:
# it asserts the ceiling still BINDS, which is the only thing that keeps
# docs/RESEARCH/west_division_module.md's answer true.
selftest "the West Division module, and the ceiling that answers the owner's shift report" \
  python3 tools/measure_west_division_module.py --self-test

# T-0446. Carroll and Fulton are the two West Division tiers the plat carries and no
# committed file held. Fulton is fitted to four surviving intersections; Carroll does
# not survive inside the plat and is the MIDPOINT of its two neighbours, so it is the
# one line here that a move of kinzie or fulton would silently falsify. The self-test
# holds that midpoint inside the bracket its neighbours put it in, and holds the band
# comparison docs/RESEARCH/west_division_tiers.md reports.
selftest "the West Division's tiers, and Carroll's midpoint still inside its own bracket" \
  python3 tools/measure_west_division_tiers.py --self-test

# T-0445. West Water is the West Division's riverfront street and it is not fitted to
# anything modern — nothing modern survives on its line. It is the committed 1834 west
# bank offset one half-corridor west, so the moment that bank trace moves, the street is
# in the water or off it and no other gate would notice. This holds the offset to the
# centimetre against the bank as committed, holds the two refusals against the modelled
# ground's own west edge, and holds the module the seating measures.
selftest "West Water still stands one half-corridor off the bank, and the two refusals still hold" \
  python3 tools/measure_west_division_streets.py --self-test

# T-0451, the same shape on the other side of the river. Six North Division lines are seated
# as the committed South Division streets continued north, and everything that entitles them
# to be there is arithmetic on two committed files — the pixel reading of the plat in
# data/traces/thompson_north_division_streets.json and the street lines themselves. So it all
# goes stale silently: move a South Division centreline and its northern half no longer lies
# on it, re-grade one and the North Division line keeps an attestation the parent lost. This
# holds the collinearity to 2 cm, holds each line's ends on North Water and Kinzie, holds the
# residual T-0827 left on the one line that still reads worst, and holds the sheet reading
# that says the plat letters no name in any North Division corridor. It needs no image library; the reading
# is committed data and `--reread` is what goes back to the 7 MB sheet.
selftest "the North Division lines still lie on the streets they continue, and say what names them" \
  python3 tools/measure_north_division_streets.py --self-test

# T-1457, the same sheet read DOWN instead of across. T-0451 gave the tier a width and no
# depth, and T-1436 could not cut lots into it because nothing committed said where the
# blocks stop. They stop on a line the plat draws, and the tier is a WEDGE: the lower lot
# row is the 180 ft the sheet letters in every block, and the upper row takes up the whole
# difference, 178.6 ft at Franklin to 232.7 at Wolcott. This holds that reading against the
# sheet's own lettered figures, holds the px-to-northing fit against T-0451's independent
# px-to-easting fit on the other axis, and — the assertion that matters most — holds the
# REFUSAL: committed Kinzie is held out of the fit and missed by 16.8 m at its worst, which
# is a shear, so depths may be published from this sheet up there and northings may not.
# Everything is arithmetic on two committed files; `--reread` is what goes back to the sheet.
selftest "the North Division tier is still the wedge the plat letters, and still refuses to publish a northing" \
  python3 tools/measure_north_division_tier_depth.py --self-test

# T-1458, the cut the reading above paid for. `generate_plat_lots.py` can cut a block only
# between two committed street lines and the tier has one, so the seven blocks Thompson
# draws between Kinzie and the river went uncut for as long as the sheet had no depth. They
# are cut here instead, off committed Kinzie and DOWN by the read depth — never off the
# sheet's own southern line, which is the northing T-1457 refuses to publish. The two steps
# are the pair every derived file in this repo carries: the file re-derives from its inputs,
# and the derivation holds its own assertions. The ones worth naming: the committed columns
# give four 80 ft lots to a face in all seven blocks, which is the sheet's module arrived at
# from the other side; the tier line predicts block 6's read north face to a fifth of a pixel,
# which is what its carried depth rests on; and the ONE block the terrain calls wet is the one
# the plat draws its watercourse across, two records with no arithmetic in common agreeing.
step "the North Division tier's blocks and lots re-derive from the reading and the committed lines" \
  python3 tools/cut_north_division_tier.py --check

selftest "the North Division tier's cut is still four to a face, still a wedge, and still seated on committed Kinzie" \
  python3 tools/cut_north_division_tier.py --self-test

# T-1477. The School Section's northernmost tier — the thirteen blocks between Madison and
# Monroe, the row Section 16 turns toward the town — cut into lots. The block grid has been
# committed since T-0797 and stopped at blocks, because Wright rules the section into blocks
# and letters their numbers without ruling a single lot line inside one. The lot COUNT is
# therefore not a module here: it is read, block by block, out of the Illinois State
# Archives' register of the state's own October 1833 sale, which prints the plat's language
# (`LOT3BL71`, `BL106`) and so says how many pieces each block was cut into. Nine blocks
# sold eight lots, two sold four, and the two the sheet letters `Reserved` sold nothing and
# are left whole. The assertions worth naming: the blocks the sale never names are EXACTLY
# the blocks the sheet reserves — two records, neither consulted about the other; the two
# four-lot blocks are the two at the South Branch end, and the one block the committed
# heightfield calls wet is one of them; and every block boundary is the committed grid's
# own vertex for vertex, which is what keeps this a cut and not a second survey.
step "the School Section tier's lots re-derive from the committed grid and the 1833 register" \
  python3 tools/cut_school_section_tier.py --check

selftest "the School Section tier is still cut into the lots the sale witnesses, and no others" \
  python3 tools/cut_school_section_tier.py --self-test

# T-2252, piece 1 of 3 of T-2247, on the owner's ruling of 2026-10-09: cross Monroe. The
# School Section's SECOND tier — the thirteen blocks between Monroe and Adams — cut by the
# first tier's own derive() on the grid's row 1, so the two tiers cannot be cut two ways.
# The register names all thirteen: eleven sold eight lots, and the two that sold four (71,
# 79) sit directly under the first tier's four-lot pair at the South Branch, with 79 the
# row's one wet block. Six blocks stand east of the river by T-2144's own test — 82 to 141,
# 48 lots — and those are where T-2253 and T-2254 deal and raise the South's six gated roofs.
step "the School Section's Monroe-Adams tier re-derives from the committed grid and the 1833 register" \
  python3 tools/cut_school_section_second_tier.py --check

selftest "the Monroe-Adams tier is cut into the lots the sale witnesses, under the first tier's columns" \
  python3 tools/cut_school_section_second_tier.py --self-test

# T-0827, the ticket the reading above could only name. `market` is the one street on this
# grid no sheet fixes directly — its west side is the river bank its whole length — and until
# this it was ONE modern junction on N Wacker Drive, which is 1926 made ground, plus a
# bearing. It is now Franklin stepped one module west, and the whole case is a pitch that
# two independently measured sheets bracket and the superseded line missed. That makes it
# exactly the kind of derivation that rots: the committed vertices are arithmetic on
# `franklin`, so moving Franklin, or the module, or re-fitting either sheet, silently leaves
# Market standing on a sum nobody made. This holds the re-fit to the centimetre against
# `franklin`, holds the line this replaced against the junction it was fitted to, holds the
# Wright ladder at five lines with no alley-width gap among them, and holds the bracket the
# argument rests on.
selftest "Market still stands one module west of Franklin, and the sheets still bracket it" \
  python3 tools/measure_market_line.py --self-test

# One line per face says nothing about what the wall on it is MADE of. L99 and L100 both
# worried that the schedule "will keep dealing cabins to commercial frontage", and the
# block recipes quietly acted on it: every log dwelling the five South Water blocks were
# dealt was put on the Lake face, leaving 15 invented buildings on South Water's line and
# not one of them log — against a documented record for the same line that carries Hogan's
# log store, and against the only picture of that row, which draws it as log AND frame
# shoulder to shoulder. T-0022 measured that, refused the re-apportionment K29 proposed,
# and moved the arrangement instead. This holds it: a principal street's INVENTED frontage
# may not be more uniform in construction than the documented record of the same street.
# A floor of one, absolute — the plate gives no ratio, so a share would be a number
# somebody chose.
step "no principal frontage is more uniform than the record it reconstructs" \
  python3 tools/measure_frontage_fabric.py --gate --quiet

selftest "…and its own assertion still fires when broken" \
  python3 tools/measure_frontage_fabric.py --self-test

# What a frontage is MADE OF was T-0022; what a non-dwelling standing on it is FOR is
# T-0024, legacy K32. The face rule ranks dwellings — best to the better street, meanest
# to the back one — and T-A15, dealt the first store any block parcel had had to place,
# extended the ranking to cover it rather than leaving the placement unreasoned. That
# extension was an agent's invention about 1835 commerce and was opened for the next
# commercial family to follow or refute. It is refused as a RULE and replaced by one that
# can be read off the committed record instead of argued: not one of the 31 documented
# stores, warehouses and workshops in this town stands on a light street, and every
# documented store standing on a platted street stands on its line. Two absolute
# assertions over the roofs the block parcels place, no ratchet, both green the day they
# were written — which is the only kind of absolute worth adding.
step "no block parcel stands a non-dwelling where the documented record puts none" \
  python3 tools/measure_face_rule.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_face_rule.py --self-test

# The face rule, the end rule and the frontage fabric were three modules each holding a
# piece of one policy and each re-typing its numbers — five of them, under seven names,
# across four files. T-1195 wrote the policy down: twelve clauses saying who lived and
# worked where, each with its tier and the documented records behind it, and the five
# numbers in one place that the four modules now import. The clause text is authored in
# the module; every count, street class and setback printed beside a clause is re-read
# from the committed tree on every run, which is what --check compares. THIRTEEN clauses
# since T-1610, the thirteenth being `rear_dwelling_behind_its_own_roof` — the owner's
# rear-cottage ruling of 2026-09-23, tier `inferred` and citing no record, because this
# town holds no documented roof standing as a dwelling in another roof's yard. It removes
# no outlier: all seven documented D roofs conformed already. Five assertions:
# no clause cites a record this tree does not hold; a `documented` clause has evidence
# and an inferred one has its reasoning; every outlier is explained AND every explanation
# still has its outlier; no family letter is left without a seat rule; and no module has
# taken its own copy of a shared constant back. No roof moves — this reads.
step "the placement policy still re-derives, and nothing re-typed its constants" \
  python3 tools/placement_policy_1835.py --check --quiet

selftest "…and its five assertions still fire when broken" \
  python3 tools/placement_policy_1835.py --self-test

# T-1613, the first piece of T-1199. The policy above says which GROUND a household of a
# kind belongs on; this says which LOT, and it could not be written until the lots were
# enumerated. `1835_lot_ledger.json` is that enumeration — 226 committed lots, each with
# the street its face fronts, that street's traffic class, whether it turns a corner, what
# stands on it and how many principal roofs the policy's multi-building rule lets it
# carry — every field a join over a record this project already committed.
# `1835_platted_seats.json` is the adjudication on top of it: every household the address
# book leaves at a band, offered the plat in the policy's own clause order, adopting a
# standing anonymous roof before ever asking for a new one, and handed to T-1614 in
# writing where the plat has nothing for it. Six assertions: no seat on a lot the ledger
# does not draw; no roof adopted twice; no household seated across a division line; no
# adopted roof also drawn off the order book (that would spend one roof twice); no row in
# scope left unanswered; and no owed row with a blank where its reason should be. Nothing
# is raised and nothing is baked — an adoption points at a roof that already stands and a
# slot is a request the 5C build tickets fulfil.
step "the lot ledger and the platted seats still re-derive" \
  python3 tools/seat_platted_ground_1835.py --check

selftest "…and the deal's six refusals still fire when broken" \
  python3 tools/seat_platted_ground_1835.py --self-test

# T-1638, piece 1 of 4 of T-1200. The deal above puts a household under a roof; until this
# step the ROOF said nothing back. The link ran one way — the address book's row naming its
# structure — so a visitor opening one of these South Water buildings read "Anonymous
# count-unit toward the July 1835 665-roof programme" while a file two directories away said
# which household the policy had seated in it. `1835_roof_keepers.json` is that publication,
# and its refusals are the load-bearing half: 60 of the deal's 108 adopted seats are
# households minted from the post office's letter lists, whom the owner's ruling of
# 2026-08-30 (T-0379) refuses a roof, so they are listed with the ruling rather than written
# onto a card. Nothing is raised, nothing is baked and no keeper is a reading — L276 carries
# the publication and L270 the invention underneath it.
# T-1685 ran the same pass for the Randolph–Washington tier, so the ledger is plural: the
# district rides in `DISTRICTS` with the ticket that carried it, `--check` holds every
# district the pass has been run for at once, and every seat outside them is still owed by
# name. It also added the third refusal — seven household cards are still NAMED a
# letter-list name while their person's flag has been correctly cleared, and one of them is
# seated on a Randolph roof, so the two statements are published on neither (T-1689).
step "the platted deal's roofs still name the keepers it seated there" \
  python3 tools/name_the_keepers_1835.py --check

selftest "…and the keeper ledger's assertions still fire when broken" \
  python3 tools/name_the_keepers_1835.py --self-test

# T-1614, the second piece of T-1199. The pass above enumerated the plat and handed 1,374
# of the 1,480 banded households on with a written reason; this is the file that answers
# them, on the ground the committed plat does not draw. `1835_off_plat_ledger.json`
# enumerates it — 136 tier lots the Thompson grid was closed before either tier file was
# written, the 2 School Section blocks left whole, Kinzie's Addition's 27 blocks with a
# boundary and no lot rule, the 7 placed survey chips and the 5 camp grounds carried by
# name because their own file authors no vertex. `1835_off_plat_seats.json` deals it in
# the placement policy's own clause order. EVERY SEAT IS AN ADOPTION and no slot is
# raised anywhere, because 150 of those 177 parcels have no row in the 665-roof
# programme's schedule at all and the 27 that do are marked `unsubdivided` with no
# headroom — which is the finding, not an omission. Seven assertions: no seat on a parcel
# the ledger does not draw; no roof adopted twice; no household seated across a division
# line, tested against the roof's own `reconstruction.district`; no roof adopted here that
# T-1613 already adopted, which would seat two households in one roof across two files;
# no order-book draw on ground the schedule does not open; no handed-on row left
# unanswered; and no owed row with a blank where its reason should be.
step "the off-plat ledger and its seats still re-derive" \
  python3 tools/seat_off_plat_ground_1835.py --check

selftest "…and the off-plat deal's seven refusals still fire when broken" \
  python3 tools/seat_off_plat_ground_1835.py --self-test

# T-1793, the first piece of T-1784. The off-plat deal above owes 44 households to
# `west/farms_and_country_seats`; this measures the ground they could farm before anyone
# raises a roof for them. The West is read west of the committed river on a 10 m lattice,
# cut by the corporation's 1833 bounds and by the survey tracts, and the unsubdivided
# ground outside the limits is counted in forties — the smallest holding the register and
# the 1835 press name here. It also reads the roofs already standing on that ground and the
# West's programme headroom for a D1 cabin and an A2 barn. It moves nothing; it fails when
# any of those inputs moves and the record was not rebuilt, or when its sums stop closing.
step "the West farm ground still re-derives from the seats, the tracts and the programme" \
  python3 tools/measure_west_farm_ground_1835.py --check

selftest "…and its sums and ceilings still refuse when broken" \
  python3 tools/measure_west_farm_ground_1835.py --self-test

# A dwelling nobody named is a count-unit toward a documented aggregate; a PUBLIC
# building nobody named is the claim that an institution stood here and left no record
# at all. ROADMAP T-I3 enumerated them: on 1835-07-01 the town's public buildings with a
# roof are three, all three are committed named records, and every other public function
# in Chicago was carried on inside a private building. generate_block_infill.py has
# refused the institutional families by name since L93, but only for the blocks — the
# North, West and phase-one parcels ran before it existed and nothing had ever asked the
# committed records. This asks all of them: absolute zero for I1 and I3, a ratchet at the
# one anonymous I2 that L93 records rather than deletes.
#
# T-0032 CLOSED THE OTHER HALF, which had been open since T-I3: the I3 target was SIX and
# the town's civic roofs are three, so three slots counted nothing and the schedule went on
# dealing them to blocks where every generator refused them. The step now settles every
# civic candidate against the committed dataset — a roof that stood, a building that came
# later, a function that never had a building of its own — and holds the target and the
# institutional district row to that ledger. It is the shape of fault this project has been
# bitten by twice: the court-house stood in the scene for four days while another file
# already credited it no roof, because nothing read the two together.
step "no anonymous roof claims to be a public building, and the civic target is the ledger" \
  python3 tools/measure_institutional_claims.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_institutional_claims.py --self-test

# THE OTHER NINE ROWS, which T-0032 found were cross-checked against nothing (T-0211).
# The matrix carries the same aggregate two ways that were authored independently — ten
# group rows and four division columns — and reconcile_665.py asserted only that the
# families sum to their group and the districts to the total. Nothing read a group's split
# BY DIVISION, which is precisely the pair T-0032 found disagreeing.
#
# The I3 repair does not generalise and this does not attempt it: a row above what stands
# is the ordinary, correct case for nine of these ten rows, because an anonymous dwelling
# is a legitimate count-unit toward a documented aggregate. What is asserted is the weaker
# pair that still catches the fault — the matrix must add up in BOTH directions, and a
# division standing OVER one of its group rows must say so. The second is a ratchet on a
# real residual: the North Division stands seven roofs above its rows (six freight, one
# the L93 school), reconcile_665.py clamped the negative away, and the seven slots it
# sheds to pay for them come out of the North's ordinary dwellings where nobody could see
# the transfer. Both figures are now in the programme document.
step "the group rows add up by division too, and every division over one declares it" \
  python3 tools/measure_group_district_rows.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_group_district_rows.py --self-test

# Uniformity is a claim, and no source makes it. 138 of the 218 anonymous records say
# in their own footprint note that the rectangle was sampled inside the family's
# authored band; this holds them to it, and prints the census of what still is not —
# 36 stamped massings and 40 eaves outside the band their own note cites, all of them
# on parcels whose meshes are canonical bakes (ROADMAP T-V1(b), K25). Read the census;
# a pass here is not "the town is a distribution".
step "the anonymous massings that claim a sampled band have one" \
  python3 tools/measure_massing_variety.py --gate

# The same sentence, asked of every reconstructed record and every value the crosswalk
# authors a testable band for. "Type-level choice within the D3 band" is the entire
# defence for inventing a building, so a value outside the band it cites is a note that
# is wrong about its own source — 98 of them, on 80 of 249 records (ROADMAP K25). The
# strict assertion FAILS today and is meant to: --strict runs it. What runs here is the
# ratchet, because the repair needs a bake and a permanently red dev gate would block
# every unrelated parcel behind it. A new offender, or a committed one whose value
# moved, fails. The fault may shrink and may not grow.
step "no reconstructed value is newly outside the band its own note cites" \
  python3 tools/measure_band_claims.py --gate --quiet

# The value NO record states and every visitor sees: the RIDGE the sampled pitch and
# the sampled footprint make together (T-0145). The crosswalk authors a `ridge_ft` band
# beside every eave band and nothing had ever read that column, so a parcel could repair
# its pitches into their band and push its roofs out of theirs — the fault moved one
# field over. This models the ridge from the archetype's own roof arithmetic, checks
# that model against the ridge the committed GLB actually carries, and ratchets the
# residual the same way the band-claims gate does. The residual is real and mostly
# structural: for several families no pitch inside the authored pitch band reaches the
# authored ridge band at the footprint the family authors.
step "no reconstructed roof's ridge is newly outside its family band" \
  python3 tools/measure_ridge_band.py

# ...and the same question asked of the SPECIFICATION rather than of a roof (T-0148).
# The gate above holds the eave a record happens to carry fixed, which made its residual
# read as a conflict between two committed bands — "no pitch reaches the ridge band at
# the footprint the family authors". The eave is not fixed: it is the second value the
# crosswalk authors as a band and the samplers draw from, so a ridge band is reachable
# from a (footprint, eave) PAIR. Swept that way, every family's four claims — footprint,
# eave, pitch, ridge — are satisfiable at every footprint in its own band, so nothing in
# the specification has to give way and the residual above is all repair. This holds that
# true: a crosswalk edit that authors a family which cannot be built to its own ridge band
# fails here, at the specification, instead of four runs later as a roof nobody can raise.
step "every family's footprint, eave, pitch and ridge bands are satisfiable at once" \
  python3 tools/measure_ridge_reach.py --quiet

# ...and the residual THAT gate printed as three NOTE lines, joined to what the
# generators actually deal (T-0179). Nine families are offered a SHED by their roof line
# and four cannot reach their own ridge band as one, because a shed's plane climbs the
# whole span where a gable climbs half. Nothing was broken, because no parcel dealt those
# four a shed — but which families get a shed was decided FIVE times, once inside each
# parcel, and the five had already drifted over A5. The rule now lives in
# tools/roof_form.py alone, the refusal is written on the card a visitor opens, and the
# step above holds the two together: a family dealt a form its own bands cannot carry, a
# record that does not carry its family's refusal, or a parcel that grows its own copy of
# the shed set all fail here.
selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_ridge_reach.py --self-test

# The same question asked of the crosswalk's OTHER two columns for the store families —
# `required_variant` and `variants` — which name forms rather than bands (T-1659). Three
# of those lines named forms `frame_storefront` could not draw, and two of the three were
# invisible rather than refused: C2's `levels: "1.5"` was read with `int()`, so eight
# records that state a story-and-a-half were built as one-storey shops with the shop
# opening cut through the attic floor; and C4's "side gable or hip" met a roof rule that
# gave a FRONT gable to every family whose id begins with C. The third — C3's and F2's
# hoist door — is correctly BUILDABLE AND UNBUILT, because those entries' own assumption
# notes forbid inferring one, and a capability no record exercises is exactly what a gate
# has to hold up.
step "the store families' crosswalk variants are the ones the archetype draws" \
  python3 tools/test_store_variants.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/test_store_variants.py --self-test

# The same question one attribute over, and the same answer (T-1686). `plan` decides
# where a house's front door goes, and five anonymous parcels each decided it beside
# their own form values — so all five gave H1 the three-bay hall-parlour front of a
# cottage, while H1's own entry requires `center_hall_one_and_half`, states a bare
# "5 bays" and is the ONLY family of the thirty-five that names a centre hall. Seven
# roofs stood on it. This holds the reading, the roofs, the five parcels asking one
# rule, and H2's two refused variants against the records that refuse them.
step "H1's centre hall is the crosswalk entry's, and H2's hip and Greek doorway are refused" \
  python3 tools/test_house_front.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/test_house_front.py --self-test

# And the question the two gates above cannot ask, because they read what LANDED: is
# every family the 665-roof schedule may deal to a platted block buildable at every
# size its own band allows? A family comes up rarely — there are two H1s and two H2s in
# the whole parcel — so a band whose tail the archetype refuses looks fine until the
# schedule deals into the tail and the run dies. This deals each family four hundred
# instances through the generator's own sampling and asks the archetype to build each
# one. It found H2 unbuildable over the top third of its authored eave band, D6 over
# the bottom of its own, a rounding step that put a pitch outside the band it was drawn
# from, and W2 fatal to the generator on the day it is first dealt (T-0142).
# T-0172 took the sweep off the block generator alone and onto all FOUR anonymous
# parcels — west, South Division infill and the inferred households deal the same
# families through the same archetypes and had never been asked. None of them refuses a
# deal; every one of them authors form values as per-family CONSTANTS whose note cites
# the family band, and 31 of those constants sit outside the band they cite. The gate is
# therefore a RATCHET from here: a refusal never passes, and an off-band claim passes
# only while tools/family_deal_baseline.json names it with the reason it stands.
step "every family every parcel may deal builds, and every band claim is named" \
  python3 tools/measure_family_deal.py --gate

# AGENTS.md puts one constraint above the work — the final removal of the Potawatomi
# from Chicago is August 1835, inside this project's first target year — and gives it
# one mechanism: review_required on any record blocks a scene from being marked
# released. Nothing had ever measured what that sentence covers (ROADMAP K34). It
# covered the buildings: the seven flagged households blocked nothing, and were safe
# only by the coincidence that each lives or works in a building that is flagged too.
# One record said in its own prose that it carried the flag and never had. Four
# absolute assertions and no ratchet, because this is a commitment rather than a fault
# being paid down.
step "the standing constraint reaches every record that claims it" \
  python3 tools/measure_review_constraint.py --gate

# The same shape of question asked of AGENTS.md rule 6 — a check_required source
# "may be cited in text but must not have assets derived from it", and
# docs/PROVENANCE.md says the validator enforces it. What the validator compares
# is two fields of the same source record: rights_status against the source's own
# asset_use label, so it can only fire once an author has written the violation
# down, and no source in this dataset ever has (ROADMAP K41). This asks the town
# instead, using the read-sets the archetypes and the terrain generator already
# declare. The population is banked by name: it may shrink and may not grow, and
# a repair has to be recorded with --update in the commit that made it.
step "no unresolved source is newly built into the town" \
  python3 tools/measure_rights_derivation.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_rights_derivation.py --self-test

# K41's residual, and the question one layer out: the buildings and the ground
# declare which of their figures reaches a vertex, and data/flora and data/fauna
# never had. 100 figures across the two layers, 38 of them read by the renderer
# and 58 by nothing at all — including the whole of data/fauna, which no file
# under renderers/ opens and publish.sh does not copy to the site (ROADMAP K42).
# The map is Python and the reader is JavaScript, so every declaration is scanned
# against the renderer sources with the comments stripped, in both directions.
step "every flora and fauna figure is declared read or banked unread" \
  python3 tools/measure_layer_reads.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_layer_reads.py --self-test

# The same question one level in, and it is a different question: the read-set
# above says a FIGURE is read if any renderer source reads it, and no reader in
# this project receives every record. flora.js takes five roles and fifteen
# forms; trees.js takes two roles, five forms and FOUR of the manifest's ten
# zones. So 339 of the 1,880 (record, figure) pairs the map calls read reach
# nothing, six records reach no reader at all — four of them the lakeshore's
# woody scrub, which its own zone prose describes to a visitor — and three
# recorded July inflorescences draw no flower (ROADMAP K44). Every cohort is
# scanned out of the renderer rather than restated here, and all three
# populations are banked exactly: they may not grow, and a repair has to be
# recorded with --update in the commit that made it.
step "every flora record reaches the reader its figures are read by" \
  python3 tools/measure_flora_reach.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_flora_reach.py --self-test

# The step after that one, and it is a different question again. K44 measured
# ROUTING — which reader is handed the record — and named the repair its finding
# implies: "add z08_lakeshore to TIMBER_ZONES and the four dune records are
# drawn". Measured, that repair draws nothing (ROADMAP K45(a)). TIMBER_ZONES is a
# SPECIES table: trees.js takes height, crown, foliage and density out of those
# files and then places from a hand-written COMMUNITIES mix, never from a zone's
# extent — z07_bur_oak_savanna's declared box is 4.4 km outside the modelled
# field and its oaks are drawn regardless. So a routed record whose species is in
# no mix is drawn nowhere, which the American sycamore has been all along, and
# the woody planter is a fixed 632 m square inside a field it reaches 27 % of.
# Both populations are banked and neither may worsen.
step "every routed woody record can be selected by something that places it" \
  python3 tools/measure_planting_reach.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_planting_reach.py --self-test

# The population BOTH woody gates were blind to. smoke_renderer.mjs asserts that
# "woody vegetation never occupies the river mask" off trees.group.userData.stations
# — written only inside the near-field planter's 632 m square — and the flora half
# walks instance matrices on a lattice centred on the camera. FAR_TIMBER is neither:
# five bodies of timber authored as polylines and drawn as a horizon silhouette, and
# nothing had ever asked those polylines where they stand. One of them, the belt whose
# own note says it follows South Water Street, was 39 of 39 samples over the main stem
# and 3.347 m under its surface — the line of trees across the channel in the owner's
# screenshot (ROADMAP R-BUG5). T-0031 put it back on land (0 of 136) and the step below
# keeps it there. The renderer refuses water absolutely now; this holds the table, and
# scans the clip so it cannot quietly come back out.
step "no body of far timber stands in the river" \
  python3 tools/measure_far_timber.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_far_timber.py --self-test

# T-0031 / R-BUG5(b). The belt that stood in the channel is back on land, on a line
# DERIVED from the committed `south_water` centreline rather than authored beside
# it — the owner's route 1, with the side of the street recorded as L191. The stub
# it replaced was drawn on a Wells Street 66.7 m east of the committed centreline,
# and that error is half of why it ended up in the river, so the belt is re-derived
# here on every commit. Move South Water Street and this fails until the belt moves
# with it.
step "the South Water timber belt re-derives from the street it is cut from" \
  python3 tools/derive_timber_belt.py --check

# T-0094 was filed saying the fort's pickets are flat-topped. They are not, and
# have not been since the archetype was written: the committed master carries
# 0.312 m of sharpened head on every one of its 768 posts, 8.4 % of the picket,
# and a visitor at the north wall sees the sawtooth. The claim had never been
# measured, which is how it reached a ticket. This holds the property so it cannot
# be re-filed off a screenshot, and so a flattened archetype or a decimation pass
# that ate the apexes would be named here rather than found by eye.
#
# THE PLATE HALF OF THAT FILE DOES NOT GATE, deliberately. p4_0 is a tier-5
# retrospective lithograph; it may inform a value and it may refute a claim made
# about itself, and it may not hold a build red. Run the file without --gate for
# the plate reading, which also needs Pillow and skips without it.
step "the fort's stockade is still pointed" \
  python3 tools/measure_picket_plate.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_picket_plate.py --self-test

# NOTE ON THE TWO FORT STEPS THAT FOLLOW, because they look inconsistent and are
# not. T-0094's plate half deliberately does NOT gate: it asks whether a tier-5
# retrospective lithograph supports a claim about the MODEL, and a lithograph may
# not hold a build red. T-0095's does gate, and its live assertion is a different
# question — the third one, which reads the RECORD and fires the day someone gives
# a corner work a height, a roof or a lantern on that plate's authority. Its other
# two assertions read a committed image that cannot change, so the only thing they
# can catch is the detector moving under them, which is what its baseline is for.
# One asks the plate about the town; the other asks the town about the plate.

# FOUR CROPS, FOUR PANELS OF ONE SHEET. Three of the fort layers' plates reached
# this repository as owner-supplied crops with a README and were cited by committed
# path for a month; T-0055 joined the Kinzie one to kurz_allison_1893 by hand and
# left the rest unconfirmed, and T-1107 measured them. The gate is not there to
# re-prove the identification — that is settled and written into the source record.
# It is there because a citation can rot silently: re-crop, re-scan or re-compress
# either image and four source_ids quietly stop pointing at what they claim, with
# nothing else in this repository able to notice. Six seconds to hold the join.
step "the four crops are still the panels their citations name" \
  python3 tools/measure_plate_join.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_plate_join.py --self-test

# Fort Dearborn's gates are built SHUT on purpose — the archetype's own words: a
# fort with its gates standing open makes a claim about the hour of the day, and
# the garrison is attested for the scene date. Both of them stood a quarter open.
# One leaf of each pair was placed from a midpoint that collapsed onto its own
# jamb, so 0.90 m of a 3.6 m gateway was daylight straight through the wall and
# 0.90 m of leaf lay across the pickets outside the frame — in the committed GLB,
# so in the bytes a visitor downloaded. This reads the shipped mesh rather than
# re-deriving the placement, because the derivation was the fault (T-0095).
step "Fort Dearborn's documented gates are shut" \
  python3 tools/measure_fort_gates.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_fort_gates.py --self-test

# T-0095 was filed saying p4_0 "draws the corner works RISING ABOVE the curtain
# with their own pyramidal roofs and small lanterns". It does not. It raises two
# such works and both stand over the MIDDLE of the wall, at 0.435 and 0.521 of the
# drawn run; the one angle the plate shows unoccluded is drawn plain, and the other
# is behind a tree. This is the second Fort Dearborn parcel in two days seeded by a
# plate read with the eye (T-0094 was the first), so the refutation is held by a
# measurement rather than by a paragraph — and its third assertion fires the day
# the record is built to the misreading anyway.
step "p4_0 raises no work at either angle of the fort it draws" \
  python3 tools/measure_fort_works_plate.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_fort_works_plate.py --self-test

# T-0197 audited the rest of that table, because three of its eight rows had been
# struck as wrong in a week and rows 1, 2 and 6 had never been measured at all —
# while already carrying TWO built ways on the reservation. Row 2 is the first row
# of that table to survive measurement: p4_0 draws one bare corridor, it meets the
# wall at the gate, it runs west, and it reaches the shore. Row 1's "both plates"
# is struck (p4_1 draws no way at the fort, on a detector that finds the way it
# draws elsewhere on the same bank). Row 6's flagstaff stands at 0.495 of the wall
# — over the gate, not in the parade where exclusions.json puts the FIRST fort's.
# Two of the three assertions here ask the TOWN about the plates, which is why this
# one gates where T-0094's plate half does not: they fire the day fort_bank_track
# is swung back east, or either way's geometry_confidence is promoted on the
# strength of a tier-5 lithograph.
step "the ways the fort plates draw are still the ways the town was built to" \
  python3 tools/measure_fort_ways_plate.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_fort_ways_plate.py --self-test

# T-0617. The same rule, applied to the owner's four Sauganash views: a row of
# docs/RESEARCH/sauganash_image_accuracy.md states a measurement, names the tool
# that made it, and prints the number. This gates on the four claims the note
# rests on — five bays over five with the door in the middle, and an annex whose
# courses are coarser than the block's siding — and on drift in the banked
# reading, which is how a detector edit that quietly moves a number gets caught.
step "Braunhold's Sauganash still says what the research note says it says" \
  python3 tools/measure_sauganash_plate.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_sauganash_plate.py --self-test

# T-0649. The fifth image the owner deposited beside those four, read against the
# 1838 harbour-light plate. The reading's whole point is a NEGATIVE — the sheet is
# composed rather than constructed, so nothing on it can be inverted to a station —
# and a negative is exactly the kind of finding that rots in silence. This gates on
# the ten claims docs/RESEARCH/chappel_shore_lighthouse.md rests on, and on drift in
# the banked reading of both sheets.
step "the Chappel shore drawing still refuses to place its own station" \
  python3 tools/measure_chappel_shore_lighthouse.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_chappel_shore_lighthouse.py --self-test

# T-0626. The plan the record now carries rests on ONE arithmetic result taken off
# that banked reading: both lines out of the drawn apex are world-horizontals, so
# they are two RIDGES meeting at a point, and two ridges of one wall height and one
# pitch meet only when they span the same width. That is what forces the cross
# wing's span in generators/archetypes/frame_tavern.py, so it is gated rather than
# quoted — if the finding ever flips, the record's derivation is stale.
step "both lines out of the Sauganash's drawn apex are still ridges, not rakes" \
  python3 tools/sauganash_apex_lines.py --gate --quiet

# The datum must remain the output of its committed ground control, never a
# hand-edited number. Skips (exit 0) when pyproj is not installed.
step "datum re-derivation" \
  python3 tools/rederive_datum.py

# T-0878. The verdict on the NA Wright sheet's registration is a MEASUREMENT — four
# models scored on eleven control points, a leave-one-out for each, and a table of how
# far every committed reading off that sheet would move under each. A verdict of that
# shape rots the moment its inputs move, and three of its inputs are files other
# tickets edit: the eight control points, the three section corners, and T-0797's
# measured line table. So it is re-derived here rather than quoted. Pure Python by
# design — numpy is not installed in the agent sandbox and a step that needs it SKIPS
# (T-1083), which is not a gate.
step "the NA Wright registration's adjudication still matches its own measurement" \
  python3 tools/adjudicate_wright_na_fit.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/adjudicate_wright_na_fit.py --self-test

# The liberties the walkthrough shows must still be the ones the markdown
# states. LIBERTIES.md is append-only and is the source of truth; data/
# liberties.json is derived and committed so the site needs no build step, which
# only holds up if drift is a gate failure rather than a discovery.
#
# Since T-0054 it also asks WHICH SECTION each entry is in, from two independent
# statements — the heading it sits under and the `**Resolved:**` line in its own
# text — because `resolved` is the section validate.py stops checking. It used to
# be the last section in a document whose one rule is that liberties are
# APPENDED, so 23 entries landed in the exemption by doing what they were told,
# and the drift check above could not see it: the markdown and the JSON agreed,
# both reading the fault the same way (the T-0207 shape).
step "liberties derived from docs/LIBERTIES.md" \
  python3 tools/compile_liberties.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/compile_liberties.py --self-test

# T-3859: the context cities' landmarks (churches, elevators, works, stacks) are placed by
# tools/build_landmarks.py from data/landmarks/research.json. A hand edit of a placed file, a
# source id that is not on disk, a landmark on a carriageway or over another fails here.
step "context landmarks rebuild from their research file, clear of the streets (T-3859)" \
  sh -c 'python3 tools/test_landmark_clearance.py && python3 tools/build_landmarks.py --check'

# T-3887: the 1871 river tunnels, the Lake Tunnel and the crib are laid by
# tools/build_tunnels_1871.py from data/tunnels/research.json on the 1870 plan (a portal too
# shallow for its arch, a cut that leaves no roadway, a crib ashore or a source not on disk
# fails), and walked as tunnels-1871-walk.js walks them: down a ramp, under the river, out to
# the crib and back, kept off the railings from the street.
step "1871 river tunnels, Lake Tunnel and crib rebuild from their research file (T-3887)" \
  python3 tools/build_tunnels_1871.py --check
step "1871 tunnels walk: ramps, covered ways, cages, the tunnel railway, the crib's deck, the fire night's crowd (T-3887)" \
  node tools/test_tunnels_1871.mjs

# The renderer reads the sidecars and never the dataset, which only keeps the
# walkthrough and the archive together if a record edited without a recompile is
# a failure here rather than a discovery on the deployed site.
step "sidecars derived from data/" \
  python3 tools/compile_scene.py --all --check

step "scene membership prevents another year's reconstructions from being backcast (T-3654)" \
  python3 tools/test_scene_selection.py

# T-3654: a citywide context is generated from a graded map plan and portable kit.
step "1871 map controls still match the historical raster" \
  python3 tools/fit_1871_city_map.py --check

step "1871 registration comparison and independent checks reproduce" \
  python3 tools/audit_1871_city_map.py --check

step "1871 research overlay preserves the original map pixels and current plan" \
  python3 ../pre_fire_v1/tools/build_geography_overlay.py --check

step "1869 harbor relative traces retain their verified raster and unregistered status" \
  python3 tools/trace_harbor_1869.py --check

step "1871 portable period kit is reproducible" \
  python3 generators/city_context_emit.py --check

# T-4015. The West Division's streets are the 1870 map's: which of today's lines it prints and
# the names lettered on them, read off the scan by tools/read_1870_streets.py.
step "1871 West Side streets are the 1870 map's reading of today's lines, current with its scan and hand readings (T-4015)" \
  python3 tools/read_1870_streets.py --check
step "Fairground fields and meshes rederive from the dated water masks" \
  python3 generators/fair_terrain_emit.py --all --check
step "July 1893 downtown ground rederives from dated readings" \
  python3 generators/downtown_1893_emit.py --check
step "July 1893 downtown context rederives from dated readings" \
  python3 tools/build_fair_context_1893_downtown.py --check
step "July 1893 Englewood, Ashland Boulevard and stock yards ground rederives from its specs (T-4935)" \
  python3 generators/district_1893_emit.py --check
step "July 1893 Englewood, Ashland Boulevard and stock yards contexts rederive from the plans (T-4935)" \
  python3 tools/build_district_contexts_1893.py --check

# T-3686. The 1871 streetscape (owner, 2026-11-21): the lamps, telegraph poles and wires and
# hitching posts on the walks, and the street trees on the house streets, are laid from the
# city above; the committed files are what the tool writes, item for item.
step "1871 street furniture and street trees re-lay from the city (T-3686)" \
  python3 tools/lay_1871_street_furniture.py --check

step "Jackson Park streets and storefronts rederive from the dated readings (T-4041)" \
  sh -c 'python3 docs/RESEARCH/worlds-fairs/1893/terrain/build-terrain-inputs.py --context-only --check && python3 tools/build_fair_context_1893.py --check'

# T-4620: the trees of the neighbourhoods round the fair are laid from the context above.
step "1893 neighbourhood trees re-lay from the fair context (T-4620)" \
  python3 tools/fair_woods_1893.py --check

step "The cross-year inventory separates building histories, sightings and Great Fire outcomes (T-4270)" \
  python3 tools/test_structure_timeline.py
step "Chicago streets from Congress to Prairie meet the earlier street network and clear the later parcels (T-4271)" \
  python3 tools/test_prairie_streets_1893.py
step "South cross streets join Congress and Sixteenth without entering Prairie lots (T-4279)" \
  python3 tools/test_south_streets_1893.py
step "July 1893 blocks west of Dearborn stand clear of the streets, the river and the matched buildings (T-4936)" \
  python3 tools/test_downtown_west_1893.py
step "South State, Wabash and Michigan retain historical addresses, dated footprints and openings (T-4279)" \
  python3 tools/test_south_fronts_1893.py
step "Southern downtown elevations keep their profiles and inspection targets in both detail settings (T-4279)" \
  node tools/test_south_fronts_1893.mjs
step "South sidewalks connect across the blocks and keep trees and lamps clear (T-4279)" \
  node tools/test_south_walks_1893.mjs
step "Illinois Central Station connects both approaches to the platform stairs (T-4281)" \
  node tools/test_south_station_1893.mjs
step "1893 south grounds: La Rábida, Krupp, the Leather hall, the Cliff Dwellers' rock, the Maya ruin casts and the Annex's shed roofs (T-4616)" \
  node tools/test_south_4616.mjs
step "1893 north grounds: the Fine Arts annexes, the landing boards, the Japanese Tea Garden, the Puck Building and the gate booths (T-4617)" \
  node tools/test_north_4617.mjs
step "1893 Midway: Venice and Murano, the Persian Palace's lights, the Vienna Café's timber, the Street in Cairo's ground, the railway's bridge over the Midway and the Ice Railway's board (T-4618)" \
  node tools/test_midway_4618.mjs
step "Prairie Avenue houses and directory estimates can be inspected and keep their footprints in both detail settings (T-4271)" \
  node tools/test_prairie_houses_1893.mjs
step "Prairie Avenue street trees and paved walks clear the house fronts, bays and stoops (T-4271)" \
  node tools/test_prairie_walks_1893.mjs
step "Commercial fronts match the atlas lots and directory addresses along the downtown walk (T-4262)" \
  node tools/test_downtown_fronts_1893.mjs
step "Congress Street terminal stairs meet both platforms (T-4262)" \
  node tools/test_congress_terminal_1893.mjs
step "The downtown river bridges and cable lines connect with the July streets (T-4262)" \
  node tools/test_downtown_transit_1893.mjs
step "1893 trains and the Moving Sidewalk run: board, ride, drive, never through one another (T-4414)" \
  node tools/test_fair_rail_runs_1893.mjs
step "The two dated Illinois Central grain elevators clear the 1893 harbor slips (T-4262)" \
  node tools/test_central_elevators_1893.mjs
step "Thirty-six state and territorial buildings retain distinct, sourced elevations (T-4260)" \
  node tools/test_state_pavilions_1893.mjs
step "Sixteen national pavilions follow their documented plans and roof heights (T-4225)" \
  node tools/test_foreign_pavilions_1893.mjs

step "July 1893 shoreline readings keep registered hall and station walls on dry ground (T-4235)" \
  node tools/test_shoreline_1893.mjs
step "Eight Midway concessions keep their gates and distinctive fronts in both detail tiers (T-4261)" \
  node tools/test_midway_fronts_1893.mjs
step "The 1893 Midway's Ice Railway and Captive Balloon stand in their lots and run, boarded, ridden and driven (T-4412)" \
  node tools/test_midway_rides_1893.mjs
step "A Ferris Wheel car has its forty chairs, riders and conductor; the Ice Railway runs on ice; the balloon park restaurant is laid (T-4619)" \
  node tools/test_rides_4619.mjs
step "1893 round pieces shade round; octagonal buildings, boxes and ridges keep their edges (T-4452)" \
  node tools/test_round_normals_1893.mjs
step "Grand Basin sculpture keeps its measured forms, and Columbian Fountain figures are turned round (T-4570)" \
  node tools/test_basin_sculpture_1893.mjs
step "1893 water mirrors the halls and shelves at earth banks; the Grand Basin stands in a masonry wall with landing steps (T-4612)" \
  node tools/test_fair_water_1893.mjs
step "Court of Honor statues, the Quadriga and the Administration groups wear closed round skins (T-4576)" \
  node tools/test_fair_sculpture_skin_1893.mjs
step "Lagoon hall domes, drums and figures follow their turned profiles (T-4576)" \
  node tools/test_round_profile_1893.mjs
step "State building domes, columns and carved masses are turned, Light stays cheap (T-4576)" \
  node tools/test_state_turned_1893.mjs
step "Visitors can see into five 1893 exhibition halls in both detail settings (T-4264)" \
  node tools/test_hall_interiors_1893.mjs
step "Wooded Island planting stays on dry ground and clear of walking routes (T-4265)" \
  node tools/test_wooded_island_1893.mjs
step "The north inlet lighthouse and life-saving station meet their shore (T-4265)" \
  node tools/test_north_inlet_1893.mjs
step "The 1893 fair day: 8 July by default, any open day by choice, dated trains, Viking and Cold Storage (T-4398)" \
  node tools/test_fair_day_1893.mjs
step "Every 1893 fair walk ends at a walk, building or bridge; the South Inlet bridge stands (T-4406)" \
  python3 tools/test_fair_walk_ends_1893.py
step "The 1893 launch circuit stays in deep water, clear of banks and moored craft, under every bridge (T-4407)" \
  python3 tools/lay_launch_circuit_1893.py --check
step "The 1893 electric launches run their circuit, carry riders and can be driven and handed back (T-4407)" \
  node tools/test_launch_circuit_1893.mjs
step "The 1893 gondola trips stay afloat hull and all, clear of the launches, the bridges and each other, and lie alongside their stages (T-4407)" \
  python3 tools/lay_gondola_loops_1893.py --check
step "The 1893 gondolas row their round trips, carry riders and can be rowed and handed back (T-4407)" \
  node tools/test_gondolas_1893.mjs
step "The 1893 Christopher Columbus and Viking make their lake trips afloat and off the pier, carry riders and can be steered and handed back (T-4407)" \
  node tools/test_lake_craft_1893.mjs
step "The 1893 stock yards retain their walking lanes and intact Cold Storage exterior (T-4265)" \
  node tools/test_stock_yards_1893.mjs
step "1893 fair fence, gates and Stony Island stands rederive from the Directory, the Report and the 1893 context (T-4408)" \
  python3 tools/edges_1893.py --check
step "1893 fair fence closes round the grounds, gate lanes stay clear, stands keep off streets and tracks, and no unexplained open grass lies outside (T-4408)" \
  node tools/test_edges_1893.mjs

step "1933 fair streets rederive from the dated exhibit and neighborhood maps (T-4042)" \
  python3 tools/build_fair_context_1933.py --check
step "1933 fair parking fields, west fence and 18th Street footbridge rederive from the April 1933 plan (T-4399)" \
  python3 tools/edges_1933.py --check
step "1933 parking fields keep their cars off the tracks and halls, the fence has no gaps and the footbridge stairs climb evenly (T-4399)" \
  node tools/test_edges_1933.mjs
step "1933 visitors come and go through the 23rd Street fence gate on made ground, clear of walls (T-4442)" \
  node tools/test_gate_arrivals_1933.mjs
step "1933 Central Station, its platforms and sheds, the Roosevelt Road, 23rd and Seventh Street viaducts and the 23rd Street steel walk stand clear of the tracks, drives and survey boxes, and their stairs climb evenly (T-4418, T-4424)" \
  node tools/test_surroundings_1933.mjs
step "1933 South Side lots, alleys, houses and shops keep to their blocks and off the landmarks (T-4400)" \
  node tools/test_south_fabric_1933.mjs
step "1933 South Side landmarks stand clear of the streets and the block fill (T-4401)" \
  python3 tools/test_south_landmarks_1933.py
step "1933 Saturday crowd circuits are what fair_crowd_1933.mjs writes (T-4403)" \
  node tools/fair_crowd_1933.mjs --check
step "1933 Pabst Casino, Hollywood, Cactus Pergola and Seminole village stand on their plans, and resting visitors sit on real seats, near and far (T-4419, T-4425)" \
  node tools/test_island_south_1933.mjs
step "1933 Hey Dey, Rapids, Seminole archery ground, Egyptian Temple, Pabst stage and boardwalk and Scout camp stand on their plans and move (T-4423)" \
  node tools/test_midway_three_1933.mjs
step "1933 lagoon launches and the gondola can be steered by the water, banks and bridges (T-4413)" \
  node tools/test_lagoon_helm_1933.mjs
step "Boats with a crew can be ridden while her people sail her, out and back or round her course (T-4413)" \
  node tools/test_boat_captain.mjs
step "1893 lagoon boats can be steered or ridden with their pilot (T-4413)" \
  node tools/test_fair_boats_helm_1893.mjs
step "The two fairs have flush plank joints at their boat landings (T-4917)" node tools/test_landing_timber.mjs
step "1933 launch pilots, the gondolier and 1893 boatmen stand at their helms, work the wheel and oar under way (T-4425) and leave when the visitor steers (T-4420)" \
  node tools/test_boat_crew.mjs
starts_first step "1933 buses, trains, streetcars, chairs and parked cars can be driven, and streetcars and cars ridden (T-4413)" \
  node tools/test_land_drive_1933.mjs
step "1933 South Side motor coaches run on Michigan and South Park, cars turn at corners, and no streetcar, coach, car or truck overlaps another or stands jammed (T-4421, T-4425)" \
  node tools/test_city_traffic_1933.mjs

# T-3895. The 1871 house lots (owner, 2026-11-29: "alleys and front yards and fences and gardens
# and furniture all over the city is missing"): every house's fences, yards, outbuildings,
# gardens, rigs and alley are laid from the city above and its households; the committed file
# is what the tool writes, and none of it stands on a building or a named structure.
step "1871 house lots re-lay from the city and its households (T-3895)" \
  python3 tools/lay_1871_lots.py --check
# T-3553 P11. The town's animals stand by the lots' own sheds, pens and coops, and none in a wall.
step "1871 town animals re-lay from the lots, clear of every building, fence and shed (T-3553 P11)" \
  python3 tools/lay_1871_animals.py --check

# Kevin 2026-12-17 ("no alley furniture, horses, wagons"): a wagon and standing team down the
# business district's alleys; the committed placements are what the tool writes.
step "1871 alley wagons and teams re-lay from the city's alleys (Kevin 2026-12-17)" \
  python3 tools/lay_alley_stands_1871.py --check

# T-4007 (owner, 2026-12-04: "Do we have a place to live for all 300k people in chicago?"). The 1871
# city's homes counted against the 1870 census (families and dwellings, Table XXI; occupations, Table
# XXXII) and Colbert & Chamberlin's 1871 divisions; the committed count is what the tool writes.
step "1871 housing and workplace count re-derives from the city, its lots and its occupancy (T-4007)" \
  python3 tools/count_1871_housing.py --check

# T-3805: the street dress round the jaunt stops is laid clear of doorways, board crossings,
# carriage ways and the walk's through-path; the furniture check refuses each of those.
# T-3740: and the street trees' boxes clear of the houses' doors, gates and steps, the board
# crossings, the corners and the posts; the trees' check refuses each of those.
selftest "1871 street furniture check refuses doorways, crossings and the through-path (T-3805)" \
  python3 tools/lay_1871_street_furniture.py --self-test

# T-3951 (owner, 2026-12-01: "electrical lines to and from nowhere, dont let this happen"). Every
# 1871 telegraph wire runs pole to pole, or from the Court House cupola to a standing building's
# cornice; no span, pole or guy stands in or crosses any footprint the city stands up NOW (the
# context rows, street walls, river front, landmarks and named structures); every dead end is guyed
# and raked back; no pole leans past 3 degrees. Red after another layer moved buildings: re-run
# tools/lay_1871_street_furniture.py and commit its two files.
step "1871 telegraph wires run pole to pole, clear of every building (T-3951)" \
  python3 tools/check_1871_wires.py
selftest "1871 wire check refuses a wire to nowhere, a span or guy through a building and an unguyed end (T-3951)" \
  python3 tools/check_1871_wires.py --self-test

# T-3803. The shop signs round the 1871 jaunt stops carry firms of Edwards' 1871 directory at
# their listed numbers: every firm sits on its face's parity and number span, every street's
# numbering carries its evidence, and every listing keeps its page and line.
step "1871 directory firms sit on their calibrated faces with their listings (T-3803)" \
  python3 -I tools/build_1871_directory_fronts.py --check
step "1871 expanded listings retain their citations and location status (T-3989)" \
  python3 -I tools/build_1871_business_catalog.py --check
step "1871 frontage evidence resolves to the cited listings and sources (T-3990)" \
  node tools/test_1871_business_placements.mjs
# Kevin 2026-12-07 (the photograph of Dearborn Street north from Madison): the named blocks whose
# names are lettered across their fronts are named as Edwards' 1871 directory (or the photograph)
# names them, each on a listed face, every source resolving.
step "1871 block names are their listings' and stand on listed faces" \
  python3 -I tools/build_1871_block_names.py --check
# T-4120 (Kevin's testing notes, 2026-12-09: many signs just "Saloon"): the fronts the directory
# firms leave unnamed take a proprietor from Edwards' 1871 classified list where the occupancy
# found one at that building, each with its page and line, rebuilt byte for byte from the inputs.
step "1871 storefront names are classified listings with page and line, reproduced from their inputs (T-4120)" \
  python3 -I tools/build_1871_storefront_names.py --check
selftest "1871 storefront names refuse a misread, an agent's line and a lower-case name (T-4120)" \
  python3 -I tools/build_1871_storefront_names.py --self-test
step "1871 shop boards near the eye are lettered sharp, hide their atlas copy, and give it back (T-4120)" \
  node tools/test_sign_closeups_1871.mjs
step "1871 boards say whole, sensible words: headings read the right way round, pier boards keep whole words (Kevin 2026-12-10)" \
  node tools/test_sign_words_1871.mjs

# T-4007. Every 1871 shop, business block and works carries a use: the business Edwards' 1871
# classified directory lists at its number, or an estimated trade from its street's listings.
# The occupancy reproduces byte for byte from the committed extraction and the 1871 city, and
# every listed building's listing keeps its page, line and placement.
step "1871 occupancy reproduces from its directory extraction and keeps its listings (T-4007)" \
  python3 -I tools/build_1871_occupancy.py --check
# T-4193: and its named rooms (ROOMS) — each a line read on the page image, on a building of the city graded
# no better than inferred, every reviewed line placed or set down as not placed with its reason.
selftest "1871 occupancy check refuses an invented source, an estimate passed off as a listing, a lost line, and an unread, dropped or over-graded room (T-4007, T-4193)" \
  python3 -I tools/build_1871_occupancy.py --self-test
step "1871 cards carry their occupancy: a listing attested with page and line, an estimate reconstructed, firm-lettered fronts unchanged (T-4007)" \
  node tools/test_1871_occupancy_card.mjs

# T-4014 (owner, 2026-12-04: "could we populate the entire city with named people in their houses at
# their addresses", then "Yes let's do it"). Each residence Edwards' 1871 alphabetical directory
# prints is set in the drawn home its number lands on, by the occupancy's own street numbering;
# the placement reproduces from the committed extraction, never overfills a home, and every person
# keeps their page and line.
step "1871 residents reproduce from their directory extraction, each in a home with their line (T-4014)" \
  python3 -I tools/build_1871_residents.py --check
selftest "1871 residents check refuses an invented source, a person in no home or a lost line, and an overfilled house (T-4014)" \
  python3 -I tools/build_1871_residents.py --self-test
step "1871 house cards name their residents: attested names with page and line, the house graded by its placement (T-4014)" \
  node tools/test_1871_residents_card.mjs
# T-4014: Chicago's 1870 households as counts from the IPUMS full count (fetched in Actions with the
# owner's key; IPUMS's terms forbid keeping its records): the committed file holds counts only, no
# cell under ten households.
step "1870 Chicago household counts hold counts only, every cell of ten or more households (T-4014)" \
  python3 -I tools/ipums_1870_households.py --check
selftest "1870 household check refuses kept records, a small cell and an invented source (T-4014)" \
  python3 -I tools/ipums_1870_households.py --self-test

# T-3804. The street walls round the 1871 jaunt stops: every restyled row is a standing generated
# row, every added front keeps off the landmarks and its neighbours, and every profile and named
# building's source resolves.
step "1871 street walls stand on their rows and sources (T-3804)" \
  python3 -I tools/build_1871_street_walls.py --check
step "No 1871 filler building stands more than half a metre inside a landmark or another building: the generated rows, the added fronts and the river lots that survive city-context.js's drop rules, tested over their whole plan (Kevin, 2026-12-04)" \
  python3 -I tools/check_1871_filler_overlaps.py
selftest "The filler-overlap check refuses what it is for: a row reaching into a landmark is dropped, two fronts crossing in a plus are refused, a row touching a landmark's line is kept" \
  python3 -I tools/check_1871_filler_overlaps.py --self-test
# T-4183 (the owner, 2026-12-13: "just make sure you don't start needing to shift things to block
# roads or rails or walkways etc"): no more filler buildings on a carriageway, walk, crossing,
# bridge deck, quay or track than dev had when the town was drawn to the Sanborn sheets.
step "No more 1871 filler buildings stand on a street, walk, crossing, deck, quay or track than dev had (T-4183)" \
  python3 -I tools/check_1871_buildings_off_ways.py
selftest "The ways check counts a building on a road, a deck or by a track, and not one touching a walk's edge" \
  python3 -I tools/check_1871_buildings_off_ways.py --self-test
step "The names the 1868-9 Sanborn sheets print on 1871 buildings are looked up in Edwards 1871 as the town places it (T-4183)" \
  python3 -I tools/check_1871_sanborn_names.py --check

# T-4167 (Kevin's leftovers list, 2026-12-12). Named 1871 buildings stand off the walks and
# roadways the 1871 plan draws (each refusal written in the tool), and the THEN line's old
# house numbers reach every numbered street, not only the directory's faces round the stops.
step "No named 1871 building stands on a walk or roadway the 1871 plan draws, save the refusals written in the tool (T-4167)" \
  python3 -I tools/seat_1871_structures_off_streets.py --check
selftest "The street-seating check refuses a building laid across a walk and moves it to its building line (T-4167)" \
  python3 -I tools/seat_1871_structures_off_streets.py --self-test
step "1871 street numbering is what the occupancy model gives (T-4167)" \
  python3 -I tools/build_1871_street_numbering.py --check
step "The THEN line reads an old house number along every numbered 1871 street, 'about' where only the pooled rate numbers it (T-4167)" \
  node tools/test_1871_street_numbering.mjs

step "1871 buildings, crossings and generated surfaces are spatially coherent" \
  python3 tools/check_city_1871.py

selftest "1871 browser acceptance harness rejects broken contracts" \
  node tools/smoke_city_1871.mjs --self-test
step "1871 quay approaches update only existing deck waypoints (T-4019)" \
  node tools/test_quay_access_1871.mjs

# T-3687: the Great Fire's map and clock. Every timed place cites a source and lies in the
# burnt district, every hour falls inside the fire, and the local outlines are re-derived
# from the scene's rivers and shoreline, so a moved river is red here, not a wrong fire.
step "1871 Great Fire district and hours are sourced and current (T-3687)" \
  python3 tools/fire_1871.py --check

selftest "…and its own checks fire when broken" \
  python3 tools/fire_1871.py --self-test

selftest "1871 Great Fire picture harness keeps its stands inside the fire" \
  node tools/qa_city_fire_1871.mjs --self-test

selftest "The Great Fire's night pictures (T-4631) read a white cloud and a hard horizon line as such" \
  node tools/qa_fire_look_t4631.mjs --self-test

# T-3751 (the owner, 2026-11-26: "Ensure the visual state of the environment corresponds to the
# chronology and events described in the narration"): each Great Fire stop's landmark is burning,
# burnt or standing at the stop's hour as its words say, its goods are on the ground, and its stand
# is on the corner it names, read through the renderer's own fire map, in every telling.
step "Great Fire jaunt stops show what their words say, at their hours (T-3751)" \
  node tools/check_fire_jaunt.mjs

selftest "…and a stand off its corner or a landmark burnt before its stop is refused" \
  node tools/check_fire_jaunt.mjs --self-test

# T-3553 (the owner, 2026-12-04: people "walking through objects or walls"): a stage drives its
# figures in straight lines between their marks, which nothing at run time keeps out of a house.
step "No staged jaunt figure stands in or walks through a building, in any year or telling (T-3553)" \
  python3 tools/check_stage_walls.py --gate

selftest "…and a figure stood in, shown in or walked through a house is refused" \
  python3 tools/check_stage_walls.py --self-test

# T-2747: the 1904 built-so-far walk is written from the building records, so a building
# that gains detail without the walk being rewritten is red here, and the walk stays current.
step "1904 built-so-far walk matches the building records (T-2747)" \
  python3 tools/jaunt_built_so_far.py --check

step "Jaunt schema, destinations and reachable state graph (T-1253)" \
  python3 tools/compile_jaunts.py --check

step "Jaunt refusal and data-only expansion fixtures (T-1253)" \
  python3 tools/test_compile_jaunts.py

# T-3681: each jaunt's Spanish telling (data/jaunts/_es/<id>.txt) compiles to the overlay beside
# its English (sidecars/<scene>/jaunts/es/). Each passage carries the mark of the English it was
# translated from, and the app shows it only while that English stands, so a change to a jaunt's
# English never stales this step.
step "Spanish jaunt overlays are as built from their words files (T-3681)" \
  python3 tools/jaunts_es.py --check

# T-3590: every jaunt's school grade band is measured from its own words (the mean of five
# grade-level formulas); a jaunt for grades K-2 or 3-5 reads inside its band, any other within one.
step "Jaunt grade bands match the reading level of their words (T-3590)" \
  python3 tools/jaunt_reading_level.py --check

# T-2039 (of T-1271): the LIBRARY, not one story — the 25 named premises, the six
# priority jaunts featured, 4-8 stops, quiet outings, keepsake families and ranks
# reachable without replay, and the owner's subjects each carried by a jaunt.
step "Jaunt library shape: roster, featured six, families, ranks, subjects (T-2039)" \
  python3 tools/audit_jaunts.py
selftest "…and each of its assertions still fires when the library is broken" \
  python3 tools/audit_jaunts.py --self-test

# compile_jaunts proves a jaunt is well-formed; this reads what it SAYS: no Indigenous
# encounter staged, no figure or asset carried, no quotation the claims do not hold
# verbatim, no restricted source cited (T-2040).
step "Jaunt content refusals across the library (T-2040)" \
  python3 tools/audit_jaunt_refusals.py

selftest "…and each refusal still fires when broken (T-2040)" \
  python3 tools/audit_jaunt_refusals.py --self-test

# The owner, 2026-11-07: a 1904 jaunt stop at a house later torn down says when, with a
# claim, from data/jaunts/_names/demolished.json.
step "1904 jaunt stops at torn-down houses say when (demolition notes)" \
  python3 tools/check_jaunt_demolitions.py
selftest "…and the demolition gate still fires on a stop stripped of its year" \
  python3 tools/check_jaunt_demolitions.py --self-test

step "Source-use backlinks match authored claims (T-1248)" \
  python3 tools/compile_source_use.py --check

# The Glessner street/stable opening schedule is generated from the record, so a
# record change that is not re-scheduled is caught here (T-2211).
step "Glessner street and stable opening schedule matches its record (T-2211)" \
  python3 tools/glessner_opening_schedule.py --check

# The stable-roof reading re-solves two committed cameras and reads the roof
# through them, so a camera, pick or record height that moves without the report
# being re-written and re-read is caught here (T-2758).
step "Glessner stable-roof reading re-derives from its cameras (T-2758)" \
  python3 tools/glessner_stable_roof_read.py --check

# The cupola reading fits the stable cupola's height, size and place to both
# northwest prints through T-2758's re-solved cameras, so a pick, camera or record
# number that moves without the report being re-written and re-read is caught here
# (T-3031).
step "Glessner stable-cupola reading re-derives from both prints (T-3031)" \
  python3 tools/glessner_cupola_read.py --check

# HABS 15's camera is the stable_level fit on measured controls at the stable, and
# the hoist stone is read through it and through T-2758's HABS 01 doorway fit, so a
# pick, camera or record number that moves without the report and the camera being
# re-written and re-read is caught here (T-3147).
step "Glessner stable-end reading and HABS 15's camera re-derive (T-3147)" \
  python3 tools/glessner_stable_end_read.py --check

# Both north cameras are re-solved with the gable pairs' sill and head left free, so
# a pick, camera or record height that moves without the reading being re-written,
# or a record that builds the pairs outside it, is caught here (T-2850).
step "Glessner north gable pairs stand where HABS 13 and 14 read them (T-2850)" \
  python3 tools/glessner_north_pairs.py --check

# Taylor 2135 is refitted on the Prairie front's first-floor jambs with the stacks withheld,
# and the front's lights stand at HABS sheet 6's places and widths, so a pick, camera or
# opening that moves without the reading being re-written is caught here (T-2858).
step "Glessner's Prairie lights stand on HABS sheet 6, Taylor 2135 refitted on them (T-2858)" \
  python3 tools/glessner_prairie_front.py --check

# The north tower's finial is read through both north cameras, and the cone's size off
# its silhouette, so a plan moved to HABS 14's tip alone (which that camera cannot hold
# off the wall's plane) or a camera that moves without the reading is caught (T-2872).
step "Glessner north tower stands where HABS 01's tip and silhouette read it (T-2872)" \
  python3 tools/glessner_north_finial_read.py --check

step "Source-use fixtures preserve joins, counts and public boundaries (T-1248)" \
  python3 tools/test_compile_source_use.py

step "source browser counts and filters" \
  node tools/test_sources_view.mjs

# The home page's destination clips (T-2685): every clip a card names ships in both
# formats, nothing ships unnamed, and the weight stays capped. `--browser` drives the
# page itself; no smoke part loads the Observatory.
step "home page destination clips: named, in both formats, inside the cap (T-2685)" \
  node tools/test_portal_clips.mjs

# The launch page at /4d/ (T-3798): the System check's verdict for every kind of computer,
# year tiles with status badges and stills, the tools and dialogs. `--browser` drives the page.
step "launch page: check verdicts, year tiles with status badges and stills, tools (T-3798)" \
  node tools/test_launch_page.mjs

step "Places routes, source permissions and the walking grid (T-3970)" \
  node tools/test_places.mjs

# Launch access (T-3797): rights by sign-in address, the grant against its rule, only the owner
# gives or takes admin, no access keys. The rules run for real in test_launch_rights_emulator.mjs.
step "launch access: rights by email, owner-only admin, the Admin panel's imports (T-3797)" \
  node tools/test_launch_rights.mjs

# Cloud play (T-3793..T-3795): the starter checks a Firebase ID token and reads rights as the
# player, starts a Spot L4 with Google's own two-hour end, caps the month's hours, and stops on
# the budget; the machine scripts parse and gate the stream by the session's token.
step "cloud play starter: tokens, rights, the machine, hours cap, budget stop (T-3793..T-3795)" \
  node tools/test_stream_starter.mjs

# Console phase 3 (Cost and keys): the starter's admin calls answer admins only, list and stop
# every machine on every cloud, sum the ledgers and hold the settings in range; the key register
# keeps names and dates only (the page and the rules refuse anything like a key); bills add up.
step "console cost and keys: starter admin calls, settings, key register, bills (console phase 3)" \
  node tools/test_console_costs.mjs

# The Mac and PC preview (T-3956): a player asks for it, an admin lets them in from the console's
# Downloads page, and the download function hands someone with the right an hour-long link to a
# build in the private bucket; the rules, erasing, the pages and the emails agree.
step "Mac and PC preview: the ask, Let in, builds, the download function's decisions (T-3956)" \
  node tools/test_preview.mjs

# Cloud play looks by dragging (?look=drag): a streamed browser cannot pass the pointer lock to
# the player's own, so the left button held turns the view and a plain click stays a click.
step "cloud play drag look: ?look=drag turns by dragging, asks for no lock (T-3794)" \
  node tools/test_drag_look.mjs

# The public site's films (T-3611) live in site-films/ and on the media host, never on Pages;
# site/js/films.js names each by the hash of its bytes, and every film has its poster.
step "public site films: films.js, site-films/ and the posters agree (T-3611)" \
  node tools/site_films_ingest.mjs --check

# The public site's jaunt catalogue (T-4104) is written from data/jaunts, one card per jaunt;
# a jaunt added, retitled or held for review shows on the page only after the writer runs.
step "public site jaunt catalogue matches data/jaunts (T-4104)" \
  python3 tools/site_jaunt_catalogue.py --check

step "shared destinations and safe stand-offs (T-1277)" \
  node tools/test_destinations.mjs

# Every building card offers a link to the write-up behind the building, and on
# the deployed site all 332 of them were a 404: publish.sh leaves docs/ out of
# the payload by design, so the link resolved in the source tree and nowhere a
# visitor stands (ROADMAP K26). The link is now absolute and this asserts both
# halves of it — that every linked dossier is a file here, and that the base the
# renderer composes with still points at this app inside its repository.
step "every dossier link a card offers resolves" \
  python3 tools/check_dossier_links.py

# Renderer JS must at least parse. The repo's deploy workflow does the same thing
# for site/, and a syntax error there is a blank page for everyone.
check_js() {
  local n=0 bad=0
  while IFS= read -r -d '' f; do
    n=$((n + 1))
    node --input-type=module --check < "$f" 2>/dev/null || {
      echo "   parse error: $f"; bad=1
    }
  done < <(find renderers -name '*.js' -not -path '*/vendor/*' -print0 2>/dev/null)
  echo "   $n module(s) parsed"
  return $bad
}
step "renderer modules parse" check_js

# T-1055. The ground mesh paints the two flora zones with box extents their own
# recorded `ground.rgb`, by multiplying the July tile's luminance through the
# record after dividing it by the tile's own mean. That construction is what
# makes the mean albedo inside a zone the recorded triple EXACTLY rather than
# approximately, and it is quiet when it breaks: retune the tile, or record a
# brighter triple that clips against the albedo ceiling, and the ground drifts
# off the record with nothing to say so. This runs the shader's arithmetic over
# the same deterministic pixels and holds all four triples to one sRGB unit.
step "the ground averages the colour each flora zone records" \
  node tools/measure_ground_albedo.mjs --gate

# The ground the town is ANCHORED to and the ground it is DRAWN as, compared on
# the committed bytes. `generators/terrain_gen.py` refuses to export a mesh more
# than 30 mm from the heightfield — inside a Blender run this gate cannot make,
# so nothing re-checked the committed master afterwards, and R-BUG3c was a 306 mm
# disagreement nobody could see. This asserts the master and REPORTS the shipped
# derivative, which is quantised by the publish step and conformed at load; the
# surface actually drawn is asserted by tools/smoke_renderer.mjs.
step "the ground mesh still meets the heightfield the walker samples" \
  node tools/measure_terrain_fit.mjs --gate

# …and the 1904 ground's (T-1738), which terrain_gen_graded.py bakes through the
# same mesher and the same 30 mm refusal.
step "the 1904 ground mesh meets its heightfield too (T-1738)" \
  node tools/measure_terrain_fit.mjs --epoch e1871_postfire --gate

# …and the 1812 ground's (T-2003), which terrain_gen_e1830.py bakes through the same mesher
# on the 1834 grid. Its heightfield is NOT re-derived here: the field is the 1834 one's
# arithmetic over a 2.4-million-cell box and takes about 76 s, which this pool cannot spend
# (rule 9). `validate.py --stale` holds its input hash instead, and
# `python3 generators/terrain_gen_e1830.py --check` is the byte-for-byte re-derivation.
step "the 1812 ground mesh meets its heightfield (T-2003)" \
  node tools/measure_terrain_fit.mjs --epoch e1830_natural --gate

# The OTHER two axes, which conformGroundToField() cannot repair — it reads a
# height back off the field at a vertex's shipped (E, N), so a vertex the
# quantiser moved in plan holds the right height for the wrong place, and on the
# east banks' 60-90 % slopes that cost 77 mm where the road ribbon has 22.
# generators/terrain_gen.py now derives the skirt margin so the publish step's
# POSITION rung divides the terrain grid exactly, which puts every ground vertex
# on a rung and takes the displacement to zero. This asserts the zero on the
# bytes rather than the arithmetic on the generator's side of the bake (T-0152).
step "the shipped ground stands where the master does, and inside the road lift" \
  node tools/measure_terrain_horizontal.mjs --gate

step "the shipped 1904 ground stands where its master does (T-1738)" \
  node tools/measure_terrain_horizontal.mjs --epoch e1871_postfire --gate

step "the shipped 1812 ground stands where its master does (T-2003)" \
  node tools/measure_terrain_horizontal.mjs --epoch e1830_natural --gate

# T-1067. The two gates above measure the ground against the mesh drawn FROM it,
# which cannot see the town standing where there is no ground at all. The box
# stops at n +400 and Kinzie's Addition was committed running to n +1029.71, so
# Wolcott Street's ribbon leaves the modelled ground and is draped on the
# renderer's fallback constant for 629.72 m, and 79.5 % of the north wall is a
# one-way door under the walker's 0.35 m step-up rule. None of that is asserted
# to be SMALL — no setting of this repo makes it small today, and a gate that
# demanded one would only ever be red. What is asserted is that the committed
# reading still matches a re-derivation, so the number cannot drift while the
# box or the street layer moves and nobody notices.
step "the town off the modelled ground is still the town the reading measured" \
  node tools/measure_north_of_box.mjs --gate

# T-1415, of T-1193. The sibling above measures a CONSEQUENCE — what the renderer
# does with a town that stands off the box. The west side asks a decision
# instead: the West Division recipe holds 35 of its 55 placements for want of
# ground and names E -700 m as the box it needs, and until this step nothing had
# derived that number. It is derived here from the westernmost held FOOTPRINT
# edge (not its centre) less the Wright georeference's worst residual, rounded
# west onto the 2.5 m lattice — which lands at E -705, five metres west of the
# round figure the recipe asked for, because -700 clears the sheet's RMS and
# stands 4.24 m short of its maximum. The gate holds the reading, so the wall
# moves when a placement moves rather than when somebody remembers. It moves no
# ground: the grid is a mesh input and T-1416 is what spends the bake.
step "the west wall the held slots need is still the wall the reading derives" \
  node tools/measure_west_of_box.mjs --gate

selftest "…and its own assertions still fire when the wall or a street moves" \
  node tools/measure_west_of_box.mjs --self-test

# T-0467. The other half of the same question, asked of the places a visitor is
# OFFERED rather than of the streets. `data/scenes/*.json` § anchors is the list
# the Go-to menu paints and the smoke harness drives, and until this step nothing
# asked whether an anchor stands on modelled ground at all. That was cheap to
# ignore while every viewpoint sat inside the 1834 plat; T-0467 put six of them
# up to 3.8 km down the southern field, where the pre-fill shore crosses 390 m of
# easting between Twelfth Street and the box floor, so a coordinate that is dry
# at one row is in the lake at another and the diff looks identical either way.
# The rule is written on the walk surface rather than made an exception for one
# id: `north_branch_bridge_deck` stands mid-span over a channel 2.38 m under the
# water plane and is CORRECT, because the bridge record declares walk_surface_m.
step "every viewpoint the app offers stands on modelled, dry, unbuilt ground" \
  node tools/measure_anchors.mjs --gate

selftest "…and the anchor-ground rules still hold on synthetic ground" \
  node tools/measure_anchors.mjs --self-test

# T-3993 (Kevin 2026-12-04, "all of the notable stops in the go to list"): the places Go to
# lists that no structure record carries (tunnel entrances, depots, docks, bridges, parks, the
# skyline's churches and works). Each stand is re-derived from the layers it reads and refused
# when it falls in a wall, in the water or off the modelled ground.
step "Go to's places re-derive, every stand dry and clear of every wall" \
  node tools/build_goto_places.mjs --check
step "Go to lists the tunnel entrances, depots and docks under Places, each at its own stand" \
  node tools/test_goto_places_t3993.mjs

# T-0466. The ground's culling grid used to be the literals 12 x 3, and those two
# numbers were a measurement of a 2,020 x 800 m box with its long axis east-west.
# The southern field turned the box's long axis north-south and the literals could
# not see it: three rows over the mesh's 10,240 m is a tile 3,413 m deep, a strip
# that is in the frustum from anywhere on it and can therefore never be culled.
# The grid is a function of the box now, and these two hold it there — the rule
# still reproduces the 12 x 3 the budget was measured at, tileGround() still ASKS
# it rather than carrying literals again, and the committed reading is still a
# reading of this rule on the field it names.
step "the ground's culling grid is still derived from its box" \
  node tools/measure_ground_tiling.mjs --check

selftest "…and its own assertions still fire when broken" \
  node tools/measure_ground_tiling.mjs --self-test

# The shrub archetype's own bounds, which are the only two numbers in it the
# RESEARCH owns: the clump keeps the half-width its record states, and a leaf
# spray stays a mass of leaves rather than shrinking towards a single leaf it
# cannot draw at two triangles. K57 measured that "hold the total plate area and
# refine the grain" trades the first for coverage, so the bound is a gate rather
# than a paragraph. The third assertion is a ratchet on the coverage itself.
step "the shrub keeps its recorded width and its shell is not see-through" \
  node tools/measure_spray_grain.mjs --gate --quiet

# The changelog contract, on every run rather than only when somebody remembers
# it. AGENTS.md has always told an agent to run this by hand before merging, and
# on 2026-08-13 the file was corrupted BY A MERGE — `.gitattributes` merges it
# with `merge=union`, so both parents were green and the union of them was not.
# A hand-run check cannot cover a file that a merge rewrites; this one can.
step "changelog contract" \
  node tools/check-changelog.mjs

# T-1380. The contract step above now also holds the tree to its merge base, so a
# merge that drops, re-stamps or renumbers a shipped entry is refused. That is the
# half that read "contract OK" on 25 dev merges; prove its refusals still fire.
selftest "…and a shipped release note cannot leave or change its number" \
  node tools/changelog-history.mjs --self-test

# THE ENTRY AS A FILE OF ITS OWN (owner, 2026-10-10). A PR writes its What's-New
# entry to changelog.d/<name>.json instead of the top line of changelog.js, because
# that one line made every open PR conflict with every landing (#607, #608, #610 and
# #613 each lost three merges to it). The fold on dev turns the file into an entry
# after the merge. Hold the pending files to the contract and budget now, while the
# PR is open, so the fold never meets a file it must refuse.
step "pending changelog entry files are well formed and inside the What's-New budget" \
  node tools/changelog-entries.mjs --check

selftest "…and the fold numbers, orders and deletes them, and refuses a bad one" \
  node tools/changelog-entries.mjs --self-test

# The ticket queue: the operational "what next" the owner ordered on 2026-08-17
# after his own requests went untraceable in the ROADMAP. Duplicate ids, queue
# drift, a stale BOARD, a block with no stated question — all merge-refusing.
#
# `--inherited-warn` IS WHOSE RED IT IS (T-1593). The tickets are a separate
# repository since 2026-09-23, so nothing this step reads is in the diff under
# review — and on 2026-09-25 that turned into a red nobody could clear: two
# tickets were filed as effort L at 23:07Z and the gate on #51, a pull request of
# AGENTS.md and three files under tools/, went red on THIS step 37 minutes later.
# It merged with GH_REST_MERGE_BLIND=1 after its author had proved the red was
# not his. So the step now says which faults are the branch's own — those fail —
# and reports the rest as a WARN naming the filing and the command that clears it
# for every open PR at once. `node tools/ticket.mjs check` run bare is still
# strict, which is where the rule keeps its teeth: by hand, and in the tickets
# repository's own CI. The flag does NOT soften a dirty or unpushed clone —
# state this run put there is state this run owns.
step "ticket queue (faults in the tickets repo are reported, not charged to this diff)" \
  node tools/ticket.mjs check --inherited-warn

# …AND BOTH HALVES OF T-1593, ON A REAL CLONE OF A REAL BARE TICKETS REPOSITORY,
# because the whole distinction is which repository a file lives in and a fixture
# folder cannot tell the two apart. The filing refusal (`new --effort L`, and an
# effort the gate cannot read) and the WARN, against the exact queue state that
# failed at 23:07Z — plus the three things the flag must NOT let through: a fault
# in this repo's own files, a tickets clone this run dirtied, and embedded mode.
step "a filing fault is refused at the prompt, and a queue fault no diff carries is not charged to it" \
  node tools/test_ticket_filing_effort.mjs

# T-3153. The owner's photo-ticket stopping rule (2026-10-25): a run files no ticket on a
# photo-gated house (the gap goes into its match record), any house past 25 tickets since
# the image gate takes new ones only from the owner, and `split` refuses a sign-off or a
# gated house past the cap unless `--owner-asked`. Proved on a fixture tickets folder.
step "photo follow-ups stop: no run-filed tickets on a photo-gated house, no split sign-off" \
  node tools/test_ticket_photo_stop.mjs

# 2026-10-28. A split parent's image gate is closed by its LAST piece: `split` closes the
# parent without asking the gate and its pieces carry no gate section, so 1729 Prairie's
# T-1881 and T-1934 closed through twelve pieces while the house's records said `differs`.
step "a split parent's image gate is asked when its last piece closes" \
  node tools/test_ticket_split_gate.mjs

# T-1548. `done` refuses to close a ticket a committed file still records as live work
# — the shape that turned dev red three times running (T-1507 as #7, T-1540 as #25,
# T-1299 as #26), each found hours later by a different run from a red gate. The
# scanner is a gate, so it is proved by breaking it, on fixtures rather than on the
# data, and it asserts BOTH directions: the two shapes are caught, and the three ways
# a ticket id appears innocently are not.
selftest "…and the tripwire scanner behind \`done\` still fires, and still ignores prose" \
  node tools/ticket.mjs tripwire-self-test

# T-1581, AND THE HALF T-1548 COULD NOT SEE. That scanner matches the closing ticket's
# OWN id; all three of the closes that turned dev red on 2026-09-25 stranded an
# ANCESTOR instead — a pointer named a `split` parent, and the close took its last live
# descendant. #40 (T-1448) left twelve cohort units on T-1189 two levels up, red for
# 2.5h; #43 (T-1560) ended the re-family programme on T-1556 while T-1564 stood open
# under the split T-1559; #49 (T-1523) would have left 272 landholding units on T-1198.
#
# THE WALK IS ONE DEFINITION NOW (tools/ticket_liveness.py): the research ledger's
# `split_live`, the order book's `live_pieces_of` and ticket.mjs all read it, and the
# self-test holds the three shapes above plus the one that must NOT fire — a split with
# a live descendant two levels down.
selftest "…and the split walk all three of them read still holds, on all four shapes" \
  python3 tools/ticket_liveness.py --selftest

# AND THE QUESTION ASKED OF THIS BRANCH, NOT OF THE WORLD. `done --pr` sets `review`,
# and the tickets repo settles it to `done` when the PR MERGES — so the state that
# breaks dev arrives after this gate has already passed it. This step asks it early:
# the ledger's and the order book's ownership gates, re-run against a queue in which
# the tickets THIS BRANCH NAMES are already `done`.
#
# SCOPED TO THE BRANCH, and the scope is the point. Reading every `review` ticket in
# the shared queue would turn this PR red for a close somebody else is making, which
# is precisely the fault T-1593 is filed about; on `dev` and `main` it says so and
# does nothing. An ancestor that is ALREADY dead is not this branch's either — the
# step reports only what is NEW with the close.
step "closing this branch's tickets strands nobody above them" \
  python3 tools/ticket_liveness.py

# The link between the two: the shipped derivative against the master it was
# compressed from. `--stale` gates data -> master and check_published.mjs gates
# assets/web -> the mirror, and NOTHING gated the step in between, which is the one
# with the moving parts — two gltf-transform passes whose own comments in bake.sh
# record a bug that "collapsed every building to a two-metre box shipped past a fully
# green gate — twice" (ROADMAP K36). Triangles, node identity, the contract's
# attributes and the world bounding box are all answerable from the glTF JSON chunk,
# so this costs a second and no decoder. The material half is a ratchet, and K36(b)
# emptied it: 334 of 334 now, so the next offender is the first entry.
#
# K38 added assertion 8, which is the one that covers the OTHER writers. `assets/web/`
# is written by three scripts and four of their branches copy a master through, and a
# master copied over its own derivative satisfies assertions 1-7 by construction —
# measured, two of them passed the whole of this file. The 93 legitimate passthroughs
# are banked by name and both directions fail. A new placeholder therefore needs
# `--write-baseline` in the commit that adds it: the decision is recorded, not found.
step "the shipped derivative still describes the master's building" \
  python3 tools/measure_web_derivatives.py --gate --quiet

# The gate above has eight assertions and, until K37, nothing had ever watched one
# of them fail — its --self-test breaks each in memory against the real tree and
# was reporting SELF-TEST FAIL on a clean tree because a mutation it could no
# longer apply read as a miss. It costs a second, so run it here rather than
# trusting that someone runs it by hand.
selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_web_derivatives.py --self-test

# T-0158, and it is the SECOND fault of this exact shape. `build.py --ao` baked
# occlusion that read min 0.000 / max 1.000 in Blender's own buffer and reached the
# GLB as min 0 / max 0 — every one of 262,144 texels — while the run exited 0, the
# GLB grew 4 KB and assets/manifest.json recorded `baked_ao: true`. Under glTF an
# occlusion of 0 means FULLY occluded, so the manifest was asserting good AO on an
# asset whose ambient light was extinguished. Nothing at all read the texture. This
# does, off the exported bytes, with no Blender and no numpy: an asset that carries
# an occlusion texture must carry occlusion, and the manifest must agree with the
# file in both directions. Costs a quarter-second on a town whose 348 masters all
# carry `baked_ao: false` — the moment one does not, it has a reader.
step "a shipped occlusion texture carries occlusion, and the manifest agrees" \
  python3 generators/ao_export.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 generators/ao_export.py --self-test

# Does the site ship what the repository says it ships? R-BUG3c-b (#145) cost
# three parcels because the ground a browser loads was quantised by a publish
# step AFTER the only gate that measured it, and every gate passed because every
# gate compared a render to another render. #145 fixed that instance and left
# the general case open in as many words: "Nothing else in this project measures
# a published artefact against its own source." This is that gate. publish.sh is
# almost entirely `cp`, so the invariant is total — every published file is
# byte-identical to its source unless it is on a declared list that has to name
# what transforms it and which gate measures the SHIPPED form. It found two
# unchecked files on its first run, one of them a build.json two days stale.
# Skipped rather than failed when the mirror is absent, so a fresh checkout that
# has not published yet still gates cleanly.
# NO LONGER GUARDED BY `[ -d ]` (T-0938). The guard existed because a fresh checkout
# might not have published yet, and it meant exactly that checkout skipped this gate
# without saying so. The mirror is untracked now and the step at the top of this file
# publishes it, so the mirror always exists here and the question is always asked.
selftest "deferred household notes: the card's fields stay, the reasoning leaves (T-2151)" \
  node tools/defer_household_notes.mjs --self-test

step "the shipped sidecars carry their households, notes beside them (T-2151)" \
  node tools/defer_household_notes.mjs --check

selftest "packed boot sidecars: repeated values ship once, every record comes back whole (T-2315)" \
  node tools/pack_boot_sidecars.mjs --self-test

step "the boot sidecars rehydrate to the records at their own URLs (T-2315)" \
  node tools/pack_boot_sidecars.mjs --check

step "publish.sh produces a mirror that matches its source" \
  bash -c 'node tools/test_packed_heightfields.mjs && node tools/check_published.mjs && node tools/audio_hosting.mjs --check ../../site/4d'

# T-3232: a texture sheet two or more published GLBs carry ships once, under
# data/gltf/sheets/, and each GLB names it as an external buffer. The committed GLBs
# are untouched, so this is the gate on the shipped form: every rewritten GLB, its
# sheets read back in, is its assets/web source view for view.
selftest "shared sheets: one copy, the repack exact, a changed sheet or byte refused (T-3232)" \
  node tools/share_glb_sheets.mjs --self-test

step "the published GLBs read back to their sources through their shared sheets (T-3232)" \
  node tools/share_glb_sheets.mjs ../../site/4d --check

# T-3453: the people's GLBs share their pictures the same way, under data/humans/web/sheets/.
step "the published human GLBs read back to their sources through their shared pictures (T-3453)" \
  node tools/share_glb_sheets.mjs ../../site/4d --dir data/humans/web --source assets/humans/web --check

# The frontage's timber ships prebuilt (T-2677): publish.sh builds it in Node with the
# page's own createFrontage and the page uploads it. This refuses a prebuild whose
# inputs — the records, the heightfield, every module the build loaded — have moved
# since it was written, or a buffer its index did not hash. check_published.mjs asks
# the same of the mirror; this is the tool's own --check, run where the mirror is.
# T-2693: and the ground's tiles, which the page uploads in the ground GLB's place.
# T-2709: and the distant base, which createTerrain batches in place of its own cut.
# T-2710: and the streets' two layouts, which the page batches instead of laying.
# T-2711: and the yards' five surfaces, which the page uploads in place of laying them.
step "the published prebuilt frontage, ground, distant base, streets and yards are current against every file they were built from (T-2677, T-2693, T-2709, T-2710, T-2711)" \
  node tools/prebuild_layers.mjs --check ../../site/4d/data/prebuilt --layer frontage,ground,base,streets,yards

# T-2561: a kept year is served from the device, so its pack has to list exactly
# what ships — every entry the file at its hash — or an offline visitor gets a
# file the site no longer has. The self-test holds who is in which year's pack,
# the update diff the page fetches by, and the one-line kill switch.
selftest "year packs: membership, the update diff and the kill switch (T-2561)" \
  node tools/write_year_packs.mjs --self-test

step "year packs: every file a pack lists ships at the hash it lists (T-2561)" \
  node tools/write_year_packs.mjs --check

step "publication aliases retain exact bytes, logical LOD identities, year membership and strict source integrity (T-2795)" \
  node tools/test_published_assets.mjs --check

step "shingle edges follow the existing roof courses (T-4785)" \
  node tools/test_early_roof_finish.mjs

step "bridge house boarding and glass fit behind the sash (T-4786)" \
  node tools/test_bridge_house_finish.mjs

step "conservatory finishes stay on the kit and preserve views through the panes (T-4787)" \
  node tools/test_glasshouse_finish.mjs

step "gilded ribs meet the dome and fanlight rails fit their openings (T-4788)" \
  node tools/test_fair_landmark_profiles.mjs

# T-4640: a model the media host serves instead of the site (the Glessner house's full
# model, 34 MiB of an 815 MiB ceiling). The self-tests hold the rules: a model enters the
# catalogue only at its stamped bytes and with its fallback on the site, a deploy removes
# only the file that is the hosted object, and the budget leaves out only that file. The
# steps hold this tree to them: the stamp, the mirror and the published catalogue agree,
# and the page asks the host, then the site, and never parses bytes that are not the listed
# ones. chicago-4d-hosted-assets.yml uploads the object and reads it back from the host.
selftest "hosted models: the catalogue, a stale stamp, the fallback and a deploy's strip (T-4640)" \
  node tools/hosted_assets.mjs --self-test

selftest "hosted models: only the hosted object leaves the site budget (T-4640)" \
  python3 tools/hosted_models.py --self-test

step "hosted models: each is stamped, in the mirror at its hash and listed with its fallback on the site (T-4640)" \
  node tools/hosted_assets.mjs --check

step "hosted models: the page asks the media host, then the site, holds the bytes, and a deployed tree's packs are the mirror's (T-4640)" \
  node tools/test_hosted_assets.mjs

# The front doors on chicago.polecat.live (/4d/, /4d/<year>/) are walk/index.html with
# a <base href> into walk/. Their self-test holds the one thing that can go wrong with
# that shape: a <base> that is not the first child of <head>, or a planned year with
# no door.
selftest "front doors: /4d/ and /4d/<year>/ carry a <base> into walk/" \
  node tools/write_entry_pages.mjs --self-test

# …and the page those doors copy ships without the source's developer notes, which is
# what keeps five identical copies of it under validate.py's 64 KB duplicate floor
# (T-0722) without moving the floor. The self-test holds the rules (placeholders,
# conditional comments, raw elements and attribute values untouched); --check holds
# the shipped page to the source byte for byte, less exactly its comments and stamp.
selftest "the shipped walk page: developer comments out, placeholders and raw text untouched" \
  node tools/strip_page_comments.mjs --self-test

step "the published walk page and its doors are the source less its comments (T-0722)" \
  node tools/strip_page_comments.mjs --check ../../site/4d

# The reference browsers' asset directories leave the mirror only when the site root
# already ships every byte of them (T-1828) — never a directory with new work in it.
selftest "reference browsers: only what the root already ships is served from it" \
  python3 tools/serve_from_root.py --self-test

# …and the one layer in it publish.sh transforms rather than copies. The residents
# records ship minified for the size budget, so the byte comparison above cannot see
# them; this asserts the stronger-reading claim on the SHIPPED form — same value, same
# files, nothing dropped. It is also the ONLY owner of that claim now: until T-0938 the
# two writers of the residents layer each wrote the mirror themselves and
# `apply_census_1840_bridges.py --check` asserted its own copy was fresh, which is how
# two owners came to disagree about whitespace and turn this gate red on any run that
# published (T-0933).
selftest "letter-list roster: the cohort packs and reads back exactly (T-0438)" \
  python3 tools/pack_letter_list.py --self-test

step "the published residents layer carries its source's value" \
  node tools/check_published_residents.mjs

# …and the one file in that mirror whose SOURCE is rewritten after publish.sh has
# already run. `ticket.mjs done` needs the PR number that only exists once the PR
# is open, which is after the publish, so the documented order left the gate above
# red every single time and a remembered extra publish.sh was what actually held
# it together (T-0154; it broke on T-0153/PR #318). ticket.mjs now carries the file
# to the mirror itself. This asserts BOTH halves in a sandbox — that closing a
# ticket ends green, AND that a mirror somebody else made stale still fails, which
# is the half a fix like this one could quietly destroy.
step "closing a ticket leaves the mirror fresh, and a stale one still fails" \
  node tools/test_ticket_mirror.mjs

# The same trap, one file over (T-0155). changelog.js is published to TWO paths
# check_published compares byte for byte, and stamp-changelog.mjs rewrites the
# source — so a run that stamps AFTER publish.sh was red for following the rules.
# The stamper now carries both mirrors itself. Both halves again: that stamping
# late ends green, AND that a mirror somebody else made stale still fails.
step "stamping the changelog leaves both mirrors fresh, and a stale one still fails" \
  node tools/test_changelog_mirror.mjs

# T-0180. The nightly bake decides whether it produced anything by asking this
# script, so the script's own assertions are the gate on that decision. The two
# it exists to hold are the two that would silently break it: publish.sh stamping
# a THIRD path, and the exclusion widening from "the stamp moved" to "those two
# files moved" — after which a real change to build.json or to the gate page
# would stop opening a PR, which is the same dead signal in the other direction.
selftest "the bake's content test refuses the stamp and nothing else" \
  python3 tools/bake_content_changed.py --self-test

# T-0454, and the sibling of the check above: that one asks whether the bake
# produced anything, this one asks WHICH TREE it was asked about. The workflow
# used to check out `origin/dev` unconditionally, so a bake dispatched against a
# branch silently rebuilt dev — and dev was fresh, so the honest answer to the
# question above was "no content" while the branch's asset stayed stale and this
# gate went on calling it stale. Two tools right about two different trees, and
# the remedy this file's own error message prints ("re-bake it — tools/bake.sh,
# or the chicago-4d-bake workflow") true of the first and false of the second.
# The decision is a script so it can be asserted, and the last four assertions
# are drift guards on the workflow itself: a rule nothing calls any more is the
# same bug wearing a different hat.
selftest "the bake builds the ref it was given, and the nightly still builds dev" \
  python3 tools/bake_ref.py --self-test

# T-1668, and the third question about one bake: that one asks WHICH TREE, the
# one above it asks whether it PRODUCED anything, and this asks whether it was
# WORTH STARTING. A full-town bake is twenty-five minutes and two
# `pr-automerge` laps are eighteen, so until this existed every pull request
# touching `generators/` became a `resume` PR by arithmetic, however green —
# measured on T-1652/PR #104, whose three files could not move a vertex and
# whose own staleness gate said so (422 assets matching, no rebake). The path
# filter cannot tell "could have staled a mesh" from "did", so the decision now
# asks the freshness register that `run_stale_check` above already refuses the
# tree with. Every case that cannot be established bakes, and the assertions
# here are what keep that true: the four fail-open paths a green tree can never
# demonstrate, the carve-out for a workflow edit confined to the gate job, and
# drift guards that the workflow still asks at all.
selftest "the bake is skipped only when the freshness register says nothing staled" \
  python3 tools/bake_warranted.py --self-test

# T-3169. `ubuntu-latest` moved to 26.04 on 2026-10-26 and playwright@1.56.1 refuses
# to install chromium there, so all eighteen content-build smoke legs died in
# `Install Playwright` and no bake could open its PR. A job that installs Playwright
# names an exact image — the one its timings and ceilings were measured on.
step "every workflow job that installs Playwright or runs Blender runs on a pinned image (T-3169, T-3296)" \
  python3 tools/check_runner_images.py --gate

selftest "…and a job on a moving label is refused, read per job and not from prose" \
  python3 tools/check_runner_images.py --self-test

# T-2314. A whole-town bake derives only the masters the record says moved; deriving
# all ~714 pushed the content-build job past its thirty-minute ceiling.
selftest "a whole-town bake derives exactly the masters whose bytes moved (T-2314)" \
  python3 tools/stale_derivatives.py --self-test

# The duplicate-id remedy, tested in the only state it ever runs in. `restamp`
# used to find the ticket by FILE (its own comment explains that with two files
# sharing an id, nothing else can tell them apart) and then edit the queue by ID,
# so it rewrote whichever of the two lines the owner had ranked higher — a coin
# toss, and on 2026-08-27 it clobbered a real ticket's line and left a stale one
# behind with every gate green (T-0217). This runs the repair on BOTH orderings of
# the same fixture, because the old code passed one of them by luck.
step "restamp moves the queue line it was handed, not the other one" \
  node tools/test_ticket_restamp.mjs

# `new --after T-NNNN` is how a run files what it finds BESIDE the work it serves
# instead of at the foot of the queue (owner, 2026-09-10: the file had reached 195
# lines with the bottom third never worked). A placement flag can fail four quiet
# ways — land at a fixed index, move a neighbour, fall back without saying so, or
# leak the anchor id into the title — and this runs the same call against two
# orderings of one fixture so the line is shown to follow the ANCHOR.
# Since 2026-09-27 the same test holds the owner's band-9 rule: a follow-up that is not
# the owner's lands at the foot of band 9 unless `--blocks "<why>"` says what it blocks.
step "new --after places directly under the named ticket and moves nothing else" \
  node tools/test_ticket_after.mjs

# THE CLAIM IS A LOCK, and this is what holds it shut. On 2026-09-11 six open PRs
# turned out to be six runs working tickets another run had already finished —
# T-0990, T-1008, T-0867/T-0868, T-1026, T-0424, T-1011, every one closed on `dev`
# by somebody else. The cause was visibility, not merging: `claim` writes a ticket
# FILE that reaches `dev` only when its PR merges, and the branch scan can only see
# a branch that has been PUSHED, which happens about an hour later. T-1026's loser
# claimed 24 minutes after its winner and 77 minutes before the winner pushed.
#
# So the claim takes a marker ref on the remote first, and the SERVER decides who
# gets it. A lock is worth nothing asserted in the abstract, so every case here
# runs ticket.mjs twice against a real bare repository: two runs contend, an
# unreachable remote never stops a run, a dead claim is stolen and a live one is
# not, two stealers of one dead claim produce one winner, `done` lets go, and a
# runner with no git identity still takes it (the `fatal: empty ident name` that
# silently broke every PR lap until 2026-09-10). It found two real faults while
# being written: `??` passing an EMPTY identity through, and — the one that
# mattered — two runs claiming in the same second building the identical commit
# object, so git answered the loser `Everything up-to-date`, exit 0, and told it
# that it had won. That is the exact case the lock exists to decide.
step "a claim is a lock on the remote, and two runs cannot hold one ticket" \
  node tools/test_ticket_claim_lock.mjs

# AND THE LAP THAT CARRIES ALL OF IT MUST NEVER BE QUIETLY USELESS. On
# 2026-09-14 `gh pr list` hit a rate limit, pr-lap.sh's `PRS=$(...)` took the
# failure without `-e` to stop it, and the run printed
# `PR lap: pushed=0 already-current=0 left-alone=0 red=0` — what a healthy idle
# lap prints — and exited GREEN having lapped nothing. Every lap in that window
# read clean while sweeping nothing, which is what a stuck PR queue looks like
# from outside. This runs the REAL script against a faked `gh`.
step "a lap that could not ask never reports that it found nothing" \
  node tools/test_pr_lap_list.mjs

# AND THE LAP MUST BE ABLE TO FINISH A REBUILD IT STARTS (T-1521). `site/4d/` is
# generated and untracked (T-0938), so the lap's checkout has no mirror — and step
# 156 of 156, `rebuild_closing_set.py --build`, reads the published residents and
# REFUSES rather than write a count it did not take. The lap ran `rederive.mjs`
# without publishing, so every lap over such a PR failed at the same step and left
# it alone FOR EVER, which from outside looks exactly like a queue the lap has not
# got to. Measured 2026-09-21, lap run 35624254338: #1629, #1630 and #1631 sat
# unmergeable with GREEN gates while the lap reported success. This gate publishes
# first for the same reason (its step 1); the lap now does too. The suite runs the
# REAL script over a REAL bare remote with stub tools, and then runs it AGAIN with
# the publish neutered and requires that to fail — a regression test that cannot
# see the regression is decoration.
step "the lap publishes the mirror before the rebuild that reads it" \
  node tools/test_pr_lap_publish.mjs

# ...AND WHEN IT CAN ASK BUT CANNOT CHECK OUT, IT HAS TO SAY WHY (T-1565). The
# lap's two entry guards said four near-identical words each — `fetch failed`,
# `checkout failed` — with git's stderr sent to /dev/null, so #1629's failure on
# 2026-09-21 left a run summary with no reason in it at all: not which of the two
# failed, not git's message, not the ref it could not resolve. Every other refusal
# in the lap names its step and tails its log, which is how T-1521 was found.
# This one runs the REAL script against a REAL bare remote with REAL git — the
# faults live in git's own refusal messages, so a fake git would test the fake.
step "a lap that cannot check out a branch says which step failed, and why" \
  node tools/test_pr_lap_checkout.mjs

# ...AND A BRANCH LEVEL WITH dev IS NOT THEREFORE CURRENT WITH dev'S GATES (T-1362).
# The lap rebuilt the derived layer only inside a merge, so a branch with nothing to
# merge never reached it: #1487 sat red on four stale manifest-owned files while the
# lap printed `already current — nothing to lap`, and #1518 for two hours the same
# way. The lap now reads the head's own `gate` verdict (one REST call) and re-derives
# a current branch only when that reads red; a rebuild that moves nothing pushes
# nothing and says so on the PR once per head. REAL script, REAL bare remote, stub
# tools — and run again with the old exit restored, which must fail.
step "a branch level with dev but red is re-derived, not called current" \
  node tools/test_pr_lap_current.mjs

# ...AND TWO BAKES OF DIFFERENT STRUCTURES ARE NOT A CONFLICT (T-2892, owner 2026-10-19).
# assets/manifest.json and assets/manifest.web.json are one object each for the whole
# town, rewritten whole by every bake, so two PRs that baked different houses conflicted
# there and the lap left them alone as a REAL CONFLICT — #1104 on 2026-10-19, conflicting
# on manifest.json and nothing else, until a steward run paid a whole lap. The merger
# takes each entry from the side that changed it, re-emits on the merged tree any
# pure-emitter asset whose recipe moved on both sides (byte-identical or refused), and
# refuses a master both sides rebuilt. Its self-test merges in scratch repositories; the
# lap test runs the REAL lap over a REAL bare remote, then again with the step cut out,
# which must leave the PR alone.
selftest "the asset registries merge entry by entry, and refuse a master both sides rebuilt" \
  python3 tools/merge_asset_registry.py --self-test
step "the lap clears a registry-only conflict, and still leaves a real one alone" \
  node tools/test_pr_lap_registry.mjs

# ...AND THE LAP UNPACKS THE GLESSNER PACKAGE AGAIN AFTER MERGING (T-2907). Its clone laps
# every PR in turn and the unpacked v4 GLBs are IGNORED files, so after dev repacks the
# archive the copy on disk is the old one and publish.sh refuses it — #1114 was left alone
# for exactly that on 2026-10-19, right after its registries merged. REAL lap, REAL bare
# remote, a stub publish that refuses a stale output as the real one does; and again with
# the refresh cut out, which must leave the PR alone.
step "the lap unpacks the Glessner package from the merged tree before it publishes" \
  node tools/test_pr_lap_package.mjs

# ...AND NEITHER THE LAP NOR THE MERGER TOUCHES A PR A LIVE RUN IS LAPPING (T-2929). A run
# takes `lap/pr-<N>` before it laps a `resume` PR (T-1721), and every RUN honoured it; the two
# server sweeps never read it. #1132's lock was taken at 13:00Z on 2026-10-20, the lap pushed
# df6ae544a over it at 13:19Z and merge-ready merged that at 13:37Z — the holding run's merge,
# re-derive, check.sh and smoke all thrown away. Both now ask `ticket.mjs lap <N> --status`,
# the same reading `lap` steals by. REAL scripts, REAL ticket.mjs, REAL bare remotes: held is
# left alone, stale is not, unreadable is reported and not acted on, a lock taken mid-lap stops
# the push; and each script again with its read cut out, which must touch the held PR.
step "the lap and the merger leave a PR whose lap lock a live run holds" \
  node tools/test_pr_lap_lock.mjs

# AND THE THING THAT ACTUALLY MERGES A FINISHED PULL REQUEST, which for most of
# this repository's life was NOBODY. The lap's header said auto-merge did it; the
# fleet janitor said the lap plus auto-merge did it, while excluding `custom`
# from its own roster; the only `gh pr merge --auto` in the repo is in
# chicago-4d-bake.yml and fires on bakes. Checked 2026-09-14: #1327 and #1312
# both merged with `auto_merge: off` — by hand. So the lap made pull requests
# clean, CI made them green, and the queue still did not drain.
# merge-ready.sh closes that, and the state it merges on is the one thing that
# must never drift: `clean` is GitHub's own verdict that the branch merges AND
# every required check passed, while `blocked` — which every PR reads while its
# gate runs, i.e. all of them at once after a lap — must never merge. This runs
# the REAL script against a faked `gh` and asserts exactly that.
step "the merger merges what GitHub calls clean, and nothing else" \
  node tools/test_merge_ready.mjs

# THE BATCH (.github/steward/pr-batch.sh, run by the steward janitor, Kevin 2026-11-27).
# Its two new resolvers: two pure additions at one spot keep both and any edit is
# refused; the stale-mesh re-stamp reads validate's list and routes each id to the
# pure emitter its manifest entry names.
selftest "a batch merge keeps two additions at one spot, and refuses an edit" \
  python3 tools/merge_additions.py --self-test
selftest "the batch re-stamps stale meshes through the emitter each entry names" \
  python3 tools/restamp_stale.py --self-test

# AND THE PULL REQUEST NOTHING CAN MOVE, WHICH IS THE HOLE BETWEEN THOSE TWO
# (T-1368). A `dirty` PR has no merge ref; the gate runs on `pull_request`, which
# needs one, so it never starts and the PR carries ZERO check runs; `gate` is a
# required check, so GitHub never calls the PR `clean`; merge-ready merges only on
# `clean`; and the lap correctly refuses a conflict no tool owns. Nothing in that
# loop advances. Six pull requests hit it in two days — #1495 and #1497 on
# 2026-09-19, #1587, #1585, #1584 and #1590 on 2026-09-20 — and every one needed a
# person. Both of the first two merged THEMSELVES within minutes of a human
# pushing the merge, which is the proof that the rest of the automation is sound:
# the only missing piece was anyone being told.
#
# .github/steward/pr-stuck.sh is the telling, and the hard part is not finding the
# shape but REFUSING the three things that wear it — a `hold` PR (#1533, #1576,
# both mistaken for this on 2026-09-20), a PR whose own run is still going (#1499,
# which cleared itself), and a PR that is merely `unknown` (#1518, which merged
# fine when asked). This runs the REAL script against a faked `gh` and holds it to
# all three, and it found a live fault while being written: GNU `date -d ""`
# answers midnight today rather than failing, so an unreadable timestamp read as
# hours old and would have had the reporter declaring PRs stuck on no evidence.
step "a pull request nothing can move is reported, and nothing else is touched" \
  node tools/test_pr_stuck.mjs

# AND THE OTHER LABEL — the one a RUN applies to its own unfinished work (T-1573).
# `hold` is the owner's park switch and every pass above skips it on purpose,
# which is right; what was wrong is that the steward prompt told a run to apply
# that same label whenever it merely could not FINISH, so work needing nobody's
# decision had nothing coming for it either. Owner, 2026-09-25, on the three PRs
# parked that way: "that seems like a bad move because i am not aware of why they
# are held" — and he was right twice over, because #39's stated reason was already
# stale (CI had passed all 620 steps) while #41 and #42 were simply COMPLETE.
# `pr-rest.sh resume` is the replacement, and its whole value is one machine-
# readable line — `resume: <reason> · waits on: <T-NNNN|nothing>` — that pr-stuck
# reads back into every sweep. A reason lost to a stray newline, or a label applied
# before the reason is written, rebuilds the silence exactly. This runs the REAL
# script against a faked `gh` and holds it to the order as well as the content.
step "a run that cannot finish hands its PR on, and says why in a line a script can read" \
  node tools/test_pr_resume.mjs

# AND THE QUESTION THE LOCK CANNOT ANSWER: has this ticket's PR already MERGED?
# Everything here squash-merges, so a merged branch never becomes an ancestor of
# `dev`; `inflight` is honest about that and falls back on branch AGE, which makes a
# finished ticket read as litter rather than as done. T-0429 sat `claimed` behind a
# cold branch for five days as the topmost queue line carrying no PR — the exact
# shape of available work — and a run rebuilt the whole block, 116 files and 5,827
# insertions, onto records already on `dev` under the same ids.
#
# `ticket.mjs landed` asks the one question that settles it, against the closed PRs.
# THE GATE DOES NOT CALL THE NETWORK: this step runs the tool on a CONSTRUCTED PR
# list, which is the only honest demonstration of a check whose correct answer
# against the real `dev` changes hourly. What it holds is the three refusals that
# make the report trustworthy — a queue-keeping title ("File T-0968: …", "Pull
# T-0802 up…", "Rank T-0727 under…", three real merged PRs that touched none of the
# work they name) is not a claim of authorship, a `done` or `blocked-owner` ticket is
# not a finding, and an unreachable API degrades to silence rather than to an
# accusation — plus the one that makes it safe: it exits 0 whatever it finds, because
# a gate that hard-fails on a naming convention blocks a run that did nothing wrong.
step "a merged PR naming an unfinished ticket is REPORTED, and nothing else is" \
  node tools/test_ticket_landed.mjs

# AND THE OTHER HALF OF THE SAME BLIND SPOT (T-0852). `inflight` read branch AGE and
# nothing else, so a run that claims and then READS sources for four hours dropped out
# of the hot list at three — into a list headed "finished tickets, or branches older
# than a run", which is false about it twice over. Cohort 14 (T-0509) was read twice on
# 2026-09-05 by two runs that could not see each other; the ledgers disagreed on 36 of
# the 76 people and T-0816 had to adjudicate every one.
#
# The reading now takes TWO witnesses, and the second is what keeps the fix honest. The
# ticket file saying `claimed` is necessary and not sufficient — T-0987 is worked one
# stretch per run and sits `claimed` on `dev` permanently, so the file alone reported
# seven of its long-merged branches as in flight. The CLAIM LOCK is the other: it is
# taken with the claim and released by `done`, so it lives exactly as long as the run.
# Held is reported as in flight and SAID to be a long read or a dead one, because
# T-0429's fault runs the opposite way and must stay visible.
#
# The gate runs it on a CONSTRUCTED branch list for the reason `landed` does: the right
# answer against the real remote changes hourly. Both wrong readings are held — age
# alone fails the fault, the file alone fails T-0987 and T-0429.
# AND THE READING THAT WAS DEAD IN PRODUCTION WHILE THIS STEP RAN GREEN (T-1427). The
# `recoverable` reading guards itself with "a branch that ever HAD a pull request was
# never invisible", which reads `pr.head.ref` — and `restGet` projected that field away,
# so against the live API the guard was an empty set that could never fire, while the
# fixture below supplied `head.ref` by hand and this step passed. The fetch asked for
# `state=closed` besides, so an OPEN pull request was not in the collection at all. On
# 2026-09-20 `inflight` printed five branches as carrying work NOBODY CAN SEE and every
# one of the five had a pull request; `steward/t-1191-north-corridors` was one, and #1533
# on it was open, labelled `hold`, and parked for the owner on purpose. The one reading
# that exists to stop a duplicate rebuild was inviting one. The fixture and the API now
# arrive through one projection, so a fixture can no longer be richer than production.
step "a claim that outlived the window is work, a merged branch is litter, and a branch under review is neither" \
  node tools/test_ticket_inflight.mjs

# A SPLIT KEEPS ITS CLAIM, so the parent it leaves on `dev` cannot be claimed twice.
# T-1145 on 2026-09-17: one run claimed it at 03:38:16, split it, and the release
# handed claim/t-1145 back while its own PR was unopened; a second run read `dev`,
# where the split had not landed and the parent was still `open` at the top of the
# queue, and claimed it at 03:57:43. Both split it into different children and built
# plural dated roles twice, with colliding ids. A split is not finished work — the run
# carries on for another hour on a child, which is the widest window any terminal state
# has. The litter that made `split` release is collected by age instead.
step "a split keeps its claim, and the queue drops only finished work and regains what a merge lost" \
  node tools/test_ticket_claim_split.mjs

# THE TICKETS REPOSITORY (2026-09-23). Since the move to kevinrhaas/chicago-tickets a
# claim is a pushed commit, `done` is `review` until `settle` sees the PR merge, new ids
# are renumbered when another writer took them first, and `ask` keeps a decision in the
# queue. Every one of those is run for real here: two clones of one bare repository.
step "the tickets repo: claim is a pushed lock, done waits on the merge, ask stays in the queue" \
  node tools/test_ticket_repo_mode.mjs

# A PARKED PULL REQUEST IS THE ONE KIND NOTHING IS COMING BACK FOR (T-1576). The lap,
# `merge-ready.sh` and `pr-stuck.sh` all read labels before state and all skip `hold` on
# purpose, so a held PR is invisible by design — and the only place its reason was
# written was the PR body. The owner, 2026-09-25, finding three at once: "that seems
# like a bad move because i am not aware of why they are held". `board --parked` puts
# every open `hold`/`resume` PR on the board with its reason and its age.
#
# THE READING THIS STEP EXISTS FOR IS THE BLIND ONE. An empty section and a section
# whose PR list could not be read print identically unless something makes them differ,
# and the second dressed as the first is the same silence one level up. The fixture is
# a constructed PR list for the reason `landed --pr-json` takes one: against the live
# repository the right answer changes by the hour, so what a gate can hold is the
# READING. It reaches no network.
step "every held or resumable pull request reaches the board with its reason, and an unread list says so" \
  node tools/test_ticket_parked.mjs

# ONE RUN PER HOUSE AT A TIME (owner, 2026-10-19). Three slices held Glessner at once
# (#1090, #1091, #1094): each rebaked the house, each conflicted with the others' bakes,
# and their full smokes queued three hours and were cancelled. `claim` refuses a ticket
# whose house has a live claim, a ticket in review, or an open PR titled with a ticket of
# the same house, and `list --workable` marks the row HOUSE BUSY. Run for real against a
# tickets repository of its own; it reaches no network.
step "claim and list hold a 1904 house to one run at a time" \
  node tools/test_ticket_house_serial.mjs

# A RUN MAY TAKE A GROUP (T-2938, owner 2026-10-20: "when claiming a ticket, it can and
# should evaluate if it can claim multiple and handle them as a group in a single PR").
# `claim A B C` asks every member the single claim's questions, claims what passes in ONE
# pushed commit, reports each refusal and exits non-zero only when none was claimed; a
# member taken mid-push is reported and the rest re-claimed. `done A B --pr N` is all or
# nothing; `--with T-A` grows a held group (never inferred from a shared run URL);
# `release` gives back a claim the run will not finish; `list --group` is the shortlist.
# T-2940 rides the same sandbox: `new` files a follow-up into the band of its KIND (perf to
# band 1's foot, a building beside its own lines, ops to band 9's foot found by header).
# Run for real against a tickets repository of its own; it reaches no network.
step "a run claims, closes and releases a group of tickets as one unit" \
  node tools/test_ticket_group.mjs

# A GATED WRITER BELONGS IN THE MANIFEST (T-1282, owner 2026-09-18). A tool this gate runs
# with --check, and that can also write, produces DERIVED content by definition — so if
# derived_manifest.json has never heard of it, rederive.mjs never runs it, the lap leaves
# every open PR stale and this gate goes red with no automated remedy. That cost four
# separate hand-fixes on the night of 2026-09-17. The rule was already written in the
# manifest's preamble and did not hold, so it is a step now.
step "every gated writer is in the derived manifest, or exempted in writing" \
  node tools/audit_manifest_coverage.mjs

# T-1339, and it sits beside the writer coverage above because it is the same argument one
# question over. That gate asks WHICH TOOLS WRITE; this one asks WHICH OF THEM WRITE WHILE
# THE GATE IS RUNNING, which is a different failure with a worse signature.
#
# check.sh runs its steps in a job pool over ONE working tree (T-1289). A step that mutates
# that tree is read by whatever runs beside it, so the gate reports red on a tree that is
# green — four PRs went red that way on 2026-09-18 before the cause was found, and every one
# of them looked like a defect in the branch. T-1336 fixed the six self-tests responsible and
# put a retry behind them, which keeps the VERDICT correct; it does not stop the seventh
# being written, and TWO OF THE SIX carried comments claiming they already worked on a copy.
#
# So the answer is a measurement and not a convention, exactly as T-1302 answered "which
# tools write?" with a measured inventory rather than a pattern over the source. The slow
# half is tools/measure_step_isolation.mjs --build (one instrumented gate run); this reads
# what it wrote and costs milliseconds. An unmeasured step fails here, because an empty file
# would otherwise read as proof.
step "no gate step writes the live tree, and every one of them has been measured" \
  node tools/audit_step_isolation.mjs --check --quiet

selftest "…and it refuses an unmeasured step as well as a mutating one" \
  node tools/audit_step_isolation.mjs --self-test

selftest "…and the measurement's own readers still parse what check.sh declares" \
  node tools/measure_step_isolation.mjs --self-test

# A QUEUE LINE THAT STILL NAMES A FINISHED BLOCKER. T-0464 closed on 2026-09-14
# (#1257) and the three lines that LEAD South Through Time — T-0465, T-0466,
# T-0467 — all went on reading `blocked_on: T-0464` the next day. Nothing had to
# consume the field for it to cost a run: a steward picking work opens the top
# line, sees another ticket's id in `blocked_on`, and steps over it. On
# 2026-09-15 the band's lead sat unclaimed while the line below it was taken, and
# the owner is the one who noticed. The blocker's own state is the receipt, so
# `check` asks it rather than trusting the field to be swept by hand.
#
# SCOPED TO TICKETS STILL IN THE QUEUE, and the harness asserts the scope as hard
# as the fault: 16 tickets on dev named a finished blocker and only THREE were
# workable. The other 13 are themselves done or withdrawn, where the field is
# honest history nobody chooses work from — failing on those would be noise
# guarding nothing, and noise is what gets a check weakened later.
step "a queue line blocked on a finished ticket is refused, and a closed one's is not" \
  node tools/test_ticket_stale_block.mjs

# And band 8b, which T-1518 made the home of every blocked ticket, is now WRITTEN BY
# THE TOOL (T-1541). `block` used to drop the queue line and write nothing, so the
# line T-1518's gate demands was hand-written: T-1479 stood in no band until a run's
# gate caught it, and T-1532 and T-1536 each stood twice because two branches wrote
# the same block. `block` writes the line once (a re-block replaces it), `unblock`,
# `withdraw` and `done` take it out, and `check` refuses a band line standing twice.
step "band 8b: block writes a blocked ticket's line once, unblock takes it out, a twice is refused" \
  node tools/test_ticket_blocked_band.mjs

# And the collision the lane's parallelism makes inevitable. `nextIdNum` scans
# every origin ref before it mints, so a duplicate id is not a missing guard but
# the window between minting and pushing — on 2026-09-10 PRs #1048 and #1049 each
# filed T-0988 ten minutes apart. The merge is clean and this gate then goes red
# twice: on the duplicate, and on the survivor's queue line, which merge-queue.mjs
# ate because it reconciles QUEUE.md by id. pr-lap.sh heals both, so what it heals
# with has to be held: the side on the base never moves, references follow only
# when they were written where the moving ticket already existed, and both sides
# already on the base is a refusal rather than a coin toss.
selftest "…and a duplicate id renumbers the branch's side, carrying only its own references" \
  node tools/resolve_id_collisions.mjs --self-test

# And the tool asked of THIS tree, not only of its fixture. Green whenever every id
# is unique, which needs no base ref at all — the base is only consulted once there
# is a collision to attribute, so this cannot go red for want of a fetch.
step "no two tickets in this tree carry the same id" \
  node tools/resolve_id_collisions.mjs --check

# THE MANIFEST THE PR LAP RESOLVES RESEARCH CONFLICTS BY. It names, file by file,
# which parts of the derived research layer a tool rewrites from source — so a
# merge conflict in one of them is cleared by taking either side and rebuilding,
# the same rule pr-lap.sh has always applied to the five generated files. Held
# here because the manifest is the safety property: a path that drifts out of the
# tree, a file claimed by two steps, or a hand_authored file listed as derivable
# would each let the lap overwrite something nobody derives. The REBUILD itself is
# proved by the ordinary --check steps throughout this file; this holds the list.
#
# AND SINCE T-1363 it also holds the manifest's SECOND PASS — the short list of steps
# re-run after the sequence because they read a file the sequence rebuilds under them.
# The arrival stage is the one that needs it: it draws from the town model, and the
# town model is rebuilt further down from a profile of the cards it writes, so a single
# pass ends with ~1,400 cards drawn from a model that no longer exists. No ordering
# fixes a cycle; the pass walks it once more from a settled model. What this step holds
# is that the pass stays honest — every entry re-runs a command the sequence already
# gates and proves, the lagging reader leads it, and the file it lags on is genuinely
# rebuilt below it. That the pass SETTLES is proved elsewhere in this file, by the
# resident, tier, profile and town-model --check steps all being green after it.
step "the derived-layer manifest names real files, one owner each, none hand-authored, and its second pass is a real lag" \
  node tools/rederive.mjs --check

selftest "…and its own assertions fire when the manifest is made unsafe" \
  node tools/rederive.mjs --self-test

# AND THE ONE WAY THE MANIFEST'S ORDER IS REOPENED FROM OUTSIDE IT (T-1661). The lap
# has to re-run compile_scene AFTER `rederive.mjs --run`, because the second pass
# rewrites the resident cards the scene is compiled from. For a year it re-ran that step
# and nothing else — and the manifest places 37 steps below it, the first of which
# exports "current-scene membership" out of the two files compile_scene writes. So the
# lap pushed trees whose source-use had been derived against the PRE-merge scene:
# measured on PR #105's lap commit 4455713, owner_chicago_1835_reconstruction_spec_2026
# written with 3582 claims where a correct derivation gives 3620. 38 claims gone, nothing
# in the tree announcing it, three of this file's steps red — and the branch reported by
# GitHub as merged and up to date. A lap that merges green PRs cannot be the thing that
# hands the next pass a red gate it did not cause.
#
# `--tail` is the fix and this step is what keeps it: a manifest step re-run bare by any
# caller is out of sequence unless the manifest puts nothing below it. Held HERE rather
# than left to review because the reopening is one line of shell in a file nobody reads
# on a normal day, and its damage is invisible without the gate.
step "no caller of the derived manifest re-runs one of its steps out of sequence" \
  node tools/rederive.mjs --callers .github/steward/pr-lap.sh

# AND THE FIVE FILES THAT CLOSE THE RESIDENT LAYER, AS ONE SET (T-1333). index.json with
# its `merged` redirect table, the 1835 sidecars, the town census, the published residents
# and the final resident audit are each derived and each already gated above — and until
# this step nothing said they were a SET or what order they rebuild in. That is not a
# tidiness complaint: every `--check` above asks whether a file still follows from its
# inputs, and a file nobody rebuilt at all follows from its inputs perfectly well until
# somebody else's rebuild moves them. So a run could move the town, rebuild three of the
# five, and leave a green gate behind. This holds the membership (a member the derived
# manifest does not run, or an exemption that states no reason, is red), the gating (a
# member this file never asks `--check` of is red) and the REPORT, which states every
# number as a delta against the tree T-1333 opened on — so a branch that moves the town
# and leaves docs/RESEARCH/closing-convergence-2026-09.md alone goes red rather than
# shipping a page that still reads clean. T-1144 banked its acceptances 3, 5 and 9 here to
# be stated as measured deltas rather than re-asserted from a spot reading; they are rows
# in that report now, and a refused name coming back moves one.
step "the closing set is owned, gated and reported as deltas" \
  python3 tools/rebuild_closing_set.py --check --quiet

selftest "…and its own assertions fire when a member loses its owner, its gate or its reason" \
  python3 tools/rebuild_closing_set.py --self-test

# The other restamp, and the more dangerous one: `tools/restamp_inputs.py` rewrites
# `assets/manifest.json`'s input hashes without a bake, which is the only honest
# answer to a change in the input-hash RECIPE (T-0164) and would be a silent way to
# bless a stale mesh at any other moment. Its guard is that a SCHEME constant must
# have moved, and a committed tree — where the schemes agree by construction — is
# exactly the negative fixture that proves the guard still holds.
step "restamping the input hashes is refused when no recipe changed" \
  python3 tools/test_restamp_inputs.py

# The integration preview's assembler. It lives at the repo root because the
# deploy workflow does, but nothing else tests it, and it is the only thing that
# marks the preview as a preview — the noindex, the banner, the build stamp. A
# preview that quietly stops saying "DEV PREVIEW" is one screenshot away from
# being reported as a production bug. Skipped rather than failed when the script
# is absent, so a checkout of chicago/4d alone still gates cleanly.
if [ -f ../../.github/chicago-4d-dev-preview.mjs ]; then
  step "dev preview assembles, marked and stamped" \
    node tools/test_dev_preview.mjs
fi

# Every JSON in data/ must be loadable — a stray comma here breaks the whole build
# in a place far from the edit that caused it.
check_json() {
  python3 - <<'PY'
import json, sys
from pathlib import Path
bad = 0
n = 0
for p in sorted(Path("data").rglob("*.json")):
    n += 1
    try:
        json.loads(p.read_text())
    except json.JSONDecodeError as e:
        print(f"   invalid JSON: {p}: {e}")
        bad = 1
print(f"   {n} data file(s) parsed")
sys.exit(bad)
PY
}
# Attested must cite a source, an inference must record what it reasoned from,
# and NOTHING on an invented structure may outrank the invention that put it
# there. That last rule is the one that mattered: without it, 158 buildings that
# never existed graded their wall heights as evidence and rendered solid.
# THE ONE THING THIS COMMAND PROVES, RUN ONCE (T-0662). `--check` re-derives the
# resident synthesis over the committed cards and prints the population it writes:
# "OK: 1281 people; 404 attested, 877 inferred, 0 reconstructed; 730 projected".
# That is one fact, and it is this pass's.
#
# Until 2026-09-17 check.sh ran this IDENTICAL command five times under five labels,
# and four of those labels named a pass it does not run — so the gate read as though
# five derivations were held when one was, and it was the only command in this file
# that appeared more than once. Each of the four passes those labels named carries a
# `--check` of its own; on that day every one of them was RED and carried as ungated,
# with its reason and its owner, in data/research/check_gate_baseline.json:
#
#   tools/generate_inferred_households.py  (was the K1 households step)
#   tools/generate_inferred_names.py       (was this step's old label)
#   tools/replace_invented_residents.py    (was the T-0264 roof-deal step)
#   tools/mint_letter_list_residents.py    T-1222  --check: 798 file(s) differ
#
# T-1228 gated the first three on 2026-09-17, each at its own slot above, on a
# field-level ownership contract rather than byte-identity — the same shape T-0662
# found the letter-list mint wants. T-2070 gave the mint that contract on 2026-10-04,
# and its `--check` runs at the mint's own slot below.
#
# `mint_documented_residents.py` was on that list until T-1220 read its 10 files, fixed
# the two faults under them and committed the rest; it is a step of its own below.
#
# The invented names the old label spoke of are re-derived by
# `generate_inferred_names.py --check`, not here. `audit_check_gates.py --gate` now
# refuses a check.sh in which any one command runs under more than one label, so a
# step cannot borrow another pass's command again.
# T-1144 acceptance 8, and the gate the reconstruction bands are about to need.
# `grade` says whether the sources name a person at all: `attested`, `inferred`, or
# the reserved `reconstructed` — someone the sources do NOT name, drawn from the
# population model. The owner retired that population on 2026-09-02 and ruled it
# returns only under an explicit programme file; T-1167 is where it does. Until
# 2026-09-18 the boundary held only because all three mints happen to hardcode
# `"grade": "attested"` and the synthesis happens to retire anything else. Nothing
# asserted it, and T-1228's finding two slots below is what an unasserted invariant
# is worth. Each of the four writers now refuses on the way out, in EVERY mode, so
# `--check` is red on the same rule the write is; this step proves the committed
# layer holds none and that all four calls are still there. It is the CALL that is
# checked, not the import: a refusal imported and not called is the shape this
# guards. Per-attribute `confidence: reconstructed` — "Not attested", on one field
# of a real person — is untouched and must stay that way.
step "no research writer can mint a reconstructed resident" \
  python3 tools/refuse_reconstructed_grade.py --check

selftest "...and the refusal fires, while leaving per-attribute confidence alone" \
  python3 tools/refuse_reconstructed_grade.py --self-test

# T-1167, the other side of that boundary. One tool MAY mint the grade, and this is it:
# it does not call the refusal above, and in exchange every person it writes has to show
# which model row or rule drew them, the seed that redraws them, what evidence would
# retire them, and which stage of the programme wrote them. `--check` re-derives every
# implemented stage and holds the committed layer to that contract, so a reconstructed
# resident nobody can audit cannot reach dev. The 2026-09-02 retirement had to remove a
# whole population because no record answered those four questions.
step "the reconstruction programme answers for every reconstructed resident" \
  python3 tools/reconstruct_residents_1835.py --check

selftest "...and each rule of the record contract refuses its own mutation" \
  python3 tools/reconstruct_residents_1835.py --self-test

# T-1169. Two kinds of writer now touch data/residents/households/*.json: four mints
# that re-derive the whole record from their registers, and the reconstruction
# programme's stages, which write attribute blocks onto records the mints own. Each
# mint's --check compares the file it derives byte for byte, so the first stage to
# write anything put three of them into drift on 1,247 files. Ownership is PER
# ATTRIBUTE — the grain T-1158 already cut — and this asserts the wiring that makes it
# so: a mint that stops carrying would delete a stage's work on its next --build, and
# nothing else here would notice until the values were gone.
step "every mint that re-derives a household carries the blocks it does not own" \
  python3 tools/carry_stage_blocks.py --check

selftest "...and its own assertions still fire when broken" \
  python3 tools/carry_stage_blocks.py --self-test

# T-1523, the first thing to use that slot for anything but an arrival. T-1522 dealt a
# division to the 1,305 households no source places anywhere and wrote it in the address
# book ALONE, so the card and the manifest both still read `unplaced` and the People
# view's division filter was short of 1,526 people. This carries the dealt value onto the
# card as `division_reconstructed` — marked `reconstructed`, carrying the digest that
# placed it — and holds the two halves against each other in both directions: a dealt row
# whose card does not carry it is the invisibility T-1522 left, and a carried card the
# book deals nothing for is a block nothing re-derives. It also holds the scalar
# `division` at `unplaced`, which is the whole point of the block: rung 5 IS the
# households whose record places them nowhere, and `a_stated_division` would otherwise
# turn every one of them into a house.
step "the policy-only rung's dealt division is on the card the town shows" \
  python3 tools/carry_policy_only_division.py --check

selftest "...and every limit on that carry fires when broken" \
  python3 tools/carry_policy_only_division.py --self-test

# T-1350, the other half of that ownership and the opposite failure. A mint derives
# `arrival` as a not_later_than BOUND off its register, which is right until a reading
# says more than the register can — Moses and Kirkland's list of the spring of 1833
# names men the town's paper does not print for another year. Such a reading used to
# be written onto the card by hand and then REVERTED by the next --build without a
# word; T-1340 watched six of its rulings go that way and wrote the failure down. The
# ledger below is how one reaches a card the mints own, and the gate is what keeps it
# from becoming a way to write any date anywhere: no identity is made there, no reading
# is invented there, a supersession must be EARLIER than the bound it replaces, and the
# grade ceiling is the source's.
step "every ruled reading that supersedes a derived arrival bound is joined and earlier" \
  python3 tools/supersede_arrival.py --check

selftest "...and each of its four refusals still fires on its own case" \
  python3 tools/supersede_arrival.py --self-test

# T-1171, stage `modelled_families` of that programme, and the first one to write a
# PERSON rather than an attribute block. 94 heads the sources leave standing alone get
# the wife and children the household model says they kept, drawn at the head's own size
# band off the 1840 city's histogram, seeded on the household id, and counted into the
# order book — which refuses a draw rather than overfill a bucket. The stage's own
# --check strips its people out of the committed layer, draws them again and refuses a
# differing byte; `reconstruct_residents_1835.py --check` above holds each of them to the
# record contract, which is the other half.
step "the modelled families re-derive from the household model and the order book" \
  python3 tools/reconstruct_modelled_families.py --check

selftest "...and every rule that decides who gets a family refuses its own case" \
  python3 tools/reconstruct_modelled_families.py --self-test

# T-1172, stage `readmissions` of that programme. The borderline roster (T-1159) holds
# every name the corpus PRINTED and the research WITHHELD; this stage spends four of its
# seven classes, and it overturns no refusal. What the gate below holds: that all 898
# re-admissions re-derive from the roster, the layer and the three persistence crosswalks
# they are priced against; that every minted card still answers to the record contract;
# and - the one that matters most - that every card an R1 ruling stands beside STILL reads
# `uncertain` in the research layer, so a reconstruction cannot outlive the refusal it was
# written against. A hand-edited card or a persistence rate nudged toward a nicer figure
# fails here.
step "every re-admission re-derives, and no refusal it stands beside has moved" \
  python3 tools/readmit_borderline_roster.py --check

selftest "...and a guessed date, a borrowed name and a rising persistence curve are refused" \
  python3 tools/readmit_borderline_roster.py --self-test

# T-1174, stage `women_and_children` of the same programme, and the first one to write a
# HOUSEHOLD rather than to draw into one. The rolls that name this town print men, so the
# house with no man in it is the record the sources never made and the stage above — which
# is keyed to a male head and says so in its own refusals — cannot create. This one writes
# 124 female-headed households and the 556 people in them, drawing each head's band and
# each other person's sex and band against the shortfall the order book still carries in
# that division, so the draw converges on the population model's pyramid rather than near
# it. Its --check rebuilds the whole set from the model files and refuses a differing byte
# on the keys it owns; the keys another stage wrote are that stage's to prove, which is
# why it compares an owned view rather than the card.
step "the women and children re-derive from the pyramid the order book still wants" \
  python3 tools/reconstruct_women_children.py --check

selftest "...and every rule that decides who is drawn refuses its own case" \
  python3 tools/reconstruct_women_children.py --self-test

# T-1347 (of T-1173), stage `trade_households` of the same programme. The order book's
# twenty-four `family/trade` buckets ordered 308 adults at a trade that nobody printed;
# this stage draws them as heads of their own households, deals each a trade from the
# Fergus 1839 table's shares (T-1346), caps a trade at the December 1835 State census
# where that census counts a class one person keeps, and puts the refusals and the
# rounding remainder into the residual — day labour and domestic service, the work the
# record cannot see. What the gate below holds: that all 308 re-derive from their seeds,
# that every bucket is filled to its order and no further, that no trade outside the
# controlled vocabulary reaches a person, and that no kin is seated here — the family each
# head is owed is written as `household_owed` and seated by T-1174, whose quota it is.
# `reconstruct_residents_1835.py --check` above holds each drawn person to the record
# contract, which is the other half. A hand-edited card fails here.
step "every trade household re-derives, and every bucket the book ordered is filled" \
  python3 tools/reconstruct_trade_households.py --check

selftest "...and a seniority rule, an over-ceiling trade and a borrowed name are refused" \
  python3 tools/reconstruct_trade_households.py --self-test

# T-1531, stage `institutional_households`. The household quota apportions the town's
# houses across the roof groups by ROOF COUNT, which is right for a group whose roofs are
# houses and wrong for the one group whose roofs are a church, a jail, a council house and
# a light tower: the nine standing `institutional_public` roofs drew TWELVE households.
# `data/reconstruction/1835_institutional_lodging.json` asks each of the nine the question
# nobody had asked — does this project's own record of it put a household under it? — and
# two answer yes: the Watkins house, whose function is domestic, and the light, whose
# keepership is recorded at $350 a year WITH QUARTERS. `build_order_book_1835.py` weights
# the institutional cells on that file, so the book orders two, and this stage mints two.
# What the gate holds: that both cards re-derive from their seeds, that the order never
# exceeds what the adjudication admits, that both cells are discharged, and that no
# occupation outside the controlled vocabulary reaches a person.
step "the institutional households re-derive, and the book orders no more than the nine roofs admit" \
  python3 tools/reconstruct_institutional_households.py --check

selftest "...and an admitted roof with no card rule, a drifted tally and an invented age are refused" \
  python3 tools/reconstruct_institutional_households.py --self-test

# T-1353, stage `transients` of the same programme, and the only stage of it that writes
# people who are NOT residents. T-1352 bounded the summer crowd of 1 July 1835 at 192 to
# 900 and adopted no point; this stage spends 384 ("twice the 1843 rate"), reserves 77 for
# the land-sale purchasers the register names, and mints the remaining 307 as visitors in
# `data/residents/transients/`, dealt equally across the six sleeping-place classes the
# sources name and do not rank. What the gate below holds: that all 307 re-derive from
# their seeds, that the classes dealt to are still the ones the committed cohort model
# prints, that no card claims a residence — the town census counts a person as housed
# through `lives_at`, and a visitor moving that figure is the one failure this cohort
# exists to prevent — that the camps name only the one documented ground, that no roofed
# party names a house whose beds T-1371 is about to deal, and that no invented name is a
# name the rest of the layer already bears. `reconstruct_residents_1835.py --check` above
# holds each drawn person to the record contract, which is the other half.
step "every transient re-derives, and none of them claims a residence" \
  python3 tools/reconstruct_transients_1835.py --check

selftest "...and a moved sleeping class, a named house and a seated visitor are refused" \
  python3 tools/reconstruct_transients_1835.py --self-test

# T-1376, the `native_and_metis` half of stage `underdocumented` (T-1177) — the ONLY stage
# of the programme licensed to write a Native or Metis person. The Illinois State Archives
# roll of Black Hawk War enrollments at Chicago prints 134 men in two companies, forty
# under G KERCHEVAL and ninety-four under a company it heads INDIAN; T-1172 was licensed to
# spend the first and not the second, and the town carried twenty of Kercheval's and none
# of the others. This stage cards them under the same licence and the same persistence
# draw. The gate holds four things the record itself cannot: that every card re-derives
# from its roster row, that every one carries review_required AND touches_removal AND says
# in its own prose which subject it is held for (AGENTS.md's Indigenous-history rule, which
# refuses a bare boolean), that every withheld row names a stated reason rather than being
# silently dropped, and that the counted-but-unnamed remainder is still REFUSED in writing
# — a later pass that quietly drew a population where no source holds a count would have to
# delete that refusal to do it.
step "every Native and Metis card re-derives, each held for review in its own words" \
  python3 tools/reconstruct_underdocumented.py --check

selftest "...and a written nation, an English initial and a shared syllable are refused" \
  python3 tools/reconstruct_underdocumented.py --self-test

# T-1377, the `free_black` sub-stage of the same stage, and the answer to the emptiest row
# T-1375 printed: of 2,626 people the layer could give a community, the ones reading
# `free_black` were NOBODY. The corpus counts the free Black town of Chicago twice and
# names it never — Caton's six or seven free coloured men before the Court of County
# Commissioners in August 1833, and the 1840 census's fifty-three free coloured persons —
# so this stage writes the FLOOR of that bracket and says on every card that it is a
# reconstruction. The gate holds what the record cannot vouch for itself: that the floor is
# parsed out of the Caton card rather than typed into the tool, that the cohort stands at
# or above it and below the ceiling the 1840 share carries back, that the name pool's
# surnames are still exactly the ones the roster's R6 `black` rows print, that no drawn
# name reproduces a printed reading OR its surname-and-initial key (which is how a draw
# would quietly back-project one of the six people those surnames come from), and that
# every card carries review_required with its own sentence. The recapitulation leaf is
# excluded by name: fifteen of its lines carry free-coloured cells and not one is a
# household, and a reader who counted them would read this town as holding five times the
# free Black households it does.
step "the free Black cohort re-derives, at or above the floor of its bracket" \
  python3 tools/reconstruct_free_black.py --check

selftest "...and a back-projected name, a drifted pool and the recapitulation leaf are refused" \
  python3 tools/reconstruct_free_black.py --self-test

# T-1504, the `church_register` sub-stage of the same stage, and the reader a refusal in
# T-1376's own report had been waiting on: "the only book it reads is the 1832 muster roll,
# and this reading is a baptismal register entry. The row is owed a stage that reads the
# register." St Mary's baptismal register is the ONE source this project holds in which a
# contemporary states an Indigenous identity for a named person at Chicago — the priest's
# parenthesis on the page — and the two women he wrote it onto were the only adults on
# their own entries the town did not carry: it held both husbands and all three children.
# The gate holds five things the record cannot vouch for itself: that both cards re-derive
# from their roster rows, that each carries review_required AND touches_removal AND says in
# its own prose which subject it is held for (AGENTS.md's Indigenous-history rule, which
# refuses a bare boolean), that NO SURNAME IS INVENTED for a woman the book gives a
# forename and a parenthesis and nothing else, that the kinship the entry states is handed
# to T-1335 by name rather than joined here, and that the four printings collapse to the
# two women the page actually holds rather than to four cards.
step "the register's two women re-derive, mononyms intact and the kinship handed on" \
  python3 tools/reconstruct_church_register.py --check

selftest "...and an invented surname, a read nation and a doubled printing are refused" \
  python3 tools/reconstruct_church_register.py --self-test

# T-1349, stage `garrison` of the same programme, and the only one that is not a share of a
# town model at all. The order book refuses to apportion the fort — "NOT APPORTIONED. The
# garrison of 1 July 1835 is a return to be read" — so this stage reads it: the Act of 2
# March 1821 § 2 for what a company of infantry consisted of, Andreas for how many companies
# stood at the post, and the Army's own General Regulations of 1835 for the recruiting window
# every age is drawn inside. It writes 125 people in 11 households and SEATS them, which the
# civilian stages cannot: the fort's roofs are in the record already and the barracks card
# carried these men in the abstract before it carried them by name.
#
# The four refusals are asserted rather than trusted, and the fourth is the one this stage
# learned the hard way: a hundred men over thirty-six surnames made the town's one real
# Tuttle ambiguous to the civic mint's resolver, which minted a person it had always refused.
# An invention that changes how a source is READ has become evidence, so a drawn soldier may
# bear no family name a named resident bears. --check rebuilds every card and the return
# beside them and refuses a differing byte on the keys this stage owns.
step "the garrison re-derives from the establishment, and the return matches the cards" \
  python3 tools/reconstruct_garrison_1835.py --check

selftest "...and the establishment, the enlistment window and all four refusals still fire" \
  python3 tools/reconstruct_garrison_1835.py --self-test
# T-1304, stage `attribute_fill_sex_age` of that programme, and the first one to draw at
# scale. 593 people carried no sex after T-1303 had read every title and forename the
# evidence licenses, and 1,218 carried no age at all. This stage draws the rest: a sex at
# the male rate MEASURED on the roll the person was named off, and an age BAND from the
# 1840 schedule's sex x age columns, each seeded by the person's own id and each carrying
# what would retire it. The gate below is what keeps that honest rather than decorative -
# the rates re-derive from the layer, every drawn block re-derives from its seed, no birth
# year is written out of a decadal band, and the six collective descriptions that name
# nobody stay refused. `--check` proves the whole draw reproduces; a hand-edited card or a
# rate nudged toward a nicer figure fails here.
step "every drawn sex and age band re-derives from its seed, and the rates from the layer" \
  python3 tools/reconstruct_sex_age.py --check

selftest "...and a draw with no seed, a band turned into a year and a sexed group are refused" \
  python3 tools/reconstruct_sex_age.py --self-test

step "the resident synthesis re-derives the population it writes" \
  python3 tools/synthesize_resident_research.py --check

# `none_recorded` was carrying two facts at once (T-0693): "no trade anywhere" and
# "no trade for 1835, and a dated one for 1839". The owner opened one card and found
# the man's trade printed three times on it while the field a reader consults said he
# had none. The pointer that separates them is DERIVED from the `directories` block on
# the same record, so it is checkable rather than asserted — and gated here, because a
# later pass that stopped writing it would otherwise put every one of those cards back
# to asserting an absence its own file contradicts.
step "no person asserts a bare 'none_recorded' while the same record dates a trade" \
  python3 tools/qualify_later_trades.py --check

# ...and the four rules that derivation rests on, held over a record built to trip
# each: only an absence is qualified, the 1835 claim never moves, and the year travels
# with the trade. Nothing here is back-projection; T-0633 is where an address is.
selftest "the later-trade pointer obeys its own four rules" \
  python3 tools/qualify_later_trades.py --self-test

# THE OTHER HALF OF T-0837's RULE, AND THE HALF ITS OWN TOOL CANNOT SEE (T-0872).
# T-0837 gated the SYNTHESIZER: a trade only enters the 1835 `occupation` field out of a
# source whose `describes_date` covers 1835. That stops the next promotion. It says
# nothing about what earlier passes already committed — and worse, its refusal is
# SUPPRESSED on exactly those cards, because the synthesizer declines to overwrite a
# filled field before it ever reaches the date test. So the population the rule forbids
# was invisible from inside the tool that owns the rule, and sat a month unmeasured: the
# eight in T-0872's table were already nine four days after it was written.
#
# This is the read side. It measures what is STANDING, and its ledger may only fall: a
# row that disappears is a repair, a row that appears is a regression this refuses.
step "no standing 1835 trade is cited only to a volume about another year" \
  python3 tools/audit_scene_window_trades.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/audit_scene_window_trades.py --self-test

# T-1229 (of T-1145). THE SINGULAR FIELD THE TWO STEPS ABOVE ARE ARGUING OVER IS NOW A
# VIEW. `persons[].roles[]` is canonical — a controlled role, the kind of role it is, the
# bound its evidence permits, how it was dated, a confidence and its sources — and
# `persons[].occupation` is derived from the roles that actually cover 1 July 1835. That
# is what lets a card say a man was a candle manufacturer in 1833 AND a school inspector
# in 1839 without either erasing the other, and it is what took T-0991's six pre-scene
# trades off the 1835 field: the audit above now stands at zero because the roles carry
# them with their dates instead. This step is the re-derivation; validate.py holds the
# shape and refuses an undated or non-covering role standing in the 1835 field, which is
# the half a generator cannot cover because a hand edit never runs it.
step "resident roles re-derive, and the 1835 view is the roles that reach it" \
  python3 tools/derive_resident_roles.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/derive_resident_roles.py --self-test

# T-1375, from T-1177. A `community` on every person, derived off what the layer already
# says — a household's origin block, or a reconstructed person's own name-pool community
# — and graded no higher than the field it was read from. The step that matters here is
# the COVERAGE one inside the tool: every distinct `origin.value` in data/residents/ must
# be accounted for exactly once in data/residents/community_rules.json, as a stated
# community, as a region, or as explicitly unreadable. A new origin string that nobody has
# decided the meaning of would otherwise fall silently to `unknown`, which is the one
# failure this pass exists to make impossible — so it makes the gate red instead.
step "every person's community re-derives, and every origin string is accounted for" \
  python3 tools/derive_person_community.py --check

selftest "…and its refusals still fire (no tier above inferred off a place, no cohort it may not write)" \
  python3 tools/derive_person_community.py --self-test

# Re-deriving is not the same as being STABLE. The allocator dealt each pool by
# index, so a name was a function of how many people sorted ahead of you and one
# new household rewrote up to 73 of the 113 invented names — a diff in which the
# parcel's real additions could not be found, and in which a name that drifted
# because something was wrong would have been invisible (ROADMAP K20). Nothing
# caught it because --check re-derives the town as it stands and never asks what
# happens when it grows. This asks: it inserts a synthetic household in memory
# and counts who gets renamed.
step "one new household renames only the people it collides with" \
  python3 tools/measure_name_churn.py --gate --probes 8 --quiet

# And the pass that RETIRES an invented name (T-0264): where the newspaper
# register found a documented person for a trade the town had invented a
# household for, the documented man takes the roof. Re-derived here because the
# deal is a derivation and not a list — six refusals shape it, and a candidate
# that quietly stopped being refused would otherwise plant a real man on a roof
# his own record contradicts. `--report` prints the deal and every refusal.
# GATED (T-1228), on what the deal still owns: WHO IS ON THE ROOF. T-0489 left the
# four men it seated unplaced and tools/synthesize_resident_research.py then took
# their households into the resident research layer, so division, name,
# research_note and the head's grade, sources and note are no longer this pass's —
# but the head's id and name are, and they are the register's own finding. The
# withdrawal is asserted, not skipped: a man who quietly becomes placed again fails.
# T-1502: the deal's name pool reads a capitalised word only under a key path
# data/reconstruction/name_pool_keys.json declares, so a pass that writes a proper
# name into a card under a NEW key goes red here, naming the key, instead of
# silently retiring a documented man; and a lost seat says which refusal took him.
step "the register's four documented men still head the roofs the deal gives them" \
  python3 tools/replace_invented_residents.py --check
selftest "…and the name pool's declared keys, and a refusal naming its source, still fire when broken" \
  python3 tools/replace_invented_residents.py --self-test

# And the pass that ADDS one (T-0376). The register's `new_resident` people are
# the ones this reconstruction does not hold at all; where it can also read a
# trade, that trade is by construction one the occupation census never invented a
# roof for, so the only thing the town can do with the man is mint him. Gated for
# the same reason as the deal above: eight refusals shape the set, and one of
# them quietly ceasing to fire would put a firm, a man at the mouth of the
# St. Joseph, or a second copy of a real resident into the town's people.
# `--report` prints the mint and every refusal with its reason.
# GATED (T-1220, which is what T-0662 left here). The command this slot used to run does
# not touch the mint; this one does. The 10 files it reported differing were read, and
# two of them were not the name splitter's doing at all — they were faults in this pass,
# and both had quietly taken a documented man out of the town:
#
#   - `register_1835.json` ADJUDICATES: two printings it resolves onto one person carry
#     the same `action_target`. The mint iterated the printings, so 'Grant, J., Jr.'
#     (militia officer, 1834) and 'James Grant' (attorney, La Salle Street, 1835) — one
#     man by the register's own ruling — competed for the one Grant household refusal 8
#     allows, and the loser was refused as a duplicate of himself. Whichever printing
#     sorted first took the card. `fold_adjudicated()` mints one household per
#     adjudicated person now; fifteen of the pool's people are read from more than one
#     printing and every one of them carries all of it.
#   - Refusal 6 read 'P. Cohen's store' as somewhere else, and retired L. W. Montgomery,
#     a shoemaker the papers print seven times on South Water Street. The rule the
#     refusal is meant to be is written in the place vocabulary (T-1048, B2): a reading
#     that names ONLY such places is not a Chicago appearance. It is a test on a reading
#     now, and a person is refused only when every one of his readings fails it.
#
# 39 minted, was 38; the other 7 files were the corpus growing under a pass nothing
# re-ran. The letter-list mint's 798 stay ungated and carry their own ticket: 648 of them
# differ in nothing but the five keys `synthesize_resident_research.py` rewrites AFTER
# this pass, so a re-derive-and-diff there is red against a correct tree.
step "the minted documented residents re-derive from the register" \
  python3 tools/mint_documented_residents.py --check

# And the pass that adds the rest of that half (T-0373): the `new_resident` people
# the papers name with NO trade at all. There is no trade to anchor them, so the
# whole pass is a residency test — the corpus must place them inside the town and
# nowhere outside it, a bare "Chicago" must be corroborated by an address, a second
# issue or the committed company they are printed beside, and the name itself must be
# printed clear of the transcription's uncertainty marks. Gated because a refusal
# that quietly stopped firing would mint 'The Blanshard household' out of the letters
# `fG. BL NSHARD`, or seat a steamboat passenger from Green Bay in the town.
# `--report` prints the 4 minted and all 382 refusals with their reasons.
step "the residency-tested residents re-derive from the register" \
  python3 tools/mint_placed_residents.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/mint_placed_residents.py --self-test

# T-1137. A resident card becomes shared state after a mint writes it: research,
# directory, census, civic, church, land and old-settler passes append findings to
# the same household and person.  The civic mint used to call its entire derived
# note the boundary, so changing one character of that prefix silently cut roughly
# 6,000 characters from Alexander Wolcott's card.  Every appending pass already
# owns a stable marker for its once-each gate; this proves all four mints use that
# marker boundary, and changes the derived prose in memory to prove the foreign
# suffix, citation, blocks, rung and later-trade pointer survive.
selftest "all four resident mints preserve findings across a derived-note change" \
  python3 tools/resident_mint_carry.py --self-test

# And the pass beside it, on the other half of `new_resident` (T-0378, T-0379). A person
# the register reads ONLY from the post office's lists of uncalled-for letters has no
# trade, so the pass above cannot reach him. It used to take only the names held in more
# than one return and leave the rest to a decision the owner had not made; he made it on
# 2026-08-30 — HOLD ALL OF THEM — and this pass now mints every name its refusals admit,
# which is most of the people in the town. Gated for the same reason and more of it: the
# refusals are the only thing between a post-office list and the town's population, and
# one of them quietly ceasing to fire would now be worth hundreds of records rather than
# one. `--report` prints the mint and every refusal with its reason; `--scale` counts
# what the ruling did to the town on whatever tree it is run against.
# GATED ON WHAT IT OWNS (T-2070, out of T-1222; T-0662 found the contract). A byte-for-
# byte `--check` was the wrong one for this pass, and was carried ungated for it: the
# mint is NOT the last writer of the files it derives. The synthesis and the ladder
# rewrite the `letter_list_only` cohort's grade and note after it — the PROJECTED
# RESIDENT downgrade — and the research passes and the T-1169 fill stage append to the
# same cards, so re-deriving byte for byte was red on ~800 files of OTHER passes' work,
# and a re-run would have reverted it (grades back up to `attested`, a confidence
# upgrade this project forbids). `--check` now compares only what the mint owns: which
# households it holds, under which ids, and the keys its KEY_OWNERS table rules its
# own; a key on no row of that table is drift, never a default. What stood on the day
# it was gated — 43 people a re-run would add, 7 it would lose, 10 it would re-mint
# under a new id, 27 cards whose returns, bounds or names moved — is written row by
# row in data/research/letter_list_mint_ledger.json, each row naming the ticket that
# reads it (T-2071, T-2072, T-2073). The ledger only shrinks: red on drift that is on
# no row, red on a row that no longer stands. `tools/letter_list_mint_drift.py` prints
# the whole difference, later passes' keys included, off the same table.
step "the letter-list mint re-derives what it owns, and only the ledgered drift differs" \
  python3 tools/mint_letter_list_residents.py --check

# T-0491. The 1840 identity bridges — three adjudicated links from a canonical 1835
# resident to a named head of household in the federal census five years later. The
# contract is that 1840 is LATER EVIDENCE: the 210 census rows are retained whole, a
# canonical link needs an explicit adjudicated person_id and is graded `validated` or
# `provisional`, and no 1840 spouse, child or boarder is minted into an 1835 household
# from a count. `--check` re-derives all of that, and it ran nowhere but its own
# workflow, so PR #670 could add a bridge, leave the manifest counts and the published
# mirror behind it, and merge on a gate that never looked. It looks here now, beside the
# synthesis it shares the ledger with.
step "the 1840 identity bridges re-derive and back-project nothing" \
  python3 tools/apply_census_1840_bridges.py --check

# T-0714, and the owner asked for it directly. The bridges gate above proves the eleven
# links this project HAS made. The crosswalk below is the adjudication those links come
# out of — every named 1840 head given an outcome against the 1835 pools — and it was the
# one crosswalk in this repo that nothing gated. `crosswalk_norris_1844`,
# `crosswalk_fergus_1843`, the three Fergus 1839 crosswalks and the death notices all fail
# the moment their committed file stops re-deriving; this one drifted 290 heads without a
# red build, because the sheets kept being read and the adjudication was never re-run.
# Gated here in the same commit that re-derived it, so it never lands red.
step "every named 1840 head still adjudicates as the pages and the pools say" \
  python3 tools/crosswalk_census_1840_heads.py --check

# THE WRITE HOP OF THE SAME CROSSWALK, and the half T-0698 was actually still owed. The
# gate above proves the adjudication re-derives; it says nothing about whether the ruling
# ever reached the person it names. Measured on dev before this pass: 27 heads ruled
# `matched` or `candidate`, and 12 of the 27 cards carried the source at all — Philo
# Carpenter, John Calhoun, Ira Couch and George W. Dole among the twelve MATCHES whose
# cards had never been told. `measure_research_spend.py` read census_1840 as fully spent
# throughout — 27 reached, 27 written — while that was true of twelve of them.
#
# WHY it read green is corrected here (T-0962), because the reason recorded above it was
# wrong and a wrong reason is worse than none: it retires the question. The hop did NOT
# fail to look at resident_crosswalk.json — `is_crosswalk()` is a substring test and that
# file has always satisfied it, and re-running 577c2f6f5's tool over 577c2f6f5's tree
# reproduces the 27 out of its `heads`, 12 matched + 15 candidate. What passed them is the
# FILE-LEVEL SOURCE FALLBACK: a head stating no discriminators of its own is judged against
# the one source id at the top of the file, and the cards already cited it from the earlier
# bridge pass. A meter that cannot see a hop reports it green; so does one that asks too
# little.
#
# T-0989 closed that fallback rather than merely holding it. A ruling stating no source of
# its own is still judged against its file's, and that still makes it JUDGEABLE — but to
# count written the card must now also NAME what the ruling adjudicated: the read unit it
# cites, or the sheet a sheet-and-line ruling sits on. The old test asked only whether the
# card cited the file's one source id, which every ruling in the file shares, so a citation
# put there by any other pass passed all of them at once. Closing it moved one figure and
# it was not tuned back: directories fell from 914 of 914 written to 659, and the 255 is in
# the write ceiling with the reason beside it.
#
# T-0670 met the same wall from the other side, hit the ceiling on ONE ruling and reverted
# rather than rule. `spend_census_1840_heads.py` is that ruling taken generally: whatever
# the crosswalk reaches, the card is told — a MATCH as a match, and a CANDIDATE in a
# paragraph that says in its own words that nothing independent of the name was found and
# that nothing is asserted from it. Two fields, no grade, and the ladder limit quoted
# rather than paraphrased.
step "…and the 1840 heads are on the 27 cards they name, once each and still true" \
  python3 tools/spend_census_1840_heads.py --check

# The third direction, and it is T-0700's lesson taken rather than relearned: it is not
# enough to ask whether a card carries a paragraph. A paragraph that is PRESENT and no
# longer says what the crosswalk says — a card still calling somebody a candidate after
# the ruling became a match — is wrong in the one way that looks exactly like being right.
selftest "…and that pass writes two fields, moves no grade and repeats without drift" \
  python3 tools/spend_census_1840_heads.py --self-test

# …and the class of fault, not just this instance of it. An ungated derivation is a
# research output that can silently stop existing, and until T-0714 nothing could answer
# "which tools can re-derive themselves and are never asked to?" without a hand audit.
# This is a RATCHET: the ungated set may shrink, and may not grow. A new tool arrives
# gated, or with a deliberate line in data/research/check_gate_baseline.json.
step "no new tool carries a --check mode the gate never runs" \
  python3 tools/audit_check_gates.py --gate --quiet

selftest "…and the audit's own assertions still fire when broken" \
  python3 tools/audit_check_gates.py --self-test

# THE OTHER HALF OF THE SAME QUESTION, and the owner asked it on 2026-09-03: "i see
# lots of research being done ... but there are not outputs or updates to the household
# and resident data". The bridges gate above proves the links the project HAS made are
# honest. It cannot notice the links it never made. On that day census_1840 held 562
# names read off the sheets and a crosswalk of `passes: [], merges: [], refusals: []` —
# every reading ticket green, every output filed, and nothing across. coverage.json
# makes an unread image fail rather than pass quietly; this makes an unruled NAME do
# the same. It is a ratchet, not a target: reading ahead of the bridge is the method,
# so the gap may sit where it sits and may not silently widen.
#
# T-0962 widened the second hop by one word. `MATCH_CONTAINERS` was written from the
# containers dev happened to hold, so the hop read `matches` and not `matched` — and
# church/second_presbyterian_crosswalk.json files its 82 adjudicated roll members under
# `matched`, every one naming a household this town holds a card for. The hop did not call
# them unwritten; it left church out of the table altogether, and a domain that is absent
# reads as a domain with nothing to answer for. With the container read, church arrives at
# 82 reached and 0 on a card — confirmed independently, no resident record in the town
# cites `second_presbyterian_chicago_1892` at all. The ceiling below records that true 82
# rather than hiding it; T-0992 pays it down.
step "research stays inside its historical ratchet and closed unit ledger" \
  python3 tools/measure_research_spend.py --check --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_research_spend.py --self-test

selftest "…and closed-ledger mutations cannot pass silently" \
  python3 tools/measure_research_spend.py --ledger-self-test

# T-1241. The ledger above is the SOURCE side of the research: every reading unit gets one
# durable disposition and an unclassified one fails. It is silent on the town side, and the
# two are not the same book — a ledger at zero unclassified is perfectly compatible with
# firms that name no keeper and roofs that hold nobody. The closing audit reads the same
# ledger onto the resident, household, business and structure layers, reads those layers
# directly, and prints the gaps it finds with the ticket that carries each one. It is
# checked rather than merely written because a report nobody re-derives is a report that
# quietly stops being true, and this one is the evidence section T-1157 signs over.
step "the closing research audit still re-derives from the ledger and the four layers" \
  python3 tools/report_research_closing_audit.py --check --quiet

selftest "…and a moved measurement cannot pass as an unchanged report" \
  python3 tools/report_research_closing_audit.py --self-test

# T-1157. And the signature over the two books above. The owner asked, on 2026-09-17, to
# confirm that the research had been SPENT — on residents, households, trades and offices,
# on the businesses and who works in them, and on where everyone lived, worked and was
# otherwise significantly involved. The sign-off answers that on five axes and reduces it
# to ten CONDITIONS, each a measurement over committed files, and derives a GO or a NO-GO
# for the reconstruction bands from them. It is gated for the reason the report states
# about itself: a sign-off that cannot be revoked is not a measurement. If a condition
# breaks after the signature is given, this step goes red and the next run has to
# re-derive the verdict rather than inherit it.
step "the research sign-off re-derives, and its GO still follows from the tree" \
  python3 tools/report_research_signoff.py --check --quiet

selftest "…and every condition under that verdict fires when it is broken" \
  python3 tools/report_research_signoff.py --self-test

# T-1296. The land-sale ruling register is DERIVED — 1,572 notes nobody typed — so the
# claim it makes is not "somebody wrote these down" but "these re-derive from the register
# as read and the crosswalk as adjudicated". That claim is only worth anything if it is
# checked, and a drifted derived register is worse than an absent one: it reads as
# judgement and is not.
step "the land-sale rulings re-derive from the register and the crosswalk (T-1296)" \
  python3 tools/spend_land_sales_rulings.py --check --quiet

selftest "…and each of its rules still fires on the row it is for" \
  python3 tools/spend_land_sales_rulings.py --self-test

# T-1144 ACCEPTANCE 9. 820 households stand `present_on_scene_date: uncertain`, and what
# makes that a finding rather than a gap is a DATE: the last day the corpus can still see
# the person. T-1159 classifies those presences by it and T-1172 re-admits them against
# it, so the date is load-bearing for two tickets — and until 2026-09-18 it lived only in
# the prose of the presence note, where the roster below reached for it with a regular
# expression. A second representation of the same fact is the thing that drifts, and that
# one found a date on the handful of notes that happened to print one.
#
# It is derived from the card's own evidence blocks now, written onto the card, and read
# from there. The gate holds both halves of the contract: a leg under every uncertain
# presence, and NO leg on a presence that has since been settled — the field is the
# evidence under a verdict and may not outlive it. The mints rebuild the presence block
# whole, so `tools/resident_mint_carry.py` carries the leg through them and its own
# self-test asserts both the slot and the removal.
step "every uncertain presence carries the dated evidence leg under it (T-1144)" \
  python3 tools/derive_presence_evidence_leg.py --check

selftest "…and the leg's tier, window and removal rules fire over their fixtures" \
  python3 tools/derive_presence_evidence_leg.py --self-test

# T-1159. The borderline roster is the OFFER reconstruction reads before it invents a
# name: every name the research read and withheld from 1835, with the reason it was
# withheld and what may be done with it. It is derived from the ledger and the resident
# layer and it mints nobody, which is exactly why it has to be re-derived rather than
# trusted — a roster that has silently drifted from the ledger would send the
# reconstruction bands after people the research has since ruled on. The check also
# asserts the accounting rule: every non-asserted ledger unit is either carried as a row
# or listed as naming no person, and never neither.
step "the borderline roster re-derives from the ledger and the resident layer (T-1159)" \
  python3 tools/export_borderline_roster.py --check --quiet

selftest "…and its class, accounting and community assertions still fire when broken" \
  python3 tools/export_borderline_roster.py --self-test

# T-1298. The remainder of T-1236 — the resident-pass reservations, the newspaper person,
# notice, event, shipping and price units, the church register entries, the non-person book
# readings and the one Genealogy Trails reading — ruled across five derived registers on the
# same terms. The corpus they cover is fixed by `natural_disposition`, the derivation that
# reads no ruling register at all, so writing them cannot change what they must cover; this
# gate is the proof that they still re-derive from the readings as committed.
step "the remainder rulings re-derive from their five corpora (T-1298)" \
  python3 tools/spend_remainder_rulings.py --check --quiet

selftest "…and each of its rules still fires, and hands on only to live work" \
  python3 tools/spend_remainder_rulings.py --self-test

# T-1335. The family pass rules the kin those registers route to it: the church verdicts
# derived from the register's roles and the cards that claim its rows, the papers' family
# columns and the kin enrichments read one at a time. A ruling that no live unit reaches is
# a ruling on work something else closed, and fails here.
step "the family pass answers every kin unit, and no ruling outlives its unit (T-1335)" \
  python3 tools/spend_family_pass.py --check --quiet

selftest "…and its church derivation still tells a lone burial, a missing far end and an unruled tie apart" \
  python3 tools/spend_family_pass.py --self-test

# T-1330. THE SPEND ITSELF, where the two steps above only ROUTE. Thirty of T-1301's
# `corroborated_enrichment` findings named an arrival, an origin, a departure or a dated
# appearance, and they had been handed from arrival ticket to arrival ticket without being
# read against the cards they name. Nine of them retire a value the arrival stage DREW —
# an origin region taken from the Old Settlers birthplace sample, an arrival year drawn
# from a distribution truncated at the household's bound — and the block that replaces one
# carries no `written_by_stage` mark, which is how reconstruct_residents_1835.py's
# `writable()` yields the field. So two gates have to agree here and this is the first of
# them: the blocks re-derive from the adjudication, and the adjudication still covers every
# unit the ruling register hands this pass, in both directions.
step "the enrichment arrival and origin spend re-derives onto its nine cards (T-1330)" \
  python3 tools/spend_enrichment_arrivals.py --check

selftest "…and its citation, naming and retirement rules still fire when broken" \
  python3 tools/spend_enrichment_arrivals.py --self-test

# T-1469. THE SAME INSTRUMENT OVER THE TRADE AND PREMISES HALF. Thirty-seven of T-1301's
# `corroborated_enrichment` findings named a trade, a firm, a shop, a tavern, a store or
# the premises one was kept at, and they were handed from business ticket to business
# ticket — T-1182, its five children, T-1190, its three, T-1468 — without being read
# against the cards they name. They are read now, against fields that did not exist when
# the hand-off was written: the converged business layer (T-1310, T-1440..T-1442), the
# dated plural roles with their `covers_scene_date` flag and their written withdrawal
# (T-0837, T-0991), and the committed candidate-fact table (T-1232). Nothing here writes a
# card, so what this gate proves is that every field the register NAMES still stands on the
# card, graded and cited: a carrier that has moved is a note that no longer says what the
# card says, which is the only way a read-only register can go wrong.
step "the trade and premises spend re-derives from the cards it names (T-1469)" \
  python3 tools/spend_trade_premises.py --check

selftest "…and its carrier, outcome and coverage rules still fire when broken" \
  python3 tools/spend_trade_premises.py --self-test

# T-1354. THE OTHER HALF OF T-1330's SPEND. Six of its thirty enrichments name a DEPARTURE
# from Chicago and no field on a resident card carries one — the only thing a removal bears
# on is `present_on_scene_date`. They were handed to T-1144, then to whichever child of its
# split happened to be open, and a hand-off is not a spend. These six are now ruled one at
# a time, each with the removal read BESIDE the other sources on its card rather than out
# of the one late compiler that carries it, because a departure read alone is the one way
# this dataset can delete a documented person on a single say-so. Five do not reach the
# scene date and the sixth was already written onto its card by T-0478, so nothing moves —
# and the gate is here precisely so that stays true: --check re-reads all six cards, and a
# presence that moves out from under one of these rulings turns it red.
step "the six departure rulings re-derive from the register and the cards (T-1354)" \
  python3 tools/spend_departure_rulings.py --check --quiet

selftest "…and its corpus, outcome and read-beside rules still fire when broken" \
  python3 tools/spend_departure_rulings.py --self-test

# T-1297. The same instrument over the name-on-a-roll body: the 1833-1835 poll and tax
# lists, the 1832 Black Hawk War enrollments, the 1830 heads of family, and the town
# findings of Andreas, Norris and Fergus that describe a year at or before the scene. 718
# notes nobody typed, derived from the rolls as read and the crosswalks as adjudicated, so
# the same claim needs the same check: a drifted derived register reads as judgement and
# is not.
step "the name-on-a-roll rulings re-derive from the rolls and the crosswalks (T-1297)" \
  python3 tools/spend_name_on_a_roll_rulings.py --check --quiet

selftest "…and each of its rules still fires on the row it is for" \
  python3 tools/spend_name_on_a_roll_rulings.py --self-test

# T-0764. What the eight gates below assert, and what they do not: a cohort manifest is a
# RESERVATION — these ids, in this order, each still a real named person — plus a SNAPSHOT
# of the tree at the moment the cohort was fixed. The reservation is re-derived and must
# match. The snapshot is not: research landing on a member is what the cohort is FOR, and
# gating it made a finished pass fail its own build (dev went red on 2026-09-05 that way).
# The other half of the same contract is on the write path — `freeze.write()` carries the
# committed snapshot forward, so regenerating a manifest can no longer overwrite the freeze
# with today's tree, which is how "this person came in at `inferred` on one source" was
# being lost silently, without a diff anybody read.
selftest "the cohort freeze's own assertions still fire when broken" \
  python3 tools/resident_cohort_freeze.py --self-test

# T-0442, T-0462, T-0463, T-0478, and T-0479. These reviews sit beside household facts on purpose: a plausible
# biography must stay a candidate until something more than the name bridges it
# to the 1835 record. Re-derive the fixed cohort and its public review payload.
step "the 75-person real-resident research cohort is fixed" \
  python3 tools/select_resident_research_pilot.py --gate

step "the second non-overlapping 75-person research cohort is fixed" \
  python3 tools/select_resident_research_pass_2.py --gate

step "the third non-overlapping 75-person research cohort is fixed" \
  python3 tools/select_resident_research_pass_3.py --gate

step "the fourth non-overlapping 75-person research cohort is fixed" \
  python3 tools/select_resident_research_pass_4.py --gate

step "the fifth non-overlapping 75-person research cohort is fixed" \
  python3 tools/select_resident_research_pass_5.py --gate

# T-0870. The five gates above used to DIE when a member's `letter_list_only` flag, or
# the presence value its stratum is named for, moved in the tree — the same event
# T-0764 had just settled is the research landing rather than staleness, arriving
# through a different door. The assertions are kept and their direction is scoped the
# way pass 13 scopes its own (T-0492): minting a cohort still refuses a member the
# stratum no longer describes, and once frozen the gate counts and names it and stays
# green. These prove BOTH halves per selector, because a scope nobody tests is a
# deletion nobody noticed.
selftest "…and each selector's stratum tests still refuse a mint and report a gate" \
  sh -c 'python3 tools/select_resident_research_pilot.py --self-test \
      && python3 tools/select_resident_research_pass_2.py --self-test \
      && python3 tools/select_resident_research_pass_3.py --self-test \
      && python3 tools/select_resident_research_pass_4.py --self-test \
      && python3 tools/select_resident_research_pass_5.py --self-test'

# T-0492 fixes cohorts 13, 14 and 15 in one selector, BEFORE their three tickets run,
# so T-0508, T-0509 and T-0510 do not edit this file and the same population frame at
# the same moment in three parallel runs. The frame is 228 named residents carrying no
# research row — measured, not the ticket's estimated 237 — chunked 76/76/76. 225 of
# them are the pilot, pass 2 and pass 3 cohorts, reserved and never researched (T-0511),
# which is why the gate refuses overlap with a completed RESEARCH ROW and not with a
# reservation. docs/RESEARCH/resident-research-pass-13.md carries the arithmetic.
step "the thirteenth research cohort is fixed" \
  python3 tools/select_resident_research_pass_13.py --gate

step "the fourteenth research cohort is fixed" \
  python3 tools/select_resident_research_pass_14.py --gate

step "the fifteenth research cohort is fixed" \
  python3 tools/select_resident_research_pass_15.py --gate

step "all 375 reviewed residents have reproducible research outcomes" \
  python3 tools/compile_resident_research_pilot.py --gate

# T-1109. Cohort 14's ledger is the one a SECOND reading had to adjudicate: T-0816 ruled
# the 36 people the two readings disagreed on, and fourteen of those rulings go against
# what the mechanical rule derives. Until this gate the ruled outcomes lived only as an
# edit of the output file, so the pass could not be re-derived at all — and nothing asked
# it to, while all thirteen crosswalks it reads were rebuilt underneath it between
# 2026-09-05 and 2026-09-14. The tool now reads pass_14_reconciliation.json as the
# evidence it is, which is what makes --check possible; this step is what stops the two
# from parting again. A failure here means either a crosswalk moved and the ledger has
# not been regenerated, or somebody edited the findings by hand.
step "cohort 14's ruled ledger still follows from its crosswalks and T-0816's rulings" \
  python3 tools/complete_resident_research_pass_14.py --check

# T-0511. The reference README's completion rule says a cohort ticket is not complete
# "while its XLSX/CSV/README package exists only locally", and on 2026-09-04 the folders
# existed for T-0478..T-0486 only: the first three slices — 225 people — had findings JSON
# and a dossier and nothing a reader could open. The packages are now DERIVED from the
# frozen manifests and the committed review payload, so this step is what keeps them from
# quietly stopping being true, and the index in the README with them.
step "every completed research cohort has a durable package, and it still matches its records" \
  python3 tools/export_resident_research_package.py --check

selftest "…and that gate's own assertions still fire when broken" \
  python3 tools/export_resident_research_package.py --self-test

# …and the ruling's own conditions, which --check cannot see. --check proves the records
# are what the pass derives; this proves the DERIVATION is what the owner permitted —
# every minted person carrying `letter_list_only` and the dated return behind it, and not
# one of them holding a roof, a trade, a second member or a building that names them. The
# failure mode it guards is silent: a later generator that deals roofs by household would
# put seven hundred invented dwellings in the town off a post-office list, and nothing
# about any single record would look wrong.
# T-0424. The 1 January 1834 return was read at the page image, and the roster of all 170
# printed lines is what the crops' 78 names are now measured against. Two things can rot
# here and neither is visible in a record: the tie between a crop fragment and its printed
# line is by ORDER, so a line inserted into or dropped from the roster silently re-points
# every entity below it at its neighbour; and the twelve readings the image OVERTURNED are
# the ones a later concordance pass would helpfully "repair" back to the impression they
# came from. --check holds the order, the count and the overturns; the gate is what makes
# re-reading the image unnecessary rather than optional.
step "the 1834 letter list's crop entities still point at the printed lines the image read" \
  python3 tools/read_letter_list_1834_image.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_letter_list_1834_image.py --self-test

# T-1138. And the three lines of the 1 APRIL 1834 return that two transcriptions of one
# return read differently, settled at three impressions of the page. What rots here is
# specific and would be invisible: `normalized` is what the town mints from, so a later
# concordance pass that "repairs" one of these three back to the impression it came from
# silently resurrects a card the image withdrew — a Raymore, or a Square with an e the
# type never set. --check holds the reading onto the three entities, refuses to let the
# other seventy-nine of the claim borrow their `scan_verified`, and asserts the withdrawal
# on disk: the two cards the image overturned are gone and the two it sets are committed.
step "the 1 April 1834 return's three contested lines still carry the reading the page made" \
  python3 tools/read_letter_list_1834_04_01_image.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_letter_list_1834_04_01_image.py --self-test

step "the letter-list cohort is what the owner's ruling permits" \
  python3 tools/mint_letter_list_residents.py --gate

selftest "…and that gate's own assertions still fire when broken" \
  python3 tools/mint_letter_list_residents.py --self-test

# T-0660. The pass reads a printed name one way now and read it another way before
# T-0638, and the difference collides nine committed records onto a family name some
# other record already holds. Retiring them is the owner's ruling and has not been made,
# so what is gated here is the MEASUREMENT: the derived list of collisions, what each
# would strand, and how far the committed cohort has drifted from what its own tool
# derives. The report is generated, never hand-written, and --check re-derives it — the
# failure mode it closes is a decision paper that quietly stops describing the tree it
# was measured on while the ruling it is waiting for has not happened yet.
step "the letter-list collision report still describes the tree" \
  python3 tools/report_letter_list_collisions.py --check

selftest "…and its two readings of a printed name are still two" \
  python3 tools/report_letter_list_collisions.py --self-test

# T-0691. The ruling was made on 2026-09-18 — option (c), refusals 7 and 8 are MINT-TIME
# rules and un-mint nobody — and its whole content is that the collision is SAID rather
# than acted on. So the thing to gate is no longer the measurement but the saying: every
# standing card a mint-time refusal lands on carries the block, and a card that stops
# saying its collision is red. T-0660 shipped eight of the seventy-five and left the rest
# to the cohort's next full re-derive; that re-derive is T-1222's and its byte-identity
# contract is the wrong one for this pass (see the note above the mint), so waiting for it
# meant sixty-seven readers meeting a card whose awkwardness was invisible. The block is
# composed by `mint_letter_list_residents.record()` and written by --write-records, which
# touches nothing else on the card; --check-records re-derives and compares.
step "every card a mint-time refusal lands on still says its collision" \
  python3 tools/report_letter_list_collisions.py --check-records

# T-1290. The 1840 census is CLOSED for the 1835 reconstruction and what closed it is a
# residue table: eight leaf-by-leaf tickets folded into one statement of what did not
# settle, on which leaf, against which competing reading, and why. A stated gap is a
# finished answer — but only while it still describes the tree. Every figure in that
# table is resolved out of the committed page files at render time, so a leaf re-read
# afterwards either moves the report or turns this red. The rot it closes is the one
# T-0926 already suffered: an argument resting on 15 of 29 figures reading `inferred`,
# on a tree that carries 17.
step "the 1840 residue table still describes the leaves it closed" \
  python3 tools/report_census_1840_residue.py --check

selftest "…and its figures still come off the page files, not out of the prose" \
  python3 tools/report_census_1840_residue.py --self-test

# T-1008. And the ledger that puts T-0424's 170 printed lines beside T-0310's cohort,
# line by line. It is DERIVED — from the roster, from the extractions of the return's
# impressions, and from `mint_letter_list_residents.mint()` itself — so it has three
# masters and any of them can move under it: a name added to a crop, a household the
# mint newly refuses on a surname some other pass just took, a line re-read at the
# scan. Each of those changes what a printed line reaches while leaving the ledger's
# own text untouched and plausible, which is exactly the rot --check exists for. The
# figure it defends is the one the cohort's floor is stated in: 54 of the 170 lines
# reach nothing at all.
step "the 1834 letter list's 170 lines still reach what the concordance says they reach" \
  python3 tools/concord_letter_list_1834_01_01.py --check

# T-1011. And the lift that closed the 54 the ledger above found reaching nothing. The
# claim it writes is DERIVED — the set of lines is every one the other five claims leave
# untied, computed through the concordance's own tie rules — so the failure mode is a
# line carried twice: a later pass re-reads one of the crops, that reading takes a line
# this claim also lifts, and the town holds the same addressee under two names with
# nothing looking wrong in either record. --check re-derives the set against the
# committed claim and fails on drift in EITHER direction.
step "the lines the 1834 crops lost are still exactly the ones the roster lift carries" \
  python3 tools/lift_letter_list_1834_unread.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/lift_letter_list_1834_unread.py --self-test

selftest "…and its tie rules still refuse the ambiguities they are meant to" \
  python3 tools/concord_letter_list_1834_01_01.py --self-test

# T-1141. And the SAME ledger for the 1 April 1834 return, whose 193 printed lines were
# counted off the 8 April impression after T-1138's three-line read found five things
# wrong in the twenty lines it happened to look at. It has the same three masters as the
# January one and one more that is specific to it: the tie is an ORDER-PRESERVING
# alignment of each claim onto its sub-column, so a name added to, removed from or
# re-read in any of the six claims re-shuffles which printed line every later entity of
# that claim lands on, silently and plausibly. The two figures this defends are the ones
# the ticket exists for — thirty lines dropped by the transcription the cohort was minted
# from, and two of them dropped by every claim the corpus holds — plus the return's own
# length, which is what the printed total at the foot of the column agrees with.
step "the 1 April 1834 return's 193 lines still reach what the concordance says they reach" \
  python3 tools/concord_letter_list_1834_04_01.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/concord_letter_list_1834_04_01.py --self-test

# And the fourth pass, BESIDE the letter-list one rather than above it (T-0514). The
# owner ratified a grading ladder for resident evidence on 2026-09-03 and T-0513 spent it
# into a proposal; nothing in that proposal had ever been written onto a card, and only 37
# of the 85 men on the 1835 poll list had even a surname in the residents layer. This pass
# writes the people the ladder reaches out of the civic lists, the parish register, the
# contemporary papers, the printed directories and the 1840 census — everything except the
# post office's letter lists, which the pass above owns and whose pool refusal 5 keeps this
# one out of. Gated three ways because the failure modes are all silent: a derivation that
# stopped re-deriving would let a hand-edit stand as a reading, a refusal that stopped
# firing would mint a Potawatomi enrollee of 1832 as an 1835 householder with an invented
# surname order, and a gate that stopped looking would let one of these 532 quietly gain a
# roof, a trade or a family that no source gives it. `--report` prints all 6,148 refusals
# with their reasons; docs/LIBERTIES.md L218 carries the scale.
step "the civic, church, press and book residents re-derive from the ladder" \
  python3 tools/mint_civic_residents.py --check

# T-0515, the second mode of the same pass. `--build` above mints the identities
# the town does NOT hold; this applies the ladder to the 162 it proposes for people
# already on a card, and its whole value is that the decision is DERIVED — the
# regrade, the eight it refuses on the forename the volume prints, and the forty-five
# downgrades it declines because the card rests on Andreas or on an adjudicated
# research outcome the ladder never read. A hand-edit to any one of those grades
# would otherwise stand as a reading.
step "the regraded residents re-derive from the ladder too" \
  python3 tools/mint_civic_residents.py --regrade --check

step "…and none of them claims more than a person and a reading" \
  python3 tools/mint_civic_residents.py --gate

selftest "…and that pass's own refusals still fire when broken" \
  python3 tools/mint_civic_residents.py --self-test

# T-2189, the class gate. A burial or a death notice is a departure, not a sighting, and
# the one departure no later source undoes — so no card anywhere in the residents layer
# that cites its OWN burial or death notice dated before the scene date may read other
# than `absent`. Five such cards stood present until T-1335's family pass noticed them;
# this reads every card, whichever stage wrote it, rather than trusting each stage to.
step "no card stands in the town after its own burial or death notice" \
  python3 tools/death_readings.py --check

selftest "…and that gate reads a death as the head's own, and a merge ruling's as not" \
  python3 tools/death_readings.py --self-test

# T-1117. The 1833 tax list is a PROPERTY ROLL: the town assessed ground, so its 115
# names are owners and estates rather than people at the place, and it draws no line
# between a resident payer and a non-resident one — the published transcription has no
# column that could. Thirteen households rested their whole claim of presence on 1 July
# 1835 on that list's at-or-before leg, and the refutation is the list's own entry 110.
# The refusal lives in the pass above; this holds the two readings it stands on, so a
# transcription that moves reopens the ruling instead of leaving it citing a page that
# no longer says it. docs/RESEARCH/tax_list_1833_not_a_residence_check.md is the reading.
step "the 1833 tax roll still admits the man who proves it is not a residence check" \
  python3 tools/assert_tax_roll_ruling.py

# T-0720, the third spend of the same proposal. The two modes above own the 531 cards
# that carry a `ladder_rule`; nothing owned the other 873, and T-0692's --coverage
# measured 864 of them carrying a rung the ladder HAD ruled and no pass had ever
# written down. This pass writes it — one scalar, only where the ladder AGREES with the
# grade the card already carries, never a downgrade — and puts every disagreement on the
# owner's conflict list instead. Gated because the whole value of a rung on a card is
# that it is DERIVED: a hand-written one would be a grade's reason invented rather than
# ruled, and `--check` is what says so.
step "the ladder's ruled rungs re-derive on the cards no mint owns" \
  python3 tools/spend_ladder_rungs.py --check

step "…and none of them moves a grade to close the gap" \
  python3 tools/spend_ladder_rungs.py --gate

selftest "…and that pass's own refusals still fire when broken" \
  python3 tools/spend_ladder_rungs.py --self-test

# T-0839. THE MINTS' TEST FOR "the town already carries this person" IS THE NAME AS THE
# SOURCE PRINTED IT, so a man his sources spell six ways was minted six times: Gurdon
# Saltonstall Hubbard stood on six cards and Lieut. James Allen on four, and only the one
# card the ladder never reached knew Allen was an army officer. The merges landed on
# 2026-09-05 under written rulings. This gate is the half that stops it recurring — it
# re-derives the candidate clusters from the committed cards and FAILS while any card in
# one carries no written ruling, so a pass that re-splits an identity says so here rather
# than in the town's population count. It also holds the promise the merge made: every
# folded record still in the tree, every folded person_id still resolving, and every
# source a folded card brought still cited by the survivor.
step "one person, one card — every duplicate cluster carries a written ruling" \
  python3 tools/consolidate_town_cards.py --check

selftest "…and that pass's own assertions still fire when broken" \
  python3 tools/consolidate_town_cards.py --self-test

# T-1002. The candidate test above folds the surname AND the forename exactly, and three
# duplicate pairs one letter apart were therefore never proposed to it — not refused, not
# deferred, never seen. The measurement is the only thing that says how large that blind
# spot is, and its answer (71 pairs one letter of slack would add, against the 21 the exact
# test proposes) is the reason the remaining ones are ruled on pages and not on a distance.
# The counts move whenever the residents layer grows, so they are not gated for equality;
# what is gated is that the test still runs at all and still sees its own three pairs. A
# measurement that quietly stopped firing would report "the class is only the three".
selftest "the one-letter candidate test still measures the blind spot it was written for" \
  python3 tools/measure_card_fuzzy_candidates.py --self-test

# T-1291, which folded T-1027's 68-row epic and four satellites into one ticket on the
# owner's instruction that the research spend is a CHECK before reconstruction, not a
# programme. The measurement above says how many pairs the one-letter slack proposes; this
# gate says every one of them has been ANSWERED, and it is stricter than the pool it
# replaced: T-1027 counted a pair as ruled when EITHER card stood in some ruled cluster and
# admitted in its own table that "it does not mean the PAIR is ruled". A ruling weighing
# `wright_j` against two Wrights says nothing about `wight_j_f`. So this asks for a ruling
# that names BOTH cards, which is the only thing that answers the question the pair asks —
# and it fires the moment the resident layer grows a new one-letter neighbour, which is how
# the pool silted up to 68 rows the first time.
step "every one-letter card pair carries a ruling naming both its cards" \
  python3 tools/rule_fuzzy_card_pairs.py --check

selftest "…and pair-level coverage still refuses a ruling that names only one card" \
  python3 tools/rule_fuzzy_card_pairs.py --self-test

step "the three levels mean what they say" \
  python3 tools/audit_confidence.py --strict

step "data JSON parses" check_json

# Almost every Playwright tool here is a MEASURING instrument, and the rule is
# that a change is measured before it is claimed. Twelve of the sixteen could
# not be pointed at a browser, so on a runner without Playwright's own build
# they died before their first frame — which turns "measured" into "asserted"
# without anyone deciding to (T-0153).
step "every browser-launching tool honours PW_EXECUTABLE" \
  node tools/check_tool_browser.mjs

# The road-legibility gate fires once per STATION while the measurement is per
# BAND, so a band could collapse 55 points inside a passing station and the
# suite would print the same totals before and after. The movement report is
# what makes that visible; this is the report's own self-test, which replays
# R-W1's merge and requires it to name south_water 250-600 m unprompted (T-0016).
selftest "the road-band movement report names a band that moved" \
  node tools/road_band_movement.mjs --self-test

# T-0100. The street layer graded a ribbon by its surface and its wear and never
# by `geometry_confidence`, so an INVENTED ROUTE under an attested surface would
# have drawn at full confidence. It is degenerate in today's data — every street
# is pinned at `reconstructed` wear already — which is exactly why it needed a
# test rather than an eyeball: nothing on screen can show it either way. The
# test slices the expression out of streets.js instead of copying it, so the
# shipped grade and the tested grade cannot drift apart, and it carries a
# tripwire that fires the day the data makes the fix matter.
step "a street's invented line reaches the picture" \
  node tools/test_street_confidence.mjs

# T-3233. The owner, on four screenshots of the 1904 streets: "we dont want harsh linear
# transitions like that on the ground and grass". Each straight line had a cause at its
# source: the one-foot margin drawn as a strip of the parkway's turf, curb vertices on the
# curb line taking the roadway's level, a strip of avenue dropped beside a crossing (a hole
# down to the cut-away ground), a crossing's fade stopping square at its ends, and K14 yards
# laying a turf sheet over the app's own grass. This builds the shipped street grid headless
# and holds all five; its self-test takes each fix back out and must see each check fire.
step "the 1904 street ground draws no hard straight line: no turf margin, no dropped curb, no hole, faded seams, no yard turf (T-3233)" \
  node tools/test_street_ground_seams.mjs
selftest "the 1904 street-ground check fires on each of its five causes put back (T-3233)" \
  node tools/test_street_ground_seams.mjs --self-test

# T-3389. The owner, on Prairie at 18th and 20th: "pixely flashy transitions" where the asphalt
# meets the macadam. T-3088 had put every roadway and the seam overlay on one surface, ranked by
# polygon offset only; differently triangulated over the 5 mm field they differ by up to 1.7 mm,
# and fought in moving blocks. Lifting them apart broke the horses' 1 mm footing, so the roadways
# are ground decals now: no depth written, drawn in their stacking order, fades after. This holds
# that on the shipped grid and checks the order at every 0.1 m where two pavings overlap.
step "the 1904 roadways are ground decals drawn in their stacking order, fades over them (T-3389)" \
  node tools/test_street_paving_order.mjs
selftest "the 1904 paving-order check fires with the roadways' depthWrite or draw order taken out (T-3389)" \
  node tools/test_street_paving_order.mjs --self-test
step "Early cart grooves and wheel marks respect the trodden strips and leave other ground clear (T-4848)" \
  node tools/test_early_ground_wear.mjs
step "The 1871 Nicholson blocks carry worn grain and the newer Samuels blocks keep their edges (T-4849)" \
  node tools/test_street_wear_1871.mjs
step "Wheel wear follows the 1904 carriageways through the bend on Calumet without moving the roadway (T-4850)" \
  node tools/test_carriageway_wear_1904.mjs
step "The 1893 Midway shows scuffed stone and 1933 cement walks show one set of joints (T-4851)" \
  node tools/test_exposition_ground_wear.mjs

# T-4179. The critic, 2026-12-12: 1871's fronts "freshly painted with no soot", its paving "too clean".
step "1871's walls take coal soot by district and in the street's band, its streets mud and dung (T-4179)" \
  node tools/test_soot_mud_1871.mjs

# T-4180. The critic's mobile frames, 2026-12-13: State and Lake Streets "repeated identical facades
# with flat empty shop windows and almost no shop signage". Twins vary in paint and roofline on every
# tier, the phones hang boards near the stops, and a shop window shows goods by its trade.
step "1871 shop fronts vary beside their twins, and their windows show goods by trade (T-4180)" \
  node --test tools/test_shopfronts_1871.mjs

# T-4002. The owner, 2026-12-04, 1871 by the North Division's docks: "a big square flashing
# ground when you walk it flickers". The business blocks' yard ground (a no-depth decal, pulled
# hard toward the eye) lay 3 mm under the docks' working ground and was drawn after it, so it
# lost near the eye and won past ~20 m, and the line between them walked with the visitor. The
# yard now draws before the working ground; this holds the draw order and its wiring.
step "the 1871 yard ground draws under the working ground, by draw order (T-4002)" \
  node tools/test_ground_decal_order_1871.mjs
selftest "the 1871 ground-order check fires with the yard back after the ground (T-4002)" \
  node tools/test_ground_decal_order_1871.mjs --self-test

# T-4155. The owner, 2026-12-11, flying over 1871's Illinois Central yard: "some pixley
# flickering on the rail area on the left and a square area on the right ... when you walk or
# fly". Drawn ground pieces (the yard ways' cinders over the breakwater fill, the ball ground's
# approach road over the depot grounds, 145 such pairs citywide) were laid one over another at
# one height in one draw, so depth rounding chose the colour pixel by pixel as the eye moved.
# groundSoup now cuts each lower piece round the solid pieces laid over it; this builds the
# 1871 and 1904 grounds and holds them to no ground laid twice and none lost.
step "no 1871 or 1904 ground is laid twice over itself, and none is lost in the cutting (T-4155)" \
  node tools/test_ground_overlaps.mjs
selftest "the doubled-ground check fires on an uncut overlap and a lost piece (T-4155)" \
  node tools/test_ground_overlaps.mjs --self-test

# The owner, 2026-12-25, over the depot's cinder lane beside the Adams House in 1871: "where the
# path meets the walkway is a crisp line and the area around the walkway is very crisp, i would
# expect that to be blurry not quite so sharp". Every lane, path and yard was a polygon cut out
# of its neighbour and ended on a ruled line. ground-edges-1871.js frays each one over the ground
# beside it and banks that ground's earth on the plank walks; this lays them from the real data.
step "no 1871 lane, path or yard ends on a ruled line, and earth lies at the plank walks" \
  node tools/test_ground_edges_1871.mjs
selftest "the worn-edge check fires on a bare edge and a walk with no earth" \
  node tools/test_ground_edges_1871.mjs --self-test
# T-4154. The owner, 2026-12-11, 1871 at the end of LaSalle Street on the north bank: "when
# walking under past this dock area i could see through it but over it it looks solid". The
# quays', bridges' and tenders' plank floors are one upward face each; city-context.js draws
# them from both sides. This holds that wiring and every walk deck's floor to it.
step "every 1871 dock and bridge deck is solid seen from below (T-4154)" \
  node tools/test_decks_solid_below.mjs
selftest "the deck-underside check fires with the plank floors one-sided again (T-4154)" \
  node tools/test_decks_solid_below.mjs --self-test

# The owner, 2026-12-06, on 1871's Metropolitan Hall from Couch Place: "this does not look right
# it is a big block prevent those kinds of things from happening". The landmarks were plain
# masses with no window or door; landmark-openings.js now lays each wall's openings at load (its
# authored facade, else the period's pattern for its kind). This holds every wall face of every
# scene's landmarks to openings, and Metropolitan Hall to its 1858 photograph's bays.
step "no landmark wall of any year stands bare: every face has its windows and doors" \
  node tools/test_landmark_bare_walls.mjs
selftest "the bare-wall check fires on a bare box, a foot-only box and a blank stretch" \
  node tools/test_landmark_bare_walls.mjs --self-test

# T-4018. A dressed landmark draws its own meshes (landmark-dress.js); on dev e485fe1656 the 1871
# Union Depot's yard telegraph pole and insulators had no _confidence channel at any tier and the
# insulators' material was never patched, so the evidence view could neither show nor hide them.
# This builds every dressed landmark at full, balanced and light with the real confidence view and
# holds every mesh to a channel at its declared grade, a patched material and the shared hide.
step "every dressed landmark mesh carries its confidence grade at every tier (T-4018)" \
  node tools/test_landmark_dress_confidence.mjs
selftest "the dress-confidence check fires on the e485fe1656 pole and insulators and a wrong grade (T-4018)" \
  node tools/test_landmark_dress_confidence.mjs --self-test

# The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
# improve the fidelity of it" (the 1871 smooth sweep, second round). Four round things of the
# generic 1871 town, each fixed in the renderer with no baked file changed: the swing bridges'
# stone pivot piers (sixteen flat walls in the city's file; turned to forty and shaded round at
# load, bridge-piers-1871.js), the landmarks' cylinders (stacks, tanks, gas holders: sides by
# radius and walls lit as curves, landmarks.js) and their openings' arch heads (the outward face
# alone, on nine chords for the two faces' five, landmark-openings.js), the lake front's piles (a
# finer pile in the cells nearest the eye, railway-decks.js) and the fronts' arch hoods and rolled
# awnings (lit as curves at no triangle more, city-fronts.js). Light (phones) draws no triangle
# more in any of them.
# The third round (2026-12-24): what bends in plan. Rails, park drives, walks and pond banks were
# drawn as the straight lines between their recorded points; curve-line-1871.js draws the bends
# through them, and a railway's straight runs in longer pieces, so the rails cost a third as much.
step "1871's rails, park drives and pond banks bend without elbows, keep every recorded point, and cost fewer pieces than before" \
  node tools/test_curve_lines_1871.mjs
selftest "the curve check fires on the lines as recorded, on unmitred rails and on a park left in slabs" \
  node tools/test_curve_lines_1871.mjs --self-test
step "1871's 22 pivot piers are turned round at load: whole drums only, rest piers untouched, Light's triangles unmoved" \
  node tools/test_bridge_piers_1871.mjs
selftest "the pivot-pier check fires on drums left as baked, a drum missed and walls not lit round" \
  node tools/test_bridge_piers_1871.mjs --self-test
# Round 3 (2026-12-24): the same bridges' bowed chords, iron rods and lamp posts, taken out of the
# city's file at load and drawn as curves, finer by the eye (bridge-curves-1871.js). The tunnels'
# vaults, bore, shafts and stairs are held by test_tunnels_1871.mjs (T-3887's step).
step "1871's swing bridges' arches, rods and lamp posts are curves: whole members only, no triangle more far off, finer only on the bridges by the eye" \
  node tools/test_bridge_curves_1871.mjs
selftest "the bridge-curve check fires on a finer far level, a wrong light and bridges sent out of view" \
  node tools/test_bridge_curves_1871.mjs --self-test
step "1871's landmark cylinders follow radius and are lit round, its arch heads are one fine outward face; Light and 1904 draw no triangle more" \
  node tools/test_landmark_round_walls.mjs
selftest "the round-wall check fires on a build with its turns wiped" \
  node tools/test_landmark_round_walls.mjs --self-test
# Third round (2026-12-24): the docks' goods, drays, posts and piles have a near level of their own
# (river-front-1871.js nearLevel), paid for by plainer merged cells.
step "1871's quays draw round casks, sacks, bales and wheels only near the eye, under a cap, folded out of their cells and left to the fire; Light unmoved" \
  node tools/test_quay_near_level_1871.mjs
selftest "the quays' near-level check fires on a burst cap, a cell left unfolded and a fire not seen" \
  node tools/test_quay_near_level_1871.mjs --self-test
# Third round (2026-12-24): the port's hulls curve at bow and stern, close on the stem, and cost less.
step "1871's hulls curve at bow and stern and close there, nothing stands out through a bow, no template costs more" \
  node tools/test_fleet_rounds_1871.mjs
selftest "the hull check fires on even stations, an open stern, a windlass through the bow and a dearer template" \
  node tools/test_fleet_rounds_1871.mjs --self-test
# Round 3 (2026-12-24), the back lots and the docks' heaps: casks belly, buggy tops and coach bodies
# curve, a near-only level for the rest, and no tier pays for it past that level.
step "1871's back-lot casks, wheels and carriages are round near the eye, never close on Light, and cost no more past it" \
  node tools/test_lots_round_1871.mjs
step "1871's dock coal is turned fine only near the eye, and a stand draws only its view's tiles of the heaps" \
  node tools/test_dock_heaps_round_1871.mjs
# Round 3 (2026-12-24): what is soft or hollow indoors (bedding, coats, curtains, stuffed seats,
# plaster coves) shades as a curve, and Crosby's 350 chairs and 147 settees cost no more.
step "1871's indoor cloth, stuffing and plaster coves shade as curves, at the triangles they had" \
  node tools/test_interiors_soft_1871.mjs
selftest "the soft-shading check fires on faces each lit by its own normal" \
  node tools/test_interiors_soft_1871.mjs --self-test
step "the baked 1871 landmarks: portal arches fine on both twins, the depot's shed roof one curve, dark panels plain, the Court House dome and the graves' mounds round" \
  python3 tools/test_landmark_rounds_1871.py
selftest "the baked rounds' check fires on old heads, slab ends in the roof, outlined panels and hipped mounds" \
  python3 tools/test_landmark_rounds_1871.py --self-test
# Round 3 (2026-12-24): what no eye can see is not drawn (the backs of the openings' flat pieces,
# faces inside another solid), a far cell leaves off what is under a third of a pixel, and that pays
# for the water tanks' conical roofs and round spouts and the coal yards' mounded heaps.
step "1871's landmarks leave off only faces proved hidden; tank roofs are cones, coal heaps mounds; fewer triangles at every tier, 1904 as it was" \
  node tools/test_landmark_hidden_faces_1871.mjs
selftest "the hidden-face proof fires on walls moved from behind their windows and solids taken away" \
  node tools/test_landmark_hidden_faces_1871.mjs --self-test
step "the lake front's piles wear the finer pile only in the two nearest cells within reach, never on Light" \
  node tools/test_pile_close_level_1871.mjs
selftest "the pile close level's cap binds and a cell left fine is put back on Light" \
  node tools/test_pile_close_level_1871.mjs --self-test
step "the 1871 lake front's crib tops face the sky and wear the depot yard's own fill, one ground with it" \
  node tools/test_crib_earth_1871.mjs
selftest "the crib-top check fires on tops wound away from the eye and on tops left in the repeated photograph" \
  node tools/test_crib_earth_1871.mjs --self-test
step "Lakefront timbers keep their section and seat on their supports in 1871 and 1904 (T-4916)" node tools/test_lake_timber.mjs
step "the 1871 fronts' arch hoods and rolled awnings are lit as curves" \
  node tools/test_fronts_round_shading_1871.mjs
selftest "the fronts' round-shading check fires on flat-lit hoods and rolls" \
  node tools/test_fronts_round_shading_1871.mjs --self-test
# Round 3 (2026-12-24), the bodies of the rolling stock and road vehicles: the cars' roofs, hoods and
# tanks drawn as curves at no triangle more on any tier, a finer shape only beside the eye.
step "1871's cars, horse cars and buggies have round roofs, hoods and tanks and cost no more; the near shapes only beside the eye, never on Light" \
  node tools/test_bodies_round_1871.mjs
selftest "the round-bodies check fires on the flat roofs as they were" \
  node tools/test_bodies_round_1871.mjs --self-test
# The third round of the same sweep: the generic fronts' curves (window and arcade arches, cornice
# brackets, awning scallops and rolls) at three levels over the same corners, changed by the draw
# range alone (city-fronts.js FRONT_LEVELS), measured on the real downtown at seven corners.
step "the 1871 fronts' curves are finer near the eye, and every tier's fronts draw fewer triangles than before the sweep" \
  node tools/test_front_levels_1871.mjs
selftest "the front-level check fires on fronts all left near and on an uncapped near level" \
  node tools/test_front_levels_1871.mjs --self-test

step "Packing case boards keep the markings and cleats (T-4789)" \
  node tools/test_early_freight.mjs

step "The 1812 factory cases clear the chimney foundation (T-4789)" \
  node tools/test_factory_freight_clearance.mjs

step "Dock timber courses follow the stock on every pile (T-4790)" \
  node tools/test_dock_timber_1871.mjs

step "Front and rear carriage wheels use the right rim size (T-4791)" \
  node tools/test_carriage_detail.mjs

step "Passenger lamps fit their frames at both fairs (T-4792)" \
  node tools/test_fair_transit_detail.mjs

# T-3231. A corner ramp's head corners lie exactly on its edge; where the parity test
# put one outside the ramp and outside the face's bands it took the roadway's level
# and the slab dropped off the curb. The test slices the shipped helpers out of
# street-grid.js; the self-test proves the bare parity test would miss corners.
step "every 1904 corner ramp's head meets its curb's top (T-3231)" \
  node tools/test_ramp_heads.mjs
selftest "the ramp-head gate sees the bare parity test miss ramp corners (T-3231)" \
  node tools/test_ramp_heads.mjs --self-test

# K49(d) warned for a week that a spatial filter running after the stratified
# deal selects a BIASED set of ranks, and told every later parcel not to use
# `stratum` in a filtered layer on the strength of it. T-0018 refuted that: the
# position-to-rank map is re-keyed per block, so a rule that reads only position
# cannot lean. This runs the refutation's own control pair every time — a filter
# written to read the rank must be caught, a rank-blind one at the same rate must
# not — so the day someone makes the deal rank-correlated, the claim stops being
# refuted here rather than in a census six weeks later. It reads the deal out of
# flora.js rather than keeping a copy, so it fails by name if that file moves.
selftest "a spatial filter still cannot bias the sward's rank deal" \
  node tools/measure_rank_bias.mjs --self-test

# The smoke's parts get re-cut whenever the town outgrows the ten-minute foreground
# ceiling — four of them in 2026 alone — and docs/SMOKE-BUDGET.md's map of "which
# parts cover which change" is the kind of table that goes quietly wrong the first
# time a renderer module is renamed under it. So the map is not prose: it is a
# structure in tools/smoke_budget.mjs, and this holds it against the tree. It fails
# if a mapped path no longer exists, if a part of the body is covered by no row, if
# `PARTS` in smoke_renderer.mjs has moved out from under it, or if an unmapped path
# ever stops meaning THE WHOLE GATE — which is the property that makes the recipe
# safe to follow (T-0235).
selftest "the smoke's change-to-parts map still matches the tree" \
  node tools/smoke_budget.mjs --self-test

# T-2899. `waitForFunction(fn, arg, options)` takes its options THIRD; written second
# they become the page function's argument and the page default applies, silently. The
# smoke's boot wait read 30 s and waited 90 for that reason, and four other tools
# had the same slip five times. The test proves it sees the mistake before it reads the tree.
step "Every waitForFunction passes its options in the third slot, not as the page function's argument (T-2899)" \
  node tools/test_wait_for_function_args.mjs

# The 1833-1835 newspaper corpus is the PAPERS epic's foundation: eighty-six issues
# that the project could not cite until they had a register to resolve against. The
# register is only worth something if it is true, so this asserts the count rather
# than observing it (a silently dropped issue is otherwise invisible), requires dates
# to increase strictly per publication, and re-hashes every derived text file. The
# deposit itself is on `main` and not on `dev` (T-0275), which is why the check knows
# three deposit states and not two: present, absent, and PARTIAL — and partial is
# always red, because that is the state that means damage.
step "the newspaper corpus resolves, and nothing under data/research/ is published" \
  python3 tools/newspaper_corpus.py --check

# T-0492. The newspapers' pipeline is the one that works, and six more domains are about
# to be read in parallel by runs that cannot see each other — the civic lists, the 1830
# and 1840 census, a church register, books and directories. If each invents its own file
# shape, the consolidation re-reads ten dialects and the refusals nobody wrote down have
# to be made again. So the shape is fixed before the sweep starts: a CLOSED kind
# vocabulary, a required reading grade, a coverage declaration where a declared item
# nothing reaches is a hole, an identity crosswalk that declares its refusals as carefully
# as its merges, and — for the two domains whose text this repo commits — the same
# verbatim gate the papers carry, which rebuilds every quote out of the committed lines
# and refuses one that differs by a character. The scaffold is EMPTY on purpose.
step "the research domains hold one shape" \
  python3 tools/research_domains.py --check

# T-0493, T-1029. THE FOUR VOTER LISTS, re-derived — 345 printed rows out of one
# committed text, and the crosswalk that proposes which of them meet the people of
# 1835. The tool had a `--check` from the day it was written and nothing ran it, so
# the two files it owns outright drifted as the residents layer grew underneath them:
# 849 cards were on the tree when voter_crosswalk.json was last built and 1,308 are
# now, which is 201 entries that had reached nobody and do reach somebody, reported
# by a committed file as unmatched. The third file is the domain's identity
# crosswalk, whose T-0493 pass DECLARED 82 refusals while the rules derived 26 — the
# shape of drift that is worst here, because a refusal is a judgement and a stale one
# reads as a judgement somebody made.
step "the four voter lists, their crosswalk and their refusals re-derive" \
  python3 tools/read_voter_lists.py --check

# T-0856. THE 1830 SCHEDULE, for the same reason and with a second fault underneath.
# `read_census_1830.py` had a `--check` from the day it was written and check.sh never
# called it, so the 200-head reading's crosswalk drifted off the town tree exactly as
# the voter lists above had: T-0839 and its siblings FOLDED `hh_clybourn_archibald`
# onto `hh_clybourne_archibald`, retired `hh_mann_john`, `hh_reed_george`,
# `hh_smith_d_a` and `hh_smith_james`, and raised `hh_harkness_j_p` — and the committed
# crosswalk went on printing sixteen matches and sixty-two refusals against cards that
# no longer exist. It re-derives at fourteen and sixty-three, with Clybourn demoted from
# a merge to a spelling CANDIDATE, which is the conservative direction and the whole
# argument for gating it: nobody chose those numbers, and nobody saw them move.
#
# The drift was invisible from below AND from above. `research_domains.py --check` is
# green because it does not re-derive this file, and `consolidate_resident_evidence.py
# --check` — which copies these refusal strings verbatim into identity_master.json —
# was consistent with the stale copy and went red only once the crosswalk beneath it
# was rebuilt. Both are re-derived elsewhere in this gate; neither could reach this.
step "the 1830 schedule's reading and its crosswalk re-derive off today's town tree" \
  python3 tools/read_census_1830.py --check

# And the fault underneath: `--check` used to re-derive IN PLACE — snapshot, `build()`
# over the committed files, diff. That reads as a check and behaves as a REPAIR, so the
# first run printed FAIL and mended the file, the second printed pass, and the drift was
# gone before anyone could look at it. As a gate it would have been worse than none:
# green on the second commit of every day, and every step below it reading a working
# tree this one had dirtied. It builds into a scratch tree now, and this holds it there.
selftest "…and that check stays non-destructive, and still fires on a real drift" \
  python3 tools/read_census_1830.py --self-test

# T-0856 ask 2, which was "say what ELSE under data/research/ derives from the household
# tree and is likewise unchecked — this cannot be the only one." Answered in a PR body
# that is true for a day: the tree is folded and renamed most weeks and a new domain
# reader lands most weeks, so the only answer that stays true is the enumeration. This
# walks every generated file under data/research/, keeps the ones whose generator reads
# data/residents/households/, and requires each to be re-derived by a step above. The
# answer on the day it was written was "read_census_1830.py, and nothing else" — 25
# generators, 39 files, one hole — and this goes red on the next one rather than waiting
# for the next T-0757 to trip over it.
step "every household-derived file under data/research/ is re-derived by this gate" \
  python3 tools/check_household_derivations.py --check

selftest "…and that enumeration's own assertions still fire when broken" \
  python3 tools/check_household_derivations.py --self-test

# T-1135. The Pruyne/Pryne ruling is a COUNT over that 1833 tax roll and not a reading of
# a page, and every figure it turns on can move underneath it: the roll is re-derived by
# the step above, the ground it stands on is re-derived by the corporation-limits tool,
# and the corpus it searches grows every week. Gated for the same reason T-1017's three
# figures are — a ruling that stands on a measurement should go RED OUT LOUD when the
# measurement moves, rather than quietly keeping a verdict the arithmetic no longer gives.
step "the 1833 tax roll still leaves Peter Pruyne one entry, and it is Pryne" \
  python3 tools/exhaust_tax_1833.py --check --quiet

selftest "…and each of that count's own assertions still fires when broken" \
  python3 tools/exhaust_tax_1833.py --self-test

# T-0566, T-0569. Norris's 1844 directory arrived as three generated files that no
# gate re-derived: the 2,073 entries, the crosswalk that proposes which of them meet
# the people of 1835, and the layer the panel renders those meetings from. A hand-edit
# to any of them — a match nudged out of "ambiguous", a refusal quietly dropped, a
# trade written into a card — would have shipped unopposed. All three rebuild and diff.
# T-0670, T-0696. THE TWO RULE MODULES the directory crosswalks import rather than
# restate: the forename agreement that refuses `Abbott, Thomas L.` onto Titus H. Abbott,
# and the tie discriminator that may NARROW a contested or ambiguous tie on a trade and
# may never make it a match. Both carry their own self-test and NEITHER was gated, so a
# loosened rule — one more contraction, a premises allowed to break a tie after all —
# would have re-derived both crosswalks quietly and passed every check below. The
# crosswalks are re-derived here; the rules they are re-derived BY were not.
selftest "the directory forename rule's own assertions still fire when broken" \
  python3 tools/name_agreement.py --self-test

# T-0987 stretch 9. And the OTHER rule module the same paragraph describes, which was
# left ungated and went red: stretch 8 put `doctor` into the title vocabulary and two of
# printed_twice's cases had been asserting the defect that vocabulary removed. Nothing
# noticed for a day. A rule that decides which printings are one man belongs in the gate
# beside the rule that decides which printing is which person.
selftest "the printed-twice fold's own assertions still fire when broken" \
  python3 tools/printed_twice.py --self-test

selftest "…and the tie discriminator's do too" \
  python3 tools/tiebreak.py --self-test

# T-0987 stretch 14. THE FOURTH RULE MODULE, and the one that reads the part of the
# name the other three stop before: the crosswalks key on surname plus FIRST INITIAL,
# so everything the compositor set after that letter was committed and never weighed.
# It is gated here for the same reason its three siblings are — the whole of its
# authority is the ranking (a spelling outranks an initial, or `Heacock, jr., R. E.`
# takes his father's entry), the word-count test (fire on what a reading says, never on
# what it omits), and three refusals that each cost more than they gave: a wife is not
# her husband, a son is not his father, and a page setting fewer words than a reading
# separates no two readings. Loosen any one of them and all four crosswalks re-derive
# quietly, with a match on the face of them and a wrong man underneath.
selftest "the whole-printed-name rule's own assertions still fire when broken" \
  python3 tools/named_by_the_page.py --self-test

# T-0987 stretch 15. THE FOURTH RULE MODULE, and the only one whose whole output is a
# REFUSAL — it promotes nothing, so what this gate protects is the discipline rather
# than a match. Two things would rot quietly without it: the five-letter floor, which
# is `name_agreement.agrees`'s own number and is what keeps `Cook`/`Cool` and `Hall`/
# `Ball` from becoming spelling variants of each other; and the thirteen second-hand
# lines, quoted verbatim off the printed volume's OCR with its damage left in, which
# are the whole evidence that the sixteen one-letter candidates are the volume's own
# distinction and not this transcription's. A quote that stops being findable at its
# line means the second hand moved under the ruling, and the ruling has to be re-read.
selftest "…and the one-letter surname clause's, whose only outcome is a refusal" \
  python3 tools/surname_one_letter_away.py --self-test

# T-1038. THE THIRD RULE MODULE, and the one that answers a question the other two
# cannot ask: is the 1835 person a PERSON at all, or the one card the letter-list
# mint pass was allowed to seat over a surname the post office printed twice? An
# initial standing against a full forename is a match under T-0670 — deliberately —
# so a card reading `S. Sherwood` took `Sherwood, Smith J., watchmaker and jeweller,
# 144 Lake st` and the reading it was seated over, `Stephen Sherwood`, would have
# refused it. Loosening this module widens what five crosswalks may carry to a card
# the letter list gave a name and nothing else, so it is gated like its two siblings.
selftest "…and the letter-list bucket refusal's, which all five directory crosswalks import" \
  python3 tools/letter_list_bucket.py --self-test

# T-0867. And the one-line predicate BOTH of those rules stand on: "does the 1835
# layer already hold a trade for this person?" It was written four times, once per
# directory crosswalk, and two of the four wrote the truthiness test — which reads
# the layer's `none_recorded` sentinel as a trade, so the crosswalk asking whose
# trade a directory could supply answered nobody. Fergus 1843 reported
# `could_carry_occupation: 0` for two thousand entries on it. It is one module now
# and this is its alarm: widening the sentinel list widens what every directory is
# allowed to carry to a card.
selftest "…and the trade-sentinel predicate all four crosswalks import" \
  python3 tools/trade_recorded.py --self-test

step "Norris's 1844 directory entries re-derive from the committed page text" \
  python3 tools/read_norris_1844.py --check

# T-0695. The eleven forenames archive.org's OCR set in characters no compositor had are
# repaired in the READING against Kim Torp's independent transcription, and the quote
# keeps the damage. The table that does it is the thing that rots: an entry re-read, a
# leaf re-committed, and a row stops matching — or a new garble arrives with no row. The
# self-test fails on either, and on a repair that tidied a quote.
selftest "…and every garbled forename in them is repaired, cited, and none is left unnamed" \
  python3 tools/read_norris_1844.py --self-test

step "…and the 1835 crosswalk re-derives from those entries" \
  python3 tools/crosswalk_norris_1844.py --check

# T-0896. The advertising directory's READING, which its crosswalk above stands on and
# which nothing re-derived. 38 pages of display cards, sliced out of the committed page
# text at each card's own line range, so the failure this catches is a quote that has
# stopped coming from the page it cites — the one fault the crosswalk gate cannot see,
# because the crosswalk re-derives from the reading and would follow it wherever it went.
step "…and the advertising directory's cards re-derive from the committed page text" \
  python3 tools/read_norris_1844_advertiser.py --check

# T-0896. AND THE SECOND READING OF THE SAME VOLUME. T-0566 read the Internet Archive
# scan; Kim Torp read the printed book independently onto genealogytrails.com. The
# committed file is the MATCH between the two hands, and it is the only thing in this
# project that says where our reading of Norris disagrees with somebody else's. It ran
# once, in 2026-09-03, and was never asked again: a re-read entry on either side, or a
# blocking rule changed under the matcher, moves the disagreements and nothing noticed.
step "…and our reading of Norris still disagrees with Torp's in exactly the places recorded" \
  python3 tools/compare_norris_1844_readings.py --check

# T-0867. The ADVERTISING directory's crosswalk beside it, which was the only one of
# the four with a committed output and no gate — so it sat at the residents layer of
# 4 September while the layer moved under it, and a regeneration on this ticket moved
# eleven refusals, five ambiguities and a match that nothing had asked for. Gated now
# for the same reason as its three siblings: a proposal nobody re-derives is a
# proposal that stops describing the town it proposes about.
step "…and the advertising directory's crosswalk re-derives too" \
  python3 tools/crosswalk_norris_1844_advertiser.py --check

# T-0632. And the pass that spends ALL FOUR directory crosswalks — Fergus 1839, Fergus
# 1843, Norris 1844 and Norris's advertising cards — onto the town: the layer the panel
# renders, the ledger that records what each volume was allowed to carry to a card and
# what it was refused, and the `directories` block on the household records those
# rulings name. It replaces the 1844-only pass. Gated byte for byte in all three places,
# because the failure it guards is the one this whole ticket was filed for: a trade or a
# street from 1844 quietly becoming a fact of 1835.
step "…and all four directories' findings re-derive onto the cards they reach" \
  python3 tools/spend_directories.py --check

selftest "…and that pass's four carry rules hold over everything it derives" \
  python3 tools/spend_directories.py --self-test

# T-0633. And what is DONE with the 87 later addresses that pass leaves on the record:
# the fourth address grammar, docs/ADDRESS-BACK-PROJECTION.md, which reads a street
# printed four to nine years after the scene backwards and carries it as the business's
# street FACE. All 87 are adjudicated and the refusals are committed beside the
# placements, so the gate re-derives the whole ledger and every `back_projection` block
# byte for byte. The failure it guards is the same one, one step further on: a face read
# back out of an 1844 directory quietly becoming a position of 1835, or — worse, because
# nothing else would catch it — a refusal disappearing from the record and reading to the
# next run as an address nobody had looked at.
step "…and the later addresses re-derive through the back-projection clauses" \
  python3 tools/back_project_addresses.py --check

selftest "…and no back-projected face has grown a grade, a roof or an 1835 link" \
  python3 tools/back_project_addresses.py --self-test

# T-0669, the residence half of the same grammar: docs/RESIDENCE-BACK-PROJECTION.md, which
# reads a street the volume prints as a HOME — its own `res` or `bds`, or Norris's `house`,
# `h` and `r` — and carries it as the household's street FACE and never as a point. All 61
# residence addresses are adjudicated and the 47 refusals are committed beside the 14
# placements, for the same
# reason the business pass's are: a refusal that disappears from the record reads to the
# next run as an address nobody looked at. The self-test additionally holds the invariant
# the two policies share — no printed address is PLACED by both of them.
step "…and the later HOME addresses re-derive through the residence clauses" \
  python3 tools/back_project_residences.py --check

selftest "…and no back-projected home has grown a point, a roof or an 1835 link" \
  python3 tools/back_project_residences.py --self-test

# T-0846, THE ONCE-EACH RULE, shared. Every pass below finds its own work by a MARKER
# sentence and asks two questions about it — is it PRESENT on the cards a ruling names, and
# does any UNRULED card carry it. A card carrying it TWICE answers both correctly, which is
# how T-0677's measurement went green with all thirty-one land-sales cards doubled. That
# ticket closed the hole in one tool; T-0846 found six passes write a paragraph and three
# still had no such rule, and the three copies that existed had already drifted — two of them
# counted the marker and never looked for a superseded wording. One implementation now, and
# this step is what keeps it wired: it re-reads the tools, so a seventh pass that grows an
# add-only paragraph applier and no `doubles()` fails here on the commit that adds it.
selftest "…and every pass that writes a paragraph onto a card holds the once-each rule" \
  python3 tools/spend_write_once.py --self-test

step "…and no card in the town carries any pass's paragraph twice" \
  python3 tools/spend_write_once.py --sweep

# T-0634, consolidation pass 1. The other half of the same defect, and the older half: the
# four early Chicago lists — the 1833 trustees' poll, the 1833 tax list, the 1834 poll and
# the 1835 poll — had matched 99 entries to people this town holds, and not one of the 99
# had put a source on the record it named. This pass writes them. It is gated in the same
# two directions as the directories pass because the failures are the same two: a ruling
# that stops reaching its card, and a card that carries the paragraph for a ruling the
# crosswalk never made.
step "…and the 1833-1835 rolls' matched rulings are on the cards they name" \
  python3 tools/spend_civic_voter_lists.py --check

selftest "…and that pass writes two fields, moves no grade and repeats without drift" \
  python3 tools/spend_civic_voter_lists.py --self-test

# T-1326. THE PASS ABOVE PUT THOSE RULINGS ON A CARD AND NOTHING COULD COUNT THEM. It writes
# a paragraph into `persons[].note`, and `tools/research_spend_ledger.py` reads a unit as
# SPENT only where a structured node carrying `attested`/`inferred` and a source names it —
# a person node carries `grade`, not `confidence` — so all 292 matched roll entries went on
# reading `unresolved` while the evidence sat on the cards. This pass writes the same
# rulings as `persons[].dated_bounds[]`: one row per entry, `inferred` because every
# identity in that crosswalk is a name agreement, `covers_scene_date: false` because an
# earlier source never promotes, and `bound_kind: "property"` with `here_by: null` on a tax
# row, which is T-1117's standing ruling held in a field instead of in prose.
step "…and each of those rulings is a bound on the card, not only a paragraph" \
  python3 tools/spend_civic_roll_bounds.py --check

selftest "…and a roll bounds a presence, a tax roll bounds property, and neither reaches the scene" \
  python3 tools/spend_civic_roll_bounds.py --self-test

# T-1337. THE SAME HOP FOR TWO MORE CORPORA, AND THIS TIME NOT A LEGIBILITY PASS. T-1329
# held 238 units — the 1830 Peoria & Putnam schedule, St Mary's and St Cyr's registers, and
# the town's press — and only ten of them sat on a card in any form, so an identification
# had to already stand before a bound could be written. Two did: the resident crosswalk's
# 14 matched 1830 lines and the baptismal crosswalk's 13 merged register appearances. This
# pass writes those 27 as `persons[].appearance_bounds[]`; an 1830 row bounds presence in a
# DISTRICT and not at Chicago (`here_by: null` — the division never writes the word
# Chicago), and three register appearances are dated after 1 July 1835, so they date an
# appearance and bound nothing at the scene. The other 83 are refused by name in the ruling
# registers, and the 128 press units went to T-1338 with the id collision that blocks them.
step "…and the 1830 schedule and St Mary's register are bounds on the 21 cards they name" \
  python3 tools/spend_appearance_bounds.py --check

selftest "…and a district is not the town, a later appearance bounds nothing, and no kin tie is taken" \
  python3 tools/spend_appearance_bounds.py --self-test

# T-1343. AND THE THIRD CORPUS OF T-1329, WHICH WAITED ON A NAME RATHER THAN AN IDENTITY.
# The press units could not be spent while a newspaper claim's ledger id was its bare
# `c004` — 55 held issues each print one, so a bound naming it would have closed 937 other
# units of this corpus as `asserted`. T-1342 gave a claim a file-qualified key and this
# pass spends what that unblocked: 111 of the 147 units whose only content is a named
# person on a dated day, written as `persons[].dated_bounds[]` through the shared block,
# two owners for the two papers. The identification is the committed register's
# (`register_1835.json`, `action: enrich`) and is never re-made here; `here_by` is null on
# every row, because a name in the town's print is not a body in the town. The other 36 are
# refused by name in the ruling register, and the ledger's own `ruling_coverage_faults`
# fails a ruling on one of the 111 as work that reads done and is not.
step "…and the 111 identified press appearances are bounds on the 148 cards they name (T-1343)" \
  python3 tools/spend_press_bounds.py --check --quiet

selftest "…and a name in print is never a presence, and no card the register did not enrich is touched" \
  python3 tools/spend_press_bounds.py --self-test

# T-1332. THE SAME HOP, FOR THE LAND REGISTER, INTO THE SAME BLOCK. T-1296 ruled all 1,572
# land-sale purchaser units and could not close 313 of them: the tract was entered on or
# before 1 July 1835 and the T-0700 / T-0850 adjudication UPHELD the purchaser against a
# card this town holds. It handed them to this ticket and said of itself that a hand-off is
# not a spend. This pass is the spend, and it writes into `persons[].dated_bounds[]` rather
# than inventing a second shape for a dated appearance — so the block now has two owners and
# `tools/dated_bounds_block.py` is the rule that keeps them from wiping each other. It is
# gated in four directions: a bound that stops reaching its card, a card carrying a bound off
# a purchase the crosswalk never upheld, a drifted ledger, and — the one that is not about
# this pass at all — the ruling register STILL ruling the 313, which
# `research_spend_ledger.ruling_coverage_faults` fails as work that reads done and is not.
step "…and the 313 upheld land-sale purchases are bounds on the cards they name (T-1332)" \
  python3 tools/spend_land_sale_bounds.py --check

selftest "…and a purchase is a dated appearance, never a residence, and never a Chicago presence" \
  python3 tools/spend_land_sale_bounds.py --self-test

selftest "…and two owners of one block replace their own rows and nobody else's" \
  python3 tools/dated_bounds_block.py --self-test

# T-0635, consolidation pass 2. The same defect again, in the volume the window opened on:
# Fergus 1839's two LATER lists — the 1837 city-election poll and the 1839 city register —
# had matched 101 entries to people this town holds, and the second hop could not even see
# them, because both crosswalks group their rulings under the pool each was matched against
# rather than at the top of the file. This pass writes them, and it is gated in the same two
# directions as its predecessors: a ruling that stops reaching its card, and a card that
# carries the paragraph for a ruling the crosswalk never made.
step "…and Fergus 1839's later lists are on the 97 cards they name" \
  python3 tools/spend_fergus_1839_later_lists.py --check

selftest "…and that pass writes two fields, moves no grade and repeats without drift" \
  python3 tools/spend_fergus_1839_later_lists.py --self-test

# T-0636, consolidation pass 3. The Illinois State Archives' land tract sales matched 35
# purchasers to people this town holds a card for, and not one of those cards cited the
# register — the largest unwritten block the second hop could see. This pass writes them,
# and it is gated in the same two directions as its three predecessors: a ruling that stops
# reaching its card, and a card that carries the paragraph for a ruling the crosswalk never
# made. The paragraph says PURCHASE and never residence, because the register's own
# Residence column reads COOK, ILLINOIS or UNKNOWN on every one of these rows.
#
# T-0677 added a THIRD direction, because two was not enough to keep the cards right. This
# tool was rewritten between passes 2 and 3 and the earlier version is still pushed on a
# branch; running it against dev gives every one of the 31 cards a second paragraph about
# the same register, and this step was GREEN on exactly that tree. A card says the register
# once — once written twice, and once by a superseded pass left standing beside this one.
step "…and the land tract sales are on the 31 cards they name, once each" \
  python3 tools/spend_land_sales.py --check

selftest "…and that pass writes two fields, moves no grade and repeats without drift" \
  python3 tools/spend_land_sales.py --self-test

# T-0681. The third list in the same volume as the two above: the Fort Dearborn Addition lot
# sale of 10-24 June 1839, printed pages 47-49. T-0666 crosswalked its 100 bidders and 11 of
# them are people this town holds a card for; not one of those cards had been told what the
# sale says, and three cited nothing the ruling rests on at all — the ceiling T-0635 recorded
# as "T-0666's to pay". This pass writes the eleven, and it is gated in the same two
# directions as its predecessors: a ruling that stops reaching its card, and a card that
# carries the paragraph for a ruling the crosswalk never made. The paragraph says BID and
# never residence, and it says so twice — the Addition was the garrison's reservation in
# 1835 and was not platted into lots at all, so a block and lot from this sale place nobody.
step "…and the Fort Dearborn Addition lot sale is on every card it names" \
  python3 tools/spend_fergus_1839_lot_sale.py --check

selftest "…and that pass writes two fields, moves no grade and repeats without drift" \
  python3 tools/spend_fergus_1839_lot_sale.py --self-test

# T-0554. The Calumet Club's old-settlers receptions are a source SERIES read out of the
# Tribune's reprints, and the thing that goes wrong with a source like this is silent
# drift: a name hand-tidied, a quote paraphrased, a merge asserted in a file and never
# written onto the record it names. So the rolls are REBUILT from the committed
# transcription and compared, every quote is rebuilt out of the same lines, and every
# merge has to be present on the resident record it claims.
step "the old-settlers rolls rebuild from their committed transcription" \
  python3 tools/old_settlers.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/old_settlers.py --self-test

# T-0678, consolidation pass 4. The rolls above are spent onto their cards by the tool
# that builds them; Fergus's 1843 old-settler death notices were not spent by anybody, and
# 38 rulings that named a town person had never reached that person's card. The pass that
# closes that gap is checked the same way passes 1-3 are: the ledger and every card
# re-derive from the crosswalk, no card carries the block without a ruling behind it, and
# the group this pass declares ALREADY spent by tools/old_settlers.py is verified rather
# than believed.
step "Fergus's death notices are on the cards the crosswalk names" \
  python3 tools/spend_old_settlers.py --check

selftest "…and that pass writes one block, moves no grade and repeats without drift" \
  python3 tools/spend_old_settlers.py --self-test

# T-1303 (from T-1168). The two rolls above carry an age at death and an age given at the
# Calumet Club, and neither had ever reached a person's `birth_year`; 1,183 of 1,282 people
# carried no sex at all. This pass spends both, and reads a sex off a gendered title or off
# a forename that stands in one sex's naming only — never off an initial, never off a rank,
# and never off a name its own evidence splits. The forename table is DERIVED from the
# people whose sex a source records plus the period pools, so `--check` holds that it has
# not been hand-widened, and holds every card against what the pass derives from the layer
# WITHOUT its own fills — which is what stops the table reading its guesses back in as
# evidence. The tier the model owes the rest is T-1304's.
step "sex and age stand on the evidence, and the forename table re-derives" \
  python3 tools/spend_person_sex_age.py --check

selftest "…and an initial, a rank and an ambiguous forename still fire nothing" \
  python3 tools/spend_person_sex_age.py --self-test

# T-1170. The kin survey lands a tie only where BOTH ends are people this town holds, and
# its own count says what that leaves: twelve relatives OF A HEAD THIS LAYER CARRIES who
# are nobody in the dataset. A second reading is needed to see the rest, because the period
# prints a wife as a marriage — 'married Welthyan Loomis 30 October 1808' — and the survey's
# `<relation> of <Name>` pattern cannot see one. This pass reads both, and every statement
# it reads is answered in data/residents/stated_family_rulings.json by somebody who has read
# the source. It writes the members a source NAMES and refuses to reconstruct: the ones a
# source merely COUNTS are the programme's, on the other side of the refusal gate above.
step "every family member the sources name is ruled on, and the ruled writes are on the cards" \
  python3 tools/spend_stated_families.py --check

selftest "…and an unruled statement, a lost write and a stale report all still fire" \
  python3 tools/spend_stated_families.py --self-test

# T-1320. Both passes above read the CARDS. Neither has ever read data/research/books/ —
# nine committed books, 267 adjudicated claims — for the kinship the books state, so a
# book sentence only reached a card when somebody happened to quote it onto one. This
# pass reads them, resolves both ends through the books' own crosswalk and by nothing
# else, and answers every claim that states kinship in
# data/research/books/kin_rulings.json. It mints nobody: a relative who was never in this
# scene is EVIDENCE and not structure, which is validate.py's own rule for a kin row.
step "every kinship the book corpus states is ruled on, and the ruled ties are on the cards" \
  python3 tools/spend_book_kin.py --check

selftest "…and a half brother flattened to a brother, a one-sided tie and a lost claim all still fire" \
  python3 tools/spend_book_kin.py --self-test

# T-0992. T-0962 widened the second hop to read the `matched` container and church entered
# that report for the first time: 83 rulings reached a person this town holds a card for and
# NOT ONE card cited the roll. The pass that closes that gap is checked the way every other
# spend is — the ledger and every card re-derive from the crosswalk, no card carries the
# paragraph without a matched ruling behind it — plus the line this source needs most: the
# 37 ambiguous and 330 refused rows are rivals still standing, and a card one of them names
# may never carry this pass's words.
step "the Second Presbyterian roll is on the cards its crosswalk matches" \
  python3 tools/spend_second_presbyterian_roll.py --check

selftest "…and that pass spends no refusal, moves no grade and repeats without drift" \
  python3 tools/spend_second_presbyterian_roll.py --self-test

selftest "…and its own assertions still fire when broken" \
  python3 tools/research_domains.py --self-test

# T-0557. The Illinois State Archives' land tract sales are the first source this project
# reads that is not about people at all — it is a register of TRANSACTIONS, and the way it
# goes wrong is by being read as a census. A purchase says a man bought ground; only the
# register's own Residence column says where he lived, and it names a county. So the
# reading is rebuilt from the committed deposit and diffed, the grade a row carries has to
# follow from that column rather than from the buying, and the three sections the
# database truncated at its own 150-row ceiling must never appear in the coverage
# declaration — a ceiling recorded as a completed read is the one error here nothing
# downstream could catch.
# T-0697. THE RULE THE RESIDENT CROSSWALK IMPORTS RATHER THAN RESTATES, gated for the
# same reason T-0696 gated the directories' two: the crosswalk below is re-derived here
# and the rule it is re-derived BY was not, so a loosened namesake rule — one more name
# folded onto another, M3's guard dropped, a suffix read as decoration — would re-derive
# the crosswalk quietly and pass every check after it.
selftest "the namesake rule's own assertions still fire when broken" \
  python3 tools/namesake.py --self-test

step "the land tract sales re-derive from their committed deposit" \
  python3 tools/read_land_sales.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_land_sales.py --self-test

# T-1124. …AND THE ONE QUESTION EVERY STEP ABOVE IS STRUCTURALLY UNABLE TO ASK: is a
# judgement simply GONE? `--check` above asks whether each surviving ruling is WELL
# FORMED, and on #1055 they all were — the eight that were left after a merge lap ate
# forty re-derived perfectly into a crosswalk perfectly consistent with them, and this
# gate was green on that commit and on every commit after it. A smaller rulings file is
# a legal rulings file. Twelve resident cards silently got back a federal land purchase
# each had been ruled it could not have, and the only witness was prose.
#
# So this compares the tree against the MERGE BASE rather than against anything the tree
# carries, by identity and by count, with `ruled[]` and `retired[]` counted together so a
# retirement is a move rather than a loss. A deliberate removal is still possible and
# states itself: the entry moves into `withdrawn[]` carrying its reason and its ticket.
step "no land-sale ruling has left the file without saying so" \
  python3 tools/check_rulings_not_lost.py

selftest "…and its own assertions still fire when broken" \
  python3 tools/check_rulings_not_lost.py --self-test

# T-1017. A ruling about a KIND OF ARGUMENT, and the only one in this domain that rests on a
# measurement rather than on a page. T-0990 refused RUSSELL SAMUEL and SKINNER JOSEPH while
# recording that the rows are at the town's own school-section sale — an argument it filed
# rather than used. T-1017 answers it by counting, and the answer is no: the sale is enriched
# in town-side names and cannot separate two bearers of one, so it is a prior over a
# population and not a check on a row. The figures behind that move whenever a ruling is made
# or the residents layer grows, which is exactly why they are asserted here and not merely
# printed. If the sale ever ceases to be non-exclusive, ceases to be minority-upheld, or
# ceases to print a surname twice, this step goes red naming the arm that failed and the
# question reopens — rather than the ruling standing on a measurement that moved under it.
step "the school-section sale still reads the way T-1017 ruled it" \
  python3 tools/school_section_sale.py --check

selftest "…and all three arms of that ruling still fail when broken" \
  python3 tools/school_section_sale.py --self-test

# T-1001. The surname fold is EXACT, and the measurement that says it should stay exact
# is the only thing standing between this domain and a fold that looks kinder and costs
# 24 correct matches. The counts move whenever the residents layer grows, so they are not
# gated for equality — what is gated is the distance function they rest on and the fact
# that the measurement still runs at all. A one_letter_apart() that quietly stopped
# firing would report "no cost" and read as a licence.
selftest "the surname-fold measurement still measures something, on a distance that holds" \
  python3 tools/measure_surname_fold.py --self-test

# T-0609. The register describes a tract; the structures carry a footprint; the join
# between them is a CONSTRUCTION, not a trace — the PLSS grid is carried from the single
# committed corner at State & Madison on the plat's own bearing (L219). Two things can go
# wrong silently and both are held here. A hand-edited `land_owner` block would be a
# statement about who owned ground that no longer follows from the register, and a
# structure that MOVES would keep an owner it no longer stands under; --check re-derives
# every block from the entries and the committed positions and refuses either. The
# self-test holds the grid itself: that the four sections still meet at G1, that a
# quarter still measures 160 acres, that a void entry confers nothing, and that the 150
# school-section rows still refuse for the plat this repo does not hold.
step "the land tracts still resolve to the same ground, and the same roofs stand on them" \
  python3 tools/resolve_land_tracts.py --check

selftest "…and the section grid's own assertions still fire when broken" \
  python3 tools/resolve_land_tracts.py --self-test

# T-0571. Fergus's 1843 directory is the earliest complete Chicago directory this project
# can reach, and its two halves are segmented by two different rules — the shouted head of
# a trade card on page 1, the current letter section on pages 2-4 — because the printer set
# them differently and the web transcription this repo holds does not indent a turned line.
# A segmenter that quietly loses forty entries is invisible to every other gate here, so the
# reading is REBUILT from the committed text and compared, and the per-page counts are held
# to what coverage.json declares. The crosswalk is rebuilt the same way: it is a proposal
# that changes no resident record, and a hand-edit of a proposal is how one becomes a fact
# nobody decided.
step "Fergus's 1843 directory rebuilds from its committed text, at the declared counts" \
  python3 tools/read_fergus_1843.py --check

# T-0987 stretch 12. The compositor set a POINT where the format sets the comma that
# closes a surname, and the crosswalk reaches an 1835 person through the surname and
# nothing else — so `Cook. George` made no match AND no refusal, and left no trace in
# any pool. Twenty-five are repaired in the READING against the Internet Archive's OCR
# of the printed volume, which this repository already held; the quote keeps the damage.
# The table is what rots: a re-committed page, a moved segmenter, or a new run-on with
# no row. The self-test fails on any of those, and on a repair that tidied a quote.
selftest "…and every run-on surname in it is repaired against the printed volume, or said" \
  python3 tools/read_fergus_1843.py --self-test

step "…and its crosswalk to the 1835 residents rebuilds too" \
  python3 tools/crosswalk_fergus_1843.py --check

# T-0589. The CIVIC ACCOUNT above that directory, on the same page: the officers and
# courts, the churches and societies with their memberships, the newspapers, the mails,
# the fire and military companies, the schools, the ward population count of 1 August
# 1843 and the port's trade. Three shapes on one range — a wrapped line, a heading that
# is not a claim, and three tables the transcription runs down the page one cell to a
# line — so the same guard as the directory's: the reading is REBUILT from the committed
# text and compared, and the count is held to what coverage.json declares. A segmenter
# that quietly rejoins the population table's rows off by one would be invisible to
# every other gate here.
step "Fergus's 1843 civic account rebuilds from its committed text, at the declared count" \
  python3 tools/read_fergus_1843_civic.py --check

# T-0506. Fergus's 1839 directory — the closest address list to 1835 this project can
# reach, and until now cited only through somebody else's web transcription. Same three
# gates as 1843's, for the same reason: a segmenter that quietly loses forty entries is
# invisible to every other check here, a hand-edited proposal is how a proposal becomes a
# fact nobody decided, and the street face compiled off it is what the street tickets will
# read. The third one also guards the compiler's own warning — that every address number
# in the volume off Lake street is an 1876 number — which is carried per row and would
# otherwise be a sentence in a README that nothing enforces.
step "Fergus's 1839 directory rebuilds from its committed text" \
  python3 tools/read_fergus_1839.py --check

# T-0987 stretch 13. Seven surnames the scan broke in two or the printer's comma left
# out are repaired against a committed witness, and this is the ratchet on the table:
# a row that stops firing, a repair that tidies its own quote, or an EIGHTH broken
# surname arriving with no row is invisible to every reader until this fails.
selftest "…and the seven repaired surnames in it still read off their witnesses" \
  python3 tools/read_fergus_1839.py --self-test

step "…and the trade table counted off it rebuilds too" \
  python3 tools/build_trade_table_1839.py --check

# T-1346. The table is a PRIOR the reconstruction will draw a head's trade from, so
# the rules that build it are load-bearing in a way a share never looks. Its own
# assertions pin the four that would be invisible if they broke: the slot is cut at
# the first comma so an employer never becomes a trade, the scan's five broken
# trades are repaired by name, a bare house-word is the trade while a house carrying
# a proper name is not, and mapped + refused still equals the entries with a printed
# trade — a normaliser that silently drops what it cannot read is how a share becomes
# a fiction.
selftest "…and the trade table's own reading rules still fire" \
  python3 tools/build_trade_table_1839.py --self-test

step "…and its crosswalk to the four pools of 1835 names rebuilds too" \
  python3 tools/crosswalk_fergus_1839.py --check

step "…and the 1839 street face compiled off it rebuilds too" \
  python3 tools/fergus_1839_street_faces.py --check

# T-0664. The next seven pages of the same volume, printed 40-46: the charter election of
# 2 May 1837 and its list of voters for mayor. A poll list is the easiest source in this
# repository to lose a column of — the page is set in four columns, the OCR does not read
# them in printed order, and a segmenter that drops one loses forty men without changing
# any other number here. So the reading is rebuilt from the committed text AND held to the
# per-leaf counts coverage.json declares, which is the guard T-0571 put on the 1843
# directory for the same reason. The crosswalk is rebuilt the same way: it is a proposal
# that changes no resident record, and a hand-edit of a proposal is how one becomes a fact
# nobody decided.
step "the 1837 charter election rebuilds from its committed text, at the declared counts" \
  python3 tools/read_fergus_1839_election.py --check

step "…and its crosswalk to the four pools of 1835 names rebuilds too" \
  python3 tools/crosswalk_fergus_1839_election.py --check

# T-0667. That poll's first ward reads 167 names against Fergus's own table of 170, and the
# claims file could only say the page images would have to settle it. They did:
# verify_fergus_1839_first_ward.py counts LINES OF TYPE on printed pages 41-42 — a name the
# OCR lost leaves no trace in the text and a double gap in the row grid — and found 167 set on
# a leading that never doubles. The measurement needs Pillow and archive.org, so what runs
# here is the leg that needs neither: the committed record and the committed claims file must
# still agree on 167, per leaf. They are two files that drift apart silently otherwise.
step "…and the first ward's 167 names still agree with what the page images were counted at" \
  python3 tools/verify_fergus_1839_first_ward.py --offline

# T-0665. The two leaves BETWEEN the directory and the poll, printed 38-39: the city
# register of 1839 and the printed tables of mayors and sheriffs. Three things need
# holding here that the poll pages did not need. The SEGMENTING, because the register
# sets all six wards of an office in one semicolon-separated run wrapped over three
# printed lines and breaks a surname across a line end, so a rule that loses a ward
# loses a man and changes no other number in this repository — the per-leaf counts
# coverage.json declares are the second opinion. The YEAR COLUMN, because seven of its
# rows are OCR damage repaired from an explicit map, and a year quietly guessed would
# move a man's office by a term; the tables' own ascending order is what checks the
# repairs, and the ex-officio coroners are held to the gap they are printed in. And the
# DERIVATIONS, because the only two statements these pages make about 1 July 1835 are
# not printed on them — who the sheriff was, and that the town had no mayor at all —
# and a derivation that lost its refusal would be this project's inference wearing a
# citation. The crosswalk is rebuilt the same way, for the reason the poll's is: it is
# a proposal that changes no resident record, and a hand-edited proposal is how one
# becomes a fact nobody decided.
step "the 1839 city register and the mayor and sheriff tables rebuild from their committed text" \
  python3 tools/read_fergus_1839_register.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_fergus_1839_register.py --self-test

step "…and its crosswalk to the four pools of 1835 names rebuilds too" \
  python3 tools/crosswalk_fergus_1839_register.py --check
# T-0666. The last four pages of the same volume, printed 47-50: the Fort Dearborn
# Addition sale of 10-24 June 1839, and the volume's own population table. Both are set
# in columns and the OCR does not read a columned page in printed order — its flat text
# puts one man's price against another man's lot, and sets 1863 under 1849 — so the rows
# are put back from the scan's word coordinates by a committed row map, and every cell in
# it names the spans of committed page text it is made of. That map is the thing worth
# gating: a span shifted by one line hands two hundred lots to the wrong bidders and looks
# exactly like a reading. Two checks catch it, and they are independent. This one rebuilds
# both claims files offline out of the committed text and the map and diffs them;
# research_domains.py --check, already run above, rebuilds every quote in them THROUGH
# those same spans, so a map that points at the wrong ink cannot produce a quote that
# matches. The self-test asserts the three rules that do the reading's judging — that a
# mark in the bidder column is a ditto only where a price is printed, so the printer's
# brace over a block of reserved lots is not read as the man above; that a block number is
# carried only while the lot numbers keep rising; and that a numeral the scan destroyed is
# null and never recovered from its neighbours.
step "Fergus 1839's Fort Dearborn lot sale and population table rebuild from the committed text and row map" \
  python3 tools/read_fergus_1839_lots.py --check

selftest "…and the three rules that judge that reading still fire when broken" \
  python3 tools/read_fergus_1839_lots.py --self-test

step "…and the bidders' crosswalk to the pools of 1835 names rebuilds too" \
  python3 tools/crosswalk_fergus_1839_lots.py --check

# T-0588. The dating pass over Norris's 1844 firms is a measurement whose ANSWER IS NO —
# no printing this project holds dates any of the 207 firms at or before 1835, so nothing
# was written to the businesses layer. A negative result is the easiest artefact in the
# repository to corrupt: nobody re-reads it, and a hand-edit that promotes one firm to
# "dated 1834" would put a business in the town on nobody's authority. So the whole file
# rebuilds from its four committed inputs and diffs, and the rules it rests on — that the
# sketch route reads the printed quote and never this project's own gloss, that a
# one-surname firm needs an agreeing initial, that a founding year has to be carried by
# founding language — are asserted with cases that fire.
step "Norris's 1844 firms re-derive their dating against 1835" \
  python3 tools/date_norris_1844_businesses.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/date_norris_1844_businesses.py --self-test

# T-0556. An INVENTORY of a website is the one research artefact that rots silently: it
# is a set of judgements about pages nobody will open again, and the only way to notice
# that a section was quietly dropped from it is to go and re-walk the site. So the county
# index page is committed RAW beside the readable cache, and this re-extracts its links
# and refuses an inventory that has no row for one of them — the ticket's acceptance
# ("covers every section the index links, none skipped silently") as an assertion rather
# than as a hope. It also rebuilds every quote the assessment filed in passing out of the
# committed text, because a quote from a website is a quote from something that can change
# under you.
# T-0574. Fergus's list of the deaths of Chicago's old settlers, and the one source this
# project holds that carries AGES AT DEATH — which are birth years, by subtraction this
# project does and the page does not. Two things need holding. The segmenting, because the
# transcription wraps a long entry without indenting the turn and the rule that tells a turn
# from a man is delicate: "Oct. 12, 1877" under O is the tail of Daniel O'Hara's entry, and a
# rule reading the section letter alone made a new man of the month. And the GRADE, because
# an arithmetic birth window that quietly became `documented` would be this project's own
# invention wearing a citation. The gate rebuilds both files out of the committed text, holds
# the count to what coverage.json declares, and refuses a record that claims the scene year
# or grades a derived birth above `inferred`.
step "Fergus's old-settler death notices rebuild from their committed text" \
  python3 tools/read_fergus_obits.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_fergus_obits.py --self-test

step "the Genealogy Trails inventory covers every section the county index links" \
  python3 tools/read_genealogytrails.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_genealogytrails.py --self-test
# T-0562. The seventh domain, and the one that needs a gate of its own. The Newberry
# Library's genealogical index is a FINDING AID: a card heads a family surname and names
# the book that treats it, and it never places a person anywhere. Its whole failure mode
# is that a surname in it looks like evidence, so the assertion that matters here is the
# last one — the source id may not appear behind a resident, a household or a building.
# The rest holds the reading honest: every `as_read` is rebuilt out of the committed
# card text, the committed text is held to the sha256 the extraction recorded, no record
# may be graded above `transcription_mediated`, and the hand-adjudicated precision sample
# must still be adjudicating cards that are actually in the records.
step "the Newberry index stays a finding aid, and its reading rebuilds from the cards" \
  python3 tools/read_newberry_index.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_newberry_index.py --self-test
# T-0590. The reading above is worth nothing until somebody rules on what it offered.
# Volume 1 put up 319 leads and made 0 merges, and a lead nobody has answered reads
# exactly like a lead nobody has looked at. The rulings are derived, not authored, so
# the gate that matters is that the file still re-derives: a hand-edited outcome, a
# lead that stopped being ruled on, or a merge appearing in a finding aid's crosswalk
# all fail here rather than in a spend measure three weeks later.
step "every Newberry lead is ruled on, anchored, and re-derives from the cards" \
  python3 tools/rule_newberry_leads.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/rule_newberry_leads.py --self-test
# T-0572. The 134 Black Hawk War veterans who enrolled AT CHICAGO in 1832. Two
# assertions carry this one. First, the reading is taken from the CACHED PAGE and not
# from the flattened text, because the flattening drops an empty cell and 94 of the 134
# rows leave the Rank cell empty — read from the text alone, `INDIAN` could be the rank
# or the company and nothing on the page would say which. Second, 83 of the 134 names
# carry no surname comma (the French and Potawatomi forms), so the parse anchors on the
# table row and the gate fails if that count moves: a comma filter would silently drop
# exactly the part of this town the reconstruction is least able to lose.
step "the Black Hawk War enrollments read 134 rows and keep the 83 without a surname" \
  python3 tools/read_blackhawk_war.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_blackhawk_war.py --self-test

# T-0573. Father St. Cyr's marriage register and his death page, the first Chicago
# church record. The assertion that carries this one is the page's OWN ARITHMETIC: the
# article prints its tally by priest — St. Cyr 22 marriages, Schaeffer 18, O'Meara 87,
# Plunkett 1 — and the parse of the entries returns exactly those four numbers
# independently. Nobody here has seen the register or the Review, so that agreement is
# the only check this reading can have, and it fails if any of the four moves. The other
# one is the trap the ticket named: footnote 5 puts three of the first four entries at
# Bear Creek, Sangamon County, not Chicago, and those rows carry it themselves.
step "St. Cyr's register reads 128 marriages against the article's own 22+18+87+1" \
  python3 tools/read_st_cyr_register.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_st_cyr_register.py --self-test

# T-0503, gated by T-1110. The same priest's BAPTISMAL register, read off the eleven
# deposited page images — the only primary record this project holds that names a family
# together. Three assertions ride on this one `--check`: the book's own pencil tally for
# each year (19 + 24 + 14) against the entries read, so a lost or invented entry shows;
# every declared image reached and no image reached that the deposit does not hold; and
# the three emitted JSONs still being exactly what the table in the tool says.
#
# WHY IT WAS NOT GATED UNTIL NOW, because the answer is the point. The crosswalk has a
# SECOND input — data/residents/ — and that layer grew from 849 people to 1,308 after the
# pass was written, so the committed file stopped matching a rebuild without anybody
# touching either it or the tool. T-1110 read the diff, named the cause as staleness
# rather than a hand edit, and rebuilt. This step is what stops it happening silently
# again: the town gaining a resident now fails HERE, in the commit that adds them, and
# the answer is `--build` in that same commit.
step "the St Mary's baptismal register still rebuilds, tallies and all" \
  python3 tools/read_st_marys_baptisms.py --check

# T-0583. The 1842-1892 roll of the Second Presbyterian Church of Chicago — the work
# fifty-four Newberry index cards cite and this project did not hold. Two things are
# gated. First, the COLUMNS: archive.org reads a four-column table in the order the
# scanner met the ink, so the reading is rebuilt from the committed row map's spans into
# the committed text, and a span that points at the wrong ink fails here. Second, the
# LADDER: the roll opens in June 1842, seven years after the scene date, so no line on it
# can be an 1835 fact — the self-test asserts every record says so and that nothing dated
# on or before 1835-07-01 has reached one.
step "the Second Presbyterian roll rebuilds, and no line of it is an 1835 fact" \
  python3 tools/read_second_presbyterian.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/read_second_presbyterian.py --self-test

selftest "…and its own assertions still fire when broken" \
  python3 tools/newspaper_corpus.py --self-test

selftest "the .docx extractor is deterministic and keeps its uncertainty brackets" \
  python3 tools/docx_text.py --self-test

# T-0257. The corpus made the papers citable; this is what a READING out of them looks
# like once it has been made, and the gate that keeps one honest. The assertion worth
# knowing about: a claim names the exact transcription lines its quote is built from,
# and this reassembles the quote out of the transcription and refuses any that differs
# by a character. "Never silently smoothed" is otherwise a hope — a tidied quote is
# invisible to every other check here, and the smoothed reading has a field of its own
# (`normalized`) to live in. gazetteer.json is GENERATED, so this also refuses a
# hand-edit to it, the same way the board and the published mirror are refused stale.
step "every newspaper claim resolves, quotes verbatim, and the gazetteer is compiled" \
  python3 tools/compile_gazetteer.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/compile_gazetteer.py --self-test

# T-0901. THE OCR'S TURKISH ALPHABET. Seven readings in the corpus carried ı, İ or Ğ
# — letters Turkish has and the Latin alphabet this project transcribes does not, and the
# signature of an OCR run whose language model was Turkish rather than of anything a
# compositor set in 1835. They repair to their base letter, demonstrated three ways: the
# repair turns `KİNZIE` into the name every other impression sets, `WRİĞHT` into the
# WRIGHT that claim's own notes already called a spurious breve, and `Benjamın Swena` into
# the `Benjamin Swena` T-0299 had ALREADY ruled the same entry of the same list. The gate is
# here rather than in the repair because the defect ARRIVES with a reading: a card carrying a
# character no hand wrote was refused against its own directory entry for three weeks before
# anyone read the card. A `quote` and a claim's `notes` keep the letter — the quote because
# it is the transcription character for character, the notes because they quote the artefact
# to explain a correction.
step "no reading carries a letter of the OCR's Turkish alphabet" \
  python3 tools/repair_ocr_turkish_alphabet.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/repair_ocr_turkish_alphabet.py --self-test

# T-1006 (of T-0988). The December 1835 State census counted the town BY CLASS — forty-four
# stores, eight taverns, twenty-two lawyers — and the register's `trade` is free prose off
# the printed notice, 152 distinct strings for 206 businesses. There was no class to count
# against, so the denominator this project had held since T-0581 read `bk_mose1_006` could
# not be set against anything. The class is ruled once per printed string in
# data/research/newspapers/trade_class_rulings.json; this re-derives the comparison from
# the register and the rulings, and it fails on the one thing that must never pass quietly:
# A BUSINESS NO RULING COVERS. A new notice extracted next week brings a trade string with
# it, and an unruled string would leave that house out of the count with nothing said.
step "every business carries a census class, and the December 1835 count re-derives" \
  python3 tools/trade_census_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/trade_census_1835.py --self-test

# T-1048 (of T-1047, of T-1040). `in_town_places()` resolves a place string against the bare
# town, the committed 1835 streets and the committed structure names — and 193 of the
# gazetteer's 2,665 persons carry nothing that resolves. The list is NOT 193 out-of-town men:
# `Fort Dearborn`, `Water Street`, `the Mansion House` and `the corner of Water and Franklin
# streets, Chicago` are all in the town and all fail it. So the vocabulary is resolved once
# per printed string in data/research/newspapers/place_vocabulary.json — derived against the
# committed dataset where it can be, ruled with its reasoning where it cannot — and this holds
# that resolution to both ends: A STRING THE PAPERS PRINT AND NOBODY HAS RESOLVED, which is
# what a newly extracted notice brings next week, and A DERIVATION THE DATASET NO LONGER
# MAKES, which is what renaming a street or a building does to it. It also restates every
# count in the file, so the measurement T-1049 argues from cannot go stale unnoticed.
step "every place the newspapers print is resolved inside the town, outside it, or undecided" \
  python3 tools/resolve_place_vocabulary.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/resolve_place_vocabulary.py --self-test

# T-1007 (of T-0988). The other half: SPENDING the gap T-1006 measured. The business
# register is compiled from printed NOTICES, so its four physician records were four
# physician advertisements — and five more doctors sat on resident cards off Andreas and
# the Democrat with no business record at all, because a physician need not advertise.
# This joins the two layers, records the Lyceum and the Reading Room as institutions with
# no building, and holds the bank and the lottery office as documented absences. It fails
# on the two omissions that would quietly shrink the town: a register record on a spent
# class that no ruling claims, and a resident card whose trade the count cannot see. It
# also refuses a roof for the Lyceum, which is the one thing T-1007 forbids outright.
step "the trade-census gap is spent from the layers that hold it, and nobody is invented" \
  python3 tools/trade_census_spend_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/trade_census_spend_1835.py --self-test

# T-1293, WHICH FOLDS T-1161 THROUGH T-1165. The step above compares the town to ONE
# count of the trades. This is the whole model the reconstruction bands spend: population,
# occupations, households, lodging and arrival, each figure a RANGE with its method and a
# named comparandum, derived from files this gate already holds — the town census, the
# authored roof programme, the T-1006 crosswalk, the 1840 composition and the Old Settlers
# roll. It reads no page and it names nobody; `--self-test` refuses a build that does.
#
# WHY A GATE AND NOT A DOCUMENT. Every figure is a function of a file that MOVES: the
# arrival distribution is recomputed whenever the resident layer is, and the population
# floor is derived from it. Left ungated, the model would go quietly stale against its own
# inputs while reading as a finished decision, which is the failure the order book (T-1166)
# can least afford — it is the quota bands 3-5 build to.
#
# The refusals worth knowing: an inverted range, a figure with no method or no file behind
# it, a point reading outside its own bounds, a section that takes more than one sentence
# to say what it is not claiming, and an EMPTY arrival distribution — which would otherwise
# return the November ceiling at both ends and stop being a range while still looking like
# one.
step "the 1835 town model re-derives, and every figure is bounded and says what it rests on" \
  python3 tools/model_town_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/model_town_1835.py --self-test

# T-0440. A house is minted from whichever printing the corpus carries first, and it took
# `placement` and `street` from it — so a standing advertisement that ran without an
# address in its first week and with one afterwards stood at `{"class": "none"}` for good
# and read `unplaceable` in the register while three of its own printings said otherwise.
# Fourteen houses of 206 were in that position, Clark, Filer & Co. among them. The repair
# is in `compile_gazetteer` and its self-test above; this is the standing count, and it
# fails only on the one thing the repair must never allow back: a live placement that
# places nothing while a printing of the same house, on or before the scene date, places
# it. The other two populations the report prints are NOT failures — a printed address
# outranked by another printed address is `anchor_changes`' judgement to make, and a
# house placed only after the scene date is the bound working.
step "no house is placed by a printing that gave no address" \
  python3 tools/measure_placement_silence.py --check

# T-0305. Four times in its thirteen issues the Chicago American contradicts ITSELF about
# a street, or prints one and loses the cross street that would locate it — the tailor's
# Franklin-or-Lake, which Water street Wm. Sabine and John Dave[s] stood in, and the corner
# of S. B. Cobb's saddlery. None of the four is closeable from the material this repository
# holds: the page images are held outside it, and three of the four subjects appear nowhere
# in the Democrat but a post-office letter list. So the four are DECLARED — each printing
# by claim, page, column and the exact substring it has to carry — and re-derived here,
# along with the negative half over all 73 Democrat issues. The day one of them is answered,
# by an image or by an extraction pass reaching a card nobody has read, this says so instead
# of docs/RESEARCH/american_self_contradictions.md going quietly out of date.
step "the American's four self-contradictions still read as declared" \
  python3 tools/measure_american_contradictions.py --gate

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_american_contradictions.py --self-test

# T-0262. The gazetteer says what was PRINTED; the register says what the town has to
# do about it — for every business an action and, where the action needs one, a
# committed target; for every person whether the town already holds them, invented a
# stand-in for them, or has never heard of them. It is DERIVED from the gazetteer and
# the committed dataset, so this refuses a hand-edit for the same reason the gazetteer
# gate does: a hand-edited register is a place to promote a business into the town
# without an argument, and the seeding tickets read it as if it were derived.
step "the scene-date register re-derives, and every action names its target" \
  python3 tools/compile_register.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/compile_register.py --self-test

# T-1310, of T-1180. AND WHERE A BUSINESS IS ACTUALLY WRITTEN DOWN. The register is a
# reading of the newspapers; data/businesses/ is the layer that reading compiles into,
# where a house of trade carries a tier on every field, the people it names carry a link
# to a town card or a stated reason there is none, and the 61 street-only and 62
# unplaceable businesses carry their LIMIT as a location kind rather than as prose in an
# action note. Compiled, never authored, for the same reason as the two files above: a
# hand-edited record is a place to promote a business — or a proprietor, or a premises —
# without an argument.
step "the business layer re-derives, and every register row has a record" \
  python3 tools/compile_businesses.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/compile_businesses.py --self-test

# T-1402, of T-1182. AND WHETHER THE DERIVATION SAYS WHAT THE RESEARCH SAYS. The step
# above asserts one thing — that a rebuild reproduces what is committed — and it is
# silent on whether the layer honours the rulings it was built out of. identity.json
# rules that two printed spellings are one house or one man, trade_class_rulings.json
# rules the December 1835 census class of every trade, and the register brackets four
# houses that moved. This reads all 196 records back against those, field by field, and
# refuses the report it derives if anyone hand-edits it or a ruling stops being honoured.
step "the business audit re-derives, and every identity ruling still holds" \
  python3 tools/audit_businesses.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/audit_businesses.py --self-test

# T-1404, of T-1182 clause 3. AND WHETHER EVERY IN-WINDOW TRADESMAN HAS SOMEWHERE TO WORK.
# 47 dated roles reach 1 July 1835 on people the business layer held no workplace for — a
# blacksmith with no smithy, five physicians against three offices. This raises an
# `inferred` house for each trade the premises rulings say implies one, folds two keepers
# of one household's trade into one house, HOLDS a candidate the register may already have
# printed under a name it could not match, and says `no_fixed_premises` on the role where
# the trade never had premises of its own. It reconstructs nothing: what the December
# census still counts short stays short, in the order book, for T-1186.
step "every in-window trade has a workplace or a stated reason it has none" \
  python3 tools/complete_inwindow_trades.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/complete_inwindow_trades.py --self-test

# T-1184, the first group of the business reconstruction band. The December 1835 State
# census counts classes the newspaper register does not hold — four druggists against two
# — and the order book turns each of those gaps into a quota with the ticket that owes it.
# This writes the houses that fill them: a period firm style dealt from the forms the
# register itself prints, a `street_only` face that claims no lot and no roof, and a
# proprietor ADOPTED from the resident band's reconstructed trade heads rather than minted,
# so the two bands fill one quota instead of ordering the same druggist twice. What the
# gate holds: that every record re-derives from its seed string, that the order book's
# `filled` counter carries this build's fill, that no invented style collides with one the
# register prints, and that no reconstructed house cites a source. A hand-edited record
# fails here; docs/LIBERTIES.md § L254 carries the invention.
step "every reconstructed business re-derives, and no invented style is a printed one" \
  python3 tools/reconstruct_businesses_1835.py --check

selftest "…and an unmapped class, a quota past its heads and a borrowed style are refused" \
  python3 tools/reconstruct_businesses_1835.py --self-test

# T-1441, of T-1190 clause 2 and clause 3. AND WHETHER THE SUBSTITUTION PROMISE IS KEPT.
# Every reconstructed record says what would retire it, and until now nothing could answer
# that question with the parts of a retirement the record does NOT carry: the order-book row
# that re-opens, the roof that is carried rather than demolished, the liberty whose count
# moves. `--dry-run` reads that plan for a candidate source and writes nothing ever; this
# holds the population it reads. Two assertions: every reconstructed firm and trade head
# still states its own retirement, and each liberty entry's share of the 32 houses agrees
# with the firms on disk. compile_liberties re-derives the POPULATION and cannot re-derive
# the SHARE — a firm carries the ticket that built it and a liberty carries no ticket — so
# a group rebuilt one house larger used to leave a word like FIFTEEN standing over sixteen.
# docs/PROVENANCE.md § Substitution is the rule.
step "every reconstruction says what retires it, and each liberty's share of the firms re-counts" \
  python3 tools/substitute_reconstruction.py --check

selftest "…and the match, the retirement plan and the share re-count each fire when broken" \
  python3 tools/substitute_reconstruction.py --self-test

# And what the town DOES with the register's `street_only` businesses (T-0354). The owner
# ruled on 2026-08-29 that a business the paper places on a platted street and nothing
# narrower adopts a reconstructed roof already standing on that street face;
# docs/STREET-FACE-ADOPTION.md is the policy and this re-derives the allocation. Gated
# rather than committed once because all four of the ruling's limits are assertions about
# a moving town: a roof that gets promoted, a roof that becomes a household's dwelling, a
# second business landing on one roof, or a record that quietly grows a lot field are each
# a silent breach of the ruling, and each one fails here. `--report` prints the deal, every
# refusal with its reason, and both readings of what "standing on that face" means.
step "the street-face adoptions re-derive, and no adopted business claims a lot" \
  python3 tools/adopt_street_faces.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/adopt_street_faces.py --self-test

# T-1237, the first piece of T-1147. The two steps above each answer one half of "where
# is this business", and the household layer answers "where does this family live" in a
# third place again — so a run that wanted the address book had to re-adjudicate all
# three. These rows are that join, derived: one row per home, workplace and
# business-location claim, carrying the street, face and anchor its evidence reached and
# the `limit_clause` that stopped it. T-1198's seating pass starts from the rows rather
# than from the evidence, which is why the clause is a FIELD and not prose.
#
# Gated rather than committed once, for the same reason the two steps above are: the
# counts it publishes are the location axis T-1157 reads at the research sign-off — 56
# businesses on a roof, 61 on a street face, 62 unplaceable; 20 households on a roof, 52
# in a division and 1,185 nowhere — and each of those is an assertion about a moving
# town. A business that quietly acquires a roof, a refused later address that acquires a
# street, or a row that loses the clause limiting it are each a silent breach, and each
# one fails here. `--report` prints both axes.
step "the location reconciliation rows re-derive, and no row resolves past its evidence" \
  python3 tools/location_reconciliation.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/location_reconciliation.py --self-test

# T-1239, the third piece of T-1147, and the ADJUDICATION of the rows above rather than a
# second reading of the evidence. It owns two of the parent's clauses.
#
# CLAUSE 3 — placement proportional to evidence — had two facts wearing one field. Forty of
# the 61 street-only businesses stand under a roof, because the owner's street-face adoption
# ruling of 2026-08-29 seats them there; clause 3 says a street-only business claims no roof.
# Both are true, of different things: the PAPER reached the street, the TOWN chose the roof.
# This step holds them apart — `evidence_reach` never climbs to the seat, every adopted seat
# is `seat_is_substitutable`, and an adopted roof that hardens into a claim fails here.
#
# AND IT SPLITS A NUMBER THAT WAS OVERSTATING ITSELF. The published axis says 56 businesses
# reach a structure; 11 of those reach a structure the town has not built (the register's
# `new_building` action, whose `action_target` is another business or a corner and not a
# structure id). 56 is right as an evidence metric and wrong as a completion metric, so both
# are published — 45 committed, 11 pending — and the gate refuses a pending roof that
# acquires a seat. NOTHING moves between the three published limits: clause 4 says they fall
# only on a new source, and this pass reads none. That is asserted, not merely reported.
#
# CLAUSE 4 — the four standing questions T-0251, T-0305, T-0386 and T-1087 — is why this is
# a gate at all. All four are RETAINED, none is the loop's to resolve, and a retention
# written as prose goes quietly out of date the day its subject changes. So each carries a
# guard measured from the committed data: the church's refusal note, the saddlery's watch
# entry, the Montgomery entries and the absence of a Carver building, the two undecided B4
# places and their person buckets. The day the owner rules, the guard stops holding and this
# step SAYS SO instead of the file lying. That is T-0305's own clause 5, applied to all four.
step "the location spend re-derives: no placement past its evidence, four retentions still true" \
  python3 tools/location_spend.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/location_spend.py --self-test

# T-1491. THE ADDRESS BOOK IS THE SPEND'S OTHER HALF, and it is gated for the same reason:
# it says where every known household and firm stands, and the whole of its value is that it
# never says more than the evidence does. Three limits carry the weight. A row at the `owed`
# rung MAY NOT CARRY A SEAT — that is the rung, and a seat appearing on one is exactly how a
# reconstructed band would come to be read as a reading. The business half is a strict
# restatement of the adjudication gated above, so a firm whose rung stops agreeing with its
# grade fails here rather than drifting into a second opinion. And rung 2 stands empty by
# MEASUREMENT, not assumption: the step re-reads the committed lot-address ledger, so the day
# a second lot address arrives naming somebody the gate fails rather than the rung quietly
# staying empty.
#
# T-1512 ADDED THE TWO RUNGS THE EVIDENCE STILL BOUNDS, and three more limits with them.
# A BAND MAY NOT MOVE A HOUSEHOLD OUT OF THE DIVISION ITS OWN CARD NAMES — the division is
# the reading and the band is the reconstruction, and a pass that could change the first
# while dealing the second is a pass that can rewrite evidence. A BAND MAY ONLY CITE A
# CLAUSE THE COMMITTED PLACEMENT POLICY HOLDS, and a head whose trade no clause reaches is
# banded to the division's own ground rather than dealt a class its record never carried.
# AND NO RECONSTRUCTED SEAT MAY GROW A LOT, A ROOF OR A COORDINATE: the step refuses the
# field by name, because that is the shape the drift would take.
step "the address book re-derives: every household and firm at the rung its evidence reaches, no band out of its division, no seat invented" \
  python3 tools/seat_known_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/seat_known_1835.py --self-test

# T-1144 acceptance 7, and the owner asked for it in those words on 2026-09-17: the
# convergence report must NAME, per person, which of the plural roles[] and which home,
# work and other locations reach 1 July 1835, so the sign-off reads coverage per axis off
# one table instead of re-deriving it. The two axes were both already counted in aggregate
# and neither could be asked about a PERSON without walking 1,258 household files and
# joining 1,705 reconciliation rows by hand.
#
# Gated here rather than higher up because every input it copies is gated ABOVE it — the
# roles at the roles step, the home/work/later rows at the reconciliation and spend steps
# just above, the premises on the business register's own present_at_scene_date. This table
# re-decides none of them: it copies each reach flag from the derivation that owns it, which
# is why a drift here means one of those layers moved and this join was not rebuilt with it.
# The self-test holds each rule over a fixture and proves it moves when its input moves,
# including the one that is easy to get wrong in the safe-looking direction: a `no_claim`
# home row is a STATED ABSENCE, not a failed placement, and reading the 1,186 of them as
# `limited` would turn the reconciliation's honesty into a manufactured gap.
step "every person says which roles and which places reach the scene date" \
  python3 tools/report_convergence_coverage.py --check --quiet

selftest "…and each of those rules moves when its input moves" \
  python3 tools/report_convergence_coverage.py --self-test

# T-1160. THE PROFILE OF THE KNOWN POPULATION, held to the layer it is read from.
#
# The owner asked for a population analysis of the known people before anything is
# reconstructed, and a profile is exactly the kind of document that rots quietly: the
# resident layer moves under it every time a mint runs, and a markdown table of
# percentages cannot say that it has. So the numbers live in
# `data/reconstruction/1835_population_profile.json`, the markdown is rendered FROM that
# json, and this step re-derives both from `data/residents/` and refuses a mismatch —
# which means a resident pass that changes the layer and does not re-run `--build` is
# red here rather than published wrong.
#
# It also holds the two judgements the profile makes. `REASON_RULES` buckets a stated
# reason for coming under a controlled term, and an unmatched reason is REFUSED rather
# than swept into an `other` row, so a new reason cannot fall silently through the axis.
# And the closing section — "what the town should have held" — is asserted to carry NO
# NUMBERS: the quantities belong to T-1293's model and T-1166's order book, and a figure
# typed into the profile would be a second, unsourced answer to the same question.
step "the 1835 population profile re-derives from the resident layer, on every axis" \
  python3 tools/profile_population_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/profile_population_1835.py --self-test

# T-1166. THE RECONSTRUCTION ORDER BOOK, held to every file it subtracts.
#
# The book is the quota the three reconstruction bands are built against: known
# minus model, per bucket, with the ticket that owes each one. It rots in exactly
# the way the profile does and in one worse way — a filler that writes more records
# than its bucket allows has silently overrun the town, and nothing else in this
# gate would notice. So `--check` re-derives every bucket from the town model, the
# profile's own layer, the roster, the roof programme, the inventory, the trade
# census and the 1840 composition, CARRIES the committed `filled` counters across
# unchanged, and refuses both drift and an overfilled bucket.
#
# The three judgements it makes are asserted rather than trusted. A range becomes a
# point by MIDPOINT and says so; a known person the layer cannot place is subtracted
# pro rata rather than dropped, so nobody is ordered twice; and only a household
# recorded `present` counts as known, because an `uncertain` one is already on the
# roster being offered to T-1172. The self-test also holds the one place the 1840
# age pyramid could silently disagree with the 1835 model — the child share — inside
# the model's own bracket.
#
# AND EVERY WORK ORDER IN IT NAMES A TICKET A RUN CAN STILL CLAIM (T-1420, 2026-09-21).
# `ticket.mjs done` already prints a NOTE when a close leaves a split parent with no
# live child — "any research unit that defers to it by id is now stranded (T-1237).
# That fails the re-derivation, in a tool this PR does not run" — and until now no tool
# ran it against the order book, so the note was advice a closing run could walk past.
# Thirteen of the twenty-four ids the book's owner tables named had closed or split
# under it by 2026-09-21. `--check` now re-reads the queue and REFUSES a bucket that
# still has work left whose `owning_ticket`, `owning_tickets` or `ground_waits_on`
# names a `done`, `split` or `withdrawn` ticket. Forward-looking ids only: `fills`,
# `recut_refusals`, `programme_deltas` and `roster_offered` record who DID the work and
# never move, and a discharged bucket keeps the id of whoever discharged it.
step "the 1835 reconstruction order book re-derives, no bucket is overfilled, and every work order names a live ticket" \
  python3 tools/build_order_book_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/build_order_book_1835.py --self-test

# T-1558, piece 2 of 4 of T-1556. WHICH OF THE HELD PEOPLE MAY BE RE-FAMILIED, AND WHAT
# EACH MOVE WOULD REWRITE. T-1557 built the word for a move and moved nobody; the owner's
# objection to retiring the surplus was about WHO it would have fallen on — "the men the
# town lost would be chosen by which of them failed to get a job, which is not a modelled
# criterion" — so the rule that picks them is a thing this project has to be able to show.
#
# WHY IT IS A GATE AND NOT A ONE-OFF READING. The model names, person by person, the 1,159
# reconstructed people standing in the 48 refused buckets, and `--check` re-derives the
# whole of it off the cards and the book. Two things can therefore never drift apart in
# silence: the roster and the book's own `drawn_here` per bucket (the book counts people
# and never names them, so this is the only place the two can be reconciled at all), and
# the cost ladder and the moves that stand on it — `build_order_book_1835.py` refuses a
# re-family whose `rule` is not a MOVABLE rung this file publishes, which is how T-1557's
# "every row must NAME the rule" became checked rather than trusted.
#
# ITS FINDING IS THE REASON TO RUN IT OFTEN. The held surplus and the open orders are
# disjoint on every axis: no refused bucket has a single open slot in its own (sex, age
# band, household kind, trade) class in any division. So a move that changes only the
# DIVISION yields nought, the 265 moves T-1556 § 3 named cannot be made by any rule that
# keeps a person's sex and age band, and the rule's own yield is 73. Those numbers move the
# moment the lodging band orders more people, and a stale copy of them would quietly
# mis-price T-1559.
step "the re-family rule re-derives, its roster reconciles with the order book, and every move stands on a published rung (T-1558)" \
  python3 tools/model_refamily_rule.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/model_refamily_rule.py --self-test

# T-1560, piece 4 of 4 of T-1556. WHAT THE RULING REACHES, WHICH IS ONE SUBTRACTION
# NOTHING ELSE PERFORMS. The order book states the surplus the re-cut holds (523 across
# 48 buckets); the rule states the moves the programme can make (73); no file subtracted
# one from the other, so the number a reader of either would want — what the town is
# STILL HOLDING when the owner's remedy has been spent in full — existed nowhere. It is
# 450 people in 43 of the 48 buckets, and docs/LIBERTIES.md L268 is the admission.
#
# WHY IT IS A GATE. The report is a subtraction across two derived files that different
# tools build, and T-1559 is spending the moves into one of them stage by stage. So the
# thing that can drift is the JOIN: the gate re-derives it by PERSON and refuses a ledger
# move the rule never yielded, a person moved twice, a move that lands in a bucket which
# is itself refused (which would move the surplus sideways and remedy nothing), and a
# bucket sending out more people than it holds. The end state it predicts must not move
# as the stages land — only the spent/outstanding split may — and that is what re-deriving
# on every commit asserts.
step "the re-familying programme's report re-derives, and the ledger's moves are the ones the rule yields (T-1560)" \
  python3 tools/report_refamily_programme.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/report_refamily_programme.py --self-test

# T-1563 (of T-1559, of T-1556). THE MOVES THEMSELVES, SPENT — AND THE ONE ORDERING THAT
# MAKES THEM CHECKABLE. A re-family is two statements about the same head: the household
# card says which cell he is counted in, and the order book's ledger says it in the book's
# own arithmetic. Only one of them can be the original, and it is the CARD — C1 is a rung
# about the card ("the cell is written on an invented card that took it from the bucket"),
# and the card is where a reader meets the person. So the mint carries the move INSIDE its
# own derivation, where the seed, the name and the id are already fixed off the slot the
# head was dealt in, and `tools/refamily_moves_1835.py --build` writes a ledger row only
# where the card it names already carries the same move, field for field.
#
# WHAT THAT ORDERING FORBIDS, AND WHY IT IS A GATE. The book cannot claim a move the
# residents layer has not made: a row typed into the ledger by hand names a card, the card
# does not agree, and this step goes red. The converse is gated too — a `refamilied` block
# standing on a card the rule yields no move for is a fault rather than a dropped row,
# because a silently dropped row is how a ledger and a layer drift apart while both look
# green. The step also prints what is still OWED: 19 of the rule's 73 are the trade
# households' and are spent; the other 54 are `reconstruct_women_children.py`'s and are
# T-1564's.
step "every re-family move in the order book stands on a card that says the same thing, and no card claims one the rule does not yield (T-1563)" \
  python3 tools/refamily_moves_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/refamily_moves_1835.py --self-test

# T-2234. THE FAMILY CYCLE IS WALKED BY ONE STEP, AND THE STEP SITS WHERE IT CAN BE PROVED.
# Modelled families, women and children, the trade households, the re-family rule, the moves
# ledger and the order book read each other in a ring, so a reading that withdraws a modelled
# family (T-2232, T-2185, T-2233) cannot land through the manifest's linear order: the committed
# rule names houses the new deal no longer makes. `tools/settle_family_cycle.py --build` laps
# the six until a lap writes nothing, refuses an oscillation, and puts the tree back on any
# refusal. Whether the layer IS at that fixpoint is the six `--check`s above, which already
# run. This holds the two things only the step can: those six lines exist, and its manifest
# step sits below the stages it drives and above the book's own step, which re-derives the
# book with its owner gate on. The self-test proves the lap stops on a lap that moves nothing,
# refuses one that returns to an earlier state, and restores the tree byte for byte.
step "the family cycle's step sits below its stages and above the book, and every stage it drives is gated (T-2234)" \
  python3 tools/settle_family_cycle.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/settle_family_cycle.py --self-test

# T-1370, piece 1 of T-1175. HOW MANY BEDS EACH LODGING PLACE HELD. The town model
# states a bed bracket for the whole town and says in as many words that it "seats
# nobody in any lodging place and gives no boarding house a capacity of its own";
# T-1175 cannot seat a boarder without the per-place half, and T-1164 — the ticket
# that was to have written it — was withdrawn as folded into the town model, which
# is where the per-place half was lost.
#
# WHY A GATE, and it is the same argument as the order book's above. The model is an
# APPORTIONMENT of figures the town model already owns: each class's total is its
# place count times the model's own per-place figure, split by enclosed floor area.
# That construction is the entire claim to honesty here — the model redistributes a
# number rather than inventing one — and it holds only while the arithmetic does. So
# `--check` re-derives every row from the town model, the building inventory and the
# committed structure records, and REFUSES a total that has fallen outside the town
# model's own bracket, a place that sleeps nobody, or a place given more beds than
# the largest household the 1840 enumerator recorded.
#
# The classification is the other thing worth holding. A lodging place is read off
# each record's own `function` field and never off the roof programme's family code,
# because those two disagree: the programme schedules 42 roofs under the group name
# `larger_boarding_houses`, and 32 of them are families the archetype crosswalk calls
# houses. Reading the group name instead would quietly put boarders into six south-
# division dwellings, and the self-test holds that distinction directly.
step "the 1835 lodging model re-derives, and no house sleeps more than 1840 saw" \
  python3 tools/build_lodging_model_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/build_lodging_model_1835.py --self-test

# T-1183. THE RULE EVERY BUSINESS IS STAFFED BY, before anybody is staffed. Zero of
# the 197 business records carried a hand and the relationship vocabulary had held
# `clerk`, `apprentice`, `journeyman` and `servant` all along with nobody in them.
# This model prices the ESTABLISHMENT KINDS — a dry-goods store's clerk, a printing
# office's journeyman and apprentice, a tavern's bar-keeper, hostler, cook and
# chambermaid — so that the people T-1189 writes are a claim about a kind of house.
#
# WHY A GATE, and it is not the usual re-derivation argument alone. The model rests
# on one computed quotient — the 1839 directory's 152 clerks over the principals of
# the trades this model gives a clerk to — and on a reconciliation against the town
# model's own employment bracket. Both denominators move: the business layer gains
# records, the 1839 table is itself derived, and the town model re-cuts. `--check`
# re-derives the model and its report byte for byte and then REFUSES the failure
# that matters — a staffing table whose high end puts more people to work in the
# business layer alone than the town model employs in the whole town, which would
# be workers invented here. It refuses, too, any person id in the output: this file
# writes nobody, and that is the single line of its acceptance.
step "the 1835 business staffing model re-derives, and staffs nobody the town cannot employ" \
  python3 tools/build_staffing_model_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/build_staffing_model_1835.py --self-test

# T-1432, piece 1 of T-1189. THE STAFFING JOIN, ATTESTED AND INFERRED HALF. The model
# above says what a KIND of house employed and names nobody. This says where the people
# the sources DO name worked: 144 rows of the business layer carry a person_id, 110 town
# cards between them, and until now those cards said nothing about work at all. The join
# is written onto the person as `workplaces` — not `works_at`, which is the BUILDING and
# is singular and undated and policed as a structure link — and it is carried across at
# the business row's own tier, basis, source and claim ids. Nothing is minted here.
#
# WHY A GATE, AND WHY IT ASSERTS BOTH WAYS. The two ends move independently: the register
# recompiles, the identity work re-matches a printed name to a card, a household record is
# merged. A card carrying a workplace no business record names back is a fossil, and a
# named row whose card has lost its entry is a person who has quietly lost their trade.
# Either one is silent without this, and neither is a warning.
step "the 1835 staffing join re-derives, and holds from both ends" \
  python3 tools/staff_businesses_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/staff_businesses_1835.py --self-test

# T-1433, piece 2 of T-1189. THE STAFFING JOIN, RECONSTRUCTED HALF. The join above
# carried across every workplace a SOURCE names and said so: 144 rows, 110 cards, and
# the rest left standing. The rest is 524 people — the residents this project drew,
# each given a trade by the town model and not one of them given anywhere to follow it.
# This seats the ones the model can seat and states, for every one it cannot, the reason
# in the words of the ruling that decided it: a house of the trade with no room in its
# band, a keeper owed premises of their own, a soldier at a post the layer holds no
# establishment record for, a trade `premises_rulings.json` has never ruled on.
#
# WHY A GATE. Every block is a draw over two derived files that move — the staffing
# model re-cuts whenever a business record changes its occupation, and the business
# layer recompiles from the register — so a card written once would go on reading as
# this pass's output long after the pass stopped producing it. `--check` re-derives
# every block and the report byte for byte, refuses a card carrying a seat it is not
# owed and a seated card that has lost one, and refuses the failure that matters: a
# house holding more reconstructed hands in a role than the staffing model's own high
# end for it, which would be people invented here by a pass that invents nobody.
step "the 1835 reconstructed seating re-derives, and staffs no house past its band" \
  python3 tools/seat_reconstructed_trades_1835.py --check

selftest "…and each of its five assertions still fires when broken" \
  python3 tools/seat_reconstructed_trades_1835.py --self-test

# T-1462, piece 2 of 2 of T-1449, of T-1434, of T-1189. THE BUSINESS SIDE OF THAT SEATING.
# The pass above seated 124 reconstructed hands in 84 houses and wrote every seat in a
# join BESIDE the layer, keyed on the person. So the town knew where those people worked
# and the HOUSES did not: open any one of the 84 business cards and `staff` was empty,
# "Who kept it" printed the keeper alone, and a house standing at half the hands its
# class wants read exactly like a house standing at all of them. This lays the seats onto
# the records as an overlay — the compiler rewrites a compiled record whole, so a hand
# can only be laid over one — and puts each house's shortfall against the staffing model
# beside them, measured at the model's typical band and never its high end.
#
# WHY A GATE. It is an overlay over two derived files that both move: the seating re-draws
# whenever the business layer recompiles or the staffing model re-cuts, and the compiler
# refuses a committed record a rebuild would not produce. `--check` re-derives the overlay
# byte for byte, and the two failures that matter are refusals rather than warnings — a
# seat past every band the model gives the class, which would be a person invented by a
# pass that invents nobody, and an entry that would drop a row T-1422's RULING put on a
# record, because a derived pass may add to a judgement and may not overwrite one.
step "the reconstructed hands re-derive onto their houses, and each house states its shortfall" \
  python3 tools/staff_the_houses_1835.py --check

selftest "…and each of its seven assertions still fires when broken" \
  python3 tools/staff_the_houses_1835.py --self-test

# T-1461, piece 1 of T-1449, of T-1434, of T-1189. THE EMPLOYMENT COVERAGE ANSWER. The
# two joins above are both true and neither covers the town: 112 cards a source names in
# a house, 524 reconstructed trade-holders seated or told why not — 636 people of 3,243.
# The other 2,607 held no workplace, no seat and no reason, and a card that had never
# been asked the question looked exactly like a card that had been asked and answered
# no. This gives every person one answer from a closed set of five, in the words of the
# rule that decided it, so a silence is a statement that can be counted and argued with.
#
# IT SUPPLIES NO TRADE AND SEATS NOBODY. 2,536 people carry `occupation: none_recorded`
# and leave this pass carrying none — reading a trade in from the household is exactly
# the inference the reconstruction stages do under a quota and this pass has none.
# `at_a_trade_with_no_house_to_join` is counted as neither placed nor unemployed for the
# same reason: the soldier at the post and the laundress over her tub are at work, and
# what is missing is a house in the business layer to join them to.
#
# WHY A GATE. The cover is the claim, and it is made of four files that move
# independently — a card merged away leaves its answer behind as a fossil, a new
# household arrives with no answer at all, a premises ruling re-cut moves a man from his
# own account to somebody else's. `--check` re-derives every row and the report byte for
# byte and refuses the four ways the cover can be wrong: a person with no answer, a
# person with two, an answer in a word the vocabulary does not hold, and a child below
# the staffing model's own working-age floor placed in a shop.
step "every person in the resident layer carries one employment answer, and none carries none" \
  python3 tools/employment_coverage_1835.py --check

selftest "…and each of its seven assertions still fires when broken" \
  python3 tools/employment_coverage_1835.py --self-test

# T-1448, of T-1434, of T-1189. THE MINT ORDER FOR THE SHOP HANDS — and the collision
# that stopped the mint. The two passes above joined the houses to the people the
# sources name and the people this programme had already drawn; what was left was to
# MINT the rest, and the first question a mint has to answer is how many people it is
# allowed to invent. This project has one answer to that — the reconstruction order
# book — and set beside the staffing model it does not agree: the shops want 129 hands,
# the book has 109 slots left, every hand wanted is a man where two fifths of those
# slots are women's, and a fifth of the hands are boys of twelve to eighteen in a band
# where the book has nothing outstanding at all.
#
# WHY A GATE. The order is arithmetic over two derived files that both move — the
# staffing model re-cuts whenever a business record changes its occupation, and the
# book re-cuts whenever the known layer does — so the numbers the owner is being asked
# to rule on would go on reading as today's long after they stopped being true.
# `--check` re-derives the whole order byte for byte.
step "the 1835 staffing mint order re-derives, and spends no bucket it cannot reach" \
  python3 tools/staffing_mint_order_1835.py --check

selftest "…and each of its ten assertions still fires when broken" \
  python3 tools/staffing_mint_order_1835.py --self-test

# T-1371, piece 2 of T-1175 and stage `lodgers` of the resident reconstruction programme.
# THE BEDS THE MODEL ABOVE COUNTED, SLEPT IN. T-1370 gave fifteen built lodging places an
# ordinary-night capacity of 135 between them and seated nobody; thirty people stood on
# their cards, eight keepers and their families. This stage fills the ordinary-night
# figure: the solitary heads T-1171 and T-1173 already drew are seated first, the short
# beds are drawn against the order book's own `lodging` buckets, and a roof THIS programme
# raised as a lodging place is given a keeper at the trade its own `function` states.
#
# WHY A GATE. Every person here is a draw over a quota two other derived files own, and
# both of them move: the lodging model re-apportions whenever a structure record changes
# its floor area, and the order book re-cuts whenever the known layer does. Left ungated,
# a card written once would go on reading as this stage's output long after the stage
# stopped producing it. `--check` re-derives every card and the ledger byte for byte,
# holds the order book's fills to the ledger's own, and refuses a house sleeping more
# people than the 1840 enumerator ever saw or a person seated in two houses at once.
#
# The refusal worth knowing is the one that leaves beds empty. A person drawn into a
# lodging house has to be ordered out of the book's bucket for a DIVISION, and
# `data/structures/*.json` carries no division field at all — the residents layer's own
# households are where a named house's division comes from. The New York House and the
# Sauganash Hotel have none attached, so this stage mints nobody into them and says so
# rather than guessing a division to spend a bucket on. Thirteen ordinary-night beds
# stand empty at the end of it and the ledger names every one.
step "the boarders re-derive, and no house sleeps more than the 1840 enumerator saw" \
  python3 tools/seat_lodgers_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/seat_lodgers_1835.py --self-test

# T-1971, piece 1 of T-1965. THE PRESENT WITH NO ROOF. 1,003 households the residents
# layer holds present on 1 July 1835 reached no roof, while 223 of the programme's own
# dwellings stood with nobody in them. `house_the_present_1835.py` seats each one beside
# its card (the cards are re-derived whole, so a seat cannot live on them) and
# compile_scene's `overlay_housing` carries it to the building card. Refused: a seat on a
# roof the scene does not stand, on a documented building or a roof whose record already
# names its occupants (unless it names THIS household), a household seated twice or also
# housed by another overlay, any present household left over, and a town more crowded
# than the 1835 census's 8.204 people per dwelling. T-1972 (piece 2) seats the households
# T-1386's rulings put in the town after them, strongest ruling first, until the census's
# ceiling stops the line; the rest are counted apart as waiting on a roof, and the absent
# as absent — refused: a ruled-in household neither seated nor counted apart, and a line
# stopped while the ceiling still had room. docs/LIBERTIES.md L354.
step "every household present on the scene date sleeps under a standing roof" \
  python3 tools/house_the_present_1835.py --check

selftest "…and its guards still fire when broken" \
  python3 tools/house_the_present_1835.py --self-test

# T-2193, piece 1 of T-2188. THE FAMILY DWELLINGS THE TOWN ALREADY FORMS. The order book
# still ordered 338 family dwellings beside 1,243 held head records it counts as awaiting a
# household, while the seats above had already put hundreds of those very records under a
# standing dwelling, either dealt to them or shared by their family. The book counts houses
# off the card and the seats live beside it, so the houses stood uncounted.
# `count_held_head_dwellings_1835.py` counts them into the book's family_dwelling cells,
# dealt roofs first, up to each division's order. Refused: a boarder counted as a household,
# a lodging-house roof, a record the book already counts as a house, a household seated
# twice, and a count past the order. Nobody is minted and the town's population is unchanged.
step "the held heads the seats put under a dwelling are the family dwellings the book counts" \
  python3 tools/count_held_head_dwellings_1835.py --check

selftest "…and a boarder, a lodging roof and a count past the order are refused" \
  python3 tools/count_held_head_dwellings_1835.py --self-test

# T-1989, piece 2 of T-1986. THE EMPTY TRADE ROOFS. Four anonymous trade roofs (a joiner's
# shop, a warehouse, a riverside work shop, a store) stood empty while the employment
# ledger owed 188 keepers a house of their own. `seat_trade_roofs_1835.py` offers each
# roof to the keepers of a trade its family serves in its own division, nearest first, and
# compile_scene's `overlay_trade_roofs` carries the seat to the card; a roof no keeper can
# take states why. Refused: a roof outside the deal's scope or answered twice or not at
# all, a keeper given two roofs, a keeper the ledger owes no house, a keeper of the wrong
# trade or division, and a roof called unseatable while keepers of its trade wait.
# docs/LIBERTIES.md L361.
step "every empty trade roof is kept by a keeper of its trade, or says why none is left" \
  python3 tools/seat_trade_roofs_1835.py --check

selftest "…and its guards still fire when broken" \
  python3 tools/seat_trade_roofs_1835.py --self-test

# T-1352, piece 1 of T-1178. THE ROW THE ORDER BOOK CANNOT APPORTION. `persons/transient/
# town` sits in the book above with no target and no quota, because the town model bounds
# the town's RESIDENTS and the land-sale crowd, the immigrants awaiting lots, the harbour
# gang and the crews ashore were in the town on 1 July 1835 and not of it. This bounds that
# cohort — 192 to 900 — and says where it slept; T-1353 mints it and T-1214 places the camps.
#
# WHY A GATE. Every figure is a quoted sentence or a count of a file that moves: the floor is
# a rate off the 1843 census applied to the town model's own resident point, and the measured
# land-sale floor is a join between the tract register and the resident crosswalk, which the
# resident layer changes under. Left ungated it would go stale while reading as a decision.
#
# The refusals worth knowing: a quoted sentence the corpus no longer carries (the American's
# "some hundreds more" is the whole ceiling, and a re-extraction that drops it must fail
# rather than leave the band standing on nothing), a land-sale crosswalk that can place
# nobody — which would make every purchaser in the register read as a stranger and turn a
# measurement into a fiction — a camp-ground candidate that types a polygon of its own
# instead of naming the committed geometry it resolves from, and a headline figure that has
# acquired a point reading, which this model refused to pick and no later hand may adopt for it.
step "the 1835 transient cohort re-derives, and its bracket still stands on the sentences it quotes" \
  python3 tools/model_transients_1835.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/model_transients_1835.py --self-test

# THE OTHER HALF OF THE SAME PROBLEM (T-0384, the owner's ruling of 2026-08-30). Where the
# adoptions answer "the paper names a face and no position", this answers "the paper names
# a position and no lot": a count of doors off a named corner — "on South-Water st. one
# door from Dearborn street" — places a store along the face, and AN ORDINAL IS STILL NOT A
# LOT. The limit is written in a field rather than in prose (`lot_claim` on the record) and
# this proves the chain: that the reading and the declaration name the same records, that
# the declaration is well formed and the record has grown no lot field under another name,
# that the plat's barred-lot map is IDENTICAL with the declaring records in the town and
# out of it — the transparency PR #514 lacked, which switched off the business-front clause
# and cost a dealt roof — and that the metres between a door and a corner, which are this
# project's arithmetic and not the paper's, are admitted at a liberty. `--report` prints
# the sweep of every `n doors` phrase the corpus holds. docs/CORNER-ORDINAL.md is the policy.
step "an ordinal off a corner places a position and claims no lot" \
  python3 tools/measure_corner_ordinals.py --gate --quiet

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_corner_ordinals.py --self-test

# SPENDING that allocation is a second gate, because the table and the structure records
# are two files and a policy that only reaches one of them is a policy the visitor never
# sees (T-0417). tools/inferred_occupancy.py is the ledger both the household programme
# and the adoptions hand their `occupants` block to; the generators' own `--check` above
# already refuses a record that has drifted from it, so what is left to prove here is that
# the ledger refuses a malformed adoption rather than passing it through — and that the
# two programmes never both claim one roof.
selftest "…and the ledger that spends them into the roofs refuses every way one could lie" \
  python3 tools/inferred_occupancy.py --self-test

# AND THE THIRD WAY A PAPER PLACES A BUILDING (T-0423): it prints a LOT AND A BLOCK. Where
# an adoption claims a face and an ordinal claims neither, this claims the plat's own unit,
# and there is exactly one of it in the corpus — G. Spring's For-Sale notice, six printings,
# "LOT No. 7, in block No. 16 … on Lake street". The address is authored in
# data/research/newspapers/lot_addresses.json and NOTHING ELSE about it is: the block number
# resolves through the committed numbering, the lot number through the committed lot grid,
# and which roof stands at the address is derived from its footprint. Gated rather than
# committed once for the same reason the adoptions are — every step of that chain moves when
# the town does. A block renumbered, a lot line redrawn, a second roof built onto the lot or
# a phase promoted because a documented address landed on it all fail here.
step "the lot-and-block address re-derives, and seating it promotes no roof" \
  python3 tools/lot_addresses.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/lot_addresses.py --self-test

# AND THE FOURTH THING A RECORD CAN SAY ABOUT A LOT, WHICH IS THE ONE NOBODY SAID (T-1478).
# The three above are all CLAIMS — a face adopted, an ordinal off a corner, a printed lot and
# block. This is a MEASUREMENT: until T-1194 the only lot layer stopped at the main stem, so a
# documented building north or west of the river stood on a bare coordinate; there are now
# five more grids out there and `stands_on_lot` records which lot of them each documented
# footprint turned out to fall on. It is gated rather than committed once because every step
# of it moves when the town does — a lot line redrawn, a block renumbered, a footprint
# corrected, a numeral re-read. The assertions worth naming: the seat is plat_occupancy's own
# rule IMPORTED rather than a second copy of it; only `research`-layer records carry one, so
# this project's reconstruction can never read back as evidence about the town; the grade is
# the WEAKER of the lot lines and the numeral, which is why the West Division's documented
# numerals still give inferred seats; and a grid that numbers nothing — Wabansia, the Michigan
# Street tract — seats the block and withholds the numeral rather than counting one off the
# polygon list.
step "every documented north-or-west record's lot re-derives from the committed grid" \
  python3 tools/record_lot_seating.py --check

selftest "…and a seat still may not claim a lot, outrank its lot lines, or invent a numeral" \
  python3 tools/record_lot_seating.py --self-test

# THE 1840 CENSUS LINE -> IPUMS SERIAL JOIN (T-0504). IPUMS holds 964 Chicago households as
# age-band counts with no names; every one of them is also a ruled line on a page image that
# carries the head's name, and the twenty-six free-white age-band columns are the only thing
# the two share. The join is DERIVED from the committed page readings rather than kept by
# hand — which is what the owner's lost v3/v4 workbooks were — so the thing worth gating is
# that it still re-derives: a page reading that changes and a crosswalk that does not is
# exactly the drift a workbook cannot report and this can. --check also holds the refusals:
# an ambiguous fingerprint attaches no serial, a serial is attached to at most one line, and
# a column the page does not close against the enumerator's own foot total is not compared.
step "the 1840 census line-to-serial crosswalk re-derives from the page readings" \
  python3 tools/census_1840_fingerprint.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/census_1840_fingerprint.py --self-test

# T-0507. The 1840 composition summary, and it is gated for a reason that is not staleness.
# The figures are cheap to re-derive and would matter little if they drifted a person or two;
# what matters is the LINE the file stands on. It is built from an extract that carries 55
# transcribed head-of-household names and 964 household serials, and the whole value of the
# summary is that it is counts and nothing else — 1840 household members are never minted
# into 1835 from census counts, which is the owner's own rule. --self-test refuses the build
# if a single one of those names or serials reaches the output, and --check refuses a
# committed file that no longer re-derives from the extract and from T-0504's column_map. A
# hand-edited count in there would be a fact about this town that nobody counted.
step "the 1840 household composition re-derives, and no name or serial reaches it" \
  python3 tools/census_1840_composition.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/census_1840_composition.py --self-test
# T-0513. The consolidation, and the reason it is gated rather than reported: it is the
# only file that says, for one identity, everything the project knows — and it is DERIVED
# from seven domains that each move on their own ticket. A source read on Tuesday that
# never reaches the master is the exact failure the owner named ("there are not outputs or
# updates to the household and resident data"), and it looks like nothing at all until
# somebody rebuilds by hand. --check rebuilds from the domains and fails if the committed
# files have drifted; the invariants it holds are the acceptance's own — one row per
# identity, no record claimed by two identities, every refusal carrying a rule that exists,
# and no row graded above what its rung of the ratified ladder allows.
step "the cross-domain identity master re-derives, and no grade stands above its rung" \
  python3 tools/consolidate_resident_evidence.py --check

# T-0638 fault C. The two READING RULES that ticket fixed are mechanical and were
# applied; the dozen names whose LETTERS look wrong are not, and this project does not
# invent readings. So they are written down instead — the printing, the column it was
# printed in, and a suspicion that is graded nothing and acted on nowhere. Gated
# because a worklist is only worth anything while it still cites the corpus it came
# from, and because the one way this file could do harm is by quietly acquiring a
# grade and becoming evidence for a name nobody ever read.
step "the letter lists' suspected misreadings stay a worklist and not evidence" \
  python3 tools/register_letter_list_suspicions.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/register_letter_list_suspicions.py --self-test

selftest "…and its own assertions still fire when broken" \
  python3 tools/consolidate_resident_evidence.py --self-test

# T-0843, the OTHER half of T-0839. `consolidate_town_cards.py --check` above gates that
# every duplicate cluster the town already holds carries a written ruling; that is ruling
# coverage, and it says nothing about the next duplicate. Three of the four minting passes
# test "does the town already carry this person?" by SURNAME, and that proxy is partial by
# design — each skips the households minted by itself and by the passes below it, so a card
# one of those wrote is invisible to it. `identity_master_guard.py` is the precise
# instrument for that blind spot: it hands a candidate name to the master's own `cluster()`,
# inside its own surname bucket, with every identity of that surname standing as an anchor
# whether it holds a card or not, and refuses only where the master itself merges. Gated
# because the whole value of it is that it is the master's answer and not a hand copy — a
# first draft written out by hand reported 19 committed cards as duplicates where the master
# reports 2, because a copy of M2 cannot see the rivals that HOLD a merge apart.
selftest "the mints' consultation of the identity master is the master's own rules" \
  python3 tools/identity_master_guard.py --self-test

# T-0512, the second half of the owner's publish ask. The final audit is the one file that
# says, for every person in the town, what they rest on — which ticket reviewed them, which
# source ids stand behind them by category, and what is still open. It is DERIVED from the
# residents layer, so it is exactly the kind of artifact that reads as current long after
# it has stopped being true: a cohort lands, the layer moves, and a stale CSV keeps telling
# the owner the programme reached 611 people. Gated in both directions — the committed
# package must re-derive, and a hand edit to it is refused.
step "the final resident audit still re-derives from the residents layer" \
  python3 tools/export_resident_audit.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/export_resident_audit.py --self-test

# T-1065. The lighthouse's coordinate is a reading of one glyph on Wright's 1834 sheet, and
# the pixel it was picked at lives in a different file from the metres it produced. Two files
# hold one statement, so the gate recomputes the metres from the pixel every run: a later pass
# that nudges the record for an unrelated reason would otherwise detach the number from the
# evidence its own note goes on citing. The PICK cannot be gated — it is an eyeball reading of
# a raster — which is exactly why the pixel is committed rather than only the result.
step "the lighthouse still stands on the glyph Wright drew for it" \
  python3 tools/measure_wright_lighthouse.py --check

selftest "…and its own assertions still fire when broken" \
  python3 tools/measure_wright_lighthouse.py --self-test

# T-0334. The 5 August 1835 hay-stacking ordinance walks a six-vertex boundary round the
# built town, and it is the only DOCUMENTED statement this project holds about where the
# built-up town ended in the scene year — every other judgement about density here comes
# from the plat, the land deal and measured frontage. The limit is DERIVED from committed
# street centrelines, the committed reservation ring and the traced 1834 shore, the way
# the datum is derived, so it is gated in both directions: the committed file must
# re-derive exactly, and a hand edit to it is refused. That matters more here than usual
# because the card now shows a visitor which side of the line a building stood on, and a
# hand-nudged ring would move that verdict for 383 buildings with nothing to catch it.
step "the 1835 hay-stacking limit still re-derives from committed street lines" \
  python3 tools/derive_hay_limits.py --check

selftest "…and its own refusals still fire when broken" \
  python3 tools/derive_hay_limits.py --self-test

# The agency relation the SAME card reads (T-1041), and gated the same way for the same
# reason. This one is a relation between two records rather than a measurement, so what
# a hand edit could do here is worse than a wrong number: it could hand a house a trade
# it never had, or quietly drop the standing caveat that says a holding is only a
# holding. Both are refusals in the tool, and the re-derivation is what keeps the card
# showing the register rather than somebody's improvement on it.
step "the agency relation still re-derives from the committed register" \
  python3 tools/compile_agencies.py --check

selftest "…and its own refusals still fire when broken" \
  python3 tools/compile_agencies.py --self-test

# T-2389. The cards' Images tab: each building's photographs and drawings, credited, joined
# from the Prairie library and data/sources/. GENERATED, not committed (data/pictures/ is
# ignored): the library changes under other tickets, and a committed join would go stale on
# dev the moment one merged. So publish.sh (above) writes it, this derives it again in memory
# and writes nothing, and the self-test holds the joins: a neighbour's picture, a demolished
# predecessor's, a map, a portrait or a cited book is not this building's.
step "the cards' pictures join the library and the sources to their buildings" \
  python3 tools/compile_pictures.py --check

selftest "…and the joins still keep out what is not a picture of this building" \
  python3 tools/compile_pictures.py --self-test

# T-2686, AGENTS.md rule 12. A structure's own grade: attested when a reasonable picture of it
# exists, inferred when maps or text record it and nothing shows it, reconstructed when our
# model of the town placed it. compile_scene writes it into each sidecar (its --check above
# holds the committed grades to the rule); this holds the rulings file — every entry names its
# structure, its picture and why — and the self-test breaks each branch of the rule.
step "every structure's grade follows its pictures, and every ruling says why (T-2686)" \
  python3 tools/grade_structures.py --check

selftest "…and a picture, a camera, a ruling or an invention still decides what it should" \
  python3 tools/grade_structures.py --self-test

# T-2635. The building summary record: data/summaries/<id>.json, the authored front page
# the Inspect app reads (design doc section 12), shaped by data/summary.schema.json and
# compiled into data/inspect/<scene>.json at publish (GENERATED, not committed, like the
# pictures above). The app shows these strings exactly as written, so this refuses a fact
# with no grade, an Attested fact with no source, an Inferred or Reconstructed one with no
# note, any id that does not resolve (source, person, liberty, the structure in its scene),
# a string over its length limit, and an id, snake_case word, path, link or ticket number
# in anything a visitor reads. It gates the Inspect app (T-2638) and its fallback (T-2636).
step "every building summary record is graded, sourced, within its lengths and free of ids" \
  python3 tools/compile_summaries.py --check

selftest "…and each planted fault (no grade, unsourced Attested, too long, a snake_case id, an unknown source) is refused" \
  python3 tools/compile_summaries.py --self-test

# T-2636. And the buildings nobody has written a summary for, which is most of them: the
# card's head and lead are templated from the sidecar (renderers/web/js/fallback-summary.js),
# never printed from a raw field. This runs the card's own composition over every structure
# in every scene and refuses an id, snake_case word, path, link or ticket number anywhere in
# the title, address, other names, kind line or lead, an address given twice, and a templated
# lead over three sentences or sixty words; it also holds the card's lint to the gate's above.
step "every building's card opens with its address once and no id, path or snake_case (T-2636)" \
  node tools/test_fallback_summary.mjs

# The owner, 2026-12-01, of the 1871 ball grounds' Overview ("Built other work (2026-11-30),
# on Kevin's ruling ..."): "dont put technical dates and my name and talk about rulings ...
# for buldings you know of you should have at least some history". A phase's builders' log
# lives in `build_note`, never compiled; its `change_note` and `history` are visitor text.
# This refuses a work date, the owner's name, a ruling, "other work", a ticket, an id or a
# path in either, in any sidecar or summary record, or in the lead any card opens on; a
# history over the front page's three sentences or sixty words; and a card with a history
# that does not open on it.
step "every building's Overview opens on its history, never on the work log: no work date, name, ruling or ticket" \
  node tools/test_card_history.mjs

# T-2662 (prepared ahead of its claim). The Guide's glossary and FAQ, data/guide/: the seven
# locked terms of design doc section 03 with one-line meanings, and "Is this real?" and "What
# does Reconstructed mean?". Exactly the locked terms, in order; a meaning at most 15 words, an
# answer at most 60, a sentence at most 20, reading grade 9 or lower; no lower-case grade word or
# retired term; the summary records' lint; and every claim names the files that make it true.
step "the Guide's glossary and FAQ use the locked terms exactly, within their lengths and grade 9" \
  python3 tools/check_guide.py --check

selftest "…and each planted fault (a missing term, a long answer, a retired word, a claim resting on nothing) is refused" \
  python3 tools/check_guide.py --self-test

# T-2702. The 1904 people directory: data/sidecars/1904/people.json, compiled by the 1835
# generator from 1904's own household cards in data/residents_1904/ (compile_scene.py's
# --check above holds the file itself). This holds what it must mean: exactly its own
# cards' people and none of 1835's (the T-1739 fault), each in a 1904 structure, the
# Glessner summary's residents among them — and T-1740 still true, 1904 listing no
# `residents` layer, so the drawer's 1835-shaped People section stays off.
step "the 1904 people directory is its own, and the drawer still offers no People section (T-2702)" \
  python3 tools/test_people_scene.py

selftest "…and a card with no source, no grade, a home not in the scene or a late arrival is refused" \
  python3 tools/test_people_scene.py --self-test

# T-3266. The 1904 houses' former residents (data/residents_1904/former_residents.json),
# built from the Blue Book readings, the 1900 census reading and the district markers, and
# carried into people.json for Inspect's People tab: the committed file is the build's own.
step "the 1904 houses' former residents re-derive from the Blue Book and census readings (T-3266)" \
  python3 tools/build_former_residents_1904.py --check

# T-2611. The arrival's time-stream decks: data/timestream/<scene>.json, 8 to 12 landmark
# years each, captioned as the ticker passes them (design doc section 05). The page shows
# the strings as written, so this refuses a caption with no grade, no source, a source
# that does not resolve, no note, more than 70 characters or 20 words, an id, path or
# ticket number (T-2635's lint, imported), a year the ticker never passes, a tie in
# importance (the fast-load pick), and Native history without its review flags and reason.
# Kevin 2026-12-07: each deck also carries a pool (1904's in the hundreds) the arrival draws
# a fresh set from on every load; every pool event is held to the same rules.
step "every time-stream caption and pool event is graded, sourced, at most 70 characters and free of ids" \
  python3 tools/check_timestream.py --check
selftest "…and each planted fault (no grade, no source, an invented source, too long, an id, a removal caption unflagged) is refused" \
  python3 tools/check_timestream.py --self-test
step "time-stream: shown only as the ticker passes, about 5 s each, 3 fast, a fresh draw each load, once each (T-2611)" \
  node tools/test_time_stream.mjs
# T-3889. The arrival as a time portal: the ticker's year sets the portal's era colours, the
# stream's NOW row and the era themes from the score (opt-in, held against a fast trip's
# stutter, let go on landing); a passed caption moves onto the tape, so there is one stream.
step "time portal: era colours and themes off the ticker, one stream, opt-in music (T-3889)" \
  node tools/test_time_portal.mjs
# T-2612. The arrival telemetry: YEARS TO GO, the four lamps named for what a visitor sees
# (STREETS, BUILDINGS, TREES, PEOPLE) on the real boot phases, and the log's lines from the
# destination's deck — held against the real boot controller for all three destinations.
step "arrival telemetry: four named lamps on their boot phases, YEARS TO GO to 0, the deck's log lines (T-2612)" \
  node tools/test_arrival_telemetry.mjs
# T-2624. The Navigator string table (js/strings/, one section per app; each Navigator
# app's manifest carries its own name and screen code). Refuses a locked term spelled any
# other way, a retired or renamed word of design doc section 03, an id, path or ticket
# number (compile_summaries.lint_string), page markup whose first paint is not the
# table's, and drift from the Guide's locked list and glossary (T-2662) when both are in.
step "every Navigator, HUD and arrival string is in the table, the locked terms exact and section 03's renames applied (T-2624)" \
  python3 tools/check_strings.py --check
selftest "…and a misspelt locked term, a retired or renamed word, an id and a page that paints otherwise are each refused" \
  python3 tools/check_strings.py --self-test
step "string table: sections register and extend, placeholders fill, no key ever shown (T-2624)" \
  node tools/test_strings.mjs
# T-4188 (Kevin, 2026-12-13): the arrival wears the Navigator's rail and its tips.
step "the arrival's rail shows the simple Navigator's apps, lights only come on, every tip has its words (T-4188)" \
  node tools/test_gate_device.mjs

# T-2668 (NAV-1003). The visitor-UI lint: no file path, link, id, snake_case word, ticket
# number, or the words "tier", "ticket" or "order book" in what a visitor reads — the string
# table, the static pages' visible text, the Go to list's business rows from
# data/businesses/index.json and the Shops & work card's location lines (T-2657, which holds
# a record sentence that fails for Researcher mode where the page gates it). Researcher-mode strings are exempt (a `researcher` key segment;
# a [data-researcher] element, which css/skins.css hides until Researcher mode is on), and a
# leak another ticket owns sits on the tool's allowlist with that ticket, failing once stale.
step "no path, id, snake_case, 'tier', 'ticket' or 'order book' in what a visitor reads (T-2668)" \
  python3 tools/check_visitor_ui.py --check
selftest "…and a planted path, snake_case id, 'tier', 'ticket', 'order book' and a stale allowlist entry are each refused" \
  python3 tools/check_visitor_ui.py --self-test
step "visitor-UI lint: the faults, the Researcher exemption, the Go to rows and the allowlist, on fixtures (T-2668)" \
  python3 tools/test_check_visitor_ui.py
# T-2825. The research records a person opens (liberties, ground, open questions, the Shops &
# work card's location lines) are rewritten for a reader at their compile step, by one rule:
# no ticket number, record id or file path in a sentence; the ticket kept as `work_refs`.
selftest "…and the reader's rewrite drops a ticket, names an id and says a path in words (T-2825)" \
  python3 tools/readable_text.py --self-test
# T-2825, second half. The records a page reads as authored (plants, wildlife, households and a
# person's card, a firm's record, a building's card) are said for a reader by an overlay of
# edits that publish.sh compiles by the same rule (tools/compile_reader_text.py); the page
# applies it (js/reader-text.js), and the visitor-UI lint above reads every one of those
# records through the same rewrite. Here: the overlay, compiled to a scratch folder, is found
# and applied by the page's own JavaScript exactly as the gate reads it, and then every
# household card, every building card of every scene and the plants and wildlife topics are
# rendered by the page's own functions and read as a person reads them, tooltips included —
# the one place a bare id a renderer prints itself can be seen. About forty seconds, in the
# pool; it replaces a smoke pass over 2,300 cards that no runner could afford.
step "the page says every record as the gate reads it, and no card it renders leaks (T-2825)" \
  node tools/test_reader_text.mjs --all

# T-2669. Section 03's voice rule, in the gate: every summary, fact, time-stream caption and
# tour bubble a visitor reads is held to Flesch-Kincaid grade 9 or lower and 20 words a
# sentence (a bubble to 14 words, section 11). A string under 12 words is scored in its
# file's pool rather than alone, because the formula is a passage measure; the tool's
# header has the syllable rules and the measurement behind that floor.
step "every summary, fact, caption and bubble reads at Flesch-Kincaid grade 9 or lower, 20 words a sentence (T-2669)" \
  python3 tools/check_reading_level.py --check
selftest "…and a planted grade-12 sentence, a 21-word sentence, a 15-word bubble and a file of short hard lines are refused (T-2669)" \
  python3 tools/check_reading_level.py --self-test

# T-1238. `associated_with[]` is the plural, dated form of `lives_at`/`works_at`, and
# its coverage file is how the migration's remaining distance stays a number rather than
# an impression: both shapes stand until the last record moves, and a half-migrated layer
# is exactly the state in which two fields quietly say two different things about one man.
# The row rules are broken one at a time by the module's own self-test; validate.py wires
# them into the gate and refuses a singular link that has drifted from its plural rows.
step "the association coverage still re-derives from the committed records" \
  python3 tools/associations.py --check

selftest "…and its own refusals still fire when broken" \
  python3 tools/associations.py --self-test

# T-1405. The OTHER places a person was — a civic seat, a parish act, an agency, ground
# bought, a school taught in — derived onto the cards from the committed evidence rather
# than hand-authored one at a time. Two things this step holds. The first is the usual
# one: the report re-derives, so a hand-edit loses. The second is the one that matters
# here — `--check` also asserts that every derived row is still ON ITS CARD, because the
# resident cards are byte-owned by writers that re-derive them and a field written into
# one can be dropped by the next pass and go quietly stale. A row that has been dropped
# is a claim about a man that the layer no longer makes, and the gate says so.
step "the person associations still re-derive, and are still on their cards" \
  python3 tools/person_associations.py --check

selftest "…and its own refusals still fire when broken" \
  python3 tools/person_associations.py --self-test

# T-1273 copied every home and workplace reconciliation row that reached a roof onto its
# household as an `associated_with` row, and gated the copy here. T-2284 retired the
# singular `lives_at`/`works_at` it copied FROM, so the copier went with it: the rows it
# wrote are the record now, and validate.py refuses the pair on any household record.

# T-1158. The per-attribute tier, and the three things that can go wrong with it.
#
# The first is DRIFT. The tier of an existing value is DERIVED from the confidence and the
# value the card already carries — the cards themselves are byte-owned by nine writers that
# each re-derive them, so a field written into one would be dropped by the next pass and
# quietly go stale. `--check` re-derives the table and refuses a hand-edit or a card that
# has moved under it. Rebuild with `--build`.
#
# The second is PROMOTION. A tier that could be set independently of the evidence would be
# a second, softer grade, and the whole point of the fourth tier — `unknown`, for the 7,314
# blocks that assert nothing — is that a reconstruction band cannot quietly reuse it for
# something it invented. So a tier may not disagree with its derivation, an invented value
# owes a basis and a replacement rule, and a value DRAWN from a model owes the seed that
# redraws it. `validate.py` enforces that on any record carrying the shape, through the
# module's own `check_tier_block`; the self-test below breaks each rule in turn.
step "every attribute's tier still re-derives from the card it sits on" \
  python3 tools/migrate_attribute_tiers.py --check

selftest "…and its own refusals still fire when broken" \
  python3 tools/migrate_attribute_tiers.py --self-test

# T-1398. THE REBUILD ORDER OF THE RESIDENT LAYER, gated rather than remembered.
#
# Every step above re-derives ONE artifact and says so when it is stale. None of them can
# say whether the SET of them adds up to a fixed point, and that is the thing the layer
# keeps getting wrong: the town model is a count of the layer, the programme's stages draw
# from the model, and the stages write back into the layer the model counts. Rebuilding
# "the stale piece the check named" therefore never converges — the check names the stage
# that is stale and the cycle runs through a stage it does not name. Measured three times
# in one evening clearing #1497 and #1502 (T-1179's findings): five gate steps red, then a
# 2-cycle running three passes, then two readers nobody had in the set at all.
#
# So the order is data now — data/reconstruction/1835_resident_layer_rebuild_order.json —
# `converge_resident_layer.py --run` executes it and iterates to the fixed point, and this
# holds the file honest: every step gated by THIS file, every declared path named by the
# tool that claims it, every back edge declared, and every gated re-derivation standing
# beside the layer classified either into the order or out of it. It re-derives nothing
# itself; the steps above already do that, and doing it twice would double the gate.
step "the resident layer's rebuild order still holds, and its set has not grown in silence" \
  python3 tools/converge_resident_layer.py --check

selftest "…and each of its four assertions still fires when broken" \
  python3 tools/converge_resident_layer.py --self-test

# The third is the two derivations parting company. The gate derives the tier in Python and
# the walkthrough derives it in JavaScript, because a card a visitor opens may not fetch a
# table of ten thousand rows to learn its own tiers. That failure would not crash: the card
# would draw the hatched `reconstructed` chip over a field nobody invented — the exact
# defect this ticket removes — while the published table went on reporting the right
# number. So both readers are run over the same 1,258 cards and required to agree.
step "the walkthrough's tier reader agrees with the published table" \
  node tools/check_attribute_tiers.mjs

selftest "…and its own derivation still answers each case" \
  node tools/check_attribute_tiers.mjs --self-test

step "World smoke keeps exact structure batches and both source-owned Green Tree yard readings (T-1790)" \
  node tools/test_world_smoke_contracts.mjs
step "Green Tree yard generator preserves enclosed, open and blocked source readings (T-1790)" \
  python3 tools/test_green_tree_yard_modes.py

step "Human assembly still controls reject wrong identities, invalid bounds and missing outputs (T-1789)" \
  python3 tools/test_human_library_stills.py
step "Human assembly still intake rejects stale runs, mismatched jobs and unsafe archives (T-1789)" \
  python3 tools/test_human_library_stills_intake.py

step "Shared draft-horse assets retain one lease-owned geometry and texture template (T-2795)" \
  node tools/test_draft_horse_assets.mjs
step "The unoccupied Glessner carriage team preserves actual delivery geometry, hoof contacts and tier lifecycle (T-2795)" \
  node tools/test_parked_draft_team.mjs

step "The horse coat contract rederives from its authored recipe and immutable source arrays (T-2795)" \
  python3 tools/derive_horse_coats.py --check
step "Individual horse coats use stable source-bound identities and own only their material clones (T-2795)" \
  node tools/test_horse_appearance.mjs --check

step "Scoped teamster measurements retain every unmodified native fixture row and reject inventory drift (T-1789)" \
  node tools/test_human_fixture_scope.mjs --check

step "Charles's coat registration and real-parent controls refuse body drift after one serialized input bootstrap (T-1789)" \
  node tools/check_human_charles_coat.mjs --acquire-reviewed-parents -- python3 tools/human_charles_coat.py --check --then python3 tools/test_human_charles_coat_regeneration.py
step "Portable Charles wool maps preserve exact recolor ownership and existing macro fabric (T-1789)" \
  node tools/test_human_charles_coat.mjs
step "Actual Charles MASTER and canonical WEB metadata retain exact glTF defaults and sampling semantics (T-1789)" \
  node tools/test_human_charles_coat_defaults.mjs --check

step "Charles immutable inputs require the exact recipe/tree and trusted promisor before any acquisition (T-1789)" \
  node tools/test_human_charles_coat_inputs.mjs --check

# T-3931–T-3933: costly landmark fitting is an operator action, never a visitor
# boot task. These checks exercise the producer/HTTP boundary, actual decoding
# contracts, real head geometry ownership and exact anonymous-instance lifetime.
step "Six-view preparation preserves originals, rights, crops, smile metadata and atomic fitted output (T-3931)" \
  python3 tools/test_photo_template.py
step "Fitted face imports validate hashes, decoded bounds and a bounded device vault across all four years (T-3932)" \
  node tools/test_photo_template.mjs
step "Imported head geometry, textures and asynchronous actor leases retire without changing shared sources (T-3932)" \
  node tools/test_photo_appearance.mjs
step "Local face previews preserve historical identities and restore exact unnamed instances or period extras (T-3933)" \
  node tools/test_photo_town_preview.mjs

# T-4032: the Moon and the stars are computed, so they are checked against the almanacs
# they would be read off: the Naval Observatory's rise, set and lit fraction for Wolf Point
# on each scene's night, Espenak's phase instants, Meeus's worked examples.
step "The moon's rise, set and phase agree with the Naval Observatory and Espenak on every scene's night (T-4032)" \
  node tools/test_sky_ephemeris.mjs
step "The naked-eye star list holds its shape and its anchor stars (T-4032)" \
  python3 tools/build_bright_stars.py --check
# T-4162: the planets and the Moon's libration are held to JPL Horizons inside
# test_sky_ephemeris.mjs above; the Milky Way picture is held to its anchors here.
step "The Milky Way picture holds its band, its star clouds and rifts, and no bright star (T-4162)" \
  python3 tools/build_milky_way.py --check

step "1933 Sanborn registration and shore traces rederive from the dated readings (T-4039)" \
  python3 tools/register_century_progress_1933.py --check

step "Authored landmark plans agree with their builders (T-4086)" \
  node tools/build_landmark_interiors_1871.mjs --check
step "Crosby’s entry, tiers and raised stage work inside the landmark shell (T-4086)" \
  node --test tools/test_interiors_landmark.mjs
step "The Glessner House's rooms agree with their builder (T-4583)" \
  node tools/build_landmark_interiors_1904.mjs --check
step "The Glessner House's rooms stand in the house and are walked into from Prairie Avenue (T-4583)" \
  node --test tools/test_interiors_glessner.mjs

# T-4055, T-4057: an interior plan is checked against its own geometry and against the
# outside the town already draws (storey bands and bay kinds, ported and cross-checked
# with the Python generator); the anachronism gate keeps undated things out of a room.
step "Interior plans hold their contract, answer the outside and pass the anachronism gate (T-4055, T-4057)" \
  node --test tools/test_interiors_plan.mjs

# T-4062, T-4064, T-4065: every 1871 shop block is planned by the generator from its kit,
# footprint and storeys, and each plan is checked against the contract and its own outside.
step "Every 1871 shop block gets a plan that is reachable, stair-safe and answers its outside (T-4064, T-4065)" \
  node --test tools/test_interiors_generate.mjs

# T-4081: every 1871 house and cottage is planned by the house generator, centre-hall or
# front-parlour, and checked against the contract and its own outside.
starts_first step "Every 1871 house gets a plan that is reachable, stair-safe and answers its outside (T-4081)" \
  node --test tools/test_interiors_house.mjs

# T-4078: the rooms of a house, each sourced and rendered standalone (planned, furnished,
# dressed, modelled, assembled), and the kitchen ell with a servant's room or water closet over it.
step "Every room of an 1871 house is sourced and renders standalone; the kitchen ell is placed (T-4078)" \
  node --test tools/test_interiors_house_rooms.mjs

# T-4100: the 1904 Prairie Avenue houses are planned from shells the K01 generator still
# draws as committed.
step "The 1904 interiors' shells are what the K01 generator draws today (T-4100)" \
  python3 tools/interiors_shells_1904.py --check

# T-4084: every 1871 stable, shed, warehouse and works is planned as open floors with an
# open stair, and every kit is planned by exactly one generator.
step "Every 1871 stable, shed, warehouse and works that can be entered gets a plan (T-4084)" \
  node --test tools/test_interiors_works.mjs

# T-4079: the rooms of work (stalls, carriage floor, harness room, hay loft, hoist floor,
# factory floor, smithy, boiler room) are each sourced and built standalone, walkable.
step "Each 1871 room of work is sourced, furnished and walkable built on its own (T-4079)" \
  node --test tools/test_interiors_work_rooms.mjs

# T-4085: a generated 1871 interior whose building a registered 1868-9 Sanborn sheet draws
# with the same storeys, construction and use is lifted to inferred; the census counts them.
step "Generated 1871 interiors the 1868-9 Sanborn sheets agree with are inferred, and counted (T-4085)" \
  node --test tools/test_interiors_sanborn_lift.mjs

# T-4099: the 1835 town and the 1812 fort are planned from their own exteriors files, which
# the archetype generators must still draw as committed, with their own rooms and lists.
step "The 1835 interiors' exteriors file is what the archetype generators draw today (T-4099)" \
  python3 tools/interiors_exteriors.py --year 1835 --check
step "The 1812 interiors' exteriors file is what the archetype generators draw today (T-4099)" \
  python3 tools/interiors_exteriors.py --year 1812 --check
step "Every 1835 and 1812 building that can be entered gets a plan with rooms of its own year (T-4099)" \
  node --test tools/test_interiors_early.mjs
# T-4066: a plan is assembled into one BatchedMesh per material class, on a worker with the
# main thread as its fallback (the same bytes either way), held to T-4056's proposed budget.
step "Interior plans assemble into batched meshes within the interior budget, openings cut (T-4066)" \
  node --test tools/test_interiors_assemble.mjs
# T-4061: the critic harness's indoor anchors stand in the empty slice interior and look into
# it, the score sheet holds all eight axes at each, and every reference picture carries its
# source record and rights status.
step "Indoor critic anchors stand in the slice and every reference picture carries its source (T-4061)" \
  node --test tools/test_interiors_critic.mjs
# T-4067: a plan's floors, stairs and landings are walker decks; the real walker tours the slice
# building's rooms and flights at 390 x 780 and 1280 x 800 through no wall, nothing too low walked.
step "A plan's floors and stairs are walked room to room and floor to floor, through no wall (T-4067)" \
  node --test tools/test_interiors_walk.mjs
# T-4080: rooms that are not boxes: one plan of each shape (an L, a bay, an alcove, a closet, a
# chimney breast, coved, sloped and mansard ceilings, a double-height void, an archway and sliding
# doors) walked and drawn through its portals, and the houses' closets, breasts and double parlours.
step "One plan of each room shape walks cleanly and draws through its portals (T-4080)" \
  node --test tools/test_interiors_shapes.mjs
# T-4073: every room kind is furnished by rule from the period kit; doors, flights and the
# walk grid stay clear (every room and flight still reached), every piece graded and sourced.
step "Every room kind is furnished by rule, routes walked clear, every piece graded (T-4073)" \
  node --test tools/test_interiors_furnish.mjs
# T-4071: windows from inside: the glass the plan answers is the glass the town paints; every
# window of the slice is cut, sashed and barred inside where the street sees it; its dressing
# stands clear of the furniture; the sun through its panes falls in its rooms.
step "Every window of the slice reads alike from the street and the room, its dressing clear (T-4071)" \
  node --test tools/test_interiors_windows.mjs
# T-4074: every room is dressed (textiles, wall pieces, small objects, wear) from the dressing
# kit: no bare room, the slice's anchor rooms in all four layers, every fitting graded and past
# the anachronism gate, every route walked as the furnished plan walked it.
starts_first step "Every room is dressed with textiles, wall pieces, small objects and wear, none bare (T-4074)" \
  node --test tools/test_interiors_dress.mjs
# T-4116: every furniture and dressing piece kind placed has a model dated to its years, of the
# library's materials, checked against a recorded period reference; drawn instanced from the
# shared kit, the slice inside T-4056's phone allowances (kit 40 MiB, 60 draws, 150,000 triangles).
step "Every furniture and dressing piece has a dated, referenced model, drawn instanced inside the phone's allowances (T-4116)" \
  node --test tools/test_interiors_models.mjs
step "1871 landmark furniture detail levels rebuild from the credited models (T-4912)" \
  node tools/build_landmark_detail.mjs --check
# T-4083: every 1871 shop block is put to the use of the business its card names (firm, listing,
# sign, estimate): its street rooms furnished and dressed from that trade's recipe, the keeper's
# home above a small shop; the shop index the page reads is what the occupancy layer gives today.
step "Every 1871 shop is furnished for the trade its card names, the keeper living above (T-4083)" \
  node --test tools/test_interiors_business.mjs
# T-4098: 1871's interiors open district by district: every building of every district has a planner
# and plans (central business and river industry whole, every 8th building elsewhere).
step "Every 1871 district: its buildings enterable and planned, none failing (T-4098)" \
  node --test tools/test_interiors_districts.mjs
# T-4068: the door transition: a building prepared on a worker 40 m out, its stoop climbed, its
# leaf swung by Interact, the exposure eased street to room in a second, every crossing frame light.
step "From the street up the stoop, through the door and into the room, every frame light (T-4068)" \
  node --test tools/test_interiors_door.mjs
# T-4094, T-4095: the people of a building, each on free floor of the room their hour puts them in
# (the census over every kit: nobody in a wall, a piece, a flight or another), and a knock at the
# slice's front door brings one of them to it on a working day, nobody on the Sunday.
step "People indoors stand clear of walls and furniture; a knock brings one to the door (T-4094, T-4095)" \
  node --test tools/test_interiors_people.mjs
# The owner, 2026-12-25 ("he looks pretty white inside" / "i can also pivot outside a building"): a
# Camera modes view turned right round indoors ends in a room and behind no wall, floor or ceiling,
# and a figure that walks in off the street is drawn in the room's light (T-3553).
step "The Camera views stay inside the rooms, and the visitor's own figure takes their light (T-3553)" \
  node --test tools/test_camera1835_rooms.mjs
# T-4100: every 1904 Prairie Avenue K01 house is read from its generator into a shell and
# planned with its census; the houses that cannot be planned as drawn are named.
step "Every 1904 Prairie Avenue house walks inside with its census (T-4100)" \
  node --test tools/test_interiors_1904.mjs
# T-4069: portal culling: only the room the eye is in and the rooms seen through open portals are
# drawn; no ray from the floors meets a room culled, and the draws stay under the I02 ceiling.
step "Only the rooms seen through open portals are drawn, nothing in view culled, under the I02 ceiling (T-4069)" \
  node --test tools/test_interiors_cells.mjs
# T-4072: interior light: a probe grid baked a slice a frame, lamps by room kind and date, one
# box-projected reflection probe a room, the street's tone mapper; no clipped blacks or blown
# windows at the critic anchors, and the bake's time and memory on the phone profile.
step "Interior light from a probe grid, lamps and reflection probes; no clipped blacks or blown windows at the critic anchors (T-4072)" \
  node --test tools/test_interiors_light.mjs
# T-4096: every piece and fitting a room is furnished with, and its lamps, resolve their sources
# (copied into interiors/furniture/sources.json for the card); a look inside picks the piece it
# meets; Interact lights or puts out the lamps of the room the visitor stands in.
step "Inspect a room's furniture with its sources; light and put out its lamps (T-4096)" \
  node --test tools/test_interiors_inspect.mjs
# T-4070: inside, the street is drawn only through the windows and open doors (nothing seen through
# them culled), and the exterior's pictures nothing seen draws are let go: memory at or under the street's.
step "Inside, the street only through its openings; memory at or under the street's (T-4070)" \
  node --test tools/test_interiors_outlook.mjs
# T-4076/T-4077: the rooms behind the 1871 town's windows: an atlas of every room kind by day and by
# lamp, baked at publish inside the I02 budget; each window shows the kind its form's plans put
# there (the slice's, window for window, as inside); no new draw.
step "A room behind every 1871 window, the slice's as inside, lamplit at night, no new draw (T-4076, T-4077)" \
  node --test tools/test_interiors_fake_rooms.mjs
# T-4115: every surface the page draws takes base colour, normal and roughness from the materials
# library's layer (KTX2 arrays, or the masters as images), the window glass a period glass, and the
# textures inside T-4056's kit allowance at every tier.
step "Interior surfaces from the materials library at every tier, period glass, inside the kit allowance (T-4115)" \
  node --test tools/test_interiors_surfaces.mjs
# T-4056: one walkable interior's ceilings per 1871 device tier (memory_ceilings.json `interiors`):
# every kit's largest building, installed and lit, under its building and triangle ceilings, the
# kit's textures under the kit's, the fit onto the street's reading argued, the browser reading held.
step "One walkable interior is priced per 1871 tier: building, kit, draws and triangles (T-4056)" \
  node --test tools/test_interiors_ceilings.mjs
# T-4529 (Kevin, 2026-12-25, "i like this brick but when i look over it its pixely"): two faces drawn
# in one plane flicker through each other. No authored seat stands in another or through a wall, and no
# wall, trim or piece in the 14 landmarks and two buildings of every kit shares a plane with another.
step "Nothing in an 1871 room flickers: no seat stands in another, no two surfaces share a plane (T-4529)" \
  node --test tools/test_interiors_overlaps.mjs
# T-4060: the 1868-9 Sanborn sheets of the business district, pinned by street crossings
# to the 1871 plan's streets, only where the atlas's rights are cleared.
step "1868-9 Sanborn sheet registration rederives from its dated readings (T-4060)" \
  python3 tools/register_sanborn_1868_9.py --check
selftest "1868-9 Sanborn registration recovers a known fit and refuses uncleared or bad sheets (T-4060)" \
  python3 tools/register_sanborn_1868_9.py --self-test

step "Close garden and fair flowers keep their shape through bud and bloom" \
  node tools/test_living_flowers.mjs
step "Prairie fans and prostrate mats stay rooted in their recorded communities" \
  node tools/test_living_ground.mjs

step "Both fairs retain their credited photographs, measured controls and walkable views (T-4228)" \
  node tools/check_fair_photos.mjs
step "Exposition windows and entrances have depth in both detail tiers (T-4230)" \
  node tools/test_fair_openings.mjs
step "Both fairs' pavement meets the ground without raising the walking surface (T-4231)" \
  node tools/test_fair_paving.mjs
step "The 1893 fair's stone holds close up, its flat windows have sashes and its ground shows stones and tread (T-4621)" \
  node tools/test_surfaces_4621.mjs
step "The July 1 fair inventories keep the dated evidence and exclusions (T-4233)" \
  python3 tools/check_fair_dates.py
step "Dated exposition flags use the right stars for the day (T-4233)" \
  node tools/test_fair_dates.mjs
step "Fair arrivals update the ground and water before a frame is drawn (T-4232)" \
  node tools/test_fair_reach.mjs

step "Cairo shop shades, recessed counters and the street passage remain visible (T-4340)" \
  node tools/test_cairo_detail_1893.mjs
step "The Japanese and Indian displays have clear thresholds and distinct fronts (T-4340)" \
  node tools/test_bazaars_midway_1893.mjs
step "The Turkish Village retains its court displays and entrance passage (T-4340)" \
  node tools/test_turkish_midway_1893.mjs
step "The Donegal booths and Irish Industries gate leave the approaches clear (T-4340)" \
  node tools/test_irish_midway_1893.mjs
step "The Midway show entrances retain their signs and relief (T-4340)" \
  node tools/test_shows_midway_1893.mjs
step "The Paris café counters and liner entrance retain their depth (T-4340)" \
  node tools/test_paris_detail_1933.mjs
step "Show ticket windows and the Carter booth match their visitor views (T-4340)" \
  node tools/test_show_detail_1933.mjs
step "Visitors can walk between the games and see the food counters (T-4340)" \
  node tools/test_midway_counters_1933.mjs
step "The village arcade has open stalls and a closed tower end (T-4340)" \
  node tools/test_village_arcade_1933.mjs

step "Registry phases join dated survival decisions to the placed buildings (T-4342)" \
  python3 tools/test_structure_registry.py
step "July 1893 reuse distinguishes held sites and replaced buildings (T-4342)" \
  python3 tools/test_context_reuse_1893.py
step "Prairie carriage houses clear front lots, walks and alleys (T-4342)" \
  python3 tools/test_prairie_loans.py
step "Verify Woodlawn street numbers against the Lakeside directory (T-4344)" \
  python3 tools/test_woodlawn_addresses_1893.py
step "Walk both island cafés and check the eight Marine towers (T-4344)" \
  node tools/test_marine_cafe_1893.mjs

step "Indiana Avenue façades follow the lots around St Luke’s and the pumping station (T-4353)" \
  python3 tools/test_south_additions_1893.py
step "Check the New York, Pennsylvania and Texas elevations against period views (T-4354)" \
  node tools/test_first_states_1893.mjs
step "French, Swedish and Ottoman pavilions retain their individual entrances and skylines (T-4354)" \
  node tools/test_europe_1893.mjs

step "Haven School uses the 1885 replacement plan and entrance on Wabash (T-4374)" \
  node tools/test_haven_school_1893.mjs
step "California, Indiana and Virginia retain their photographed entrances and roof details (T-4375)" \
  node tools/test_state_houses_two_1893.mjs
step "Brazil, Guatemala and Venezuela follow their photographed elevations (T-4375)" \
  node tools/test_americas_1893.mjs
step "Nine 57th Street shops and four Stony Island returns retain their displays and clear walks (T-4376)" \
  node tools/test_gibbs_shops_1893.mjs

step "Woodlawn addresses and door paths agree with the survey (T-4335)" \
  python3 tools/test_woodlawn_lots_1893.py
step "Woodlawn house details fit their plots and stairs at both grades (T-4335)" \
  node tools/test_neighbor_1893.mjs
step "Walk the World’s Inn courts and Thomas Hotel stairs (T-4335)" \
  node tools/test_midway_hotels_1893.mjs
step "Prairie entrance heights agree with the borrowed exteriors (T-4336)" \
  python3 tools/build_prairie_stairs_1893.py --check
step "Climb the Prairie stairs and check the substitute fronts (T-4336)" \
  node tools/test_prairie_loans.mjs --stairs

step "Court windows, arch coffers and entrance proportions follow the 1893 photographs (T-4350)" \
  node tools/test_honor_views_1893.mjs
step "The Ho-o-den, Fisheries and Marine Café retain their galleries and roof details (T-4350)" \
  node tools/test_island_views_1893.mjs
step "The Ferris entrance and Midway concessions retain their measured street fronts (T-4350)" \
  node tools/test_plaisance_views_1893.mjs
step "The Hall of Science keeps its open railings and two-sided display (T-4350)" \
  node tools/test_science_views_1933.mjs
step "Flying Turns and its neighbors keep their signs, openings and walking space (T-4350)" \
  node tools/test_amusement_views_1933.mjs
step "Sky Ride entrances and observatory profiles remain visible at both detail settings (T-4350)" \
  node tools/test_lagoon_views_1933.mjs
step "The two Loop crowns have distinct profiles from the 1933 shore (T-4350)" \
  node tools/test_midcity_1933.mjs

step "The Machinery Hall gallery carries the six shafts and hood seen from the basin (T-4356)" \
  node tools/test_machinery_views_1893.mjs
step "The Golden Door keeps its stepped approach and paired kiosks (T-4356)" \
  node tools/test_golden_views_1893.mjs
step "The Fine Arts south galleries retain eleven columns and low end roofs (T-4356)" \
  node tools/test_palace_views_1893.mjs
step "The Adler entrance retains paired doors, a display case and fluted reveals (T-4356)" \
  node tools/test_adler_views_1933.mjs
step "The Travel and Transport entrance keeps the fan and its supporting lattice (T-4356)" \
  node tools/test_travel_views_1933.mjs
step "The General Motors south glazing stops below the roof at the curved return (T-4356)" \
  node tools/test_motors_views_1933.mjs

step "The intact Cold Storage House keeps its arcade, cupola and concentric entrance (T-4364)" \
  node tools/test_cold_views_1893.mjs
step "The Canadian pavilion has its three front doors, end entrances and tower lights (T-4364)" \
  node tools/test_canada_views_1893.mjs
step "The Forestry Building retains its tree columns and walkable veranda (T-4364)" \
  node tools/test_forestry_views_1893.mjs
step "The States Building retains paired openings, divided fields and shield clearances (T-4364)" \
  node tools/test_states_views_1933.mjs
step "The Glass Block Building keeps the stepped shaft, glass courses and entrance canopy (T-4364)" \
  node tools/test_glass_views_1933.mjs
step "Wings of a Century preserves the open stage, seat backs and staggered eaves (T-4364)" \
  node tools/test_pageant_views_1933.mjs

step "Fisheries preserves the portal colonnade and open gallery arches (T-4368)" \
  node tools/test_fisheries_views_1893.mjs
step "The Ho-o-den keeps its east gable and covered links (T-4368)" \
  node tools/test_japan_views_1893.mjs
step "The Illinois Building keeps its stepped entrance, dome and lantern (T-4368)" \
  node tools/test_illinois_views_1893.mjs
step "The Hall of Science retains eleven balcony recesses and the court relief (T-4369)" \
  node tools/test_science_court_views_1933.mjs
step "The flower show entrance keeps the trellis walk and the photographed sign (T-4369)" \
  node tools/test_horticulture_views_1933.mjs
step "Chrysler Motors keeps the stepped pylons and recessed display windows (T-4369)" \
  node tools/test_chrysler_views_1933.mjs
step "The Chrysler test cars' drivers hold the wheel as it turns through the curves (T-4411)" \
  node tools/test_chrysler_driver_grip.mjs

step "The Hall of Religion keeps the stepped opening and shaded east windows (T-4389)" \
  node tools/test_lagoon_temples_1933.mjs
step "Visitors can climb and descend all four General Exhibits ramps (T-4389)" \
  node tools/test_gallery_walks_1933.mjs

# T-4416: added at the end so the steps declared before them keep their --part k/N slots
# (each part runs every N-th step in declared order; two steps added mid-list moved
# every later step two slots, and part 3 then ran past the 900 s cap three times).
step "1893 heard: the fair's crowd and feet from the people drawn, launches under way, the Midway's villages and barkers by place and hour, each band's own programme from its own stand (on other days one from its own books), and the fireworks' reports late by distance (T-4416, T-4428, T-4431)" \
  node --test tools/test_fair_audio_1893.mjs
step "1893 lit after dark: cornice and dome lamps near Barrett's counts, the Basin's lamp line, arc posts, bridge lamps, the Midway's fronts, the searchlights and the Ferris Wheel's 1,540 lamps, the Wooded Island's posts, the battleship Illinois's two lights and lanterns, and the halls' own lamps through their glass, on the evenings the fair kept open (T-4416, T-4428, T-4441)" \
  node tools/test_fair_illumination_1893.mjs
step "1893 fireworks: on the named nights and twice a week from July, from a platform in the lake off Manufactures, each burst on a report in the recording heard with it, its set pieces (the fire portrait, the arms, the flag, the wheel, jerbs and fire buoys) lit in their spans, none drawn with motion reduced (T-4428, T-4431)" \
  node tools/test_fireworks_1893.mjs
step "1893 small attractions: the model Eiffel Tower, the Siam pavilion, the squatter's hut, the Ferris power house and the Rolling Chair office stand on their traced plans, face their fronts, keep inside their walls and have their sources' sizes; the rolling chair stations stand on the paving clear of the walkers with their attendants, and Buffalo Bill's stands fill at show hours (T-4427, T-4431)" \
  node tools/test_fair_attractions_1893.mjs
# T-4433: also at the end, for the same reason.
step "1893 peoples' villages and the whaler Progress stand in their handbook squares on dry ground off walks, halls and the trestle, the Progress afloat with a gangway to the bank (T-4433)" \
  node tools/test_peoples_villages_1893.mjs
# T-4439: also at the end, for the same reason.
step "1893 Battleship Illinois in her handbook square at her printed size, afloat inside the Naval Pier with a gangway from it to her deck; the three caravels afloat at their quays from 7 July, their gangways landing; the Viking's trip clear of the ship and her pier (T-4439)" \
  node tools/test_naval_1893.mjs

# Two 1893 checks that ran only by hand went red on dev after the walk joins of T-4406
# (a stair path under each Intramural stair foot) and the trodden corners of T-4417 (a
# short cut through a surveyed plate-72 tree). Added at the end, for the slots' sake.
step "1893 foreign courts: plate trees stand clear of every walk, each stair has a connected footway, the photo stations see their buildings (T-4406, T-4417)" \
  python3 tools/check_foreign_approaches_1893.py
step "1893 north walk: dry from Stony Island to North Inlet, every Intramural stair's low end clear of the walks, headroom under the track (T-4406)" \
  node tools/test_north_walk_1893.mjs

# T-4440: every 1904 Prairie Avenue house is walked into in the page: planned in the page's frame
# (the shells' is mirrored), placed where buildings.js draws the house, its front door at the
# house's own front door. Added at the end to keep earlier steps in their --part k/N slots.
step "Every 1904 Prairie Avenue house opens at its own front door, placed turned and never mirrored (T-4440)" \
  node --test tools/test_interiors_1904_entry.mjs

# T-4326: the people's level costs and GPU uploads. Added at the end to keep earlier steps
# in their --part k/N slots.
step "Every coarser human level draws no more than the finer one, or carries its measured exception (T-4326)" \
  node tools/human_lod_cost_report.mjs --check
step "The human level-cost report reads a GLB's draws, skinning and pictures, and refuses an unexcused coarser level (T-4326)" \
  node tools/test_human_lod_cost_report.mjs
step "People's GPU uploads level off within 5% over a ten-lap walk, no picture is held twice, and duplicate uploads are counted (T-4326)" \
  node tools/test_human_upload_ledger.mjs
# T-4325: a busy street's people, timed pass by pass; at the end to keep the --part k/N slots.
step "A busy street of 40 people poses and builds the same with the per-pass clock on or off, allocates under a ceiling a posed figure each frame, no build turn passes its 3 ms budget once its steps are learnt, and a body's height measured in slices is exact (T-4325)" \
  node tools/test_human_stalls.mjs
# T-4292: nearby photo-face pages beside test_photo_face_rollout.mjs's single-page proof. Added at
# the end to keep earlier steps in their --part k/N slots.
step "Nearby face pages: four held through twenty swaps with no repeat upload on a capable computer, one page on a limited device, eviction, failure and context restore (T-4292)" \
  node tools/test_photo_face_pages.mjs
step "1893 Wooded Island lamp posts: the 101 posts' places along the main paths and the other 29 along the lesser paths are derived from the island's walks (T-4441)" \
  python3 tools/lay_island_lamps_1893.py --check
# T-4293 (People H07): the build queue predicts who the camera is about to meet. Added at the end
# to keep earlier steps in their --part k/N slots. The walk is a modelled 30 Hz clock (about 30 s).
step "The camera's track ranks figures nearest-visible first, sooner for one about to be met, a host first; levels are prepared ahead a few at a time, never on Light or a busy queue, and let go when the camera turns away (T-4293)" \
  node tools/test_human_approach.mjs
step "A scripted walk past a street of people: no stand-in inside 10 m and 99% requested detail inside 20 m on the warm lap, levels prepared ahead drawn, stale builds let go on a look back, Light prepares nothing (T-4293)" \
  node tools/test_people_approach.mjs --quick

# T-4312 (People H27): the reference motion library's manifest, its comparison of the procedural
# gait with the embedded clips and the published gait tables, and the harness's own tests. Added
# at the end to keep earlier steps in their --part k/N slots.
step "The reference motion library names six profiles, re-reads every embedded clip it claims, keeps rights honest and lets no clip be approved without cleared rights, a shared-rig fit, contacts within one 60 Hz frame and a closed loop (T-4312)" \
  python3 tools/motion_library.py --check
selftest "…and a missing profile, a marker outside its clip, unknown rights, an unfitted or unmeasured approval, a wrong export and a stale baseline are refused (T-4312)" \
  python3 tools/motion_library.py --self-test
step "The procedural gait and the embedded clips re-measure as committed: contacts, loop continuity and knee curves for six profiles at 60 Hz (T-4312)" \
  node tools/motion_reference_compare.mjs --check
step "The motion comparison harness pairs markers to the frame, catches an open loop and a wrap jump, and measures a reference clip dropped in on its own body (T-4312)" \
  node tools/test_motion_reference_compare.mjs

step "1893 west fork of the Midway keeps both walks and the two Vienna Café stairs clear (T-4464)" \
  node tools/test_west_fork_1893.mjs
step "Lowney’s 1893 shop retains an open columned walk and a recessed glazing line (T-4465)" \
  node tools/test_lowney_1893.mjs
step "1893 Choral Hall has four flights and sixteen reachable doors (T-4466)" \
  node tools/test_choral_hall_1893.mjs
step "1893 Court of Honor: Music Hall and the Casino, plain staff walls, the Terminal yard's cinders, the Peristyle bridge's balustrade (T-4615)" \
  node tools/test_court_4615.mjs
step "1893 Merchant Tailors keeps the public bridge approach and both stairways clear (T-4467)" \
  node tools/test_merchant_tailors_1893.mjs
step "1893 Horticulture has layered glazing and accessible pond entrances (T-4468)" \
  node tools/test_pond_entrances_1893.mjs

# T-4305 (people audit H19): every upgraded face before rollout, in every era and catalogue. Reuses
# photo_people.py's year audit (T-3861) and photo-town-preview.js's visitor protections (T-3931..3933).
# Added at the end to keep earlier steps in their --part k/N slots.
step "Every upgraded face resolves to permitted sources and a label, no adult face reaches a child, no personal or visitor face is replaced, nothing inferred is graded verified, and unattested ages and rights confirmations stay declared open (T-4305)" \
  node tools/audit_likeness_provenance.mjs --check
step "The likeness provenance audit refuses an adult face on a child, a lost override, an overclaimed grade, an uncleared or unlabelled source and a silently dropped uncertainty (T-4305)" \
  node tools/test_audit_likeness_provenance.mjs

# T-4291 (People H05): a strong computer's people on the existing Ultra; switching back restores
# Full, Balanced and Light exactly. Added at the end to keep earlier steps in their --part k/N slots.
step "People on Ultra: only a strong computer drawing Ultra takes the people's own budget, never a phone or touch device; switching back restores every tier and Full's figure at 28.55 m (T-4291)" \
  node tools/test_people_ultra_budget.mjs

# T-4455: building a figure leaves its shared GLTF as it was (bytes, transforms, binds, morph
# weights); the busy street's same-parse runs are in test_human_stalls.mjs above. Added at the
# end to keep earlier steps in their --part k/N slots.
step "Building any number of figures from one parsed GLTF leaves its geometry, transforms, binds and morph weights as readied; the same person is the same figure whoever came first (T-4455)" \
  node tools/test_human_source_untouched.mjs

step "All 17 audited fair walks clear their gates, rails, landings and facades both ways in Full and Light (T-4491 to T-4495)" \
  node tools/test_fair_routes_1893.mjs --audit

# T-4313 (People H28): landing and release by step on real bodies (CPU, about 30 s): no sole
# skimming in before its plant or dragged at toe-off, stance drift and p95 penetration within the
# acceptance, the cadence and the step lengths kept; and the metric's own cases. Added at the end
# to keep earlier steps in their --part k/N slots. Round a 90 degree corner too since H28's second
# part: the swing's spot and heading held in the world as the body turns.
step "Straight and 90 degree corner walks at 30, 60 and 120 Hz land each heel onto its spot and lift each toe off it: no sweep over 10 mm, stance drift at most 10 mm, p95 penetration at most 5 mm, cadence and step lengths kept (T-4313)" \
  node tools/qa_human_landing.mjs --check
step "The landing metric tells a steep landing from a skim, a lifted toe from a dragged one, a swing pass from a slip, and takes penetration percentiles over contact frames only (T-4313)" \
  node tools/test_human_landing_metrics.mjs

# T-4323 (People H38): every person takes the sun's shade where they stand, at every distance they
# are drawn: a built figure's every piece (hair, hat, spectacles too) and the crowd's bodies, cards
# and loads; casting unchanged, a hat's only with its body. Added at the end to keep earlier steps
# in their --part k/N slots.
step "A person walked from 2 m to 300 m takes the sun's shade at every step, built figure or crowd, hat and hair with the face; casting is unchanged and no hat casts without its body (T-4323)" \
  node tools/test_figure_shade_h38.mjs

# T-4321 (People H36): entrances and exits at plain, opening and blocked doors, cycle by cycle on a
# modelled 30 Hz clock (about 1 s). Added at the end to keep earlier steps in their --part k/N slots.
step "Forty-four entries and exits at plain, swinging, mouthed, busy and stuck doors and for jaunt castmates: nobody in sight vanishes, appears, walks through a shut leaf, meets another on the way, is drawn twice or comes out after the door opened (T-4321)" \
  node tools/test_people_door_cycles.mjs

# T-4322 (People H37): a talk's turns as conversation (group-talk.js, wired by main.js into
# human-days.js and human-duties.js): addressees, pauses, cut-ins by the one spoken to, glances
# away, nods one at a time, large companies split into conversations of two to four, and the
# town's talks not starting together. Node only, about 3 s. Added at the end to keep earlier
# steps in their --part k/N slots.
step "Talks have an addressee each turn, pauses and cut-ins only by the one spoken to, no stare over 4.5 s, nods one at a time, conversations of two to four, and the town's talks starting at their own moments (T-4322)" \
  node tools/test_group_talk.mjs

# T-4310 (People H25): hanging cloth with weight on real bodies (CPU), one step a role so the pool
# spreads them (about 20 s each): a start-stop, a turn, stairs up and down on each lead leg, a
# bench and raised arms, four repeats each at 30, 60 and 120 Hz: hem p95 divergence under 2 cm
# across rates, no sustained penetration, back on the drape after a stop, no pop. The acceptance's
# 20 repeats a role is the tool without --repeats (about 11 minutes, in the PR). Added at the end
# to keep earlier steps in their --part k/N slots.
step "Hanging cloth with weight: Frances Glessner's skirt through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 glessner_frances_m_1904
step "Hanging cloth with weight: the maid's skirt and apron through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 reynolds_mary_1904_maid
step "Hanging cloth with weight: the cook's skirt and apron through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 williamson_mattie_1904_cook_study
step "Hanging cloth with weight: the coachman's livery coat through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 nelson_charles_1904_coachman
step "Hanging cloth with weight: John Glessner's frock coat through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 glessner_john_j_1904
step "Hanging cloth with weight: the 1812 private's coat tails through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 private_first_infantry_1812
step "Hanging cloth with weight: the Potawatomi man's shirt and blanket through starts, turns, stairs, a bench and raised arms at 30, 60 and 120 Hz, within 2 cm across rates, no leg through it, back on the drape, no pop (T-4310)" \
  node tools/qa_human_cloth_weight.mjs --check --repeats 4 potawatomi_man_1812

# T-4318 (People H33): the same person on both sides of every hand-over (CPU, about 10 s). A crowd
# walker's whole figure is dealt the dress, complexion, hair colour and stature its shared body and
# card are drawn in, across every 1871 townsperson and 1904 Prairie dress a walker can wear; and on
# real figures twenty crossings each way of the near and far boundaries change no colour. Added at
# the end to keep earlier steps in their --part k/N slots.
step "A crowd walker keeps their clothes, skin, hair and stature as whole figure, middle body and card, twenty crossings each way of both boundaries with the eye reversing (T-4318)" \
  node tools/test_crowd_handoff_looks.mjs

# T-4308 (People H22): collars, cuffs, neckwear and apron bibs through a turn, a deep breath and
# three reaches, on John, Mary, Patrick, Kate the cook, the 1812 private and Peck, at the levels
# seen at 1.5, 3 and 10 m on every tier (CPU, about 2.5 min); stripe direction from fabric.js's own
# mapping. Round 8: John's standing collar keeps room under his chin and the neck does not come
# out through its top edge (CHIN, NECK), and an arm swung across a bib is counted apart from
# the bodice under it (ACROSS). Added at the end to keep earlier steps in their --part k/N slots.
starts_first step "Collars, cuffs, neckwear and apron bibs on six roles hold through a turn, a deep breath and a reach at 1.5, 3 and 10 m on every tier: nothing comes through, lifts off or creases sharp past its bound or its record; a standing collar keeps room under the chin; a tie's figures never striped, stripes lengthwise on the trunk (T-4308)" \
  node tools/test_human_neckwear_motion.mjs
# T-4315 (People H30): heel and toe traced over the real ground queries (1904 stoop treads, the 1812
# bank, an 1871 plank-walk edge) both ways for four bodies. Added at the end to keep earlier steps
# in their --part k/N slots.
step "Each foot on its own ground: a planted shoe's gap and penetration at most 10 mm (p95) on real treads, slopes and plank edges both ways, no root jump over 40 mm a frame, crowd walkers read the walk ahead, and the 1812 runner stands on the ground (T-4315)" \
  node tools/test_human_ground_trace.mjs
# T-4327 (People H42): the frame governor and the crowd's extra detail share one detail stager.
# Shedding is never held; a raise waits while the other's change settles and backs off after
# failing; a failed 60 fps probe doubles the wait to the next. Synthetic frame times in Node, under
# a second. Added at the end to keep earlier steps in their --part k/N slots.
step "Under changing GPU load the governor and the crowd shed at once, settle on a boundary machine instead of see-sawing, stage their raises, stay neutral at idle and under Fixed, keep the tier's population and pose the speaker every frame (T-4327)" \
  node tools/test_detail_stager.mjs
# T-4316 (People H31): each person's own bearing (counter-rotation, head steadiness, breath by age
# and build), the trunk balancing what is carried, ten simultaneous walkers inside the cadence and
# pelvis reference ranges, and a 45 s waiting group with no neighbours on the same gesture on the
# same beat (CPU, a few seconds). Added at the end to keep earlier steps in their --part k/N slots.
# Round 2: a load shortens the step (cadence up at a set pace), slows the pace and widens the base,
# the free arm swings less and is held out; a slope is read from the way and shortens the step and
# leans the trunk; each person's own base; the garrison's musket is a load.
step "Each person carries their own bearing: a load leans the trunk with the eyes level and the feet still and changes the step, pace and free arm, a slope changes the walk, ten walkers keep cadence and pelvis travel in range, and a 45 s waiting group has no neighbours on the same gesture on the same beat (T-4316)" \
  node tools/test_human_bearing.mjs
# T-4324 (People H39): the strand-card edge switch (?hairedge=filtered) leaves today's hair as it
# is, touches only the multisampled canvas, and the deterministic flicker model (not a GPU reading,
# about 30 s) cuts resolved strands' tracked edge flicker by 30 % at 1440p and 4K without blur or
# thickening. Added at the end to keep earlier steps in their --part k/N slots.
step "Hair cards: today's edge is untouched by default; ?hairedge=filtered changes only the multisampled canvas with one shared program and no frame history, and the model cuts resolved strands' tracked edge flicker by at least 30 % at 1440p and 4K with no added blur or thickening (T-4324)" \
  node tools/test_human_strand_edge.mjs
# T-4307 (People H21): every rider's hands closed on the reins at 60 Hz from pickup through
# release, on the real bodies at lod1 and lod2 (CPU skin, about 20 s): p95 palm-to-rein error
# under 10 mm, no inverted palm, open rein hand, missed handoff, knuckle through the rein or
# fingertip through the palm; finger bends and the wrist within range. Added at the end to keep
# earlier steps in their --part k/N slots.
step "Riders' hands close on the reins: rein in the palm (p95 under 10 mm), palms in and thumbs up, every finger on the rein, nothing through the rein or the palm, from pickup at 60 Hz to release, on every riding body at both riding levels (T-4307)" \
  node tools/test_rein_grip.mjs
# T-4306 (People H20): wrists, shoulders and weight-bearing joints on all 35 bodies at four levels
# (CPU, about 15 s): every skin keeps 56 joints and binds its clips; human-joints.js gives the forearm
# its share of a hand's turn without moving a hand, lifts every turned wrist and the worse of wrist
# and elbow, and pulls out no spike; the collapses it leaves are printed. Added at the end to keep
# earlier steps in their --part k/N slots.
step "A palm turned 100 degrees down or up shares the turn with the forearm: every hand kept to 0.01 mm, every turned wrist and the forearm's worse joint lifted, no new spike, 56 joints and every clip bound on 35 bodies at four levels (T-4306)" \
  node tools/test_human_joints.mjs
# T-4314 (People H29): starts, stops and pivots carry momentum, replayed on the real locomotion
# (humans.js followPath, human-gait.js, human-life.js) at 30, 60 and 120 Hz. Added at the end to
# keep earlier steps in their --part k/N slots.
step "Starts, stops and pivots carry momentum: 45, 90 and 180 degree turns, a door stop, a false start, a redirect and an interrupted walk at 30, 60 and 120 Hz end within 5 cm, with no planted spin, double step, skating stance, snapped pose or single-frame jump (T-4314)" \
  node tools/qa_people_momentum.mjs --check
# T-4309 (People H24): wool, cotton, silk, felt and leather under one identical moving light,
# drawn with fabric.js's own numbers through three r185's lighting in node (its plain-cloth GLSL
# must be the statements the port evaluates; about 60 s): every pair of the five apart by 2 L* at
# equal mid and dark albedo, a black silk facing told from its wool coat, brass drawn as metal, and
# a slow pan's aliasing under 0.5 L* from 0.5 to 20 mm a pixel. Not a human review. Added at the
# end to keep earlier steps in their --part k/N slots.
step "Wool, cotton, silk, felt and leather under one moving light: every pair apart by 2 L* at equal mid and dark albedo, a black silk lapel told from its wool coat, brass drawn as metal, and a slow pan's aliasing under 0.5 L* RMS from 0.5 to 20 mm a pixel (T-4309)" \
  node tools/test_fabric_swatches.mjs

# T-4299 (People H13): eyes, lids, head and shoulders together among other people, on the real
# bodies' fitted eyes through human-life.js and group-talk.js (CPU, 10-25 s): a two-person
# dialogue, a visitor passing three waiting at a kerb and a talking group of four, 30 s each at 60
# and 30 Hz. Added at the end to keep earlier steps in their --part k/N slots.
step "Eyelines among people: a dialogue, a passing visitor and a talking group of four (a girl among them) hold each other's eyes within 3 degrees, with no eye faster than a saccade, no dart away and back, no head going back and forth, no two blinks in step, and bystanders looking at a passing visitor under 40 % of the time on average and seldom all at once, at 60 and 30 Hz (T-4299)" \
  node tools/test_human_gaze_scenes.mjs

# T-4328 (People H43): each person's clothes take the weather by cloth, work and time out of doors
# (garment-weather.js), replayed in Node (about 40 s): a worker and a passerby dry, in the rain and
# recovering, the same at 30, 60 and 120 Hz, no frame-to-frame pop on the state or the drawn colour,
# no damp indoors without cause, cloths told apart wet, 400 people's stains not repeated. Added at
# the end to keep earlier steps in their --part k/N slots.
step "People's clothes take the weather by cloth and work: a worker and a passerby dry, wet and drying the same at 30, 60 and 120 Hz with no frame-to-frame pop, no damp indoors without cause, seven cloths told apart wet, mud outlasting the damp and 400 people's stains not repeated (T-4328)" \
  node tools/test_garment_weather_h43.mjs

# T-4298 (People H12): the eyes seated in their lids, on every shipped head at four levels (CPU,
# no WebGL, about 3-7 min): shut lids show no eye from nine views at 1 m and 3 m (LOD1 at 8 and
# 12 m), the shut gap and margin contact, the open margin outside its globe and no iris or globe
# in front of the skin at LOD0/LOD1 across nine gaze targets and every lid (the varied lids seated
# on their globes, the globes drawing back through a blink), poke-through ratchet, lash, spectacles
# and hat clearance. Added at the end to keep earlier steps in their --part k/N slots.
starts_first step "Eyes seated in their lids: shut lids show no eye from nine views at 1 m and 3 m, open and shut margins outside the globe, no iris or globe in front of the lids across nine gaze targets and every lid, no lash in a globe, spectacles and hats clear, on every shipped head at four levels (T-4298)" \
  node tools/test_human_eye_seat.mjs

# T-4295 (People H09): every fitted head's eyes, nose, mouth and chin measured against its documented
# views as a share of head width, reprojected from the shipped kit (CPU, about 10 s); the study
# data/humans/studies/head_fit_views_h09.json names the views each head lacks. Then the blink,
# smile, laugh and jaw-open extremes on every shipped body and fitted face (CPU skin, about 2 min).
# Added at the end to keep earlier steps in their --part k/N slots.
step "Fitted heads reproduce their front fits and documented profiles from the shipped kit, and the head-shape study (features as a share of head width, missing views) is current (T-4295)" \
  node tools/head_fit_views.mjs --check
step "Faces blink, smile, laugh and open the jaw with no seam over 0.1 mm, both sides moving alike and both lids shutting alike, on every shipped body and fitted face (T-4295)" \
  node tools/test_head_expression_seams.mjs

# T-4311 (People H26): riders measured on the body, not the target (CPU skin, about 55 s): every
# riding body at both riding levels through the sit and a stride of each pace keeps its hips
# within 15 mm of where they sit on the drawn seat leather (how deep they sit is only guarded:
# see the test's header) and each foot's ball on its tread; a
# woman riding aside, drawn from five sides, shows none of her legs through the habit, and the
# habit before T-4311 is still caught at lod2 (52 px). Added at the end to keep earlier steps in
# their --part k/N slots.
step "Riders measured on the body: hips move no more than 15 mm against the drawn seat leather and each foot stays on its tread from sit through walk, trot, canter and gallop at both riding levels, and no leg shows through a side-saddle habit from five sides (T-4311)" \
  node tools/test_seated_fit.mjs

# T-4322 (People H37): people walking together keep one pace side by side (group-pace.js), and in
# 1835 and 1871 people out talking at their doors stand in knots of three to six (street-knots.js),
# in Node with real HumanActor figures and the real towns (about 10 s): an outing of two before and
# after, knots in the 1835 and 1871 towns with no place in a building, a knot built from the crowd
# talking one speaker a conversation and going in one by one. Not a visual review. Added at the end
# to keep earlier steps in their --part k/N slots.
step "Groups respond to one another: two walking together stay side by side at one pace past passers-by (single file 96 s before), and 1835's and 1871's people out at their doors stand in knots of three to six that talk one speaker a conversation and break up one by one, no place in a building (T-4322)" \
  node tools/test_group_pace_knots.mjs

step "Fabric holds its seams, bends, settles and responds consistently across frame rates (T-4544)" \
  node tools/test_human_fabric_solver.mjs
step "All six wardrobes attach cloth to the right seams, with matching borders (T-4544)" \
  node tools/test_garment_cuts.mjs
step "Animated clothes follow turns and stops, change to a seated lap and release private geometry (T-4544)" \
  node tools/test_human_garments.mjs

step "Grandstand audiences keep their seats on approach, enter by party, watch, turn, eat and leave on the show clock (T-4568)" \
  node tools/test_stand_audience.mjs
# T-4307 (People H21, round 2): the hands on tools, baskets and the hoe at 60 Hz on the real humans.js
# figure (two 1904 bodies, ten kinds of work, CPU skin, about 30 s): every hand the work puts on a
# handle finds it, and letting the work go the hands come off as its weight eases (they jumped
# 6-60 cm in one frame). The rein grip's palm-contact numbers are printed for the power grip, not
# yet gated (--strict). Added at the end to keep earlier steps in their --part k/N slots.
step "Hands on tools and baskets: every hand the work puts on a handle finds it, and letting the work go the hands come off as the work eases, no jump in a frame, on the hoe, rake, broom, axe, pestle, ladle, shovel, hammer, rug beater and basket (T-4307)" \
  node tools/test_tool_grip.mjs

# T-4293 (People H07, round 6): a jaunt tells the people's build queue its leg's route and the
# next stop's speaker (tour-approach.js). Added at the end to keep earlier steps in their --part
# k/N slots. The real jaunts.js controller, then a modelled 30 Hz ride round a corner (about 25 s).
step "A jaunt feeds the people's build queue its leg's route and next speaker: the speaker is drawn at the nearest level before their words start, no less detail on the leg, Light prepares nothing (T-4293)" \
  node tools/test_tour_approach.mjs --quick

# T-4323 (People H38): on the 1871 fire night the burning district's glow is one chunk and one
# uniform pair (figure-glow.js) taken by the crowd and by every street figure alike, so a walker
# keeps their brightness where crowd-walkers.js hands them to a whole figure and back (Node, about
# 1 s). Added at the end to keep earlier steps in their --part k/N slots.
step "A fire-night walker coming in to 2 m and out again keeps the same light at both crowd hand-overs: whole figures and the crowd take one glow from one uniform, the crowd's shaders unchanged (T-4323)" \
  node tools/test_figure_glow_h38.mjs

# T-4317 (People H32), T-3553 P6: a basket set down shows in no tier of the crowd. The 1904 errand
# body's market basket and cloth are carried pieces that keep their own points in the shared body;
# the ten maids who set it down leave it out of the middle body (dressSlots flag 2) and hold no
# empty fist as whole figures, and a carrier's basket stays in her hand, above the ground, the same
# on both sides of ten crossings each way of both boundaries (about 6 s). Not a visual review; the
# far card still shows it. Added at the end to keep earlier steps in their --part k/N slots.
step "A set-down basket shows in no crowd tier: the maids who set it down leave it out of the middle body and hold no empty fist, and a carrier's basket stays in her hand and above the ground on both sides of ten crossings each way (T-4317)" \
  node tools/test_crowd_basket.mjs

# T-4324 (People H39, round 2): the spectacle-rim and lace edge switches (?rimedge=filtered,
# ?laceedge=filtered) leave today's spectacles and lace as they are, change only the multisampled
# canvas's sub-pixel wires and lace-trimmed garments, and the deterministic model (not a GPU reading,
# about 25 s) cuts their changed cases' tracked edge flicker by 30 % at 1440p and 4K without blur or
# thickening; fingers are measured and left alone. Added at the end to keep earlier steps in their
# --part k/N slots.
step "Spectacle rims and lace: today's are untouched by default; ?rimedge=filtered widens only sub-pixel wires on the multisampled canvas at the opacity that keeps their coverage, ?laceedge=filtered filters only lace-trimmed garments with fabric.js unedited, no frame history, and the model cuts their tracked edge flicker by at least 30 % at 1440p and 4K with no added blur or thickening; fingers unchanged (T-4324)" \
  node tools/test_human_thin_edge.mjs

# T-4598: the lagoon's floodlit fronts (shore-1933.js FRONTS) are worked out from the surveyed
# footprints by tools/shore_fronts_1933.mjs; a footprint or floodlight change that leaves the
# table behind fails here. Added at the end to keep earlier steps in their --part k/N slots.
step "1933 lagoon: the floodlit fronts whose light the water carries are the ones the footprints give (T-4598)" \
  node tools/shore_fronts_1933.mjs --check

step "1933 small city pieces, rails and walks near the eye are all drawn, each once, and the far ones are not (T-4609)" \
  node tools/test_reach_1933.mjs

# Round 9 (T-4600, T-4603, T-4604, T-4608): the new 1933 modules' own tests, each a second or
# two, and the Greyhound lanes' clearance (the planting of T-4608 stood in them until the
# fold). Added at the end to keep earlier steps in their --part k/N slots.
step "1933 Belgian and Moroccan villages stand on their plots, clear of each other and of the walks into them (T-4600)" \
  node tools/test_villages_1933.mjs
step "1933 Fort Dearborn, the Lincoln group and the Sinclair rock keep their logs, openings and outlines (T-4604)" \
  node tools/test_history_group_1933.mjs
step "1933 south end: the exhibited trains, Home Planning, Johns-Manville and the Air Show keep their fronts (T-4603)" \
  node tools/test_south_fronts_1933.mjs
step "1933 hall borders, hedges and beds keep off walks, doors and stands (T-4608)" \
  node tools/test_fair_grounds_1933.mjs
step "1933 Greyhound lanes are clear of every wall, post and planting along both circuits (T-4575, T-4608)" \
  node tools/test_bus_service_1933.mjs

# T-4310 (People H25): the coachman's underarm with his arms raised (CPU, about 7 s). Raised forward
# and out to the side, elbow straight and bent, nothing that lay under the livery coat at bind (his
# skin, his shirt) shows at either armpit by more than 8 mm2 at LOD0 (human-pits.js CAP sinks the
# skin over the shoulder under a close-cut coat). LOD1 is reported. Added at the end to keep earlier
# steps in their --part k/N slots.
step "The coachman's underarm with his arms raised forward and out to the side: nothing under his livery coat shows at either armpit by more than 8 mm2 up close (T-4310)" \
  node tools/qa_human_underarm_raise.mjs --check
# T-4323 (People H38): every person drawn stands on the ground (figure-contact.js): a contact shade at
# the feet at every distance, indoors and out, and a shadow of their own on sunlit ground where the
# body casts nothing into the sun's map; one draw. The patch against the vendored three, the shapes,
# the layer, the 30 m casting edge and the wiring (Node, about 2 s). Added at the end to keep earlier
# steps in their --part k/N slots.
step "Every person drawn stands on the ground: one draw lays a contact shade at the feet of whole figures, the crowd and the people indoors, and its own shadow on sunlit ground only where the body casts none, the same shade across the 30 m casting edge (T-4323)" \
  node tools/test_figure_contact_h38.mjs

# T-4579: the 1835 town's buildings are walked into in the page: each planned from its exteriors
# record by early.mjs on the worker, placed where buildings.js draws its model (footprint.centre_uv,
# the plan's front on the GLB's -z), and furnished. Added at the end to keep earlier steps in their
# --part k/N slots.
step "The 1835 buildings open to walk into, each placed on its own model and furnished (T-4579)" \
  node --test tools/test_interiors_early_entry.mjs

# T-4294 (People H08): the close-up look (human-closeup.js) is what everyone's near levels wear by
# the owner's ruling of 25 December 2026, with ?closeup=today for the look before. It lays each
# piece once on the geometry figures share (lids, hair edge, a collar's ease as an offset of its
# own), never writes a shared position, takes its work in build steps of its own and is wired
# after the hair and cloth, before the eyes are fitted. Added at the end to keep earlier steps in
# their --part k/N slots.
step "Close-up look: on for everyone's near levels (?closeup=today for the look before), each piece laid once on shared geometry with no position written, the next figure of a body finding it done, collars eased to their gap, covered scalp told from bare skin, wired in steps of its own after hair and cloth and before the eyes (T-4294)" \
  node tools/test_human_closeup.mjs

# T-4292 (People H06), Mac check 2026-12-24: face pages in a dense crowd. Four cases, one per cause
# of the 1871 fire route's churn (prefetch flicker, fourth and fifth trading places, the 6 m edge, a
# head out of view for a few frames), then three modelled three-minute crowds gated on repeat
# uploads AND the share of faces within 3 m drawn sharp, under the 28 MB cap (Node, about 2 s).
# Added at the end to keep earlier steps in their --part k/N slots.
step "Face pages in a dense crowd: prefetch never displaces a held page, a wearer at the 6 m edge or out of view for a few frames keeps theirs, and three modelled three-minute crowds keep repeat uploads low with faces within 3 m sharp under the 28 MB cap (T-4292)" \
  node tools/test_photo_face_crowd.mjs

# T-4302 (People H16): a photographic face's eyebrow hairs root on its own brows. brows.json is
# read from each library's sheets by tools/photo_face_brows.py (named by their bytes, so a rebuilt
# library is caught), carried into runtime.json, and grown over by human-hair.js photoBrowPiece.
# About a second each. Added at the end to keep earlier steps in their --part k/N slots.
step "Each photo-face library's brows.json is of its own sheets, with a well-formed entry for every face (T-4302)" \
  python3 tools/photo_face_brows.py --check
step "A photographic face's eyebrow hairs root inside its own brows' band and nowhere else, read from runtime.json by one zone in the reader and the renderer (T-4302)" \
  node tools/test_photo_face_brows.mjs

# T-4296 (People H10): each photographed face's 512 px close-up tile against its list, its
# library's recipe and pages, and the cache and binding that show it only while the screen can
# tell (Node, about 1 s; no image is decoded or re-encoded). Added at the end to keep earlier
# steps in their --part k/N slots.
step "Photo-face close-ups: 408 tiles are the files their lists name for the libraries committed now, none claims more than its source portrait, and a close-up is shown only over a photograph a head is drawn large enough to need, one resident on a limited device and four on a capable computer (T-4296)" \
  node tools/test_photo_face_closeups.mjs

# Round 10 of the 1933 fill-out (T-4623, T-4624, T-4634 to T-4638). The owner's walkthrough found the
# South Side landmarks untextured and several fair backs blank; these keep what was built: stone, brick
# and glazed openings on every side, the pool, the lunch rooms, people at the doors, lamps after dark.
# Three older 1933 tests that had gone red unseen (fair districts, Nash, paving data) are repaired and
# gated, and a phone's 1933 memory path has a test. Added at the end to keep earlier steps in their
# --part k/N slots.
step "1933 South Side churches: stone, towers and glazed windows on every side (T-4623)" \
  node tools/test_south_churches_1933.mjs
step "1933 South Side halls: the Coliseum, the armory and the Lakeside Press keep their fronts (T-4623)" \
  node tools/test_south_halls_1933.mjs
step "1933 South Side hospitals keep brick, sash and closed walls on every side (T-4623)" \
  node tools/test_south_hospitals_1933.mjs
step "1933 small pavilions: the Edison terrace meets the bank, Egypt has its back (T-4624)" \
  node tools/test_small_pavilions_1933.mjs
step "Chrysler's fountain pool keeps its stepped coping, water and four jets (T-4634)" \
  node tools/test_chrysler_pool_1933.mjs
step "1933 lunch rooms and Administration front (T-4635)" \
  node tools/test_lunch_rooms_1933.mjs
step "1933 people at the village courts, the beach, the bridges and the landmarks' doors (T-4636)" \
  node tools/test_city_doors_1933.mjs
step "1933 lanterns light the villages, the fort, the trains and the drives (T-4638)" \
  node tools/test_lantern_light_1933.mjs
step "Candlelight follows the evening schedule in both early scenes (T-4802)" \
  node tools/test_candle_windows.mjs
step "Early gate lanterns and the lighthouse keep their anchors, hours and daylight cutoff (T-4854)" \
  node tools/test_early_lamps.mjs
step "Occupied 1871 shops light their displays behind the glass (T-4855)" \
  node tools/test_shop_light_1871.mjs
step "Steady room light follows the windows and hours of Prairie Avenue in 1904 (T-4856)" \
  node tools/test_prairie_light_1904.mjs
step "Arc light stays on the 1893 hall glazing and the 1933 footlights follow the walls (T-4857)" \
  node tools/test_fair_illumination.mjs
step "Street lantern panes shade the burner near the ironwork (T-4803)" \
  node tools/test_lantern_glow.mjs
step "Fair lamp pools follow the height of the light (T-4804)" \
  node tools/test_fair_lamp_pools.mjs
step "1893 and 1933 fair districts: maps, walks, picks and plantings in both tiers (T-4637)" \
  node tools/test_fair_districts.mjs
step "1933 Nash tower stands clear, its doors open (T-4637)" \
  node tools/test_nash_1933.mjs
step "1933 paving decodes to its source geometry (T-4637)" \
  node tools/test_paving_data_1933.mjs
step "1933 on a phone lets its page arrays go and still taps, walks and maps (T-4637)" \
  node tools/test_phone_memory_1933.mjs
step "Turning bridge spans stay inside the vessel exclusion (T-4780)" node tools/test_moving_clearance.mjs
step "Inspect separate meshes and distinguish open surfaces from multiply used edges (T-4781)" node tools/audit_mesh_edges.mjs --samples
selftest "The edge report identifies an open sheet, a solid and a shared edge (T-4781)" node tools/audit_mesh_edges.mjs --self-test
step "Landmarks retain broad weathering while distant fine wear fades (T-4783)" node tools/test_structure_distance.mjs

# T-4629 (the owner's audit of 1871, 2026-12-24: the works were "plain two-storey brick sheds with one
# or two stacks"; the ticket asks for "their yards, stacks and smoke"): every stack the 1871 landmarks
# list as smoking is a tower its structure's record marks so, where the record puts it; the reaper
# works and the rolling mill smoke; a column is whole at any clock, stays over its stack, rises, goes
# down the wind and fades; a paused clock holds it; nothing is drawn out of range, during the fire, or
# past the draw's cap (CPU, under a second). Added at the end to keep earlier steps in their --part k/N slots.
step "The 1871 works smoke: each listed stack is its record's, the column rises and drifts from the stack's top, and none is drawn out of range or during the fire (T-4629)" \
  node tools/test_stack_smoke_1871.mjs

# Kevin, 2026-12-25 (A. L. Katz, 255 Lake: "this building here looks pretty bogus"; J. Kennedy, 29 North
# State: "another transparent building"): a level look from the street meets every kit shop's front, a
# one-storey shop's glass and door run up to its signboard and its name hangs whole on it, a frame store
# wears boards, and a shop in a detail ring stands in its own form's body (Node, under a second).
# Added at the end to keep earlier steps in their --part k/N slots.
step "No 1871 shop can be seen through from the street, and a one-storey shop is a whole shop: its glass, door, signboard, boards and body are its own" \
  node tools/test_one_storey_shops_1871.mjs
# Kevin, 2026-12-25, on the Clark Street bridge in 1871: "the railway fades as you walk over it here".
# The horse-car rails began at the street's height where a recorded point fell a hair short of the deck
# and ran under its planks, and the ground showed in a strip between the paving and the deck. The rails
# are cut where the ground's height turns (horse-railway-1871.js piecesOnGround) and every street
# bridge has sloped planks at both ends (bridge-aprons-1871.js). CPU, about two seconds; at the end to
# keep earlier steps in their --part k/N slots.
step "1871's horse-car rails lie on the street, the sloped planks and the deck at every bridge they cross, and all 22 bridges meet their streets" \
  node tools/test_bridge_rails_1871.mjs
selftest "the bridge-rail check fires on the rails as they were laid, under the planks, and on straight rails hung over the sloped ones" \
  node tools/test_bridge_rails_1871.mjs --self-test
# The owner's walk of 1871, 2026-12-25 ("the weathering is so regular in many places it makes the
# whole city look fake ... I walk up to many of these and they are fake blurry"): the kit's walls
# and stone fronts wear the shared photographed strip close to and add no texture, a phone skips the
# relief's extra reads, a front's own map never comes round in step, and a pane's chances are drawn
# from a snapped number. Under a second. At the end to keep earlier steps in their --part k/N slots.
step "1871's walls close to wear the shared strip at its real size, no map in step, no pane broken into static" \
  node tools/test_wall_close_1871.mjs
step "Early trim, glass and timber feet keep their batch attributes (T-4776, T-4777)" node tools/test_early_architecture.mjs
step "Shop fronts and service buildings retain their openings and shaded bases (T-4778, T-4779)" node tools/test_city_architecture.mjs
step "Both fairs align the glazing and hardware with their door leaves (T-4782)" node tools/test_fair_architecture.mjs

# T-4643 (the owner, 2026-12-25, behind the Lake Street stores: "no natural paths wear and objects"): the
# worn ways and the goods behind downtown's blocks run through no building and stand in no street, cross
# the yard the owner stood in, are drawn on every tier within their reach, and cost a phone little
# (Node, about 2 s). Added at the end to keep earlier steps in their --part k/N slots.
step "The ground behind the 1871 business blocks is worn and stood on, clear of every building and street, and cheap on Light (T-4643)" \
  node tools/test_rear_yards_1871.mjs
step "Casks carry fitted hoops and jointed heads within the existing yard footprints (T-4773)" node tools/test_yard_cooperage.mjs
step "Plank walks and stone curbs keep their street grades and continuous edge profiles (T-4774)" node tools/test_walk_edge_profiles.mjs
step "Fair shrubs keep their planting positions and varied silhouettes at both detail levels (T-4775)" node tools/test_fair_shrub_forms.mjs

# T-4633: the Wild West's Lakota riders (the owner, 2026-12-25: "depict natives in the show as they
# are depicted in photos and videos and images of the show"). Each rider's regalia is put on the
# rider's own body with no GL context (about 3 s): bonnet, roach or feathers over the head, the
# hair-pipe breastplate on the chest, braids before the shoulders, on the body's own bones, fewer
# triangles far off; the five sources and the liberty are on disk and the camp has tipis. Added at
# the end to keep earlier steps in their --part k/N slots.
step "The Wild West's seven Lakota riders wear the regalia of the 1893 Chicago photograph, fitted to their own bodies (T-4633)" \
  node tools/test_wild_west_lakota_1893.mjs
# The owner, 2026-12-25, riding the North Clark Street horse car through house after house: "no lines
# should be blocked by buildings", "breaking through porches too". Every horse-car track, omnibus and
# hack round and railway track of 1871, as wide as what runs on it, is swept over every building with
# its porch and steps, every landmark, fence, lamp, post and tree (about 25 s). Added at the end to
# keep earlier steps in their --part k/N slots.
step "Nothing in the 1871 city stands on a line a car, omnibus, hack or train runs: buildings with their porches and steps, landmarks, fences, lamps, posts and trees" \
  python3 tools/check_1871_lines_clear.py
selftest "the 1871 lines check refuses a track through a house, through a porch alone and through a fence, and passes one through its gate" \
  python3 tools/check_1871_lines_clear.py --self-test

# T-4325 (People H40): the Fort's 1812 crowd (every record, the real humans.js layer over the
# exported GLBs, geometry only) posed in two processes, one keeping each figure's world matrices
# until what makes them changes (human-world-matrices.js) and one on three.js's own: every drawn
# bone, skinned piece and morph must match to the bit over 300 frames, and the kept run composes at
# most a fifth of the local matrices (at most 250 a posed figure a frame) and works out no Euler
# angles from bone quaternions. Counts, not times (about 20 s). Added at the end to keep earlier
# steps in their --part k/N slots.
step "The Fort's 1812 crowd poses the same to the bit with kept world matrices, and composes at most a fifth of three.js's local matrices (at most 250 a posed figure) with no bone Euler angles worked out (T-4325)" \
  node tools/test_people_fort_skeleton.mjs

# T-4293 (People H07, the 1871 half): the street crowd's walkers made whole figures near the eye
# (crowd-walkers.js) are ranked and prepared ahead by the people layer's approach planner like its
# own figures, their own walk counted in the meeting. The fire's corner at Clark and Washington,
# after the fire and on the fire night, on a modelled 60 Hz clock with build and source costs
# slower than Prairie's walk (about 55 s). Not a device reading; the Mac check is the acceptance.
# Added at the end to keep earlier steps in their --part k/N slots.
step "1871 street walkers near the eye at Clark and Washington: after the fire at least 80% of walker-seconds inside 20 m at the requested detail and at most 1 s of stand-in inside 10 m in view; on the fire night at least 30% in view and at most 2.5 s of stand-in (T-4293)" \
  node tools/test_walkers_ready_1871.mjs --quick

# T-4308 (People H22, the Mac check of 2026-12-24): the near soldiers' crossbelts torn at the
# shoulder at Full. The live coat (human-garments.js) under a strap laid on the skeleton
# (human-layover.js riders) is held to its skinned place, easing free over 3 cm, on the real 1812
# private dressed by dress()'s own passes, idle and a turning walk at lod0 and lod1 and as Joseph
# Bowen (CPU, about 15 s). Before, the coat's back stood 3.2-4.2 mm out under the crossing, through
# belts laid 1.5 mm over it. Not a visual review. Added at the end to keep earlier steps in their
# --part k/N slots.
step "Live coats stay under the straps worn over them: no coat point under the 1812 private's crossbelts moves more than the belts' 1.5 mm gap from its skinned place, idle and a turning walk, lod0 and lod1, and as Joseph Bowen, while the coat clear of them still moves (T-4308)" \
  node tools/test_human_garment_riders.mjs

# T-4322 (People H37, the open item after #3171): the 1871 street crowd's parties walk together.
# town-crowd-1871.js sends some passers-by out as a party of two to four on one stretch between the
# same doors, laid abreast and in ranks as the walk has room (group-pace.js partyFormation), and
# crowd.js keeps each at one pace (paceParties), single file through the doors. On the real 1871
# streets and doors in Node: Sunday at four before (all alone) and after, and a modelled 137 s on
# State Street with the real crowd layer, stand-in whole figures and human-spacing.js, the parties
# walked as every walker was (before) and kept (after). About 20 s. Not a visual review. Added at
# the end to keep earlier steps in their --part k/N slots.
step "1871 street parties walk together: on a Sunday afternoon most downtown walk in parties of two to four, each out of one door and in at one at one pace, abreast as the walk has room; past State Street no party splits, members keep their places within 0.5 m (a third out before) and never one inside another (T-4322)" \
  node tools/test_crowd_parties.mjs

# T-4298 (People H12, round 9: the review of 2026-12-25 saw at 1 m, gaze left, the near eye's iris
# flat black with a red sliver at its inner corner). The life layer turned every eye 28 degrees in
# its head, driving every near face's iris under its inner corner (to 4.0 mm); each eye now turns only as
# far as its own lids leave white at the corner (human-skin.js fitEyeYaw; the seat step above reads
# the corners). Four real bodies at LOD0 and LOD1 played through the real human-life.js at 60 Hz
# (CPU, about 1 s), looking far left, right, up and down: each eye within its fitted limits, both
# together (no crossed or splayed gaze) and still reaching their range. Node evidence only, not a
# visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "Eyes turn only as far as their own lids allow: on four bodies at LOD0 and LOD1 looking far left, right, up and down through the life layer, each eye stays within its fitted sideways limit, the two turn together within 1.5 degrees and still reach 80 % of their range (T-4298)" \
  node tools/test_human_eye_limits.mjs

# T-4308 (People H22 round 9, the independent review of #3344 on dev): Kate the cook's apron bib
# was a strapless sheet, thin rings stood out from both sides of her neckline (her neckband, a flat
# ring rebuilt a centimetre off the cloth), and John's tie knot stood out from his collar on a turn.
# On the real exports dressed by dress()'s own passes, rest, a wide turn each way and a deep breath
# (CPU, about 10 s): the neckband on the neckline, the bib's straps on the bodice and under the
# waistband, the knot under the collar's edge and keeping to it. Not a visual review. Added at the
# end to keep earlier steps in their --part k/N slots.
step "Kate the cook's neckband lies on her neckline (median 2.5 mm), her apron bib's two straps run over the shoulders on the bodice and under the waistband with nothing through, and John's tie knot sits under his collar's front edge and keeps to it through a turn and a breath (T-4308)" \
  node tools/test_human_bib_collar_turn.mjs

# T-4308 (People H22 round 10, the review of round 9 on dev): John's collar edge wavy under the
# jaw as he turns, specks of Kate's dress through her bib straps, Mary's strap frills standing off
# like wings, the 1812 private's crossbelt ends standing off at the waist. On the real exports
# dressed by dress()'s own passes (CPU, about 15 s): John's collar not drawn down by the cuffs cut
# in its mesh and its top edge within 1 mm rms of its own line, nothing of Kate's dress through her
# straps at rest, on a turn and a breath, Mary's frills' outer edge near the cloth; the crossbelts
# are recorded (still open). Not a visual review. Added at the end to keep earlier steps in their
# --part k/N slots.
step "John Glessner's standing collar keeps its cut top edge, smooth round the neck (1 mm rms off its own line), Kate the cook's dress never shows through her bib's straps through a turn and a breath, and Mary the maid's strap frills lie within 6.5 mm of her bodice (T-4308)" \
  node tools/test_human_h22_edges.mjs

# T-4301 (People H15): the timed sounds in data/lips/ themselves, as the page reads them. Under a
# second. Added at the end to keep earlier steps in their --part k/N slots.
step "Lip timings on file: every recorded line in data/lips/ decodes and reads as a track, and the sets are the ones the page asks for (T-4301)" \
  node tools/build_lip_timings.mjs --check

# T-4322 (People H37), round 10: the people review's 1904 encounter (walking up to John Glessner as
# he talks with Frances on their evening walk). Real human-days.js, group-talk.js and
# person-attention.js with real HumanActor figures, 13 starts, then real human-actions.js on their
# own LOD1 rigs (about 5 s): the visitor's look keeps their chat (no turning to the camera, nobody
# walking off), every greeting aimed at the one greeted, no hat to the camera while they talk,
# parting one at a time with a nod. Not a visual review. Added at the end to keep earlier steps in
# their --part k/N slots.
step "Walked up to mid-conversation, John and Frances Glessner keep turned to each other (widest 3 degrees, was 127, and she walked off), greet each other face to face, never tip a hat to the camera, and part one at a time with a nod once the visitor looks away (T-4322)" \
  node tools/test_group_encounter.mjs

# T-4309 (People H24 round 10, the independent review of dev, 2026-12-27: moiré over a wool
# pinstripe and a silk bodice). Every wave fabric.js draws (a twill's wale and harmonic, a plain
# weave's diagonals, a woven stripe) read against the pixel footprint from 0.25 to 20 mm a pixel,
# before and after, with fabric.js's own statements checked (under a second): none keeps weight at
# or past Nyquist, and a stripe's folded harmonics stay under 5 % of its contrast. Node evidence
# only, not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "No wave of the cloth shader is drawn at or past half a cycle a pixel, the weave whole up close, and a pinstripe's, stripe's or windowpane's folded harmonics under 5 % of its contrast at every footprint (T-4309)" \
  node tools/test_fabric_band_limit.mjs

# T-4309 (People H24 round 10: a felt hat's banded crown and flat faces, a boot's flat toe). On
# the shipped GLBs (CPU, about 2 s): every modelled hat wound inside out turned the right way (its
# shadow's normal bias had pushed into the crown), and hats and shoes smoothed on lod0 only: the
# angle between neighbouring faces down, no crack, the sole no lower, and no phone or shared tier
# loading lod0. Node evidence only. Added at the end to keep earlier steps in their --part k/N slots.
step "Modelled hats turned the right way out on every level, and hats and shoes smoothed on lod0 (crown and toe faces at most 0.6 and 0.7 of the angle apart, no crack, sole no lower), lod0 loaded by no phone or shared tier (T-4309)" \
  node tools/test_human_shells.mjs

# T-1473: the native Unreal importer bedded every building at the lowest ground under its bounding
# box, which put the Green Tree 1.6 m in the ground. Added at the end to keep earlier steps in
# their --part k/N slots.
step "no 1835 building stands in the ground or over it in the Unreal preview (T-1473)" \
  python3 tools/check_unreal_ground_contact.py
selftest "…and the old bounding-box rule, an origin anchor, and a town lowered or raised are each refused" \
  python3 tools/check_unreal_ground_contact.py --self-test

# T-1359: the detector that tells torn, black-barred and static frames of the streamed Unreal game
# from fast camera motion, dark doorways and letterboxing, on made-up frames. Its browser half,
# test_watch_stream.mjs, needs Google Chrome's H.264 and is run by hand. Added at the end to keep
# earlier steps in their --part k/N slots.
step "Streamed Unreal frames: the bad-frame detector names black bars, black strips, tears, static, blank and misplaced blocks, and stays quiet on fast pans, a shallow roof edge and letterboxing (T-1359)" \
  node renderers/unreal/streaming/test_frame_faults.mjs

# T-4309 (People H24 round 11, the owner's MacBook check, 2026-12-27: wavy bands across wool, cotton
# and silk at the same spacing on Metal 1x/2x and in software; a silk yoke's jet beads read as
# holes; a wool pinstripe zigzagged on the lapels and ran as rings round the sleeves). On the
# shipped GLBs and fabric.js's own statements (CPU, about 35 s), before and after: the weave's
# period at the materials sheet's coat view and the false bands it leaves in the review's
# 960-pixel previews and the Mac's montage cells, the flanks' crowded wale, the pattern's lay on
# sleeves, coat bodies and lapels, and a jet bead's lit top. Node evidence only, not a visual
# review. Added at the end to keep earlier steps in their --part k/N slots.
step "Cloth reads as fine cloth: the weave leaves under 0.5 % false bands in any smaller copy of the materials sheet, sleeves' and lapels' stripes run along the garment with no coordinate jump, and a jet bead is lit on top, not a pit (T-4309)" \
  node tools/test_fabric_weave_lay.mjs

# T-4308 (People H22 round 11, the MacBook check of round 10 on dev): John Glessner's blotchy lapel
# facings, the collar leaf tearing off them as he turns and his tie ending square on top of his
# waistcoat; Kate's bib doubled along her waistband; Mary's frills out past her shoulders; the 1812
# private's breast tape through his crossbelts. On the real exports dressed by dress()'s own passes
# (CPU, about 15 s): the facing's normals even row to row, the leaf over the facing at rest, on a
# turn and a breath, the tie under the waistcoat, the bib under the band, the frills within 24 mm
# of the strap over the shoulder, the tape under the belts. Not a visual review. Added at the end to
# keep earlier steps in their --part k/N slots.
step "John Glessner's lapel facings shade evenly (normals kink 0.8 degrees at most, p95), his collar leaf stays over them as he turns and his tie goes in under his waistcoat; Kate the cook's bib goes under her waistband, Mary the maid's frills lie along her straps over the shoulder, the 1812 private's breast tape stays under his crossbelts (T-4308)" \
  node tools/test_human_h22_round11.mjs

# T-4322 (People H37), round 11: people who talk keep room. A household's walks out of one door
# were written on one line, so the Fields and their neighbours passed through each other; days now
# lay each walk on its own lane (0.85 m from the others' standing places and walks). The 1933 gate
# ticket queues now move: the head is served, walks off, the line closes up and a newcomer joins.
# Measured over 60 s with the real days, spacing and fair-people modules. Node only, about 2 s.
# Added at the end to keep earlier steps in their --part k/N slots.
step "Couples and households keep at least 0.6 m (the Fields 0.75 m drawn), and the 1933 gate ticket queues serve heads, close up and take newcomers over 60 s (T-4322)" \
  node tools/test_group_room.mjs

# T-4311 (People H26 round 11, Kevin's MacBook on 27 December: Mr. Glessner in the brougham had
# no skin, "'_confidence' : redefinition"). The shader source three would compile for a cab
# passenger, built as the app builds it (pressOnCushion, his drawn teeth in the skin's material,
# the assembly's confidence pass): each confidence declaration once, no program key shared by two
# sources. Node evidence only. Added at the end to keep earlier steps in their --part k/N slots.
step "A cab passenger's skin compiles: _confidence and vConfidence declared once however the confidence patch is chained, his teeth in the same pressed copy, no program key shared by two sources (T-4311)" \
  node tools/test_cab_passenger_skin.mjs

# T-4311 (People H26 round 11): behind Mr. Glessner the brougham's lining is buttoned cloth in the
# cab's enclosed light, not a flat board, and the waist rail's edge under the rear quarter catches
# no sun as a white line. Node evidence only (geometry, rays, the BRDF on the CPU). Added at the
# end to keep earlier steps in their --part k/N slots.
starts_first step "Behind Mr. Glessner the brougham's lining is buttoned cloth in the cab's own dimmer light, and no sun draws a white line along the rear quarter's lower edge, from either side (T-4311)" \
  node tools/test_brougham_cab_lining.mjs

step "The 1893 parcel counter has eighteen-inch pigeonholes and space for a visitor to write (T-4664)" \
  node tools/test_comfort_check_1893.mjs

step "The lifeboat at Woman’s Landing clears the stairs and passenger float and other boats recognize it (T-4664)" \
  node tools/test_lifeboat_1893.mjs

step "Visitors can reach all 20 Casino Pier windows and pass through all 36 shelters (T-4664)" \
  node tools/test_pier_detail_1893.mjs

step "The 1933 North Entrance has a plaza-facing information counter for reports of lost property (T-4665)" \
  node tools/test_information_1933.mjs

step "Visitors to the 1933 fair can see service desks through the doors of Sears (T-4665)" \
  node tools/test_sears_services_1933.mjs

step "Operators at all 24 Midway counters face the visitor and work clear of shelves (T-4667)" \
  node tools/test_game_operators_1933.mjs

step "The visitor can play Hoop-la, Rollaball and Fish Pond, win a prize, play again and leave (T-4667)" \
  node tools/test_midway_games_1933.mjs

# T-4311 (People H26 round 12): the brougham's cab glass is clear (no diffuse white of its own laid
# over what is seen through it), so the lining's buttoning and Mr. Glessner show through it, and the
# use outline no longer draws on the cab's lining (its sill drew a lamp-white line along every
# window's lower edge). Node evidence only (materials, ray casts, an idealised light on the CPU).
# About 8 minutes on a shared machine, hence starts_first. Added at the end to keep earlier steps in
# their --part k/N slots.
starts_first step "The brougham's cab glass can be drawn clear (off by default until a picture passes it): no white of its own over the lining, so the buttoning shows through it; the use outline leaves the cab's lining alone (T-4311)" \
  node tools/test_brougham_cab_clear_glass.mjs

# T-4308 (People H22 round 12, the round 11 review's pictures): the 1812 private's white breast lace
# met his white crossbelts with no edge between them, his belts ended in mid-air over his cartridge
# box, and John Glessner's coat seams stood off the cloth as strips along his shoulder's outline.
# On the real exports dressed by dress()'s own passes, John with his person's variation (CPU): the
# lace loops stop clear of the belts, the box's top stands over the belt's end on its side, the
# seams' outer edges lie on the coat, the facing is duller. Not a visual review. Added at the end
# to keep earlier steps in their --part k/N slots.
step "The 1812 private's breast lace stops clear of his crossbelts and his cartridge box's top stands over the belt's end; John Glessner's coat seams lie on the cloth along his shoulders (T-4308)" \
  node tools/test_human_h22_round12.mjs

# T-4322 (People H37), round 12: the people review of dev with round 11 (run 52130575776, 1871 State
# Street on a Sunday) saw a party of near-identical walkers advancing in step and two oncoming walkers
# looking at the camera; round 11 left 1835's household walks inside the knots at their doors. A
# party's members now wear different bodies and begin their strides a third of a cycle apart; a
# walker glances at the visitor briefly while still off and lets go before they meet; 1835's walks
# keep room from the door knots' rings. Node only (real human-life.js on lod1 figures, the real 1871
# streets and crowd layer, the 1835 days with street knots), about 4 s. Not a visual review. Added at
# the end to keep earlier steps in their --part k/N slots.
step "Parties of the 1871 street crowd wear different bodies and walk out of step, walkers glance at the visitor (no look over 1 s, none held as they pass, never both of a pair), and 1835's household walks keep 0.6 m from the knots at their doors (T-4322)" \
  node tools/test_group_glance_step.mjs

# T-4309 (People H24 round 12, the independent look at round 11's pictures, 2026-12-27: on the
# black-lapel test the wool lapels had a pale mottled wash and the pinstripes kinked across them;
# silk looked like plastic or latex). On the real exports dressed by dress()'s own passes and
# fabric.js's own statements (CPU, about 20 s), before and after: a sack coat's lapel facing drawn
# in its coat's wool rather than a tie's glossy silk, the facing and the lapel piece laid alike at
# the notch, a silk's highlight taking its colour and drawn out across its thread. Node evidence
# only, not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "A sack coat's lapel facing is its coat's wool (no tie-silk highlight, 19x before), its stripes run on from the lapel piece with no turn or phase jump at the notch, and silk's highlight takes its colour and is drawn out across its thread, not round as a plastic's (T-4309)" \
  node tools/test_fabric_r12_facing_silk.mjs

step "1893 Marine Café pass, return and service aisle" \
  node tools/test_marine_service_1893.mjs

step "1893 Lapland public seats, gate and aisle" \
  node tools/test_lapland_chairs_1893.mjs

step "1893 Children’s Building reception and roof" \
  node tools/test_childrens_building_1893.mjs

step "1893 sale windows and collector equipment leave the exit passages clear" \
  node tools/test_street_admissions_1893.mjs

step "Rolling chair prices are visible from the approach at all five 1893 stations" \
  node tools/test_chair_dispatch_1893.mjs

step "1893 Libbey public aisle, display cases and furnace sightline" \
  node tools/test_libbey_vestibule_1893.mjs

step "Public Comfort at Terminal Station, a walk past the register, piano and wicker seating" \
  node tools/test_terminal_room_1893.mjs

step "Midway street alarms face the path and Chicago hydrants carry three hose connections" \
  node tools/test_fire_protection_1933.mjs

step "Rickshaw hood, passenger sightline and clear waiting chairs at the 1933 fair" \
  node tools/test_roller_chairs_1933.mjs

step "Western Union filing hall, four public counters and 72 operator places" \
  node tools/test_telegraph_office_1893.mjs

step "Medical transfer float, hand litter and chair clear of passenger boats" \
  node tools/test_medical_landing_1893.mjs

step "The 23rd Street pay booths show two receivers and two three-slot gauges" \
  node tools/test_pay_telephones_1933.mjs

step "Government post office, three service windows and public sorting gallery" \
  node tools/test_postal_gallery_1893.mjs

step "Administration receipts, guarded windows and closed doors on the 1933 west front" \
  node tools/test_bank_1933.mjs

step "Federal lawn pipe rings, shade clearance and picnic baskets" \
  node tools/test_picnic_1933.mjs

step "Terminal Station telephone, receiver, writing ledge and chair clearances" \
  node tools/test_comfort_phone_1893.mjs

step "Enchanted Island reading room, child seating and return desk" \
  node tools/test_library_1933.mjs

step "Machinery Hall gallery and ground floor hose reels on the standpipe" \
  node tools/test_hose_reel_1893.mjs

step "Victor Vienna Garden café bar, parasols, tables and walkways" \
  node tools/test_vienna_garden_1933.mjs

step "Ten staffed 1933 ticket windows, stock and handoff space" \
  node tools/test_gate_tickets_1933.mjs

step "1933 Infant Incubators cashiers, public gallery and nursery separation" \
  node tools/test_incubator_gallery_1933.mjs

# T-4308 (People H22 round 13, the round 12 review's pictures, collars/john-turn-f03..f06 and Mary's
# apron): a pale patch at the top of John Glessner's lapel on a turn, his shoulder seam crossing the
# armhole in an X and ending in square nicks, Mary's frill standing out past her shoulders. On the
# real exports dressed by dress()'s own passes (CPU): the facing's top third shaded within its bound
# of its own posed surface in every pose, with the coat behind it; no shoulder seam on the arm's side
# of the armhole, its ends narrowed; the frill close past the strap and on the bodice over the
# shoulder. Not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "John Glessner's lapel facing is shaded as he stands and his shoulder seams stop at the armhole; Mary Reynolds' apron frill lies on her shoulder (T-4308)" \
  node tools/test_human_h22_round13.mjs

# T-4311 (People H26 round 13): the use outline (the lamp-white line round the team Interact names)
# leaves the brougham's seat upholstery alone, as round 12 left its lining: with the linings out, the
# upholstery took one of the outline's 12 places and lit a white edge down the seat back beside
# Mr. Glessner. Node evidence only (the real coach GLBs, materials on the CPU). Added at the end to
# keep earlier steps in their --part k/N slots.
step "The use outline round the Glessner brougham draws no line on its seat inside the cab, seen through the glass (T-4311)" \
  node tools/test_brougham_use_outline_seat.mjs

step "1933 Soldier Field roofs, track and stairs from the field to both colonnades" \
  node tools/test_soldier_steps_1933.mjs

step "1933 Swedish and Czechoslovak pavilions beside Soldier Field" \
  node tools/test_stadium_pavilions_1933.mjs

# T-4309 (People H24 round 13, the independent look at round 12's pictures, 2026-12-27: brass did
# not read as metal, silk still read as plastic, the pinstripes still kinked). On the real exports
# dressed by dress()'s own passes (CPU, about 30 s), before and after: each metal button's flat face
# domed in its normals so it mirrors sky and ground, a dress silk's highlight lowered and broken by
# its threads with a glow in its own colour (ties and lapel facings untouched), and a seam drawn
# where the sleeve's pinstripes meet the body's. Node evidence only, not a visual review. Added at
# the end to keep earlier steps in their --part k/N slots.
step "Metal buttons are domed so they mirror sky and ground (rim 12 to 50 degrees), a dress silk's highlight is under half what it was and broken by its threads, ties untouched, and a sleeve seam where the pinstripes break (T-4309)" \
  node tools/test_fabric_r13_silk_brass_stripes.mjs

step "Open riverboat planks meet the stems and the stowed oars rest on their seats (T-4770)" node tools/test_open_hulls.mjs
step "Telegraph and utility crossarms carry fitted braces and glass at each wire seat (T-4771)" node tools/test_pole_fittings.mjs
step "The fair boats keep continuous hulls and fittings at both detail levels (T-4772)" node tools/test_fair_boat_details.mjs

# T-4718 (owner's iPad, 2026-12-27, dev, 1933 fair, 1 July 9:15 am): two women in long navy dresses
# on a fair bench showed their knee caps through holes in the skirt and their hands and wrists through
# it at the lap. On the real exports dressed by dress()'s own passes for 1933 (the frock, the blouse
# and skirt, a girl's frock; every level; `bench` held 2 s on the CPU, about 25 s): no leg skin over
# the lap through the seated cloth (a knee's half-bend bone over the knee, human-skirt.js LAP_KNEE; the
# coarse levels' leg skin under a skirt, human-hem.js UNDER_SEATED), the hands on the lap and none
# under it (human-actions.js LAP_HANDS), and standing unchanged. Node only, not a visual review. Added
# at the end to keep earlier steps in their --part k/N slots.
step "Seated on a bench in a skirt, no knee comes through the cloth and the hands rest on the lap, at every level; standing unchanged (T-4718)" \
  node tools/test_seated_skirt_breakthrough_t4718.mjs

step "Fort Dearborn gate hardware follows the swinging leaves in 1812 and 1835 (T-4766)" node tools/test_fort_gate_hardware.mjs
step "Near rails retain the recorded dimensions and meet the ties in 1871 and 1904 (T-4767)" node tools/test_rail_profile.mjs
step "Bench frames and lamps fit both fairs on Full and Light (T-4768)" node tools/test_fair_fittings.mjs
step "The grain and weathering follow each upright of both Fort Dearborn stockades (T-4868)" node tools/test_stockade_timber.mjs
step "Pickets meet their rails in 1871 and handrails follow the 1904 rear steps (T-4869)" node tools/test_city_rail_joinery.mjs
step "Fence rails at the 1893 fair and stair rails at the 1933 footbridge meet their supports (T-4870)" node tools/test_fair_edge_rails.mjs
step "1893 city places: decks and rails turn with their building and carry a walker (T-4954)" node tools/test_city_places_decks_1893.mjs
step "1893 downtown: the Prairie Avenue houses leave a street view 1.5 km off and stay in one from the air (T-4935)" node tools/test_far_houses_1893.mjs

# T-4719 (the owner, on an iPad, 1933 dev, 2026-12-27: "a second walk surface shows through the paving as
# we walk", on Leif Eriksen Drive by Chrysler Motors and at the Burlington locomotive). Two flat layers a
# centimetre apart are drawn in height order near the eye and in polygon-offset order from about 8 m on, so
# a layer laid on another but pulled toward the eye less showed only in a band at the walker's feet. On the
# real Light and Full 1933 cities (CPU, about 45 s), every opaque ground layer within 3 cm of another is put
# to an iPad's depth sums at walking height: the Greyhound lanes over Leif Eriksen Drive's band and the
# Burlington apron over the walk show through nowhere, and what else flips about the fair walks does not
# grow. Node evidence, not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "1933 ground layers keep their height order at every distance: the Greyhound lanes and the Burlington apron (T-4719)" \
  node tools/test_fair_walk_showthrough_t4719.mjs

step "GPU timing during arrival releases queries if the browser suspends animation frames (T-4830)" \
  node --test tools/test_device_profile_deadline.mjs

step "Street fittings meet their supports on both street grids (T-4762, T-4765)" node tools/test_cast_fittings.mjs
step "1871 hanging shop boards meet their brackets across detail levels (T-4761, T-4763)" node tools/test_hanging_signs_1871.mjs
selftest "The geometry audit detects an unsupported case and an obstruction mid-swing (T-4759, T-4760)" node tools/audit_geometry.mjs --self-test
step "Door approaches, waiting points, freight and fair benches across six years (T-4759, T-4760)" node tools/audit_geometry.mjs --check

step "The Windows release check handles slow starts and only stops its own Chrome (T-4828)" \
  node --test tools/test_pc_32bit_check.mjs

step "Corn stalks and vegetable rows keep their solid parts on approach (T-4896)" node tools/test_garden_crop_parts.mjs
step "Street tree soil respects the 1871 boxes and 1904 planting space (T-4897)" node tools/test_tree_planting.mjs
step "Both fair flowerbeds keep solid soil through seasonal and detail changes (T-4898)" node tools/test_flowerbed_soil.mjs
# T-4732 (People H24 follow-up), round 14: round 13's review still saw John's pinstripes jog into a
# Z at the lapel notch (materials/wool-r13-lapel) and the new sleeve seam a little low. The lapels
# took the coat's pull of the upper arm and slid past their roll line when the arms came down;
# the frock coat's chest panel, the waistcoat under it and the lapels over it are now carried on the
# collarbone (human-trim.js holdChest), and the
# seam's plane leans in over the arm's line to the shoulder point (fabric.js LAY.lean). Node only
# (John's coat dressed by the page's passes, bind to idle pose), about 5 s. Not a visual review.
# Added at the end to keep earlier steps in their --part k/N slots.
step "John's lapels move with the chest (no shear at the notch) and the sleeve seam crosses the shoulder point (T-4732)" \
  node tools/test_fabric_t4732_notch_seam.mjs

# T-4729 (People H22 follow-up, round 14): the 1812 private's crossbelts stood about 7 mm off his
# coat, ragged over the shoulder where the red collar came through, and ended in a band cut square
# at the coat's hem. human-fair.js now reads a carried piece's height the right way round for the
# 1812 regulars' coat (fairRidersAsCut), and human-regulars.js tapers each end to a tongue
# (LOD0-2). On the real exports dressed by dress()'s own passes (CPU, about 15 s): the belts lie
# near the coat, over the shoulder too, and neither end is cut square. Not a visual review. Added
# at the end to keep earlier steps in their --part k/N slots.
step "The 1812 private's crossbelts lie on his coat (median 4.5 mm), smooth over the shoulder, and end in tongues, not square cuts, at the waist and back (T-4729)" \
  node tools/test_human_h22_belts.mjs


# T-4739 (People H26 follow-up, round 14): the 1904 ridden horse floated above the road, and the
# 1812 and 1835 ones stood a hoof up or in. The saddle horse now stands on its own drawn hoof soles
# (riding.js placeSaddleHorse): the planted hooves meet the ground under each, and a lifted one never
# goes into it. The real horse walks and trots every rider round in 1812, 1835 and 1904 (a stride
# every 15 m) and every saddle horse stands: how high the lowest hoof floats, how far a planted hoof
# stands off its ground, how deep any hoof goes in, and no 1904 hoof off the carriageway. Node only
# (the ground the placement reads, no decks or plank walks), about 15 s. Not a visual review. Added
# at the end to keep earlier steps in their --part k/N slots.
step "Every ridden horse's hooves meet the ground at walk, trot and stand in 1812, 1835 and 1904, and 1904's stay on the carriageway (T-4739)" \
  node tools/test_saddle_hoof_ground.mjs
# T-4743 (People H23 follow-up; the people reviews of rounds 10 to 13, clothing/six-roles-seated): sat on
# the review's box, Frances Glessner kept her standing silhouette and the box stood bare beside her skirt,
# from the front and the side: every panel of a seated skirt turned back along the seat, so a skirt cut
# close at the hip lay no wider than the hips. On a seat that gives its side edges (humans.js
# setPosture's `seat`), a skirt now lies out along the seat the way its panel faces and falls at the
# seat's side or back (human-skirt.js seatPlan). On the real exports of ten women in long skirts
# dressed by dress()'s own passes (Frances at every level), `bench_feet` on the box held on the CPU:
# the box no more than BOX_CM2 (120 cm2) beside the skirt from the front, above, the sides and behind, and no
# skirt deeper than IN_DEEP_MM into the seat; round 14 (the review of run 53147207411): and no shelf, the
# skirt standing no more than SHELF_MM further past the seat's sides at its top than lower down, and (run
# 53207412722) no more than TEAR_CM2 of the seat's top seen through the skirt. Node only, not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "Seated in a long skirt, the skirt drapes over the seat's sides and back, with no shelf past them, and the seat does not show beside it or through it (T-4743)" \
  node tools/test_seated_skirt_spill_t4743.mjs

# T-4745 (People H23 follow-up; the review of round 14's run 53147207411, clothing/potawatomi-woman-blanket-
# close): with her hands clasped in front the Potawatomi woman's red calico sleeve cut a notch up into the
# lower edge of her trade blanket: the clasp drew her elbows out and back, from under the blanket. A woman
# wearing a wrap over her shoulders clasps with her elbows down at her sides (human-actions.js
# SHOULDER_WRAP). On the real export at every level, the clasp held on the CPU: the upper sleeve seen in
# front of the blanket at most NOTCH_CM2 from the front, quarters and sides. Node only, not a visual review.
# Added at the end to keep earlier steps in their --part k/N slots.
step "The Potawatomi woman's blanket stays over her sleeve with her hands clasped in front, at every level (T-4745)" \
  node tools/test_wrap_clasp_t4745.mjs
# T-4727 (People H22 round 14, the round 13 review's pictures, collars/john-turn-f04..f06): a nick at
# the front of John Glessner's armhole. On the real exports dressed by dress()'s own passes (CPU): in
# the pit of every sleeved coat's arm (John, the coachman, Peck, the 1812 private; LOD0 and LOD1) few
# edges folded over, the shading normal near its posed surface and evened along the cloth in every
# pose. Mary Reynolds' apron strap (T-4728) is measured and printed, not gated. Not a visual review.
# Added at the end to keep earlier steps in their --part k/N slots.
step "Coat armpits no longer fold or shade as a nick (T-4727)" \
  node tools/test_human_h22_round14.mjs
# T-4729 (People H22 follow-up, round 15; the round 14 review, collars/soldier-crossbelts-1812-
# shoulders-front and -back): white shards stood out from the 1812 private's crossbelts beside the
# collar and their tops folded over the shoulders in uneven corners. Cast in along their own crumpled
# normals, a third of their points missed the coat and kept the weights of its nearest vertex, so as
# the arms came down from the bind pose neighbouring points went different ways. They now take the
# weights of the coat cloth nearest each point (human-layover.js rideNearest, LOD0-2) and their
# sides run along their smoothed line (human-collar.js STRAP_FAIR). On the real exports dressed by
# dress()'s own passes (CPU, about 10 s), idle, walking, turning and with the arms out, forward and
# back: over the shoulder no belt point stands out from its place on the coat, the outline runs on,
# and the coat stays under them. And where the two belts cross on the back no point stands out off
# the coat in a crease (round 15's first picture run saw a white one there: the strap fairing now
# keeps its across in the belt's own plane). Not a visual review. Added at the end to keep earlier
# steps in their --part k/N slots.
step "The 1812 private's crossbelts keep clean edges over the shoulder as he moves, no shards, no crease where they cross, the coat under them (T-4729)" \
  node tools/test_human_h22_belt_shoulders.mjs

# People H22 round 15 (T-4728, T-4727): Mary Reynolds' apron strap narrowed over the top of her
# shoulder so it and its frill stay in off the sleeve (how far out they reach, the frill's corner,
# the strap above her shoulders' line from the front, the bodice through them), and John Glessner's
# shoulder seams' open ends lying shaded as the cloth; his armhole pocket held where it is. Node
# only, not a visual review. Added at the end to keep earlier steps in their --part k/N slots.
step "Apron strap kept in over the shoulder, coat seam ends shaded as the cloth (T-4728, T-4727)" \
  node tools/test_human_h22_round15.mjs

check_summary
exit $CHECK_FAILED

# T-4322 (People H37), round 13: the people review of dev with round 12 (run 52173947603, 1871 State
# Street on a Sunday) still saw a pack of look-alike walkers: two parties of four of the street crowd
# laid at one place on the west walk, walking through each other as one bunch of eight. And two at
# one newspaper corner ended their walks 0.73 m apart (town-1871.js pointsAt clamped every walk end
# past the block to its corner). Strangers going one way on the walk now keep behind one another
# (crowd.js keepBehind), and a walk that would run past the block ends in the room there is. Node
# only (the real 1871 streets, doors, people and crowd layer, 60 s at State and Madison; the town's
# walk ends), about 7 s. Not a visual review. Added at the end to keep earlier steps in their
# --part k/N slots.
step "1871 walk ends that ran past a block are spread before its corner, not piled at it (T-4322)" \
  node tools/test_group_keep_behind.mjs

# T-4732 round 15 (People H24 follow-up): round 14's review still saw the pinstripes on John's coat
# bend in stepped chevrons across the upper chest beside the lapel notch (materials/wool-r14-lapel).
# That was the arm's skinning, not the lay: the chest beside the armhole carries part of the upper
# arm, so lowering the arms from the bind pose turned the stripes at every triangle's edge. fabric.js
# now lays the body's pattern on the garment as it stands with the arms down (LAY.down, layDown,
# chiLayPos). A figured cloth (dots, a sprig, a damask: LAY.figured) keeps its figures on the bind
# pose (round 15's second picture run drew a sprig on Kate Ryan's bodice out into a streak). Node only
# (John's coat, a driver's striped shirt and Kate Ryan's sprigged bodice dressed by the page's passes,
# bind to idle pose), about 10 s. Not a visual review. Added at the end to keep earlier steps in their
# --part k/N slots.
step "John's chest pinstripes run straight across the triangles with the arms down, not in steps (T-4732)" \
  node tools/test_fabric_t4732_chest_lay.mjs

step "1893 west downtown, Englewood, Ashland Boulevard and the stock yards stand on their surveyed lots and build in both details (T-4935, T-4936)" \
  sh -c 'python3 tools/test_downtown_west_1893.py --check && node tools/test_downtown_west_1893.mjs && python3 tools/build_district_contexts_1893.py --check'
