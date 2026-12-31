#!/usr/bin/env bash
#
# MERGE-READY. Merge every open PR into `dev` that GitHub itself calls `clean` AND
# whose nine gate checks have all finished green on its head sha (2026-12-25: `clean`
# alone stopped meaning green once dev lost its required check — see gate_green below).
#
# WHY THIS EXISTS. Nothing merged a finished pull request in this repository, and
# three separate pieces each assumed one of the others did.
#
#   .github/steward/pr-lap.sh header  "It does NOT merge the PR; auto-merge does
#                                      that once `gate` goes green on the new head."
#   polecat-platform steward-janitor  "`custom` merges through the lap plus GitHub
#                                      auto-merge" — and `custom` is deliberately
#                                      NOT in the janitor's roster, because its
#                                      gate could not fit in a 55-minute job
#                                      (run 1047: 53m37s inside one gate).
#   chicago-4d-bake.yml:580           `gh pr merge --auto` — the ONLY thing in the
#                                      repo that arms auto-merge, and only on bakes.
#
# So auto-merge was armed by hand, PR by PR, or not at all. Checked on 2026-09-14
# against every PR that had landed that day: #1327 and #1312 merged with
# `auto_merge: off`, and the ones that carried it had been armed by a session. A
# pull request that the lap made clean and CI made green simply sat there, which
# is what the pile looks like from outside — every PR mergeable, every PR green,
# nothing moving.
#
# THE FIRST CONDITION IS GITHUB'S OWN, NOT ONE COMPUTED HERE. (What follows was the
# WHOLE condition until 2026-12-25 and is still required; it is no longer sufficient,
# because it describes a dev with a required check.) `mergeable_state` is
# `clean` only when the branch merges AND every required check has passed AND no
# review blocks it; `blocked` is what a PR reads while its gate runs. Verified on
# this repo the same day: #1329 sat `blocked` through its gate and turned `clean`
# the moment that gate went green, and #1315/#1316/#1319 read `blocked` while
# their re-gates ran after a lap. Nothing here re-derives that judgement — it
# asks, and merges only on `clean`.
#
# REST ONLY, and that is not a style choice. Enabling auto-merge is a GraphQL
# mutation with no REST equivalent, and the steward PAT's GraphQL budget is
# exactly what ran out twice on 2026-09-14 — blinding the lap into reporting
# `pushed=0 ... red=0` while it swept nothing (see pr-lap.sh, and that repo's
# test_pr_lap_list.mjs). The merge itself is a plain REST PUT. Putting the merge
# on the budget that fails would rebuild the fault this repo just spent a day
# removing.
#
# WHAT IT WILL NOT TOUCH. Drafts, and anything labelled `hold` — `hold` is the
# owner's park mechanism and a park that a robot can overrule is not a park.
#
# WHAT IT EXPLICITLY DOES TOUCH, since T-1573: a PR labelled `resume`. That label
# says a RUN could not finish, not that a person is deciding, and merging such a PR
# the moment GitHub calls it `clean` IS the resume — done by machine, with no run
# spent on it. `clean` is GitHub's own verdict that the branch merges and every
# required check passed, so a `clean` resumable PR has nothing left to wait for:
# whatever its `resume:` line says it waits on, the gate it was waiting for is
# green. The `waits on` field gates only the AGENTIC pickup, which costs a whole
# run; it never gates a merge that costs one REST call. This was the hole T-1571
# measured — #41 and #42 were both complete and both sat labelled, waiting on a
# person, because the only label a run could apply was one every pass skipped.
set -uo pipefail

# WHICH REPOSITORY (T-1656) — the same fault T-1655 removed from pr-rest.sh, three
# files over. This line used to read `REPO="${GITHUB_REPOSITORY:-kevinrhaas/chicago}"`,
# and that `:-` default reads as a safety net without being one: in an Actions job the
# variable is always SET, so the default never fires and the value is whatever
# repository owns the JOB — never the checkout this script is in.
#
# It was driven that way for real on 2026-09-27 (T-1652, chicago#104). A steward
# improve run executes inside a **polecat-platform** job and clones this repo into
# the workspace, so every call made from that clone named polecat-platform:
# pr-rest.sh's `create` failed loudly with a 422, and its `resume` SUCCEEDED
# SILENTLY AGAINST A STRANGER — commenting the handoff reason on, and applying
# `resume` to, polecat-platform#104, an unrelated PR. Both repositories had a #104
# open that day, which is the point: a number collision across repos is not rare.
#
# This one is less exposed than pr-rest.sh was, because this repository's own
# chicago-4d-merge-ready.yml runs it and there the ambient name is right. But it
# MERGES, which is the heaviest write in the steward surface: pointed at a stranger it
# would squash somebody else's pull request on GitHub's own `clean` verdict.
#
# So:
#
#   1. `--repo owner/name` NAMES it, and wins.
#   2. Otherwise it is the origin remote of THE CHECKOUT THIS FILE IS IN — resolved
#      from ${BASH_SOURCE[0]} and not from $PWD, because a caller drives this script
#      by absolute path from wherever it happens to be standing. That is why
#      `.github/workflows/chicago-4d-merge-ready.yml` passes no `--repo`: its
#      actions/checkout sets the origin this reads, so the right answer needs no
#      argument, while a clone of a DIFFERENT repository can no longer supply one.
#   3. Otherwise it REFUSES, in one line naming `--repo`. It never consults the
#      environment.
#
# Every pull request this touches came out of the list below, which is read from
# this same repository — so naming the repository right is the whole of the guard,
# and there is no stranger-PR left for a per-PR existence check to catch.
repo=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo)   repo=${2:-}; shift 2 ;;
    --repo=*) repo=${1#--repo=}; shift ;;
    *) echo "usage: $0 [--repo owner/name]  (everything else is an environment variable: see the header)" >&2; exit 2 ;;
  esac
done

checkout_repo() { # the origin remote of the checkout THIS FILE is in, as owner/name
  local root url
  root=$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && git rev-parse --show-toplevel 2>/dev/null) || return 1
  url=$(git -C "$root" remote get-url origin 2>/dev/null) || return 1
  url=${url%.git}
  # https://host/owner/name · https://user@host/owner/name · git@host:owner/name · ssh://host/owner/name
  url=$(printf '%s' "$url" | sed -E 's#^(https?://([^@/]+@)?[^/]+/|ssh://([^@/]+@)?[^/]+/|[^/@]+@[^:/]+:)##')
  printf '%s\n' "$url"
}

[ -n "$repo" ] || repo=$(checkout_repo) || repo=""
if ! [[ "$repo" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ ]]; then
  echo "::error::$0: cannot tell which repository to act on — pass --repo owner/name. The default is this checkout's origin remote and NEVER \$GITHUB_REPOSITORY (T-1655, T-1656); it resolved to '${repo}'."
  exit 2
fi
REPO="$repo"
BASE="${MERGE_BASE:-dev}"
ONLY="${MERGE_ONLY:-}"
DRY="${MERGE_DRY_RUN:-}"

say() { printf '%s\n' "$*"; }

# --- THE LAP LOCK: A CLEAN PR A LIVE RUN IS LAPPING IS NOT MERGED UNDER IT (T-2929) ---
#
# A run that laps a `resume` PR takes `lap/pr-<N>` first (`ticket.mjs lap`, T-1721).
# Nothing here read it. On 2026-10-20 #1132's lock was taken at 13:00Z, the server lap
# pushed over it at 13:19Z (pr-lap.sh reads the lock too now), and THIS merged that
# push at 13:37Z — so the holding run's merge of dev, its ten-minute re-derive,
# check.sh and smoke were all thrown away. A `clean` PR
# whose lock a LIVE run holds is left to that run, which will push, gate and merge or
# release it; a dead run's lock (older than RUN_HOURS) is no hold.
#
# "Live" is ticket.mjs's: `lap <N> --status` is the tool that takes the lock answering
# who holds it, so this cannot disagree with it. This checkout's own copy — the one
# beside this file, found the way checkout_repo finds the origin — reading this
# checkout's origin, which is the repository the workflow acts on (it passes no
# `--repo`; a caller that names another repository is reading another's locks).
#
# AN UNREADABLE LOCK IS NOT MERGED ON. A merge is one-way and a skip is one pass late:
# the next push to dev looks again. It is printed per PR with ticket.mjs's reason, so
# a pass that merged nothing for this says so in every line.
LOCK_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && git rev-parse --show-toplevel 2>/dev/null) || LOCK_ROOT=""
LOCK_TOOL="${LOCK_ROOT:+$LOCK_ROOT/chicago/4d/tools/ticket.mjs}"

# lap_lock_free N — 0 when nobody live holds lap/pr-N; 1 when a live run does
# (LOCK_HELD=1) or the lock cannot be read. LOCK_SAID is ticket.mjs's one line.
lap_lock_free() {
  LOCK_SAID=; LOCK_HELD=
  if [ -z "$LOCK_TOOL" ] || [ ! -s "$LOCK_TOOL" ]; then
    LOCK_SAID="unknown — no chicago/4d/tools/ticket.mjs beside this script, so lap/pr-$1 cannot be read"
    return 1
  fi
  local out rc
  out=$(node "$LOCK_TOOL" lap "$1" --status 2>&1); rc=$?
  LOCK_SAID=$(printf '%s\n' "$out" | tail -1)
  case "$rc" in
    0) return 0 ;;
    3) LOCK_HELD=1; return 1 ;;
    *) LOCK_SAID="unknown (exit $rc) — ${LOCK_SAID:-ticket.mjs said nothing}"; return 1 ;;
  esac
}

# THE LIST, AND ITS EXIT STATUS. `PRS=$(gh api …)` carries gh's status and this
# script runs without `-e`, so a failed call leaves PRS empty, the loop runs zero
# times, and the summary is character for character what a healthy empty queue
# prints. That is the exact shape that made the blind lap look green while it
# swept nothing, and it is checked here rather than re-learned.
PRS=$(gh api --paginate \
        "repos/$REPO/pulls?state=open&base=$BASE&per_page=100" \
        --jq '.[] | select(.draft==false)
                  | select([.labels[].name] | index("hold") | not)
                  | "\(.number)"')
LIST_RC=$?
if [ "$LIST_RC" -ne 0 ]; then
  echo "::error::cannot see the pull requests into $BASE — the list call failed (exit $LIST_RC)."
  echo "::error::Refusing to report an empty queue, which is what a blind run looks like."
  exit 1
fi

if [ -n "$ONLY" ]; then
  MATCHED=$(printf '%s\n' "$PRS" | awk -v n="$ONLY" '$1==n')
  if [ -z "$MATCHED" ]; then
    echo "::error::MERGE_ONLY=$ONLY matched no mergeable-candidate pull request into $BASE."
    echo "::error::Drafts and \`hold\` are filtered out before this point — check both."
    exit 1
  fi
  PRS="$MATCHED"
fi

# --- THE GATE IS READ HERE, CHECK BY CHECK, BECAUSE `clean` STOPPED MEANING GREEN ---
#
# `clean` used to be enough: `gate` was a required check on dev, so GitHub held a PR
# `blocked` until it passed. dev carries no required checks now, and a gate run that is
# still waiting in the Actions backlog has created no check runs at all — so GitHub
# calls a PR `clean` the moment it merges without conflict. On 2026-12-25 that merged
# #3269, #3250 and #3258 before one gate part had run, and #3258's red then stood on
# every other open PR.
#
# gate_green SHA — 0 only when EVERY name in GATE_CHECKS has a check run on SHA whose
# newest real run finished `success`. Otherwise 1, printing each name that is not
# there yet and what it reads instead.
#
#   * ABSENT IS NOT GREEN. A queued run has no check runs; a PR whose changes miss the
#     gate's path filter never gets any. Neither is merged on.
#   * SKIPPED IS NOT GREEN, AND IT IS NOT A VERDICT EITHER. A draft, or a PR parked on
#     `hold`, gets the gate workflow's quick check and its nine jobs are SKIPPED; a
#     label event that changes nothing skips them too. A skipped run is passed over
#     and the newest run that was NOT skipped decides — so nine skips alone read as
#     absent, and a no-op run arriving after a real green one does not un-green it.
#   * THE NEWEST REAL RUN DECIDES, by check-run id (ids only grow). A re-run that went
#     green replaces the red attempt; a newer run still in progress, cancelled or red
#     replaces an older green. `filter=all` on purpose: `latest` lets GitHub choose
#     which of two same-named runs to show, and that choice is the one made here.
#   * UNREADABLE IS NOT GREEN. A failed call returns 1, never an empty list.
#
# THE NAMES ARE THE GATE WORKFLOW'S JOB NAMES (chicago-4d-check.yml): its eight parts
# and the 32-bit browser room. The aggregate `gate` job is deliberately not the thing
# read — it is one check that can be skipped, and these are the nine it stands for.
# tools/test_merge_ready.mjs holds this list to the workflow, so a re-partitioned gate
# fails there instead of leaving every PR unmergeable.
GATE_CHECKS="gate part 1/8|gate part 2/8|gate part 3/8|gate part 4/8|gate part 5/8|gate part 6/8|gate part 7/8|gate part 8/8|32-bit browser room"
gate_green() {
  local sha="$1" runs name verdict missing=""
  [ -n "$sha" ] || { echo "no head sha"; return 1; }
  runs=$(gh api --paginate "repos/$REPO/commits/$sha/check-runs?filter=all&per_page=100" \
           --jq '.check_runs[] | [.name, (.id|tostring), .status, (.conclusion // "")] | @tsv' 2>/dev/null) \
    || { echo "check runs unreadable"; return 1; }
  local IFS='|'
  for name in $GATE_CHECKS; do
    verdict=$(printf '%s\n' "$runs" | awk -F'\t' -v n="$name" '
      $1==n && $4!="skipped" && ($2+0)>=best { best=$2+0; v=$3 "/" $4 }
      END { print v }')
    [ "$verdict" = "completed/success" ] || missing="$missing ${name}=${verdict:-absent};"
  done
  [ -z "$missing" ] && return 0
  echo "${missing# }"; return 1
}

MERGED=0; WAITING=0; CONFLICTED=0; REFUSED=0; LAPPING=0

for N in $PRS; do
  [ -n "$N" ] || continue

  # `mergeable_state` is computed LAZILY. Straight after a push — which is
  # precisely when this workflow runs — GitHub answers `unknown` and starts the
  # computation as a side effect of being asked. Asking once and believing the
  # first answer would skip every PR the lap had just touched, i.e. all of them.
  STATE=unknown
  for _ in 1 2 3 4 5; do
    STATE=$(gh api "repos/$REPO/pulls/$N" --jq '.mergeable_state' 2>/dev/null || echo error)
    [ "$STATE" = "unknown" ] || break
    sleep 3
  done

  TITLE=$(gh api "repos/$REPO/pulls/$N" --jq '.title' 2>/dev/null | cut -c1-72)
  case "$STATE" in
    clean)
      if ! lap_lock_free "$N"; then
        if [ -n "$LOCK_HELD" ]; then
          say "#$N  clean, but BEING LAPPED by a live run — not merged under it ($LOCK_SAID)"
          LAPPING=$((LAPPING+1))
        else
          say "#$N  clean, but its lap lock cannot be read — not merged blind: $LOCK_SAID"
          REFUSED=$((REFUSED+1))
        fi
        continue
      fi
      # The head sha is pinned so a push landing between the read and the merge
      # loses the race instead of being merged unseen. GitHub answers 409 and the
      # next run picks it up with a fresh gate.
      SHA=$(gh api "repos/$REPO/pulls/$N" --jq '.head.sha' 2>/dev/null)
      # `clean` IS NOT GREEN (see gate_green above): merge only when every gate part
      # and the browser room exist on the head sha and finished with success. Anything
      # else waits for a later pass, and a dry run reports it the same way.
      if ! GATE_SAID=$(gate_green "$SHA"); then
        say "#$N  clean, but its gate is not green on ${SHA:0:9} — waiting ($GATE_SAID)"
        WAITING=$((WAITING+1))
        continue
      fi
      if [ -n "$DRY" ]; then
        say "#$N  WOULD MERGE — $TITLE"; MERGED=$((MERGED+1)); continue
      fi
      # A BATCH (pr-batch.sh, branch steward/batch-*) is merged with a MERGE commit,
      # never squashed: GitHub marks a member merged only when its head is reachable
      # from dev, and a squash would leave every member open with its work landed.
      METHOD=squash
      case "$(gh api "repos/$REPO/pulls/$N" --jq '.head.ref' 2>/dev/null)" in
        steward/batch-*) METHOD=merge ;;
      esac
      if gh api -X PUT "repos/$REPO/pulls/$N/merge" \
           -f merge_method="$METHOD" -f sha="$SHA" >/tmp/mr.json 2>/tmp/mr.err; then
        say "#$N  MERGED — $TITLE"
        MERGED=$((MERGED+1))
      else
        say "#$N  merge REFUSED by GitHub after reading \`clean\` — $(tail -1 /tmp/mr.err | cut -c1-120)"
        say "     the head moved under the read, or a rule this cannot see; next run re-reads it"
        REFUSED=$((REFUSED+1))
      fi
      ;;
    blocked|unstable|has_hooks)
      say "#$N  $STATE — its checks are not green yet, leaving it"; WAITING=$((WAITING+1)) ;;
    dirty|behind)
      say "#$N  $STATE — the PR lap's job, not this one"; CONFLICTED=$((CONFLICTED+1)) ;;
    *)
      say "#$N  $STATE — not a state this merges on"; REFUSED=$((REFUSED+1)) ;;
  esac
done

say ""
say "merge-ready: merged=$MERGED waiting-on-checks=$WAITING needs-a-lap=$CONFLICTED refused=$REFUSED being-lapped=$LAPPING"
say "  (merged = GitHub calls it \`clean\` AND all nine gate checks finished green on its head sha.)"
