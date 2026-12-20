# Reference motion library (T-4312, People H27)

The place where full-body reference clips for people are recorded, with what each one
rests on, and where the procedural walk is measured against them. Nothing here is loaded
by the page. It exists so that a captured or licensed clip can be dropped in, checked and
compared without new tooling.

## Files

- `manifest.json`: the six profiles, the clips that stand for them, candidate sources
  and the open decision. Its format is `manifest.schema.json`.
- `comparison.json`: what `tools/motion_reference_compare.mjs --write` measured. Do not
  edit it by hand. `check.sh` re-derives it with `--check` and refuses a difference beyond
  each metric's tolerance.

## The six profiles

| Profile | Ticket motions | Procedural drive (60 Hz) | Clips now |
|---|---|---|---|
| `idle` | idle | none (the gait hands back to the clip) | `idle` on every body; Otis's `idle_natural_v1` |
| `walk_slow` | slow walk | 0.8 m/s, straight | the embedded `walk` (0.6 m/s) |
| `walk_brisk` | brisk walk | 1.7 m/s, straight | none |
| `walk_loaded` | loaded walk | 1.1 m/s, straight (no load model) | none |
| `run` | run | 3.5 m/s | none |
| `transitions` | pivot, reach, seated transition | 1.2 m/s on a 90 deg/s turn, then a stop | `sit_drive`, `sit_drive_look_v2` |

Each profile is measured on two exports: Otis Bardwell (a man of 30) and Frances Glessner
(a woman of 56 in a floor-length skirt).

## A clip entry

Each clip records:

- **speed** `speed_m_s` (ground speed; 0 for standing and seated). Use `speed_overrides`
  where bodies differ, as children do.
- **contacts** `contacts.markers.{l,r}.{touchdown_s,toe_off_s}`, seconds into the cycle,
  with the `basis` that says where they came from.
- **root track** `root_track.kind`: `in_place` (the runtime contract), `root_motion`, or
  `separate_track` with its `file`.
- **phase markers** `phase_markers[]`: named instants in the clip.
- **rights** `rights.status` is one of `project_authored`, `cleared`, `unknown`,
  `check_required` or `refused`. It also records `license`, `holder`, `evidence` and a
  `note`. `unknown` must say what is unknown.
- **source** `source.type`, `citation`, the generator or recipe, and for a reference clip
  its `file` and `sha256`.
- **rig fit** `rig_fit.status`: `native` (authored on the contract rig), `fitted`
  (retargeted and checked) or `unfitted`.

Statuses:

- `baseline`: an embedded project clip, recorded with its real provenance.
- `candidate`: proposed and not yet cleared.
- `approved`: may stand as a reference.
- `rejected`: kept, with its reason.

## How an approved clip drops in

1. Fit the clip to the shared rig and export it as a GLB with a skinned body. Blender is
   canonical, and this runner cannot do it. Put the file in the repository and add its
   line to `assets/LICENSES.md` (AGENTS.md hard rule 6).
2. Add a `clips[]` entry with `kind: "reference"`, `source.file`, `source.sha256`,
   `clip_name`, the rights, contacts, root track and phase markers. List its id in its
   profile's `comparison.clips`.
3. Run `node tools/motion_reference_compare.mjs --write`. The clip is measured on its own
   body. The solver is driven on that same body at the clip's speed. The result goes to
   the profile's `reference_clips`, with `solver_wins` and `solver_vs_reference`.
4. Set `status: "approved"`. `python3 tools/motion_library.py --check` refuses the
   approval unless all of these hold:
   - the clip is a reference clip;
   - its rights are `cleared` or `project_authored`, with a licence, a holder and
     evidence;
   - it is native or fitted to the shared rig;
   - a locomotion clip carries contacts;
   - its file matches its hash;
   - the comparison shows every contact marker within one 60 Hz frame of the skinned
     soles, and a looping clip closes.

## How the comparison measures

- **Contact.** A foot is down while its lowest sole point is within 6 mm of the ground
  and that same point moves less than 0.12 m/s. The sole points are every skinned vertex
  weighted mostly to `foot_*` and `ball_*`. Using only vertices weighted above 0.9
  missed a shoe's heel edge by about 12 mm at heel strike. Touchdown and toe-off are the
  frames where that state changes. They are paired with the markers the motion declares
  (the solver's own stance flags, or a clip's manifest markers). The worst pair must be
  at most one frame apart.
- **Loops.** A looping clip's last key must equal its first, to within 0.05 deg and
  0.1 mm. The angle is computed in doubles, because `acos` of a float32 dot reads about
  0.03 deg for two identical keys. In the solver's steady cycle, no leg joint may change
  more in the frame where the cycle wraps than in any other frame. The largest one-frame
  hitch is reported too.
- **Norms.** Speed, cadence, stance share and knee flexion through the cycle are compared
  with WBDS walking at 1.24 m/s and the running tables at the profile's speed
  (`data/humans/gait`). Those are the same tables that `human-gait.js` is built from. A
  close knee match shows that the IK delivers the curves. It does not show that the walk
  is right, and only a reference recording can show that.

## What it found (2026-12-20, dev 8f99c535)

**Where the procedural solver beats the embedded walk clip** (`walk_slow`, both bodies):

| Measure | Solver | Clip |
|---|---|---|
| Knee curve, RMS from the norm | 10-11 deg | 22-23 deg |
| Stance share, error from 0.617 | 0.007-0.009 | 0.05 |
| Loading knee, error from the norm | 4-5 deg | 18-19 deg |
| Worst contact marker | 1 frame | 3 frames |

The clip's declared touchdown is 3 frames (50 ms) away from the moment its skinned sole
meets the ground.

**Where the solver's markers fall within one frame:** the slow, brisk and loaded walks
and the run, on both bodies.

**Where the solver falls short:**

- On Otis's 90 deg/s turn, the right foot's measured toe-off is 3 frames from the one the
  solver declares.
- Frances's run at 3.5 m/s fails the wrap-continuity rule. On one cycle the right calf
  turns 22.5 deg in one frame at the left heel strike, against at most 17.6 deg anywhere
  else in the cycle.

All embedded loops close exactly.

## Open: capturing or licensing clips

This is the owner's decision, recorded in `manifest.decision`. A run may not sign up,
download licensed data or spend money. `candidate_sources` names candidate sources only:

- a commissioned capture session;
- the CMU Graphics Lab Motion Capture Database;
- the Bandai Namco Research Motion Dataset;
- AMASS;
- the KIT Whole-Body Human Motion Database;
- Mixamo.

None of their terms has been read here. Until a clip is approved, `walk_loaded` and the
pivot, reach and seated transitions have no reference, and no procedural model, to
compare.
