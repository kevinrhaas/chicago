#!/usr/bin/env node
/**
 * T-0235 — what the renderer gate COSTS on this machine, and which parts of it
 * cover the change you actually made.
 *
 *   node tools/smoke_budget.mjs                    # the measured cost of the whole gate
 *   node tools/smoke_budget.mjs --for <path>…      # the parts that cover those files
 *   node tools/smoke_budget.mjs --for-diff [ref]   # the same, off `git diff --name-only`
 *   node tools/smoke_budget.mjs --legs             # the nightly gate leg by leg, vs its cap
 *   node tools/smoke_budget.mjs --self-test        # the map has not rotted (check.sh)
 *
 * WHY THIS EXISTS. A steward run's single foreground command is capped at 600 s,
 * so no run can take the gate whole: it takes the parts that cover what it
 * touched, and until this tool nothing said which those are. A run therefore
 * either ran all fifteen commands — more than its whole budget — or picked by
 * feel.
 *
 * THERE ARE THREE CAPS AND THEY BOUND THREE DIFFERENT THINGS (T-0450). This
 * file used to say the 30-minute cap T-0170, T-0173 and T-0181 reason against
 * "describes some other machine", and offered the gate's 55 m 10 s whole-body
 * figure as the proof. It is not proof, because the two are not the same
 * quantity, and the machine is the same one:
 *   - 600 s   caps ONE FOREGROUND COMMAND in a steward run — this tool's budget;
 *   - 30 min  caps ONE LEG of the nightly gate (`chicago-4d-bake.yml` § `smoke`,
 *             `timeout-minutes`), one viewport over one range of parts, eight
 *             legs in parallel — which is the bound those three tickets take
 *             their margins against, correctly;
 *   - 90 min  caps the WHOLE body in one process (`chicago-4d-smoke.yml`
 *             § `smoke`, `timeout-minutes`), which has no per-leg cap at all,
 *             and is what the 55 m 10 s reading was taken under.
 * Neither of the last two bounds the other. `--legs` totals the record against
 * the per-leg cap; the default report totals it against the whole-body one.
 *
 * THE FIGURES ARE READ, NEVER ASSERTED. Every second printed here comes out of
 * `tools/dev-smoke-state.json`, the standing record T-0216 built, filtered to
 * readings taken ON THIS CLASS OF MACHINE (`host.kind: steward-runner`) against
 * the published mirror. Nothing here is a bar, a gate or a promise — it is the
 * record, summarised, with the parts it has no reading for named as such. When
 * the town grows and the parts get re-cut again, the numbers move on their own.
 *
 * THE MAP CAN ONLY EVER ADD PARTS. A path the map does not know maps to THE
 * WHOLE GATE, not to nothing — so a file nobody thought about makes the recipe
 * bigger rather than quietly making it smaller. `--self-test` holds that, holds
 * the part count against `smoke_renderer.mjs`'s own `PARTS`, and holds every
 * pattern in the map against the committed tree, so a renamed module shows up
 * here rather than as a part that silently stopped being recommended.
 *
 * THE NUMBERING CHANGED THREE TIMES ON 2026-08-30, and this tool holds every
 * epoch. T-0346 made old part 4 into 4 + 5 + 6 and old 5-9 into 7-11; T-0173
 * halved part 7 (8-11 -> 9-12); T-0170 halved part 10 (11-12 -> 12-13).
 * T-2044 APPENDED part 14, which renumbers nothing. T-2337 (2026-10-11) halved
 * part 10 again, at the sward census in every community (11-14 -> 12-15).
 * Readings filed before any of those are labelled in the numbering of their day,
 * and this tool RENUMBERS them rather than discarding them, pushing each reading
 * through every cut it predates — the content of old part 5 is the content of
 * new parts 7+8, so the reading is a reading of that group. Three readings
 * cannot be renumbered to a single part and are reported as the group they are:
 * old part 4 is 4+5+6, a T-0346-era part 7 is 7+8, and a part 10 filed before
 * T-2337's cut is 10+11 (one filed before T-0170's as well is 10+11+12).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');                 // chicago/4d
const REPO = path.resolve(APP, '..', '..');           // the monorepo root
const STATE = path.join(HERE, 'dev-smoke-state.json');
const SMOKE = path.join(HERE, 'smoke_renderer.mjs');

/** Parts of the smoke body. Mirrors `PARTS` in tools/smoke_renderer.mjs, and
 *  `--self-test` fails if the two ever disagree. */
// T-2044 APPENDED part 14 (the arrival-to-jaunt path). An append renumbers no
// reading, so no epoch is added below. T-2337 halved part 10 and renumbered
// 11-14 as 12-15, which is an epoch, and is added below.
const PARTS = 15;

/** A steward run's single foreground command is capped at 600 s (ROADMAP § THE
 *  RUN BUDGET). Recipes are packed to a lower figure so a part that has grown
 *  since its last reading does not put the command over on its own. */
const CEILING_S = 600;
const PACK_TO_S = 480;

/** The two renumberings of 2026-08-30, newest last. A reading is renumbered
 *  through every cut it PREDATES, in order, so the arithmetic composes instead
 *  of having to be restated each time the body is cut again.
 *  T-0346: old part 4 is new 4+5+6, and old 5-9 are new 7-11.
 *  T-0173: old part 7 is new 7+8, and old 8-11 are new 9-12. */
const RENUMBERED_AT = Date.parse('2026-08-30T03:35:16Z');          // T-0346
const RENUMBERED_AGAIN_AT = Date.parse('2026-08-30T05:20:22Z');    // T-0173
const HALVED_AT = Date.parse('2026-08-30T06:14:00Z');              // T-0170
/** T-2337: old part 10 is new 10+11, and old 11-14 are new 12-15. Set at the
 *  moment the cut was committed; a reading filed before it is in the old
 *  numbering. */
const HALVED_AGAIN_AT = Date.parse('2026-10-11T03:40:00Z');                // T-2337

/** Which parts cover which change.
 *
 *  Each entry is a path prefix or a `*`-glob against the repo-relative path
 *  inside `chicago/4d/`, and the parts of the smoke body that read what it
 *  produces. The justification for each row is the part's own section headings
 *  in `smoke_renderer.mjs` — see docs/SMOKE-BUDGET.md, which lists them.
 *
 *  `ALL` means every part: the file feeds the whole scene, so no part can be
 *  ruled out. That is also what an UNKNOWN path maps to. */
const ALL = Array.from({ length: PARTS }, (_, i) => i + 1);

/** THE GATE'S OWN SHAPE, READ OUT OF THE WORKFLOWS RATHER THAN RESTATED HERE
 *  (T-0450). The nightly gate cuts each viewport into stage LEGS and caps each
 *  leg; the full-body workflow runs everything in one process and caps the job.
 *  Both figures were prose in docs/SMOKE-BUDGET.md, in three places, spelled in
 *  a part numbering that has been re-cut four times in 2026 — so they are read
 *  from the files that actually carry them, and `--self-test` holds the legs
 *  against `PARTS`. A checkout without `.github/` (a sparse one, say) gets
 *  `null` and a report that says so, never a guessed number. */
const BAKE_WF = path.join(REPO, '.github', 'workflows', 'chicago-4d-bake.yml');
const FULL_WF = path.join(REPO, '.github', 'workflows', 'chicago-4d-smoke.yml');

/** The body of a top-level job in a workflow file: everything from `  <job>:`
 *  down to the next line at that indent. Sliced rather than matched, because a
 *  regex built by string concatenation is one escape away from silently
 *  matching nothing, and a budget tool that quietly reports no legs is exactly
 *  the failure T-0450 is about. */
function jobBlock(file, job) {
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const lines = src.split('\n');
  const head = lines.findIndex((l) => l === `  ${job}:`);
  if (head < 0) return null;
  const body = [];
  for (let i = head + 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() && !/^ {3}/.test(l)) break;    // back out to the next job, or to column 0
    body.push(l);
  }
  return body.join('\n');
}

function gateShape() {
  const bake = jobBlock(BAKE_WF, 'smoke');
  const full = jobBlock(FULL_WF, 'smoke');
  const shape = { legCapS: null, wholeCapS: null, legs: null, viewports: null };
  if (bake) {
    const cap = /^ {4}timeout-minutes: (\d+)$/m.exec(bake);
    const stage = /^ {8}stage: \[([^\]]*)\]$/m.exec(bake);
    const view = /^ {8}viewport: \[([^\]]*)\]$/m.exec(bake);
    if (cap) shape.legCapS = Number(cap[1]) * 60;
    if (view) shape.viewports = view[1].split(',').map((t) => t.trim().replace(/^'|'$/g, '')).filter(Boolean);
    if (stage) {
      shape.legs = stage[1].split(',').map((t) => t.trim().replace(/^'|'$/g, '')).filter(Boolean)
        .map((label) => {
          const [lo, hi] = label.split('-');
          const a = Number(lo);
          const b = hi === undefined ? a : Number(hi);
          const parts = [];
          for (let i = a; i <= b; i++) parts.push(i);
          return { label, parts };
        });
    }
  }
  if (full) {
    const cap = /^ {4}timeout-minutes: (\d+)$/m.exec(full);
    if (cap) shape.wholeCapS = Number(cap[1]) * 60;
  }
  return shape;
}
/** NONE is not a gap. It is the map SAYING that no part of the smoke body reads
 *  this path, which is a different statement from "nobody wrote a row for it" —
 *  the second maps to the whole gate. A NONE-only change still runs one cheap
 *  staged pass per viewport, because boot, the page-error check and the vendor
 *  checks are taken in EVERY invocation whichever stage is asked for. */
const NONE = [];
const COVERAGE = [
  // T-2200: the walk does not load this isolated comparison page. Its dedicated
  // qa_glessner_t2200.mjs covers both viewports; popup.js still selects stage 3.
  ['renderers/web/glessner-baseline.html', NONE, 'isolated page: qa_glessner_t2200.mjs'],
  ['renderers/web/js/glessner-baseline.js', NONE, 'isolated page: qa_glessner_t2200.mjs'],
  ['renderers/web/css/glessner-baseline.css', NONE, 'isolated page: qa_glessner_t2200.mjs'],
  // The management console (2026-11-30): the admins' page, never loaded by the walk; the
  // vendored Polecat Shell is read by it alone. tools/test_console.mjs is its gate.
  ['renderers/web/visitors.html', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/console.js', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/console-kit.js', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/console-control.js', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/console-costs.js', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/costs-data.js', NONE, 'the admin console\'s cost and keys data: test_console_costs.mjs'],
  ['renderers/web/js/console-archive.js', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/js/console-report.js', NONE, 'the admin console\'s archive and report numbers: test_console_archive.mjs'],
  ['renderers/web/js/console-audit.js', NONE, 'the admin console\'s audit log: test_console_control.mjs'],
  ['renderers/web/js/control-store.js', NONE, 'the admin console\'s blocks, erasures and audit rows: test_console_control.mjs'],
  ['renderers/web/js/visitors.js', NONE, 'the admin console\'s data helpers: test_console.mjs'],
  // T-3956: the Mac and PC preview's Downloads page and data (the console and the launch page only).
  ['renderers/web/js/console-downloads.js', NONE, 'the admin console\'s Downloads page: test_preview.mjs'],
  ['renderers/web/js/preview-data.js', NONE, 'the Mac and PC preview\'s data (launch page and console): test_preview.mjs'],
  ['renderers/web/css/console.css', NONE, 'the admin console page: test_console.mjs'],
  ['renderers/web/vendor/MANIFEST', NONE, 'the vendored-code register: prose, never fetched'],
  ['renderers/web/vendor/MANIFEST.sha256', NONE, 'the vendored files\' hashes for sha256sum -c, never fetched'],
  ['renderers/web/vendor/polecat-shell-0.6.3/', NONE, 'the shell the admin console alone loads: test_console.mjs checks its hashes'],
  // T-2685: the Observatory home page is not the walk; no smoke part loads it.
  ['renderers/web/js/settings-app.js', [12, 13], 'the Settings tabs, units, controls help and display choices'],
  ['renderers/web/js/places-viewer.js', NONE, 'the scan entry: test_places.mjs --browser'],
  ['renderers/web/js/places-objects.js', NONE, 'the Places-only object catalog: test_places.mjs --browser'],
  ['renderers/web/js/places-cleanup-editor.js', NONE, 'the Places-only cleanup editor'],
  ['renderers/web/js/places-cleanup-replay.js', NONE, 'the Places-only replay player: test_places_cleanup_replay.mjs'],
  ['renderers/web/js/places-cleanup-view.js', NONE, 'the Places-only view of original and refined meshes'],
  ['renderers/web/js/places-drag.js', NONE, 'the Places-only arrangement drag input: test_places.mjs --browser'],
  ['renderers/web/js/places-furniture.js', NONE, 'the Places-only shared furniture display and placement'],
  ['renderers/web/js/places-furniture-data.js', NONE, 'the source-bound Places furniture catalog and plan: test_places.mjs'],
  ['renderers/web/js/places.js', NONE, 'the scan record and collision grid: test_places.mjs --browser'],
  ['renderers/web/css/places.css', NONE, 'the scan launcher and walkthrough chrome: test_places.mjs --browser'],
  ['places/packages/', NONE, 'the scan packages: test_places.mjs --browser'],
  ['places/recipes/', NONE, 'the prepared scan recipes and comparison cameras: Places bake and browser checks'],
  ['places/furniture/', NONE, 'the shared Places model library and its reproducible source recipe'],
  ['tools/places/', NONE, 'Places-only import and published browser checks: test_places.mjs --browser'],
  ['tools/write_places.mjs', NONE, 'generates the separate Places routes: test_places.mjs'],
  ['tools/test_places.mjs', NONE, 'the Places-only package and browser tests'],
  ['tools/test_places_cleanup_replay.mjs', NONE, 'the Places-only replay regression'],
  ['tools/test_matterpak_scan.py', NONE, 'the offline MatterPak scan and recipe tests'],
  ['tools/smoke_budget.mjs', NONE, 'the test selector itself: smoke_budget.mjs --self-test'],
  ['renderers/web/portal/', NONE, 'the Observatory home page: test_portal_clips.mjs --browser, write_entry_pages --self-test'],
  ['data/comparisons/glessner/', NONE, 'isolated comparison data: qa_glessner_t2200.mjs'],
  // T-2265: the K01 component contract and the Glessner baseline measured against it.
  // Read by tools/k01_contract.mjs in check.sh; neither published nor fetched.
  ['data/components/', NONE, 'component contract + measured baseline: k01_contract.mjs --check'],
  ['data/music/', NONE, 'generated-music cue files (T-3710), never served themselves; tools/fal_music.mjs reads them, and prepare_audio.py --score-only copies jaunts.json into the audio catalogue: test_fal_music.mjs, test_sound.mjs'],
  // T-2288: the K02 stone library. The GLBs bake it in; at runtime publish.sh ships the
  // foundation rubble (underpinning.js, T-3492) and the Lemont walling and dressed trim
  // (landmark-dress.js, T-3879) as web maps under data/textures/, which no smoke part
  // looks at on its own. tools/k02_stone_study.mjs captures it at both viewports on its own page.
  ['assets/textures/prairie_1904_stone/', NONE, 'K02 stone library: k02_stone_study.mjs'],
  // T-2635: the building summary records' schema. No module fetches the compiled
  // data/inspect/ yet (T-2638's Inspect app will, and moves this row to the part that
  // draws it then); tools/compile_summaries.py --check and --self-test hold it in check.sh.
  // data/summaries/ gets its row with the first record in it (T-2637): a row for a path
  // the tree does not hold is refused as rot.
  ['data/summary.schema.json', NONE, 'the shape those records are refused against: compile_summaries.py'],
  // T-3037: the structure records' schema. No module fetches it; validate.py holds every
  // record to it in check.sh, and what a record says reaches the browser through its sidecar.
  ['data/structures.schema.json', NONE, 'the shape structure records are refused against: validate.py'],
  // T-2662 (prepared): the Guide's glossary and FAQ. No module reads them until the Navigator
  // Guide (T-2661) lands; check_guide.py holds them in check.sh.
  ['data/guide/', NONE, 'the Guide glossary and FAQ, read by no module yet: check_guide.py'],
  // T-2637: the first record. Compiled into data/inspect/ at publish, which no module reads yet.
  ['data/summaries/', NONE, 'authored summary records, read by no module until the Inspect app: compile_summaries.py'],
  // T-2641: the style library, compiled with the records into inspect/<scene>.json at publish
  // and drawn by Inspect's Design tab, which part 14 reads on Glessner House. Its schema is held
  // by compile_summaries.py in check.sh and fetched by no module.
  ['data/styles/', [14], 'the style guide modules Inspect\'s Design tab shows (T-2641)'],
  ['data/style.schema.json', NONE, 'the shape a style module is refused against: compile_summaries.py'],
  // T-2702: 1904's own household cards and the directory compiled from them. main.js
  // fetches a people.json only for a scene that draws `residents`, which 1904 does not
  // (T-1740), so no module reads either; test_people_scene.py holds them in check.sh.
  ['data/residents_1904/', NONE, '1904 household cards, read by no module: test_people_scene.py'],
  // T-3690: the 1871 town's household cards (tools/town_people_1871.py), compiled into the
  // 1871 directory and resident sidecars the cards read, as data/residents/ is for 1835.
  ['data/residents_1871/', [1, 3, 4, 5, 13, 14], 'the 1871 town\'s household cards, compiled into its resident cards'],
  ['data/sidecars/1904/people.json', NONE, 'the 1904 directory, fetched by no module (1904 draws no residents): test_people_scene.py'],
  // Which files git tracks. What publish.sh writes into the untracked mirror is held by
  // check_published.mjs in check.sh, not by the renderer.
  ['.gitignore', NONE, 'which files git tracks — the mirror is held by check_published.mjs'],
  // The licence register is prose a gate reads (validate.py); no module fetches it.
  ['assets/LICENSES.md', NONE, 'the licence register: validate.py, not the renderer'],
  // --- read by no part of the scene: the gate's own tooling, the backlog, the
  // --- prose. check.sh is what covers these, not the renderer.
  ['tools/', NONE, 'the gate\'s own tooling — not served to the browser'],
  ['generators/', NONE, 'the bake\'s generators — their output is the data rows below'],
  ['patches/', NONE, 'vendored patches applied at build time, not at run time'],
  ['tickets/', NONE, 'the backlog'],
  // T-1148. Committed READINGS — what an instrument saw, on a day, on a tree.
  // `tools/publish.sh` copies no part of this directory into the mirror and no
  // module under `renderers/` fetches a path in it, so the scene cannot load one
  // however wrong it is; `tools/check.sh` is what holds them, by re-deriving the
  // rule each one was taken for. Without this row a new reading is an unmapped
  // path, and an unmapped path prices at the whole gate — which is thirteen parts
  // per viewport to cover a JSON file nothing reads.
  ['data/render/', NONE, 'committed instrument readings — neither published nor fetched'],
  ['docs/', NONE, 'prose — except docs/LIBERTIES.md, which compiles into the scene'],
  // Portable human records and compressed deliveries now feed the1835 scene.
  // Bootstrap/eligibility, resident cards, movement and the existing budget ladder
  // cover a visible actor; source contracts and canonical CI remain additional checks.
  ['data/humans/', [1, 3, 4, 5, 13], 'portable human scene/index/identity, resident card and town budgets'],
  ['assets/humans/', [1, 4, 5], 'actual source/web human assets served by the scene; loader and town budgets'],
  ['README.md', NONE, 'prose'],
  ['AGENTS.md', NONE, 'prose'],
  // The changelog entry file a PR adds (owner, 2026-10-10). Nothing serves or imports
  // it: the fold on dev turns it into renderers/web/js/changelog.js after the merge,
  // and on the PR `changelog-entries.mjs --check` holds its shape and budget. Without
  // this row every PR, which now always carries one, would price at the whole gate.
  ['changelog.d/', NONE, 'changelog entry files — folded into changelog.js on dev, not served'],
  // T-4055: interior plans, the room library and their checks. publish.sh copies no part
  // of interiors/ and no module under renderers/ imports it until the interior renderer
  // lands (T-4066), which must move this row onto the parts that draw a room.
  ['interiors/', NONE, 'interior plans and their libraries — not yet published or fetched; test_interiors_plan.mjs is their gate'],
  ['firebase/', NONE, 'the mail function (T-3850) — deployed to Firebase, never published or served; tools/test_mail.mjs is its gate'],
  // T-2558: the H0 WebGPU spike (RENDERING.md section 8). publish.sh copies
  // renderers/web/ alone, so nothing here reaches the mirror, and walk/ imports nothing
  // from it (it reads walk/'s published files, never the reverse). The smoke body cannot
  // load it; tools/measure_hd_spike.mjs is the instrument that boots it.
  ['renderers/web-hd/', NONE, 'the unpublished H0 spike — booted by measure_hd_spike.mjs, never by walk/'],
  ['tools/smoke_renderer.mjs', ALL, 'the gate itself'],

  // --- the whole scene: geometry, the scene graph, the boot chain, the mirror
  ['assets/', ALL, 'meshes and the material sheet — every part draws them'],
  ['data/structures/', ALL, 'the records the whole town is built from'],
  ['data/scenes/', ALL, 'what the scene loads at all'],
  ['data/datum.json', ALL, 'the projection every metre in the scene is in'],
  ['data/exclusions.json', ALL, 'what the scene declares it is NOT drawing'],
  ['renderers/web/js/main.js', ALL, 'the boot chain'],
  ['renderers/web/js/scene-loader.js', ALL, 'the boot chain'],
  ['renderers/web/js/crash-guard.js', ALL, 'imported by the boot chain (main.js), which it can step down a tier; its card and its lost-context reloads are asserted in part 6 at 390x780 (T-2547)'],
  ['renderers/web/js/structure-versions.js', ALL, 'imported by the boot chain (scene-loader.js); the version switch itself is asserted in part 3 (T-1727)'],
  ['renderers/web/js/world.js', ALL, 'the world the parts all measure against'],
  ['renderers/web/js/geometry.js', ALL, 'shared geometry the parts all read'],
  ['renderers/web/index.html', ALL, 'the page itself'],
  ['renderers/web/css/', ALL, 'the chrome every panel check clicks'],
  ['data/reconstruction/', ALL, 'the infill programme the records are expanded from'],
  // T-3235. The image gate's cameras and match records (AGENTS.md rule 11). No module under
  // renderers/ fetches them: they reach the browser only through what compile_pictures.py
  // (a picture's spot) and jaunt_built_so_far.py (the built-so-far walk) derive from them,
  // and those derived sidecars and jaunts are priced by their own rows.
  // T-3417. The people match's reference sets, subjects and match records: read by
  // tools/people_match.mjs and test_people_match.mjs, published and fetched by nothing.
  ['data/people_match/', NONE, 'the people match\u2019s reference sets and match records \u2014 read by the rig and its gate, fetched by no renderer'],
  ['data/reference_views/', NONE, 'the image gate\u2019s cameras and match records \u2014 read by the gate\u2019s tools and two compilers, fetched by no renderer'],
  // T-1971. The housing deal's ledger reaches the scene only through the sidecars
  // compile_scene writes from it (`residents[]` on the building card), which are priced
  // by their own rows. No module under renderers/ fetches it.
  ['data/reconstruction/1835_housing_seats.json', NONE, 'the housing deal\u2019s ledger \u2014 read by compile_scene, fetched by no renderer'],

  // --- AND NO ROW FOR site/4d/ ANY MORE (T-0938). The published mirror had six
  // rows here, and every one of them existed to price a path that could appear in a diff.
  // The mirror is untracked and generated now, so it cannot: `--for-diff` below reads
  // `git diff --name-only` and an ignored tree is never in it. That deletes the hazard the
  // last two of those rows were written for rather than pricing it — publish.sh rewrote
  // the build sha and Central date into walk/index.html on EVERY run, so every publishing
  // PR touched it, and before the NONE row existed the mirror catch-all sent the stamp to
  // all 13 parts (run #1464, 2026-09-03: seven legs for two census page files). A PR is
  // priced on the source it changed, which is the only thing it changes now.

  // --- PART 1: the enclosure layer, the plantings inside it, and the signs
  // T-2638: Inspect, the Navigator's Overview front page. Part 3 reads it on a fallback
  // building (Hogan's store), part 14 on the Glessner summary record and the 1904 tabs, part 4
  // the 1835 tabs once in the town (T-2639); part 13 the rail.
  ['renderers/web/js/apps/inspect.js', [3, 4, 13, 14], 'the Inspect app: its rail entry and its lazy screen'],
  ['renderers/web/js/apps/inspect-view.js', [3, 4, 14], 'Inspect\'s Overview front page (M7) and its tabs (T-2639)'],
  // T-3266: the People tab's former residents of a 1904 house; part 14 reads the 1904 tabs.
  // T-3430: the People app as a directory (1904's People screen); part 14 searches it and opens its cards.
  ['renderers/web/js/apps/people-view.js', [14], 'the People app as a directory: search, household and person cards (T-3430)'],
  ['renderers/web/js/people-directory.js', [14], 'the People directory\u2019s households and search (T-3430)'],
  ['renderers/web/js/apps/former-residents.js', [14], 'Inspect\'s People tab: former residents of a 1904 house (T-3266)'],
  ['renderers/web/js/inspect-sources.js', [4, 14], 'Inspect\'s Details and Sources tabs: facts by grade, by source (T-2644, T-3435)'],
  // T-2645: the Photos tab. Part 14 reads it on Glessner House (pictures, All N, From this
  // spot); part 4 opens every tab of an 1835 building, Photos included.
  ['renderers/web/js/photos-tab.js', [4, 14], 'Inspect\'s Photos tab (T-2645)'],
  ['renderers/web/css/photos.css', [4, 14], 'Inspect\'s Photos tab, its grid and tiles (T-2645)'],
  // T-2643: Inspect's Story timeline; part 4 reads it on an 1835 building, part 14 on Glessner.
  ['renderers/web/js/inspect-story.js', [4, 14], 'Inspect\'s Story tab: BUILT, YOU ARE HERE and TODAY (T-2643)'],
  // T-2641: Inspect's Design tab; part 14 reads Glessner's style card, hotspots and Show me,
  // part 4 an 1835 building with no record or module, which falls back to its own sidecar.
  ['renderers/web/js/inspect-design.js', [4, 14], 'Inspect\'s Design tab: the style card, On this house, Compare styles (T-2641)'],
  // T-3435: the style guide every Design tab is written from; parts 4 (1835) and 14 (Glessner).
  ['renderers/web/js/style-guide.js', [4, 14], 'Inspect\'s Design tab: the written style guide (T-3435)'],
  ['renderers/web/js/enclosures.js', [1], 'the enclosure layer (T-0038)'],
  ['renderers/web/js/yards.js', [1], "the town's lot-line yard fences (T-0068)"],
  ['renderers/web/js/signage.js', [1], 'the business signs (T-0039, T-0066)'],
  ['data/enclosures/', [1], 'fences, the pound, the dooryard pickets'],
  ['data/signage/', [1], 'what the signs say'],
  ['renderers/web/js/wells.js', [1], "the fort's well head (T-0887)"],
  ['data/wells/', [1], 'the well records'],

  // --- PART 2: the trading frontages, the river's edge and what floats on it
  ['renderers/web/js/frontage.js', [2], 'the frontage layer (T-0082, T-0090)'],
  ['renderers/web/js/yard.js', [2], 'the yard goods at the trading frontages (T-0040)'],
  ['renderers/web/js/compact-streams.js', [1, 2], 'the compact vertex streams the fences (1), the walks and the yard goods (2) are laid in (T-2569)'],
  ['renderers/web/js/wharves.js', [2], 'the river wharves (T-0041) and walking one (T-0058)'],
  ['renderers/web/js/working-bank.js', [2], 'the worked river bank and its landing aprons (T-1771)'],
  ['renderers/web/js/boats.js', [2], 'the boats on the river (T-0063)'],
  ['renderers/web/js/vessels.js', [2], 'the vessels on the river and the lake, their crews and circuits (T-3612)'],
  ['renderers/web/js/pier-gang.js', [2], 'the men at work on the 1835 harbour piers (T-1407)'],
  ['renderers/web/js/vessel-model.js', [2], 'the planked and rigged hulls of the vessels (T-3612)'],
  ['renderers/web/js/fleet.js', [2], 'the 1871 port\'s crowd of vessels, drawn as instances (T-3877)'],
  ['renderers/web/js/fleet-model.js', [2], 'the 1871 fleet\'s hull templates (T-3877)'],
  ['renderers/web/js/wakes-1871.js', [2], 'the wakes behind the 1871 hulls under way (T-3553)'],
  ['renderers/web/js/boat-pilot.js', [2], 'taking the helm of a vessel or a crossing boat (T-3612)'],
  ['renderers/web/js/fleet-decks.js', [2], 'the 1871 moored hulls\' decks and gangways as ground (T-3553)'],
  ['renderers/web/js/fleet-fire.js', [2], 'the 1871 hulls burning or towed clear in the Great Fire (T-4644)'],
  ['renderers/web/js/fleet-helm.js', [2], 'taking the helm of an 1871 hull, her hands and her way home (T-3553)'],
  ['renderers/web/js/swing-bridges-1871.js', [2], 'the 1871 swing bridges turned for a held hull (T-3553)'],
  ['renderers/web/js/confidence.js', [2, 3, 6], 'the confidence view, its card and its menu'],
  ['data/frontage/', [2], 'the frontage records'],
  ['data/wharves/', [2], 'the wharf records'],
  ['data/boats/', [2], 'the boat records'],
  ['data/yard/', [2], 'the yard goods'],

  // --- PART 3: the ground you stand on, and the card that says why
  ['renderers/web/js/ground.js', [3], 'the ground faces the sky (R-BUG3c)'],
  ['renderers/web/js/terrain.js', [3], 'the ground the town stands on'],
  // What publish prebuilt, read before the ground, the distant base and the frontage ask
  // for theirs; every part boots through it, and the zero-page-errors check reads its 404s.
  ['renderers/web/js/prebuilt-index.js', ALL, 'the list of prebuilt layers the boot reads first'],
  // T-2599. The job pool and the spatial partition its workers run. Only terrain's
  // boot ground tiles go through the pool so far, so part 3 is where it is read;
  // T-2600 moves the other spatialBatch callers and widens this with them.
  ['renderers/web/js/jobs/', [3], 'the job pool, which partitions the ground tiles off the main thread'],
  // Every layer that batches through spatial-batch.js: yards (1), streets (2, 7, 8,
  // 10-12), the ground (3), building cells (8, 9) and the 1904 railway (14).
  ['renderers/web/js/spatial-batch.js', [1, 2, 3, 7, 8, 9, 10, 11, 12, 14], 'the 40 m ground pieces and building cells every batched layer is cut into'],
  // T-2927: it joins the drawn pieces of every batch spatial-batch.js makes and of the
  // structures' cells (buildings.js), so it is read wherever either is.
  ['renderers/web/js/batch-coalesce.js', [1, 2, 3, 7, 8, 9, 10, 11, 12, 14], 'the drawn cells and ground pieces that touch, joined into one draw each'],
  // T-3731: the cull beneath every structure batch's wrappers (buildings.js), read where
  // the structures are drawn: the parts shadow-casters.js and the building cells are read in.
  ['renderers/web/js/batch-cull-index.js', [1, 2, 7, 8, 9, 10, 11, 12, 14], 'each structure piece culled off bounds cached once, a ground cell at a time'],
  // T-1055. terrain.js's ground tile, lifted into its own module so a tool can
  // measure it without a browser. Same part as the file it was lifted out of.
  ['renderers/web/js/prairie-tile.js', [3], 'the ground tile the prairie is painted from'],
  // T-2089. The grass grain the prairie's fine relief is read from: the same
  // ground, so the same part.
  ['renderers/web/js/grass-grain.js', [3], 'the grass grain the prairie\'s relief is lit from'],
  // T-2552. The prairie's world-scale variation map, imported only by terrain.js:
  // the same ground, so the same part.
  ['renderers/web/js/prairie-macro.js', [3], 'the variation map the prairie\'s stands are drawn from'],
  ['renderers/web/js/turf-tile.js', [3, 10, 11, 12], 'the town turf: painted by the ground, thinned in the sward'],
  // T-1797. The ground-strip proof: imported only under `?proof=ground`, which
  // no part loads, so the boot chain never reaches it. Part 1 boots the scene
  // and holds it to zero pageerrors, which is the claim "not imported" rests on.
  ['renderers/web/js/ground-strip.js', [1], 'the ground-strip proof (T-1797), drawn only under ?proof=ground'],
  ['renderers/web/js/ground-strip-mask.js', [1], 'the ground-strip proof\'s layout and mask pixels (T-1797)'],
  ['renderers/web/js/citations.js', [3, 4, 14], 'pick -> provenance, and what kind of source; Inspect\'s Sources tab folds them (T-2644)'],
  ['renderers/web/js/liberties.js', [3, 14], 'the liberties on the card, and in the panel'],
  // T-1519. The People directory's person card is `householdHtml` from this module, and
  // that card is opened and read in PART 12 — so 12 joins the building card (3) and the
  // Evidence panel's household cards (14), which are this module's other two surfaces.
  ['renderers/web/js/residents.js', [3, 13, 14], 'who was here, the person a directory opens, and the people in the panel'],
  // T-1158. The per-attribute tier the household card draws its chip from. Same
  // surfaces as residents.js, which imports it — the building card's resident rows (3),
  // the People directory's person card and its tier filter (12, T-1519: this row said
  // 13 for the directory, which is where the directory is not), and the Evidence
  // panel's household cards (14) — and mapped on arrival, because an unmapped module
  // prices every diff that touches it at the whole gate.
  ['renderers/web/js/attribute-tiers.js', [3, 13, 14], 'which tier each attribute of a person stands on'],
  // T-1041. The agency relation renders on the BUILDING card (part 3) and on the man's
  // own household card in the Evidence panel (part 14) — one module, two surfaces, and
  // both are pinned. `people.js` is the directory itself, mapped for the first time
  // here: it was unmapped, so every diff touching it priced the whole gate.
  //
  // T-1519. It was mapped to part 13 on the belief that the directory is read there,
  // and it is not: every check that opens the People tab, filters it, or opens a person
  // card sits inside `stageOn(12)`. Part 13 touches the directory once, in a defensive
  // `api.people?.close?.()` that asserts nothing. A run that trusted the old row ran
  // part 13 and never opened the directory it had changed. ANCHORS below now holds it.
  ['renderers/web/js/agencies.js', [3, 14], 'the agency on the card, and on the person'],
  ['renderers/web/js/people.js', [13, 14], 'the directory of everyone in the town and the later scene’s no-directory mount controls'],
  // T-0438. The reader the cohort's rows go through once the mirror ships them packed:
  // a letter-list person opened from the directory (13) and a row of the Evidence
  // panel's letter-list group, whose body the smoke reads (14). No building card holds
  // a letter-list name, so part 3 never reaches it.
  ['renderers/web/js/letter-list-roster.js', [13, 14], 'how a letter-list household is read from the published roster'],
  // T-2825: the reader's overlay every card, topic and jaunt applies to what it fetches.
  ['renderers/web/js/reader-text.js', [3, 4, 10, 11, 12, 13, 14, 15], "a record's research prose said for a reader: the card, Inspect, the topics, people, firms and jaunts"],
  ['data/reconstruction/1835_agencies.json', [3, 14], 'the compiled relation both cards read'],
  // T-1959. The placement policy is the seating and yard generators' rule book: what
  // it decides reaches the scene only through the records those generators write (the
  // structures, data/yard/), which are priced by their own rows. No module under
  // renderers/ fetches it, so it is priced as read by nothing rather than at the whole
  // gate that `data/reconstruction/` would otherwise charge a rule's every new column.
  ['data/reconstruction/1835_placement_policy.json', NONE, 'the generators\u2019 rule book \u2014 fetched by no renderer'],
  // T-1160. The Evidence hub is asserted in PART 12 (ten tiles since T-1292, each
  // counting its own mount) and its mounts are stress-measured for overflow in PART 13, so the
  // population profile and the hub itself are read by both and by nothing else.
  // T-2667: the hub is Guide › About this destination; its four cards are opened from
  // Guide's own block in PART 12, and the 1904 hub's cards are read in PART 14.
  ['renderers/web/js/evidence.js', [12, 13, 14], 'Guide › About this destination: the four cards and their tiles'],
  ['renderers/web/js/population.js', [13, 14], 'the town\u2019s people, profiled'],
  ['data/reconstruction/1835_population_profile.json', [13, 14], 'the profile the panel renders'],
  // T-1166. The order book's panel is the ninth tile, asserted in the same PART 12
  // hub check and overflow-measured in PART 13 alongside the profile it subtracts from.
  ['renderers/web/js/orderbook.js', [13, 14], 'what the town still owes, bucket by bucket'],
  ['data/reconstruction/1835_reconstruction_order_book.json', [13, 14], 'the quota the panel renders'],
  // T-1401. The business layer reaches a visitor on TWO surfaces and no others: the
  // building card's Use row, which names the firms in this roof and (since T-1401) the
  // anchored ones sited against it, and the Businesses directory itself, which part 13
  // searches, filters and opens a card from. Mapped on arrival — unmapped, every diff
  // touching a business record priced the whole gate, and the 196 records move together.
  ['renderers/web/js/businesses.js', [3, 13], 'the firms directory, and the crosswalk the card reads'],
  // T-1493. The address book's seat block, shared by the business card (the firms
  // directory) and the person card (the People directory) — and BOTH are part 13
  // (T-1519: this row said the People directory was part 13, which is how part 13
  // came to be pinned here; no check there reads a seat). The BUILDING card never
  // renders it — a roof is the seat, not a reading about one — so part 3 is not
  // pinned here even though `businesses.js` is pinned to it.
  ['renderers/web/js/seat.js', [13], 'the seat a card prints, and the way to it'],
  ['data/reconstruction/1835_address_book.json', [13, 14], 'the rung each household and firm is seated at'],
  ['data/businesses/', [3, 13], 'the compiled business records and their index'],
  ['data/businesses.schema.json', [3, 13], 'the shape those records are refused against'],
  ['renderers/web/js/display-name.js', [3], 'the prose may not name a level the record is not'],
  ['renderers/web/js/popup.js', [3, 4, 14], 'the card a visitor opens, and its sections in Inspect\'s tabs (parts 4, 14; T-2639)'],
  // T-2636: the card's templated head and lead; part 14 reads the 1904 Glessner card's.
  ['renderers/web/js/fallback-summary.js', [3, 14], 'the card\'s opening when no summary is written'],
  // T-3037: the words a card prints for a record's dates, read by the card, Story and Sources.
  ['renderers/web/js/range-words.js', [3, 4, 14], 'the dates a card prints, only as the record dates them'],
  ['renderers/web/js/census.js', [13], 'the town census in Evidence → City'],
  ['data/terrain/', [3], 'the heightfield'],
  ['data/liberties.json', [3, 14], 'the liberties taken on THAT building'],
  ['docs/LIBERTIES.md', [3, 14], 'the source the liberties are compiled from'],
  ['data/residents/', [3, 13, 14], 'the resident cards and Evidence → City count'],
  ['data/sources/', [3], 'the citation -> its document'],
  ['data/sidecars/', [3], 'the record\'s own account, on the card'],

  // --- PARTS 4-6: standing, walking, the detail ladder and the chrome
  ['renderers/web/js/walker.js', [4, 5, 6], 'walking, standing, and the ladder they are measured on'],
  ['renderers/web/js/controls/', [4, 5, 6, 12, 13], 'the pick, the touch backend and the settings'],
  ['renderers/web/js/far-merge.js', [5, 8], 'the detail ladder and the batch merge, which T-0173 moved into part 8'],

  // --- PARTS 7-8: navigation, the roads, the aid and the merge the reach
  // --- stands on. T-0173 cut the third road station, the road-legibility aid
  // --- and the batch merge out of part 7 into part 8.
  ['renderers/web/js/navigation.js', [7], 'navigation and its readouts'],
  ['renderers/web/js/hud.js', [7], 'the readouts a visitor navigates by'],
  // T-2741: today's street and house number under the compass, and the street names'
  // record of where you are in the scene's year, read where the street readout is.
  ['renderers/web/js/modern-streets.js', [7], 'today\'s street and house number, under the compass'],
  ['renderers/web/js/today-view.js', [7], 'the Today window under the compass readout (T-3601)'],
  ['renderers/web/js/today-view-config.js', [7], 'the Today window\'s key and hosts (T-3601)'],
  ['renderers/web/js/today-geo.js', [7], 'the Today window\'s latitude, longitude and heading (T-3601)'],
  ['renderers/web/js/today-register.js', [7], 'the Today window\'s registration onto today\'s ground, year by year (T-3618, T-3682)'],
  ['data/modern/', [7], 'today\'s streets (the City\'s centrelines), under the compass and on the maps'],

  // --- PART 9: what the light does to the town
  ['renderers/web/js/facades.js', [9], 'T-0002, the facade tones'],
  ['renderers/web/js/buildings.js', [8, 9], 'the facades and the shadow reach they carry, and the merged batch part 8 reads the roughness channel out of'],
  // T-3492: the stone under a sill carried level on sloping ground, built inside buildings.js's
  // load and added to its group; part 4's "nothing hovers" reads the stone's foot.
  ['renderers/web/js/underpinning.js', [4, 8, 9], 'T-3492, the underpinnings under a sill carried level on a slope — built in buildings.js\'s load and added to the structures, and read by part 4\'s no-hover check'],
  // T-3408: a phone's structure buckets laid as 16-bit-indexed batches; read wherever buildings.js lays batches.
  ['renderers/web/js/short-index.js', [8, 9], 'the structure batches a phone lays small enough to index in 16 bits'],
  ['renderers/web/js/shadow-casters.js', [8, 9], 'T-2529, the sun\'s pass at `light` — it wraps every structure batch buildings.js makes, so it is read where the facades and their shadows are'],
  ['renderers/web/js/roof-relief.js', [8, 9], 'T-1488, the roof coverings\' relief maps — it binds them inside buildings.js\'s own load loop and adds two batches to the merge part 8 counts'],
  ['renderers/web/js/wall-relief.js', [8, 9], 'T-1963, the walls\' relief maps — bound inside buildings.js\'s load loop like the roofs\', and two more batches for the merge part 8 counts'],
  ['renderers/web/js/batch-bounds.js', [8, 9, 14], 'T-3173, a phone\'s BatchedMesh bounds kept as float32 figures once upload-release.js has computed them — read by every cull, sort and pick of the structures (8-9) and of the 1904 street grid it was measured on (14)'],
  ['renderers/web/js/far-shadow.js', [8, 9], 'T-3286, the far structure pieces\' clustered shadow twins — swapped in for buildings.js\'s pieces inside the sun\'s pass, so it is read where the facades and their shadows are'],
  ['renderers/web/js/far-colour.js', [8, 9], 'T-3312, the far structure pieces\' colour twins at light — swapped in for buildings.js\'s pieces inside the colour pass, so it is read where the facades are'],
  ['renderers/web/js/sub-pixel.js', [5, 8, 9], 'T-3426, the structure pieces under a pixel left out of the colour pass at light — it wraps every structure batch buildings.js makes, so it is read where the facades are (8, 9) and where light is held against full (5)'],
  ['renderers/web/js/far-roof-relief.js', [8, 9], 'T-3284, the roof relief\'s far twins — swapped in for roof-relief.js\'s pieces inside buildings.js\'s colour pass, so it is read where those batches are'],
  ['renderers/web/js/relief-pack.js', [2, 8, 9], 'T-2300, the orl and board grain both relief layers pack at load — the walls (8, 9) and the frontage walks (2)'],
  ['renderers/web/js/wall-grain.js', [8, 9], 'T-1963, which walls take the relief and how much grain their finish shows'],

  // --- PARTS 10-12: what grows, what moves, and the streets a visitor reads
  // (T-2337 cut old part 10 into 10 + 11, so a row that named 10 names both)
  ['renderers/web/js/flora.js', [10, 11, 12], 'the flora census, and the boundary it fades at'],
  // T-2698: the near deal's field tile. flora.js is its only importer (the
  // `nearField` handle), so it is read where the flora census is.
  ['renderers/web/js/near-field.js', [10, 11, 12], 'the near field tile, built through flora.js'],
  // T-2706: the near deal's species and placement as GLSL, and the slot codes
  // flora.js's `dealNearSlot` answers in. flora.js is its only importer.
  ['renderers/web/js/flora-gpu-deal.js', [10, 11, 12], 'the near deal as GLSL, read through flora.js'],
  // T-2716: the deal pass and the tuft's fetch that draw the near ring. flora.js
  // is its only importer.
  ['renderers/web/js/flora-gpu-near.js', [10, 11, 12], 'the near ring drawn from the shader, through flora.js'],
  // T-2894: the mid ring's deal pass, reaped into the mid cards. flora.js is its
  // only importer.
  ['renderers/web/js/flora-gpu-mid.js', [10, 11, 12], "the mid ring's cards dealt on the GPU, through flora.js"],
  // T-2895: the forb ring's two walks dealt in the mid pass, reaped into the
  // forbs, rosettes and shrubs. flora.js is its only importer.
  ['renderers/web/js/flora-gpu-forb.js', [10, 11, 12], "the forbs, rosettes and shrubs dealt on the GPU, through flora.js"],
  // T-2896: the far pass's two carry walks dealt on the GPU against a kept tile
  // of their own, reaped into the carry sets. flora.js is its only importer.
  ['renderers/web/js/flora-gpu-carry.js', [10, 11, 12], "the near and mid carries dealt on the GPU, through flora.js"],
  // T-2968: the far shrubs dealt in the carries' render, reaped into the far
  // shrub set. flora.js is its only importer.
  ['renderers/web/js/flora-gpu-farshrub.js', [10, 11, 12], "the far shrubs dealt on the GPU, through flora.js"],
  // T-2604. The flora lattice walk a spread pass runs on a worker: the census parts
  // read what the deal planted from it.
  ['renderers/web/js/jobs/lattice-kernel.js', [10, 11, 12], 'the flora lattice walk a spread pass sends to the job pool'],
  // T-2695. The zone finder, moved out of flora.js so a worker can run it, and the
  // job that answers a spread pass's slots with it: the census parts read both.
  ['renderers/web/js/flora-zones.js', [10, 11, 12], 'which community the flora census asks at a point'],
  ['renderers/web/js/jobs/zone-kernel.js', [10, 11, 12], 'the zone answers a spread pass brings home from the job pool'],
  // T-2696. The rest of a slot's ground, answered beside its zone on that worker,
  // and the corridor bands both sides ask: the census parts read what they plant.
  ['renderers/web/js/flora-ground.js', [10, 11, 12], "the water, floor, verge and height a spread pass's slots bring home"],
  ['renderers/web/js/street-verge.js', [10, 11, 12], 'where in a street corridor the flora census asks a turf plant'],
  ['renderers/web/js/zone-blend.js', [10, 11, 12], 'where the flora census asks a community, and its blended edge'],
  ['renderers/web/js/plants.js', [10, 11, 12], 'the sward, and its ragged edge'],
  ['renderers/web/js/trees.js', [10, 11], 'the horizon timber'],
  ['renderers/web/js/tree-surface.js', [10, 11], 'the trees\' leaf-and-bark atlas and their shader patch (T-2110), drawn in the part trees.js is'],
  // T-2743: every tree in 1812, 1835 and the 1904 parkway is grown and instanced by these two.
  ['renderers/web/js/tree-model.js', [5, 10, 11, 14], 'the grown species trees, their detail ceilings, the timber parts and the 1904 parkway elms'],
  ['renderers/web/js/tree-instances.js', [5, 10, 11, 14], 'the grown trees\' instancing, detail ceilings, levels and shadow ring: the timber parts and the 1904 elms'],
  ['renderers/web/js/tree-cards.js', [5, 10, 11, 14], 'the far street trees\' pictures, taken from the grown trees\' own meshes: read where tree-instances.js is'],
  ['tools/test_tree_cards_browser.mjs', NONE, 'a rendering test of a tree beside its far picture, not a shipped renderer'],
  ['tools/qa_tree_cards.mjs', NONE, 'captures a tree beside its far picture by distance, bearing, height and sun; no runtime consumer'],
  ['renderers/web/js/leaf-light.js', [10, 11, 14], 'the shared thin-leaf lighting of grown trees, vines and woody shrubs (T-3747)'],
  ['tools/test_tree_rebuilds.mjs', NONE, 'a native regression for overlapping seasonal tree builds'],
  ['tools/test_leaf_lighting_browser.mjs', NONE, 'a rendering test of shadowed leaf light, not a shipped renderer'],
  ['tools/test_vegetation_seasons.mjs', NONE, 'a focused contract test of seasonal dates and evergreen atlas UVs'],
  ['tools/test_1871_tree_handoff.mjs', NONE, 'a native contract test of context tree handoff, picking and rebuild ownership'],
  ['tools/test_flora_leaf_browser.mjs', NONE, 'a real-shader fixture for plant normals, fetched instances and seasonal flowers'],
  ['tools/qa_vegetation_t3747.mjs', NONE, 'captures fixed-camera vegetation evidence; no runtime consumer'],
  ['tools/qa_tree_gallery_t3747.mjs', NONE, 'isolated tree geometry/material diagnostic; no runtime consumer'],
  // T-3363: every grown wood's batches draw through it, so it is read where tree-instances.js is.
  ['renderers/web/js/batch-instance.js', [10, 11, 14], 'the grown trees\' copies of one template drawn as one instanced draw'],
  ['assets/textures/trees/', [10, 11, 14], 'the grown trees\' leaf and bark atlases'],
  ['tools/generate_tree_atlas.py', NONE, 'writes assets/textures/trees/, read by no renderer itself'],
  ['renderers/web/js/shrub-grain.js', [10, 11, 12], 'the sward\'s grain'],
  ['renderers/web/js/fauna.js', [10, 11, 14], 'the wildlife, drawn and in the panel'],
  ['renderers/web/js/streets.js', [2, 7, 8, 10, 11, 12], 'the street edge, the roads read from two stations in part 7 and one in part 8 with the aid, and the street names'],
  // T-2703: the trig streets.js lays its road with, and nothing else imports it.
  ['renderers/web/js/portable-math.js', [2, 7, 8, 10, 11, 12], 'the trig streets.js lays the road with (imported by nothing else), so the street parts'],
  ['data/flora/', [10, 11, 12, 14], 'what grows here'],
  ['data/fauna/', [10, 11, 14], 'the wildlife'],
  ['data/streets/', [2, 7, 8, 10, 11, 12], 'the street records'],
  ['data/traces/', [2, 7, 8, 10, 11, 12], 'the traced lines the streets and the bank are built from'],
  // T-2327. Sheet 28's 1904 building footprints are a reading no scene build takes yet (T-2159's
  // draft builder will); tools/trace_prairie_1904_footprints.py --check gates them.
  ['data/traces/prairie_1904_footprints_s28.json', NONE, 'sheet 28 1904 footprints — built into no scene yet: trace_prairie_1904_footprints.py --check'],
  // T-2328. Sheet 20's are the same reading for T-2160's draft, built into no scene yet either.
  ['data/traces/prairie_1904_footprints_s20.json', NONE, 'sheet 20 1904 footprints — built into no scene yet: trace_prairie_1904_footprints.py --check'],
  // T-2340. Sheet 35's, for T-2161's draft of the 20th-22nd block, built into no scene yet.
  ['data/traces/prairie_1904_footprints_s35.json', NONE, 'sheet 35 1904 footprints — built into no scene yet: trace_prairie_1904_footprints.py --check'],
  ['tools/trace_prairie_1904_footprints.py', NONE, 'the sheet 28, 20 and 35 footprint tracer — read by no scene build yet: its own --check'],
  ['data/traces/README.md', NONE, 'prose — the index of the traces; publish.sh mirrors nothing under data/traces/'],
  ['data/town_census.json', [13], 'the two ladders in Evidence → City'],
  ['data/render/town_completion_1835.json', [13], 'the completion row in Evidence → City'],

  // --- PART 12: the settings, the Go-to tab and What's-new
  ['renderers/web/js/whatsnew.js', [13], "what's new"],
  ['renderers/web/js/changelog.js', [13], "the entries What's-new reads"],
  ['renderers/web/js/units.js', [12, 13], 'the settings that change what the readouts say'],

  // --- PART 13: the Evidence panel and the air above the town
  ['data/research/', [14], 'researched, and still open — the third category'],
  // T-0474. The 1904 street grid is drawn only at the /1904/ door, which part 14 boots.
  ['renderers/web/js/street-grid.js', [14], 'the 1904 Prairie Avenue street grid (T-0474)'],
  // T-2833. The 1904 context city is drawn only at the /1904/ door too.
  ['renderers/web/js/context.js', [14], 'the 1904 context city: its stand-ins, their facades and its trees (T-2477, T-2833)'],
  ['data/context/', [14], 'the 1904 context city\'s rows, read by context.js at the /1904/ door'],
  // T-3859. The context cities' landmarks (churches, elevators, works, stacks), drawn by
  // context.js through landmarks.js: at the /1904/ door part 14 boots; the 1871 ones burn
  // with the city, which qa_city_fire_1871.mjs drives.
  ['renderers/web/js/landmarks.js', [14], 'the context cities\' landmarks: spires, elevators, stacks (T-3859)'],
  ['data/landmarks/', [14], 'the landmarks tools/build_landmarks.py places, read by landmarks.js (T-3859)'],
  // T-3879: a landmark dressed to its photograph (the 1871 Union Depot), built by landmarks.js
  // through this module; the landmarks layer loads it at every door that draws landmarks.
  // Every landmark wall's windows and doors, laid at load by landmarks.js (statically imported).
  ['renderers/web/js/landmark-openings.js', [14], 'the landmarks\u2019 windows, doors and shop fronts, laid at load'],
  ['renderers/web/js/landmark-dress.js', [14], 'a landmark built to its picture: coursed K02 stone, openings, parapets (T-3879)'],
  // T-3994: the made wear tile and its shader patch, loaded by landmarks.js (so at the /1904/ door
  // part 14 boots) and by the 1871-only trains, horse cars, river front and dock heaps;
  // tools/test_trains_1871.mjs holds the tile, the patch and the spoked wheel.
  ['renderers/web/js/weathering.js', [14], 'wear on the plain-coloured stock, goods and landmarks (T-3994)'],
  // T-3994 mapped them on touching: the dock heaps load with landmarks.js (statically) and the
  // river front's goods with city-context.js through context.js, so part 14 is the one that boots them.
  ['renderers/web/js/dock-heaps-1871.js', [14], 'the 1871 coal, lumber and cord-wood heaps on the docks (T-3947), loaded by landmarks.js'],
  ['renderers/web/js/river-front-1871.js', [14], 'the 1871 river front\u2019s goods, drays and derricks (T-3947), loaded by city-context.js'],
  // T-2109/T-2213. Only a transmissive pane is replaced, and only Glessner's GLB carries one: /1904/.
  ['renderers/web/js/glass.js', [14], "Glessner's dark panes, their blinds and sheen (T-2213)"],
  ['data/street_grid/', [14], 'the 1904 carriageways, block faces, alleys and parcels'],
  // T-2473. The parkway elms planted on that grid, drawn only at the /1904/ door.
  ['renderers/web/js/street-trees.js', [14], 'the 1904 parkway elms and the Trees setting (T-2473)'],
  ['data/street_trees/', [14], 'the 1904 parkway elms, generated from the grid'],
  ['tools/lay_prairie_1904_street_section.py', NONE, 'the street section and carriage walk layer — read by no renderer: its own --check in check.sh'],
  ['tools/plant_prairie_1904_street_trees.py', NONE, 'the parkway elm planter — read by no renderer: its own --check in check.sh'],
  // T-3199. The street furniture on that grid's parkways: the gas lamps.
  ['renderers/web/js/street-furniture.js', [14], 'the 1904 street furniture: gas lamps (T-3199)'],
  ['data/street_furniture/', [14], 'the 1904 street furniture, generated from the grid'],
  ['tools/lay_prairie_1904_street_furniture.py', NONE, 'the street furniture layer — read by no renderer: its own --check in check.sh'],
  // T-3203. The house lots' front yards: lawns, foundation shrubs, beds and pictured ivy.
  ['renderers/web/js/front-yards.js', [14], 'the 1904 front yards: grown shrubs, young trees, beds, ivy (T-3203, T-3223)'],
  ['data/front_yards/', [14], 'the 1904 front yards, generated from the grid and the houses'],
  ['tools/plant_prairie_1904_front_yards.py', NONE, 'the front-yard planter — read by no renderer: its own --check in check.sh'],
  // T-3488. Their back and side yards: paving decals, back doors and stoops, posts, crop rows.
  ['renderers/web/js/back-yards.js', [14], 'the 1904 back yards: terraces, walks, gangways, stoops, posts, crop rows (T-3488)'],
  ['data/back_yards/', [14], 'the 1904 back yards, laid from the grid and the houses'],
  ['tools/lay_prairie_1904_back_yards.py', NONE, 'the back-yard layout — read by no renderer: its own --check in check.sh'],
  // T-3407. The 1812 commanding officer's garden: beds and crops inside its paling. Since
  // T-3476 the 1835 scene lists the layer too (the town's dooryard gardens, planted), so the
  // part that boots 1835's enclosures boots it.
  ['renderers/web/js/gardens.js', [1], "the kitchen gardens' beds and grown crops: 1812's officer's garden, 1835's dooryards (T-3407, T-3476)"],
  ['data/gardens/', [1], "the kitchen gardens' beds and plants, per scene"],
  ['tools/plant_gardens.py', NONE, 'the garden planter — read by no renderer: its own --check in check.sh'],
  // T-1728. What that grid is paved with, and the maps it is paved in.
  ['data/street_section/', [14], 'the 1904 curb reveal and carriage walks (T-2474)'],
  ['data/street_surfaces/', [14], 'the 1904 street surfaces: materials, tiers and sources'],
  ['assets/textures/prairie_1904_pbr/', [14], 'the 1904 street-surface texture library'],
  // T-2478. The 1904 lakefront railway is drawn only at the /1904/ door, which part 14 boots.
  ['renderers/web/js/railway.js', [14], 'the 1904 lakefront railway: rails, ties, ballast and verges (T-2478)'],
  ['data/railway/', [14], 'the 1904 Illinois Central tracks and their spec'],
  ['assets/textures/prairie_1904_rail/', [14], 'the 1904 lakefront railway texture library'],
  ['tools/trace_ic_tracks_1904.py', NONE, 'the IC track tracer — gated by its own --check-properties in check.sh'],
  // T-2292. The K04 roof library is published by nothing and bound by no renderer until
  // T-2293 builds a roof from it, so no part draws it; tools/check_roof_library.py gates it.
  ['assets/textures/prairie_1904_roofs/', NONE, 'the K04 roof library — bound by no renderer yet: check_roof_library.py --check'],
  // T-2297. The K06 window kit is built into a specimen GLB under docs/ that nothing
  // publishes; tools/check_window_kit.py gates the data, the generator and the specimen.
  // T-2298 glazes the 1808 exemplar from it, but no part loads the kit itself: what a
  // part draws is the house's committed GLB, which mesh_inputs holds to the kit (so a
  // kit change stales it) and which is mapped under assets/ like every other mesh.
  ['data/components/prairie_1904/k06_windows.json', NONE, 'the K06 window kit data — reaches a scene only through a re-baked mesh under assets/: check_window_kit.py --check, validate.py --stale'],
  ['generators/archetypes/k06_windows.py', NONE, 'the K06 window kit generator — reaches a scene only through a re-baked mesh under assets/: check_window_kit.py --check, k01_emit.py --check'],
  ['docs/RESEARCH/k06-window-kit/', NONE, 'the K06 window kit specimen and study — unpublished: check_window_kit.py --check'],
  ['tools/study_k06_windows.mjs', NONE, 'the K06 study renderer — run by hand, by no gate'],
  // T-2301. The K05 roof kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2302 roofs a house from it, so no part draws
  // it; tools/check_roof_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k05_roofs.json', NONE, 'the K05 roof kit data — built into no scene yet: check_roof_kit.py --check'],
  ['generators/archetypes/k05_roofs.py', NONE, 'the K05 roof kit generator — imported by no scene build yet: check_roof_kit.py --check'],
  ['docs/RESEARCH/k05-roof-kit/', NONE, 'the K05 roof kit specimen and study — unpublished: check_roof_kit.py --check'],
  ['tools/study_k05_roofs.mjs', NONE, 'the K05 study renderer — run by hand, by no gate'],
  // T-2305. The K13 conservatory kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2306 builds a Pullman bay from it, so no part
  // draws it; tools/check_conservatory_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k13_conservatories.json', NONE, 'the K13 conservatory kit data — built into no scene yet: check_conservatory_kit.py --check'],
  ['generators/archetypes/k13_conservatories.py', NONE, 'the K13 conservatory kit generator — imported by no scene build yet: check_conservatory_kit.py --check'],
  ['docs/RESEARCH/k13-conservatory-kit/', NONE, 'the K13 conservatory kit specimen and study — unpublished: check_conservatory_kit.py --check'],
  ['tools/study_k13_conservatories.mjs', NONE, 'the K13 study renderer — run by hand, by no gate'],
  // T-2322. The K16 timber kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2323 clads 1638 Prairie from it, so no part draws
  // it; tools/check_timber_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k16_timber.json', NONE, 'the K16 timber kit data — built into no scene yet: check_timber_kit.py --check'],
  ['generators/archetypes/k16_timber.py', NONE, 'the K16 timber kit generator — imported by no scene build yet: check_timber_kit.py --check'],
  ['docs/RESEARCH/k16-timber-kit/', NONE, 'the K16 timber kit specimen and study — unpublished: check_timber_kit.py --check'],
  ['tools/study_k16_timber.mjs', NONE, 'the K16 study renderer — run by hand, by no gate'],
  // T-2307. The K08 bay kit is built into a specimen GLB under docs/ that nothing publishes
  // and no scene loads until T-2308 builds a bay on a house from it, so no part draws it;
  // tools/check_bay_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k08_bays.json', NONE, 'the K08 bay kit data — built into no scene yet: check_bay_kit.py --check'],
  ['generators/archetypes/k08_bays.py', NONE, 'the K08 bay kit generator — imported by no scene build yet: check_bay_kit.py --check'],
  ['docs/RESEARCH/k08-bay-kit/', NONE, 'the K08 bay kit specimen and study — unpublished: check_bay_kit.py --check'],
  ['tools/study_k08_bays.mjs', NONE, 'the K08 study renderer — run by hand, by no gate'],
  // T-2303. The K07 entrance kit is built into a specimen GLB under docs/ that nothing
  // publishes; tools/check_entrance_kit.py gates the data, the generator and the
  // specimen. T-2304 builds the 1808 exemplar's door and stoop from it, but no part loads
  // the kit itself: as with K06, what a part draws is the house's committed GLB, which
  // mesh_inputs holds to the kit (so a kit change stales it).
  ['data/components/prairie_1904/k07_entrances.json', NONE, 'the K07 entrance kit data — reaches a scene only through a re-baked mesh under assets/: check_entrance_kit.py --check, validate.py --stale'],
  ['generators/archetypes/k07_entrances.py', NONE, 'the K07 entrance kit generator — reaches a scene only through a re-baked mesh under assets/: check_entrance_kit.py --check, k01_emit.py --check'],
  ['docs/RESEARCH/k07-entrance-kit/', NONE, 'the K07 entrance kit specimen and study — unpublished: check_entrance_kit.py --check'],
  ['tools/study_k07_entrances.mjs', NONE, 'the K07 study renderer — run by hand, by no gate'],
  // T-2309. The K09 carved-trim kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2310 puts its trim on a house, so no part draws
  // it; tools/check_trim_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k09_trim.json', NONE, 'the K09 carved-trim kit data — built into no scene yet: check_trim_kit.py --check'],
  ['generators/archetypes/k09_trim.py', NONE, 'the K09 carved-trim kit generator — imported by no scene build yet: check_trim_kit.py --check'],
  ['docs/RESEARCH/k09-carved-trim-kit/', NONE, 'the K09 carved-trim kit specimen and study — unpublished: check_trim_kit.py --check'],
  ['tools/study_k09_trim.mjs', NONE, 'the K09 study renderer — run by hand, by no gate'],
  // T-2316. The K10 cornice kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2317 puts it on a house, so no part draws it;
  // tools/check_cornice_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k10_cornices.json', NONE, 'the K10 cornice kit data — built into no scene yet: check_cornice_kit.py --check'],
  ['generators/archetypes/k10_cornices.py', NONE, 'the K10 cornice kit generator — imported by no scene build yet: check_cornice_kit.py --check'],
  ['docs/RESEARCH/k10-cornice-kit/', NONE, 'the K10 cornice kit specimen and study — unpublished: check_cornice_kit.py --check'],
  ['tools/study_k10_cornices.mjs', NONE, 'the K10 study renderer — run by hand, by no gate'],
  // T-2318. The K11 ironwork kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2319 puts it on a property, so no part draws it;
  // tools/check_ironwork_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k11_ironwork.json', NONE, 'the K11 ironwork kit data — built into no scene yet: check_ironwork_kit.py --check'],
  ['generators/archetypes/k11_ironwork.py', NONE, 'the K11 ironwork kit generator — imported by no scene build yet: check_ironwork_kit.py --check'],
  ['docs/RESEARCH/k11-ironwork-kit/', NONE, 'the K11 ironwork kit specimen and study — unpublished: check_ironwork_kit.py --check'],
  ['tools/study_k11_ironwork.mjs', NONE, 'the K11 study renderer — run by hand, by no gate'],

  // T-2320. The K12 coach-house kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2321 puts it on a lot, so no part draws it;
  // tools/check_coach_house_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k12_coach_house.json', NONE, 'the K12 coach-house kit data — built into no scene yet: check_coach_house_kit.py --check'],
  ['generators/archetypes/k12_coach_house.py', NONE, 'the K12 coach-house kit generator — imported by no scene build yet: check_coach_house_kit.py --check'],
  ['docs/RESEARCH/k12-coach-house-kit/', NONE, 'the K12 coach-house kit specimen and study — unpublished: check_coach_house_kit.py --check'],
  ['tools/study_k12_coach_house.mjs', NONE, 'the K12 study renderer — run by hand, by no gate'],

  // T-2312. The K15 chimney kit is built into a specimen GLB under docs/ that nothing
  // publishes and no scene loads until T-2313 builds a house's chimneys from it, so no
  // part draws it; tools/check_chimney_kit.py gates the data, the generator and the specimen.
  ['data/components/prairie_1904/k15_chimneys.json', NONE, 'the K15 chimney kit data — built into no scene yet: check_chimney_kit.py --check'],
  ['generators/archetypes/k15_chimneys.py', NONE, 'the K15 chimney kit generator — imported by no scene build yet: check_chimney_kit.py --check'],
  ['docs/RESEARCH/k15-chimney-kit/', NONE, 'the K15 chimney kit specimen and study — unpublished: check_chimney_kit.py --check'],
  ['tools/study_k15_chimneys.mjs', NONE, 'the K15 study renderer — run by hand, by no gate'],
  // T-2324. The K14 condition kit is data and an evaluator that no scene build calls yet (T-2325
  // applies it to a named house); its study is a still image under docs/ that nothing publishes.
  // tools/check_condition_kit.py gates the data, the evaluator and the study's costs.
  ['data/components/prairie_1904/k14_condition.json', NONE, 'the K14 condition kit data — built into no scene yet: check_condition_kit.py --check'],
  ['generators/archetypes/k14_condition.py', NONE, 'the K14 condition kit evaluator — imported by no scene build yet: check_condition_kit.py --check'],
  ['docs/RESEARCH/k14-condition-kit/', NONE, 'the K14 condition kit study — unpublished: check_condition_kit.py --check'],

  // --- PART 14: the arrival-to-jaunt path, on a fresh context (T-2044)
  // The jaunt modules are imported lazily, the first time the Jaunts menu opens, and
  // no part before 14 opens it: until this part they were unmapped, so a one-line
  // change to a jaunt priced at the whole gate while no part of that gate read it.
  // The boot modules the path also crosses (arrival.js, welcome.js, main.js) stay
  // whole-gate, because every part boots through them.
  ['renderers/web/js/jaunts.js', [15], 'the outing itself: its stops, its controls, End'],
  ['renderers/web/js/jaunt-panel.js', [15], 'the panel an outing is driven from'],
  ['renderers/web/js/jaunt-menu.js', [15], 'the Jaunts menu and its Start buttons'],
  ['renderers/web/js/jaunt-preview.js', [15], 'the menu\u2019s previews, Resume and the daybook'],
  ['renderers/web/js/jaunt-cards.js', [15], 'the card and the source a stop links to'],
  ['renderers/web/js/jaunt-context.js', [15], 'the road notes a ride carries'],
  ['renderers/web/js/jaunt-journal.js', [15], 'the outing\u2019s saved journal'],
  ['renderers/web/js/travel-estimate.js', [15], 'the estimate a change of mode moves'],
  ['data/jaunts/', [15], 'the authored jaunts'],
  ['data/sidecars/1835/jaunts/', [15], 'the compiled jaunts and their catalog'],
  // T-2611: the time-stream captions part 15 watches come up on the arrival it boots
  // fresh (every other part waves the arrival through); tools/check_timestream.py and
  // tools/test_time_stream.mjs hold the decks and the pick in check.sh.
  ['renderers/web/js/time-stream.js', [15], 'the arrival\u2019s time-stream captions (T-2611)'],
  ['data/timestream/', [15], 'the time-stream decks the arrival fetches (T-2611)'],
  // T-2612: the lamps, YEARS TO GO and the log part 15 reads on the arrival it boots fresh.
  ['renderers/web/js/arrival-telemetry.js', [15], 'the arrival\u2019s lamps, YEARS TO GO and log (T-2612)'],
  // T-2624: the string table. Every visible word of the arrival, the HUD and the Navigator
  // reads from it, and parts all over the body assert those words, so a change to it is
  // priced at the whole gate. tools/check_strings.py holds it in check.sh.
  ['renderers/web/js/strings/', ALL, 'the words every panel and part reads (T-2624)'],
  // T-3687: the Great Fire is drawn only in 1871, and only once a fire time is set (a jaunt
  // stop dated in the fire, or api.fire.set); the smoke body walks 1835 and never sets one.
  // tools/qa_city_fire_1871.mjs drives it at both viewports; tools/fire_1871.py holds the data.
  ['renderers/web/js/city-fire.js', NONE, 'the 1871 Great Fire as drawn: qa_city_fire_1871.mjs'],
  // The same fire's four lights, dark in a phone's 1871 from the boot (T-4009): test_crash_guard.mjs.
  ['renderers/web/js/fire-lights.js', NONE, 'the 1871 fire\'s lights, one set of programs on a phone: test_crash_guard.mjs, qa_city_fire_1871.mjs'],
  // T-4009: a phone's built programs let go of their source: test_crash_guard.mjs, and every phone smoke draws with it.
  ['renderers/web/js/shader-release.js', NONE, 'a phone\'s built programs let go of their source: test_crash_guard.mjs'],
  // T-3891: the burnt buildings coming down in pieces; city-fire.js alone imports it.
  ['renderers/web/js/fire-collapse.js', NONE, 'the burnt buildings coming down (T-3891): qa_city_fire_1871.mjs, qa_fire_collapse_t3891.mjs, test_fire_collapse.mjs'],
  // T-4148: the Great Fire's smoke columns and burnt lots; city-fire.js alone imports it.
  ['renderers/web/js/fire-front.js', NONE, 'the 1871 Great Fire\u2019s smoke columns and burnt ground (T-4148): qa_city_fire_1871.mjs'],
  ['renderers/web/js/fire-map.js', NONE, 'the 1871 Great Fire\u2019s map and clock: qa_city_fire_1871.mjs, fire_1871.py --check'],
  ['renderers/web/js/fire-mass.js', NONE, 'where a named structure\u2019s flames may stand (T-3802): qa_city_fire_1871.mjs --self-test'],
  ['renderers/web/js/fire-goods.js', NONE, 'the 1871 families\u2019 goods the fire burns (T-3751): qa_city_fire_1871.mjs, check_fire_jaunt.mjs'],
  ['data/fire/', NONE, 'the 1871 Great Fire\u2019s district and hours: fire_1871.py --check'],
  // T-3895: the 1871 house lots mount only where a scene lists `lots` (1871); the smoke body
  // walks 1835 and never loads them. tools/lay_1871_lots.py --check (check.sh) holds the data,
  // tools/lot_shots_1871.mjs is its before-and-after camera.
  ['renderers/web/js/lots-1871.js', NONE, 'the 1871 house lots as drawn (T-3895): lot_shots_1871.mjs'],
  ['data/lots/', NONE, 'the 1871 house lots: lay_1871_lots.py --check'],
  ['tools/lay_1871_lots.py', NONE, 'the 1871 house lots writer \u2014 read by no renderer: its own --check in check.sh'],
  ['tools/rear_yards_1871.py', NONE, 'the ground behind the 1871 business blocks (T-4643), called by the lots writer: its --check'],
  ['tools/test_rear_yards_1871.mjs', NONE, 'the 1871 rear yards\u2019 node test, in check.sh'],
  ['tools/lot_shots_1871.mjs', NONE, 'the 1871 house lots\u2019 before-and-after camera (T-3895), a diagnostic'],
  // T-3553 P11: the town's animals mount beside the 1871 lots only (main.js, after lots1871); its
  // data rides data/lots/ above. test_town_animals_1871.mjs and lay_1871_animals.py --check hold it.
  ['renderers/web/js/town-animals-1871.js', NONE, 'the 1871 town animals as drawn (T-3553 P11): animals_shots_1871.mjs, test_town_animals_1871.mjs'],
  ['tools/lay_1871_animals.py', NONE, 'the 1871 town animals writer \u2014 read by no renderer: its own --check in check.sh'],
  ['tools/test_town_animals_1871.mjs', NONE, 'the 1871 town animals\u2019 node test, in check.sh'],
  ['tools/animals_shots_1871.mjs', NONE, 'the 1871 town animals\u2019 before-and-after camera (T-3553 P11), a diagnostic'],
  // T-4629: the smoke over the 1871 works' stacks mounts only in 1871 (main.js, YEAR === '1871'), from
  // the stacks data/landmarks/1871.json lists; the smoke walks 1835 and never loads it.
  // test_stack_smoke_1871.mjs (check.sh) holds the list, the column and the layer.
  ['renderers/web/js/stack-smoke-1871.js', NONE, 'the smoke over the 1871 works\u2019 stacks (T-4629): test_stack_smoke_1871.mjs'],
  ['tools/test_stack_smoke_1871.mjs', NONE, 'the 1871 stack smoke\u2019s node test, in check.sh'],
  // the owner's 1871 walk, 2026-12-25: the walls close to and the named buildings' wear load only with
  // the 1871 city (city-context.js, and main.js's import under YEAR === '1871'); the smoke walks 1835.
  // test_wall_close_1871.mjs and test_soot_mud_1871.mjs (check.sh) hold them.
  ['renderers/web/js/wall-close-1871.js', NONE, 'the 1871 city\u2019s walls close to: test_wall_close_1871.mjs'],
  ['renderers/web/js/structure-wear-1871.js', NONE, 'the 1871 named buildings\u2019 wear: test_wall_close_1871.mjs'],
  ['tools/test_wall_close_1871.mjs', NONE, 'the 1871 walls\u2019 node test, in check.sh'],
  // T-3806: the 1871 horse railways mount only in 1871 (main.js, YEAR === '1871'); the smoke
  // body walks 1835 and never loads them. tools/test_horse_railway_1871.mjs (check.sh) holds
  // the laid data, the timetable, the hours, the track cells and the car.
  ['renderers/web/js/horse-railway-1871.js', NONE, 'the 1871 horse railways\u2019 tracks and cars: test_horse_railway_1871.mjs'],
  ['data/transport/horse_railways_1871.json', NONE, 'the 1871 horse railways as laid: lay_horse_railways_1871.py --check'],
  // T-3945: the 1871 trains mount only in 1871 (main.js, YEAR === '1871'); the smoke body walks 1835
  // and never loads them. tools/test_trains_1871.mjs (check.sh) holds the ways, timetable, stock and
  // the rule that no train appears in view; train_shots_1871.mjs renders them.
  ['renderers/web/js/trains-1871.js', NONE, 'the 1871 trains as drawn: test_trains_1871.mjs, train_shots_1871.mjs'],
  ['data/transport/trains_1871.json', NONE, 'the 1871 trains as laid: lay_trains_1871.py --check'],
  ['data/transport/trains_1871_spec.json', NONE, 'the 1871 trains\u2019 spec: lay_trains_1871.py --check'],
  ['tools/lay_trains_1871.py', NONE, 'the 1871 trains\u2019 writer \u2014 read by no renderer: its own --check in check.sh'],
  ['tools/test_trains_1871.mjs', NONE, 'the 1871 trains\u2019 test, run by check.sh'],
  ['tools/train_shots_1871.mjs', NONE, 'the 1871 trains\u2019 before-and-after camera (T-3945), a diagnostic'],
  // T-4121: the 1871 engine (a 4-4-0 from No. 119's photographs), its motion, tender and cars, imported only by
  // trains-1871.js (1871 only); test_trains_1871.mjs holds the shapes' costs and the motion's geometry.
  ['renderers/web/js/train-stock-1871.js', NONE, 'the 1871 trains\u2019 rolling stock: test_trains_1871.mjs, loco_views_1871.mjs'],
  // T-3945: the train ride is imported only once the 1871 trains are up (main.js, inside their 1871 mount);
  // tools/test_train_ride_1871.mjs (check.sh) boards, rides and drives one.
  ['renderers/web/js/train-ride-1871.js', NONE, 'boarding, riding and driving the 1871 trains: test_train_ride_1871.mjs'],
  ['renderers/web/js/train-words-es.js', NONE, 'the 1871 trains named in Spanish (T-4170): test_train_ride_1871.mjs'],
  ['tools/loco_views_1871.mjs', NONE, 'the 1871 engine and cars against their reference angles (T-4121), a diagnostic'],
  ['tools/fleet_fire_shots_1871.mjs', NONE, 'the 1871 hulls on the fire night, before and after (T-4644), a diagnostic'],
  ['tools/fleet_shots_1871.mjs', NONE, 'the 1871 hulls\u2019 before-and-after camera (T-3553), a diagnostic'],
  // T-3887: the 1871 river tunnels, the Lake Tunnel and the crib mount only in 1871 (main.js,
  // YEAR === '1871'); the smoke body walks 1835 and never loads them. test_tunnels_1871.mjs
  // (check.sh) walks them; tunnel_shots_1871.mjs renders them.
  ['renderers/web/js/tunnels-1871.js', NONE, 'the 1871 tunnels and crib as drawn: tunnel_shots_1871.mjs'],
  ['renderers/web/js/tunnels-1871-walk.js', NONE, 'the 1871 tunnels and crib as walked: test_tunnels_1871.mjs'],
  ['data/tunnels/', NONE, 'the 1871 tunnels and crib as laid: build_tunnels_1871.py --check'],
  ['tools/build_tunnels_1871.py', NONE, 'lays data/tunnels/1871.json (T-3887)'],
  ['tools/test_tunnels_1871.mjs', NONE, 'a native walk test of the 1871 tunnels (T-3887)'],
  ['tools/tunnel_shots_1871.mjs', NONE, 'a render diagnostic of the 1871 tunnels (T-3887)'],
  // The fort's burning (T-3553) and the city's share these flames; a jaunt stage loads them.
  ['renderers/web/js/fort-fire.js', [15], 'the flames, smoke and sparks a jaunt stage burns with'],
  // T-3553 (2026-11-30): the blockhouse guns a jaunt stage runs out; only a stage with `guns` loads them.
  ['renderers/web/js/fort-guns.js', [15], 'the blockhouse guns a jaunt stage runs out and lays (T-3553): test_jaunt_stage.mjs'],
];

/** T-1519 — WHERE A MODULE'S CHECKS ACTUALLY ARE, read off the gate rather than
 *  remembered. Each anchor is a literal only that module's surface puts in the
 *  smoke (a tab it owns, a class it renders, the ticket a check is filed under);
 *  `--self-test` finds every PART whose `stageOn(N)` block contains it and fails
 *  if the module's COVERAGE row leaves one out. That is the fault this exists for:
 *  people.js was mapped to part 13 while every People-directory check sat inside
 *  `stageOn(12)`, and nothing could tell, because the map was written from a
 *  belief about where the directory is read. An anchor gives a FLOOR, never a
 *  ceiling — a row may name parts its anchors do not reach — and an anchor found
 *  in no part at all has rotted, which also fails. */
const ANCHORS = [
  // T-2620: a section is reached through its Navigator app (`openSection(tab)` in the smoke).
  ['renderers/web/js/people.js', ["openSection('people')", 'people-filters', 'people-card']],
  ['renderers/web/js/apps/people-view.js', ['ppl-search', 'ppl-hh-card']],
  ['renderers/web/js/businesses.js', ["openSection('businesses')"]],
  ['renderers/web/js/seat.js', ['people-seat']],
  // householdHtml is the body of the People directory's person card (13) and of the
  // Evidence panel's household cards, mounted at #residents (14).
  ['renderers/web/js/residents.js', ['people-card', "getElementById('residents')"]],
  ['renderers/web/js/attribute-tiers.js', ['T-1158', 'people-card', "getElementById('residents')"]],
  ['renderers/web/js/agencies.js', ['.pop-agency']],
  ['renderers/web/js/evidence.js', ["openSection('evidence')"]],
  ['renderers/web/js/whatsnew.js', ["openSection('whatsnew')"]],
];

/** The parts whose `if (stageOn(N)) {` … `} // end PART N` block contains `needle`. */
function partsHolding(smoke, needle) {
  const found = new Set();
  let part = 0;
  for (const line of smoke.split('\n')) {
    const open = /^\s*if \(stageOn\((\d+)\)\) \{/.exec(line);
    if (open) part = Number(open[1]);
    else if (/^\s*\} \/\/ end PART \d+/.test(line)) part = 0;
    if (part && line.includes(needle)) found.add(part);
  }
  return [...found].sort((x, y) => x - y);
}

// ---------------------------------------------------------------------------

const fmt = (s) => (s == null ? '     —' : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`);
const key = (parts) => parts.join(',');

/** The current parts a reading covers, renumbering it through every cut it predates. */
function currentParts(reading) {
  const taken = Date.parse(reading.takenAt);
  let parts = reading.parts || [];
  if (!parts.length) return null;
  // A reading is pushed through every cut it PREDATES, oldest first, so two
  // renumberings on one day compose rather than needing a combined table. A
  // reading with no parsable date is treated as older than all of them, which
  // is the safe direction: it widens the parts it claims to cover.
  const stale = (at) => !Number.isFinite(taken) || taken < at;
  if (stale(RENUMBERED_AT)) parts = parts.flatMap((p) => {   // T-0346
    if (p <= 3) return [p];
    if (p === 4) return [4, 5, 6];
    return [p + 2];
  });
  if (stale(RENUMBERED_AGAIN_AT)) parts = parts.flatMap((p) => {   // T-0173
    if (p <= 6) return [p];
    if (p === 7) return [7, 8];
    return [p + 1];
  });
  if (stale(HALVED_AT)) parts = parts.flatMap((p) => {             // T-0170
    if (p <= 9) return [p];
    if (p === 10) return [10, 11];
    return [p + 1];
  });
  if (stale(HALVED_AGAIN_AT)) parts = parts.flatMap((p) => {       // T-2337
    if (p <= 9) return [p];
    if (p === 10) return [10, 11];
    return [p + 1];
  });
  return [...new Set(parts)].sort((a, b) => a - b);
}

/** Every measured group, per viewport: a set of current parts -> median seconds. */
function measured() {
  const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  const groups = new Map();                     // "viewport|1,2" -> {viewport, parts, secs[]}
  for (const r of state.readings || []) {
    if (!r.wallSeconds) continue;               // a killed run reports none
    if ((r.host && r.host.kind) !== 'steward-runner') continue;
    if (r.target !== 'published') continue;     // the --published run is the one that matters
    const parts = currentParts(r);
    if (!parts) continue;
    const k = `${r.viewport}|${key(parts)}`;
    if (!groups.has(k)) groups.set(k, { viewport: r.viewport, parts, secs: [], renumbered: false });
    const g = groups.get(k);
    g.secs.push(r.wallSeconds);
    if (Date.parse(r.takenAt) < RENUMBERED_AT) g.renumbered = true;
  }
  for (const g of groups.values()) {
    const s = g.secs.slice().sort((a, b) => a - b);
    g.median = s[Math.floor(s.length / 2)];
    g.n = s.length;
  }
  return [...groups.values()];
}

/** Cover `want` with disjoint measured groups, cheapest-and-narrowest first.
 *  Returns the chosen groups and the parts nothing has a reading for. */
function cover(groups, viewport, want) {
  // Coverage first, cost second: a reading of parts 3-6 together is worth more
  // to this report than a cheaper reading of part 3 alone that leaves 4, 5 and
  // 6 with no figure at all.
  const pool = groups.filter((g) => g.viewport === viewport);
  const taken = new Set();
  const chosen = [];
  for (const p of want) {
    if (taken.has(p)) continue;
    const usable = pool.filter((c) => c.parts.includes(p) && !c.parts.some((q) => taken.has(q)));
    if (!usable.length) continue;
    usable.sort((a, b) => b.parts.length - a.parts.length || a.median - b.median);
    const g = usable[0];
    chosen.push(g);
    for (const q of g.parts) taken.add(q);
  }
  return { chosen, missing: want.filter((p) => !taken.has(p)) };
}

/** Pack `want` into commands that each stay under the pack budget. */
function recipe(groups, viewport, want) {
  const cost = new Map();
  for (const g of groups.filter((x) => x.viewport === viewport)) {
    if (g.parts.length === 1) cost.set(g.parts[0], g.median);
  }
  // A part with no reading of its own is priced at the mean of the ones that
  // have one — an estimate, printed as such, never a claim.
  const known = [...cost.values()];
  const fallback = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  const cmds = [];
  let cur = [];
  let curCost = 0;
  for (const p of want) {
    const c = cost.get(p) ?? fallback ?? 0;
    if (cur.length && curCost + c > PACK_TO_S) { cmds.push({ parts: cur, secs: curCost }); cur = []; curCost = 0; }
    cur.push(p);
    curCost += c;
  }
  if (cur.length) cmds.push({ parts: cur, secs: curCost });
  return { cmds, estimated: want.filter((p) => !cost.has(p)) };
}

/** `1,2,3,5` -> `1-3,5`, the form SMOKE_STAGE takes. */
function stageArg(parts) {
  const out = [];
  let i = 0;
  while (i < parts.length) {
    let j = i;
    while (j + 1 < parts.length && parts[j + 1] === parts[j] + 1) j++;
    out.push(i === j ? `${parts[i]}` : `${parts[i]}-${parts[j]}`);
    i = j + 1;
  }
  return out.join(',');
}

/** The part of `viewport` with the smallest measured reading of its own. */
function cheapestPart(groups, viewport) {
  const singles = groups.filter((g) => g.viewport === viewport && g.parts.length === 1)
    .sort((a, b) => a.median - b.median);
  return singles.length ? singles[0].parts[0] : 1;
}

function partsFor(paths) {
  const hits = [];
  const want = new Set();
  let unknown = 0;
  for (const raw of paths) {
    // Accept a repo-root path (chicago/4d/…) or an app-relative one.
    const p = raw.replace(/^chicago\/4d\//, '');
    // Specificity, so a general prefix cannot drown a row written about one
    // file: an exact-path row beats every prefix row, and the longest prefix
    // beats the shorter ones it sits inside.
    const exact = COVERAGE.filter(([pat]) => !pat.endsWith('/') && p === pat);
    let rows = exact;
    if (!rows.length) {
      const pre = COVERAGE.filter(([pat]) => pat.endsWith('/') && p.startsWith(pat));
      const longest = Math.max(0, ...pre.map(([pat]) => pat.length));
      rows = pre.filter(([pat]) => pat.length === longest);
    }
    if (!rows.length) {
      unknown++;
      hits.push({ path: p, parts: ALL, why: 'NOT IN THE MAP — the whole gate, because nothing here can rule a part out' });
      for (const n of ALL) want.add(n);
      continue;
    }
    const ps = [...new Set(rows.flatMap(([, parts]) => parts))].sort((a, b) => a - b);
    hits.push({ path: p, parts: ps, why: rows.map(([, , why]) => why).join('; '), none: ps.length === 0 });
    for (const n of ps) want.add(n);
  }
  return { hits, want: [...want].sort((a, b) => a - b), unknown };
}

// --- the reports -----------------------------------------------------------

function reportCost(groups) {
  console.log('THE GATE, AS MEASURED ON THE STEWARD RUNNER');
  console.log('Read from tools/dev-smoke-state.json — steward-runner readings against');
  console.log(`the published mirror. A record, not a bar. Foreground ceiling ${CEILING_S} s.\n`);
  for (const viewport of ['desktop', 'mobile']) {
    const { chosen, missing } = cover(groups, viewport, ALL);
    const total = chosen.reduce((a, g) => a + g.median, 0);
    console.log(`  ${viewport}`);
    for (const g of chosen.sort((a, b) => a.parts[0] - b.parts[0])) {
      const flag = g.parts.length > 1 ? '  (one reading of the group, not of each part)' : '';
      const era = g.renumbered ? ' †' : '';
      console.log(`    part ${stageArg(g.parts).padEnd(5)} ${fmt(g.median).padStart(8)}   n=${g.n}${era}${flag}`);
    }
    if (missing.length) console.log(`    no reading at all for part(s) ${stageArg(missing)}`);
    console.log(`    ${'measured total'.padEnd(11)} ${fmt(total).padStart(8)}   over ${chosen.length} command(s)`
      + (missing.length ? `, and ${missing.length} part(s) unmeasured` : ''));
    console.log('');
  }
  const both = ['desktop', 'mobile'].reduce((a, v) => a + cover(groups, v, ALL).chosen.reduce((x, g) => x + g.median, 0), 0);
  const shape = gateShape();
  console.log(`  BOTH VIEWPORTS, EVERY PART: ${fmt(both)}`);
  console.log('  † renumbered from a reading filed before the T-0346 cut (2026-08-30).');
  console.log('');
  console.log('  THIS TOTAL IS A WHOLE-BODY FIGURE, and the only cap it is comparable with');
  console.log(`  is the one on the whole body: ${capText(shape.wholeCapS)} for both viewports in one process,`);
  console.log(`  ${wf(FULL_WF)} § smoke, timeout-minutes.`);
  console.log(`  The nightly gate's ${capText(shape.legCapS)} caps ONE LEG and not this — see --legs (T-0450).`);
  console.log('');
  console.log(`  And a steward run's single foreground command may not exceed ${CEILING_S} s,`);
  console.log('  so a run takes the parts that cover its change: --for <path>…');
}

const wf = (f) => path.relative(REPO, f);
const capText = (s) => (s == null ? '(unread)' : `${Math.round(s / 60)} min`);

/** The nightly gate as it is actually RUN: legs, each under its own cap.
 *  T-0450 — the default report above totals the whole body, which is the wrong
 *  quantity to compare with a per-leg timeout, and this project spent three
 *  tickets' margins on the confusion. */
function reportLegs(groups) {
  const shape = gateShape();
  if (!shape.legs) {
    console.log('THE NIGHTLY GATE\'S LEGS — cannot be read.');
    console.log(`  ${wf(BAKE_WF)} is not in this checkout, or its smoke job's`);
    console.log('  matrix no longer looks like `stage: [...]`. No figure is guessed here.');
    return;
  }
  const viewports = shape.viewports || ['mobile', 'desktop'];
  console.log('THE NIGHTLY GATE, LEG BY LEG');
  console.log(`Legs and cap read from ${wf(BAKE_WF)} § smoke. Seconds read from`);
  console.log('tools/dev-smoke-state.json, the same steward-runner readings as the default');
  console.log(`report. ${viewports.length} viewport(s) x ${shape.legs.length} stage range(s) = `
    + `${viewports.length * shape.legs.length} legs, IN PARALLEL,`);
  console.log(`each capped at ${capText(shape.legCapS)}. A leg's cap bounds the leg and nothing else.\n`);
  let worst = null;
  for (const viewport of viewports) {
    console.log(`  ${viewport}`);
    for (const leg of shape.legs) {
      const { chosen, missing } = cover(groups, viewport, leg.parts);
      const total = chosen.reduce((a, g) => a + g.median, 0);
      const spill = [...new Set(chosen.flatMap((g) => g.parts))].filter((q) => !leg.parts.includes(q))
        .sort((a, b) => a - b);
      const notes = [];
      if (missing.length) notes.push(`part(s) ${stageArg(missing)} unmeasured`);
      // A reading that spans the leg boundary prices this leg HIGH, so the
      // margin beside it is a floor on the real margin, never a ceiling.
      if (spill.length) notes.push(`cost is an UPPER bound, margin a LOWER one — the only readings also cover part(s) ${stageArg(spill)}`);
      const margin = shape.legCapS == null || missing.length ? null : shape.legCapS - total;
      if (margin != null && !spill.length && (worst == null || margin < worst.margin)) {
        worst = { margin, viewport, label: leg.label };
      }
      console.log(`    stage ${leg.label.padEnd(6)} ${fmt(total).padStart(8)}`
        + `   margin ${margin == null ? '     —' : fmt(margin)}`
        + (notes.length ? `   (${notes.join('; ')})` : ''));
    }
    console.log('');
  }
  if (worst) {
    console.log(`  WORST FULLY MEASURED MARGIN: ${viewportLabel(worst)} at ${fmt(worst.margin)}.`);
  }
  console.log('  A margin is a margin against the machine that measured it — these readings');
  console.log('  were taken on the improve runner, and T-0215 put a factor of twenty on what');
  console.log('  contention does to them. ROADMAP § THE RUN BUDGET is the record of that.');
}

const viewportLabel = (w) => `${w.viewport} ${w.label}`;

function reportFor(paths) {
  const groups = measured();
  const { hits, want, unknown } = partsFor(paths);
  console.log('WHAT YOU CHANGED, AND THE PARTS THAT COVER IT\n');
  for (const h of hits) {
    console.log(`  ${h.path}\n      ${h.none ? 'NO PART' : `parts ${stageArg(h.parts)}`} — ${h.why}`);
  }
  if (!want.length) {
    // Every path was a NONE row. The scene did not change, so no part of the
    // body has anything to say about it — but boot, the page-error check and
    // the vendor checks are taken in every invocation, so one cheap staged
    // pass per viewport still proves the page comes up clean.
    console.log('\n  NO PART OF THE SMOKE BODY READS ANY OF THIS. check.sh is the gate that');
    console.log('  covers it. Take the always-on scaffolding anyway — boot, the page-error');
    console.log('  check and the vendor checks run in EVERY invocation:\n');
    const groups = measured();
    for (const viewport of ['mobile', 'desktop']) {
      const { cmds } = recipe(groups, viewport, [cheapestPart(groups, viewport)]);
      const c = cmds[0];
      console.log(`    SMOKE_VIEWPORT=${viewport} SMOKE_STAGE=${stageArg(c.parts)} node tools/smoke_renderer.mjs --published`
        + `\n        ≈ ${fmt(c.secs)} measured, the cheapest part of that viewport`);
    }
    console.log('');
    console.log('  A staged run is NOT the gate and says so on its first line.');
    return;
  }
  console.log(`\n  parts to run: ${stageArg(want)}`
    + (unknown ? `  (${unknown} path(s) not in the map, so the whole gate)` : ''));
  console.log('\n  RUN, from chicago/4d/ (each command packed under the foreground ceiling):\n');
  for (const viewport of ['mobile', 'desktop']) {
    const { cmds, estimated } = recipe(groups, viewport, want);
    for (const c of cmds) {
      console.log(`    SMOKE_VIEWPORT=${viewport} SMOKE_STAGE=${stageArg(c.parts)} node tools/smoke_renderer.mjs --published`
        + `\n        ≈ ${fmt(c.secs)} measured, ${fmt(CEILING_S - c.secs)} of margin`);
    }
    if (estimated.length) {
      console.log(`    (part ${stageArg(estimated.filter((p) => want.includes(p)))} has no reading of its own; `
        + 'priced at the mean of those that do)');
    }
  }
  console.log('\n  A staged run is NOT the gate and says so on its first line. The gate is');
  console.log('  both viewports, every part — see the cost of that with no arguments.');
  console.log('  File what you ran: node tools/dev-smoke-state.mjs record <log>');
  console.log('  And redirect to a FILE, not a pipe: node block-buffers stdout to a pipe,');
  console.log('  so a piped smoke log stays at zero bytes until the process exits — which');
  console.log('  is how a run at 41 minutes was killed one minute from its finish (T-0235).');
}

function selfTest() {
  const fails = [];
  const smoke = fs.readFileSync(SMOKE, 'utf8');
  const m = /^const PARTS = (\d+);$/m.exec(smoke);
  if (!m) fails.push('cannot find `const PARTS = N;` in tools/smoke_renderer.mjs');
  else if (Number(m[1]) !== PARTS) fails.push(`smoke_renderer.mjs has PARTS=${m[1]}, this map is built for ${PARTS}`);

  const seen = new Set();
  for (const [pat, parts, why] of COVERAGE) {
    // An empty row is deliberate — NONE — and must say why in the same breath.
    if (!parts.length && !why) fails.push(`${pat}: maps to no part and gives no reason`);
    for (const p of parts) {
      if (!Number.isInteger(p) || p < 1 || p > PARTS) fails.push(`${pat}: part ${p} is not 1..${PARTS}`);
      seen.add(p);
    }
    if (!why) fails.push(`${pat}: no reason given`);
    // `site/4d/` is the published mirror and lives at the repo root;
    // every other pattern is relative to chicago/4d/.
    const target = pat.startsWith('site/') ? path.join(REPO, pat) : path.join(APP, pat);
    if (!fs.existsSync(target)) fails.push(`${pat}: no such path in the tree — the map has rotted`);
  }
  for (const p of ALL) if (!seen.has(p)) fails.push(`part ${p} is covered by no row of the map`);

  // T-1519 — every anchored module's row names every part its anchors are found in.
  for (const [pat, needles] of ANCHORS) {
    const row = COVERAGE.find(([p]) => p === pat);
    if (!row) { fails.push(`${pat}: anchored but has no row of its own in the map`); continue; }
    for (const needle of needles) {
      const holding = partsHolding(smoke, needle);
      if (!holding.length) fails.push(`${pat}: anchor ${JSON.stringify(needle)} is in no part of the gate — the anchor has rotted`);
      const missing = holding.filter((p) => !row[1].includes(p));
      if (missing.length) {
        fails.push(`${pat}: maps to [${row[1].join(', ')}] but its anchor ${JSON.stringify(needle)} `
          + `is checked in part ${missing.join(', ')} — a run that trusts the row runs the wrong leg`);
      }
    }
  }

  // The published mirror can no longer reach this map at all (T-0938), and that is
  // asserted rather than assumed: it is untracked and .gitignored, so `--for-diff`'s
  // `git diff --name-only` never names it. Two self-test cases used to hold the mirror
  // rows in place — the publish stamp must price at NONE, a mirrored renderer module at
  // the whole gate — and both are replaced by this one, which holds the precondition
  // they rested on. If the mirror is ever tracked again this fails and the rows come back.
  {
    const tracked = execFileSync('git', ['ls-files', '--', 'site/4d'],
      { cwd: REPO, encoding: 'utf8' }).trim();
    if (tracked) fails.push('site/4d is tracked again — the published mirror is back on the '
      + 'PR surface, so it can appear in a diff and this map needs its rows back (T-0938)');
  }

  // The map may only ever ADD parts: an unknown path is the whole gate.
  const unknown = partsFor(['renderers/web/js/no-such-module-at-all.js']);
  if (unknown.want.length !== PARTS) fails.push('an unknown path must map to the whole gate, not to a subset');

  // The renumbering is the one piece of arithmetic here, so assert it directly.
  const old = (parts, when) => currentParts({ parts, takenAt: when });
  const before = '2026-08-29T12:00:00Z';
  const after = '2026-08-30T12:00:00Z';
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Between the two cuts of 2026-08-30: T-0173 applies, T-0346 does not.
  const between = '2026-08-30T04:00:00Z';
  if (!eq(old([3], before), [3])) fails.push('old part 3 must renumber to 3');
  if (!eq(old([4], before), [4, 5, 6])) fails.push('old part 4 must renumber to 4,5,6');
  if (!eq(old([5], before), [7, 8])) fails.push('old part 5 must renumber to 7,8 through both cuts');
  if (!eq(old([7, 8, 9], before), [10, 11, 12, 13, 14])) fails.push('old parts 7-9 must renumber to 10-14');
  if (!eq(old([7], between), [7, 8])) fails.push('T-0346-era part 7 must renumber to 7,8');
  if (!eq(old([8, 11], between), [9, 14])) fails.push('T-0346-era parts 8 and 11 must renumber to 9 and 14');
  // …and the epoch between T-0173 and T-0170, which is the one a renumbering
  // that composes only the first two cuts gets wrong.
  const between2 = '2026-08-30T05:40:00Z';
  if (!eq(old([10], between2), [10, 11, 12])) fails.push('a T-0173-era part 10 must renumber to 10,11,12');
  if (!eq(old([11], between2), [13])) fails.push('a T-0173-era part 11 must renumber to 13');
  if (!eq(old([7], between2), [7])) fails.push('a T-0173-era part 7 must not be renumbered again');
  if (!eq(old([4], after), [4])) fails.push('a reading filed after the three cuts of 2026-08-30 keeps part 4');
  // …and T-2337's epoch: part 10 halved again, 11-14 pushed to 12-15.
  const between3 = '2026-10-10T12:00:00Z';
  const after2 = '2026-10-12T12:00:00Z';
  if (!eq(old([10], between3), [10, 11])) fails.push('a T-2044-era part 10 must renumber to 10,11');
  if (!eq(old([10, 11, 12, 13], between3), [10, 11, 12, 13, 14])) fails.push('the T-2044-era tail leg 10-13 must renumber to 10-14');
  if (!eq(old([14], between3), [15])) fails.push('a T-2044-era part 14 must renumber to 15');
  if (!eq(old([9], between3), [9])) fails.push('a T-2044-era part 9 must not be renumbered');
  if (!eq(old([10], after2), [10]) || !eq(old([15], after2), [15])) fails.push('a reading filed after T-2337 must not be renumbered');

  if (!eq(stageArg([1, 2, 3, 5, 7, 8]), '1-3,5,7-8')) fails.push('stageArg does not fold contiguous runs');

  // T-0450 — the nightly gate's legs must tile the parts exactly once, which is
  // what makes "the union of the legs is the gate" checkable rather than
  // asserted. The workflow comment has said so since T-0171 and nothing held it.
  // A checkout without `.github/` is a skip, not a failure: the tool reports the
  // legs as unreadable there and guesses nothing.
  const shape = gateShape();
  if (shape.legs) {
    const covered = shape.legs.flatMap((l) => l.parts);
    const once = [...new Set(covered)].sort((a, b) => a - b);
    if (covered.length !== once.length) fails.push(`the ${wf(BAKE_WF)} smoke legs overlap: ${shape.legs.map((l) => l.label).join(' ')}`);
    if (!eq(once, ALL)) fails.push(`the ${wf(BAKE_WF)} smoke legs do not tile parts 1..${PARTS}: ${shape.legs.map((l) => l.label).join(' ')}`);
    if (!shape.legCapS) fails.push(`no timeout-minutes on the ${wf(BAKE_WF)} smoke job — the per-leg cap cannot be read`);
    if (!shape.wholeCapS) fails.push(`no timeout-minutes on the ${wf(FULL_WF)} smoke job — the whole-body cap cannot be read`);
  }

  // Every group in the record must renumber into current parts.
  for (const g of measured()) {
    if (g.parts.some((p) => p < 1 || p > PARTS)) fails.push(`a reading renumbers outside 1..${PARTS}: ${key(g.parts)}`);
  }

  if (fails.length) {
    for (const f of fails) console.error(`  FAIL ${f}`);
    console.error(`smoke budget self-test: ${fails.length} failure(s)`);
    process.exit(1);
  }
  const legs = gateShape().legs;
  console.log(`smoke budget self-test: the map covers all ${PARTS} parts, `
    + `${COVERAGE.length} patterns all exist, ${ANCHORS.length} anchored modules sit in their parts, the renumbering holds`
    + (legs ? `, the ${legs.length} gate legs tile 1-${PARTS} exactly once` : ', gate legs not in this checkout'));
}

const argv = process.argv.slice(2);
if (argv[0] === '--self-test') selfTest();
else if (argv[0] === '--legs') reportLegs(measured());
else if (argv[0] === '--for') reportFor(argv.slice(1));
else if (argv[0] === '--for-diff') {
  const ref = argv[1] || 'origin/dev';
  const out = execFileSync('git', ['diff', '--name-only', `${ref}...HEAD`], { cwd: APP, encoding: 'utf8' });
  // `chicago/4d/` only: the published mirror is untracked and generated (T-0938), so it
  // is never in a diff and there is nothing under site/ left to price.
  const paths = out.split('\n').map((s) => s.trim()).filter((s) => s.startsWith('chicago/4d/'));
  if (!paths.length) console.log(`nothing under chicago/4d/ changed against ${ref}`);
  else reportFor(paths.map((p) => p.replace(/^chicago\/4d\//, '')));
} else if (argv.length && argv[0].startsWith('-')) {
  console.error('usage: smoke_budget.mjs [--legs | --for <path>… | --for-diff [ref] | --self-test]');
  process.exit(2);
} else reportCost(measured());
